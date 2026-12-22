import { readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadCredential,
  saveCredential,
  removeCredential,
  promptForToken,
  readTokenFromStdin,
  validToken,
} from './local-auth.mjs';
import { deviceAuthCommand, taskCredential } from './device-auth.mjs';
import { installedRelease, checkVersion } from './version.mjs';
import { checkArtifact } from './artifact-check.mjs';

const skillDir = fileURLToPath(new URL('../', import.meta.url));

const args = process.argv.slice(2);
const command = args.shift();
const authAction = command === 'auth' ? args.shift() : null;
const flags = new Map();
for (let index = 0; index < args.length; index += 2) {
  if (
    !args[index]?.startsWith('--') ||
    !args[index + 1] ||
    args[index + 1].startsWith('--') ||
    flags.has(args[index])
  ) {
    throw new Error(
      'Use --name value arguments without duplicates. Never pass a token as an argument.',
    );
  }
  flags.set(args[index], args[index + 1]);
}
const authFlags = new Map([
  ['start', ['--operation', '--scope', '--slug', '--title', '--visibility', '--work']],
  ['wait', ['--task']],
  ['confirm-account', ['--task', '--account']],
  ['close', ['--task']],
]);
const allowed = {
  auth: authFlags.get(authAction),
  login: ['--input'],
  status: [],
  '--version': [],
  capabilities: [],
  'check-version': [],
  categories: [],
  logout: [],
  'check-slug': ['--slug', '--task'],
  baseline: ['--work', '--task'],
  download: ['--work', '--version', '--output', '--task'],
  upload: [
    '--task',
    '--file',
    '--schema',
    '--title',
    '--slug',
    '--visibility',
    '--entry',
    '--previous-slug',
    '--base-version',
    '--category',
  ],
  cover: ['--task', '--work', '--image', '--crops', '--mode'],
};
const required = (name) => {
  const value = flags.get(name);
  if (!value) {
    throw new Error(`Missing ${name}`);
  }
  return value;
};
const identifier = (value) => {
  if (!/^[a-zA-Z0-9-]+$/.test(value)) {
    throw new Error('Invalid Popo ID or slug');
  }
  return value;
};
const positiveInteger = (value) => {
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new Error('Expected a positive integer');
  }
  return value;
};
const origin = new URL(process.env.POPO_ORIGIN || 'https://home.popo.site');
if (
  origin.origin !== origin.href.replace(/\/$/, '') ||
  origin.username ||
  origin.password ||
  (origin.origin !== 'https://home.popo.site' &&
    !(origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname)))
) {
  throw new Error('Use https://home.popo.site or an explicitly configured loopback test server');
}
let token = '';
const request = async (route, options = {}, authenticated = true) => {
  const response = await fetch(new URL(`/api/v1/workspace/${route}`, origin), {
    ...options,
    headers: authenticated ? { Authorization: `Bearer ${token}` } : {},
    redirect: 'error',
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const code = data?.error?.code;
    const safeCode = typeof code === 'string' && /^[A-Z_]+$/.test(code) ? code : 'REQUEST_FAILED';
    const retry = response.headers.get('retry-after') ?? '';
    const hint =
      safeCode === 'VISIBILITY_CONFIRM_REQUIRED'
        ? ' Change visibility in the popo site website before retrying.'
        : safeCode === 'TOKEN_SCOPE_REJECTED' && flags.has('--schema')
          ? ' Use a new token authorized to pop private Popos with data storage.'
          : safeCode === 'CONFLICT' && command === 'cover'
            ? ' The cover changed elsewhere. Confirm with the user before retrying.'
            : response.status === 429 && /^\d+$/.test(retry)
              ? ` Retry after ${retry} seconds.`
              : ' Check whether your Popo is live before you try popping it again.';
    throw new Error(`HTTP ${response.status} ${safeCode}.${hint}`);
  }
  return response;
};
try {
  if (
    !Object.hasOwn(allowed, command) ||
    !allowed[command] ||
    [...flags.keys()].some((key) => !allowed[command].includes(key))
  ) {
    throw new Error(
      'Commands: --version, capabilities, check-version, categories, auth start/wait/confirm-account/close, login, status, logout, check-slug, baseline, download, upload, cover. See SKILL.md for arguments.',
    );
  }
  if (command === '--version') {
    process.stdout.write(installedRelease.version + '\n');
  } else if (command === 'capabilities') {
    process.stdout.write(JSON.stringify(installedRelease) + '\n');
  } else if (command === 'check-version') {
    process.stdout.write(JSON.stringify(await checkVersion(origin)) + '\n');
  } else if (command === 'categories') {
    process.stdout.write(JSON.stringify(await categoryCandidates()) + '\n');
  } else if (command === 'auth') {
    const result = await deviceAuthCommand(authAction, flags, origin);
    process.stdout.write(JSON.stringify(result) + '\n');
  } else if (command === 'login') {
    const input = flags.get('--input') ?? 'terminal';
    if (!['terminal', 'stdin'].includes(input)) {
      throw new Error('Login input must be terminal or stdin. Never pass a token as an argument.');
    }
    token = input === 'stdin' ? await readTokenFromStdin() : await promptForToken();
    await saveCredential(skillDir, token);
    process.stdout.write(
      `${JSON.stringify({ saved: true, file: path.join(skillDir, '.env'), message: 'Saved for this Skill installation. No assistant restart needed.', environmentOverride: process.env.POPO_TOKEN !== undefined })}\n`,
    );
  } else if (command === 'logout') {
    await removeCredential(skillDir);
    process.stdout.write(
      `${JSON.stringify({ removed: true, message: 'Local credential removed. Revoke the token in My account to invalidate it.', environmentOverride: process.env.POPO_TOKEN !== undefined })}\n`,
    );
  } else if (flags.has('--task')) {
    token = await taskCredential(origin, flags.get('--task'));
    await publish();
  } else {
    const credential = await loadCredential(skillDir, process.env, origin.origin);
    token = credential.token;
    if (command === 'status') {
      process.stdout.write(
        `${JSON.stringify({ configured: !!token, source: credential.source, file: path.join(skillDir, '.env'), serverValidated: false })}\n`,
      );
    } else {
      if (!validToken(token)) {
        throw new Error(
          'No token configured. Start web authorization for this Popo with auth start, or use login for manual token setup.',
        );
      }
      await publish();
    }
  }
} catch (error) {
  const message = error instanceof Error ? error.message : 'Could not pop your project';
  process.stderr.write(`${message.replaceAll(token || '\0', '[redacted]')}\n`);
  process.exitCode = 1;
}

async function categoryCandidates() {
  const response = await request('categories?autoClassify=true', {}, false);
  const { data } = await response.json();
  if (
    !Array.isArray(data) ||
    data.some(
      (item) =>
        item.autoClassify !== true ||
        typeof item.slug !== 'string' ||
        !(typeof item.description === 'string' || item.description === null),
    )
  ) {
    throw new Error(
      'The server does not support upload classification yet. Do not guess categories.',
    );
  }
  return data;
}

async function publish() {
  if (command === 'check-slug') {
    const response = await request(`works/check-slug?slug=${identifier(required('--slug'))}`);
    process.stdout.write(`${JSON.stringify((await response.json()).data)}\n`);
  } else if (command === 'baseline') {
    const response = await request(`works/${identifier(required('--work'))}/baseline`);
    process.stdout.write(`${JSON.stringify((await response.json()).data)}\n`);
  } else if (command === 'download') {
    const work = positiveInteger(required('--work'));
    const version = positiveInteger(required('--version'));
    const output = path.resolve(required('--output'));
    const response = await request(`works/${work}/download?format=zip&versionNo=${version}`);
    await writeFile(output, Buffer.from(await response.arrayBuffer()), { flag: 'wx', mode: 0o600 });
    process.stdout.write(`${JSON.stringify({ file: output, versionNo: Number(version) })}\n`);
  } else if (command === 'cover') {
    await updateCover();
  } else {
    const file = path.resolve(required('--file'));
    const info = await stat(file);
    if (!info.isFile() || info.size > 100 * 1024 * 1024 || !/\.(zip|html?)$/i.test(file)) {
      throw new Error('Provide an HTML or ZIP artifact no larger than 100 MiB');
    }
    const previous = flags.get('--previous-slug');
    if (!!previous !== flags.has('--base-version')) {
      throw new Error('Updates require both --previous-slug and the original --base-version');
    }
    const slug = identifier(required('--slug'));
    if (previous && previous !== slug) {
      throw new Error('Keep the existing slug when updating');
    }
    const visibility = flags.get('--visibility');
    if (visibility && !['public', 'private'].includes(visibility)) {
      throw new Error(
        'Visibility must be public or private; omit it to preserve an existing policy',
      );
    }
    const schemaPath = flags.get('--schema');
    if (schemaPath && (previous || (visibility && visibility !== 'private'))) {
      throw new Error('--schema is only supported when popping a new private Popo');
    }
    let category = flags.get('--category');
    let classificationWarning;
    if (category !== undefined && previous) {
      const baseline = await request(`works/${identifier(previous)}/baseline`);
      const { data: current } = await baseline.json();
      if (current.canEditCategory !== true) {
        category = undefined;
        classificationWarning =
          'Classification suggestion omitted because metadata editing permission was not confirmed.';
      }
    }
    if (category !== undefined) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category) || category.length > 64) {
        throw new Error('Category must be a slug returned by the categories command');
      }
      if (!(await categoryCandidates()).some((item) => item.slug === category)) {
        throw new Error(
          'Category is not available for automatic classification. Refresh categories.',
        );
      }
    }
    const form = new FormData();
    form.set('title', required('--title'));
    form.set('slug', slug);
    form.set(
      'entryPath',
      flags.get('--entry') || (/\.html?$/i.test(file) ? path.basename(file) : 'index.html'),
    );
    if (visibility || !previous) {
      form.set('visibility', visibility === 'public' ? 'internal' : visibility || 'private');
    }
    if (previous) {
      form.set('previousSlug', identifier(previous));
      form.set('baseVersionNo', positiveInteger(required('--base-version')));
    }
    if (schemaPath) {
      const schemaFile = await stat(schemaPath);
      if (!schemaFile.isFile() || schemaFile.size > 32 * 1024) {
        throw new Error('Provide a Runtime schema JSON file no larger than 32 KiB');
      }
      const schemaText = await readFile(schemaPath, 'utf8');
      let schemas;
      try {
        schemas = JSON.parse(schemaText);
      } catch {
        throw new Error('The Runtime schema file is not valid JSON');
      }
      if (!Array.isArray(schemas) || !schemas.length || schemas.length > 8) {
        throw new Error('Expected a JSON array of 1 to 8 Runtime schemas');
      }
      if (Buffer.byteLength(schemaText) > 32 * 1024 || schemaText.includes(token)) {
        throw new Error('The Runtime schema file exceeds the size limit or contains a credential');
      }
      form.set('runtimeSchemas', schemaText);
    }
    if (category !== undefined) {
      form.set('categorySlug', category);
    }
    const bytes = await readFile(file);
    checkArtifact(bytes, /\.zip$/i.test(file), token);
    form.set('file', new Blob([bytes]), path.basename(file));
    const response = await request('works/upload', { method: 'POST', body: form });
    const { data } = await response.json();
    // Return only the publication receipt. Preview tickets and credentials never enter output.
    const result = {
      workId: data.workId,
      versionId: data.versionId,
      versionNo: data.versionNo,
      slug: data.slug,
      status: data.status,
      visibility: data.visibility === 'internal' ? 'public' : data.visibility,
      ...(data.classification
        ? {
            classification: {
              mode: data.classification.mode,
              status: data.classification.status,
              categorySlugs: data.classification.assignedCategories.map((item) => item.slug),
            },
          }
        : {}),
    };
    if (typeof data.workUrl === 'string') {
      const link = new URL(data.workUrl);
      if (!link.search && !link.hash && !link.username && !link.password) {
        result.url = link.href;
      }
    }
    if (schemaPath && /^[1-9]\d*$/.test(String(data.workId))) {
      result.detailUrl = new URL(`/works/${data.workId}`, origin).href;
    }
    if (category !== undefined && !data.classification) {
      classificationWarning =
        'Your Popo is live. Check its category in Popo settings before taking any further action. Do not pop it again.';
    }
    if (classificationWarning) {
      result.classificationWarning = classificationWarning;
    }
    process.stdout.write(`${JSON.stringify(result)}\n`);
  }
}

async function updateCover() {
  const mode = flags.get('--mode') ?? 'custom';
  if (!['custom', 'generated'].includes(mode)) {
    throw new Error('Cover mode must be custom or generated');
  }
  if (
    (mode === 'custom') !== flags.has('--image') ||
    (mode === 'generated' && flags.has('--crops'))
  ) {
    throw new Error(
      'Use --image for a custom cover, or --mode generated alone to restore the default',
    );
  }
  const baseline = await request(`works/${identifier(required('--work'))}/baseline`);
  const { data: current } = await baseline.json();
  if (!Number.isSafeInteger(current.coverRevision)) {
    throw new Error('The server does not support cover updates yet.');
  }
  if (current.canEditCover !== true) {
    throw new Error('This account cannot edit the cover of this Popo.');
  }
  const form = new FormData();
  form.set('mode', mode);
  form.set('expectedRevision', String(current.coverRevision));
  if (mode === 'custom') {
    const image = path.resolve(required('--image'));
    const info = await stat(image);
    if (!info.isFile() || info.size > 10 * 1024 * 1024 || !/\.(jpe?g|png|webp)$/i.test(image)) {
      throw new Error('Provide a JPG, PNG or WebP cover no larger than 10 MiB');
    }
    form.set('image', new Blob([await readFile(image)]), path.basename(image));
    if (flags.has('--crops')) {
      let crops;
      try {
        crops = JSON.parse(flags.get('--crops'));
      } catch {
        throw new Error('--crops must be a JSON object with portrait, square and landscape');
      }
      form.set('crops', JSON.stringify(crops));
    }
  }
  const response = await request(`works/${positiveInteger(current.workId)}/cover`, {
    method: 'PUT',
    body: form,
  });
  const { data } = await response.json();
  // Cover URLs can carry access signatures, so report only the state.
  process.stdout.write(
    `${JSON.stringify({ workId: current.workId, cover: { source: data.cover.source, revision: data.cover.revision, state: data.cover.state } })}\n`,
  );
}
