import { randomUUID, createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, readdir, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir, userInfo } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const clientId = 'popo-public-skill';
const lifetime = 900_000;
const userCodePattern = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const taskPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const oauthErrors = new Set([
  'invalid_request',
  'unsupported_grant_type',
  'temporarily_unavailable',
  'invalid_grant',
  'authorization_pending',
  'slow_down',
  'access_denied',
  'expired_token',
]);
const credentialPattern = /^popo_web_[A-Za-z0-9_-]{43}$/;

const privateDirectory = async (directory) => {
  const info = await lstat(directory);
  if (
    !info.isDirectory() ||
    (process.getuid && (info.uid !== process.getuid() || (info.mode & 0o077) !== 0))
  ) {
    throw new Error('A private, user-isolated task directory is required for web authorization.');
  }
};

async function taskRoot() {
  const owner = createHash('sha256').update(userInfo().username).digest('hex').slice(0, 16);
  const root = path.join(tmpdir(), 'popo-device-' + owner);
  await mkdir(root, { mode: 0o700, recursive: true });
  await privateDirectory(root);
  return root;
}

async function persist(directory, state) {
  const next = path.join(directory, randomUUID() + '.tmp');
  await writeFile(next, JSON.stringify(state), { flag: 'wx', mode: 0o600 });
  await rename(next, path.join(directory, 'state'));
}

async function exchangeRequest(origin, endpoint, fields) {
  const response = await fetch(new URL('/api/v1/oauth/' + endpoint, origin), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ client_id: clientId, ...fields }),
    redirect: 'error',
    signal: AbortSignal.timeout(12_000),
  });
  const body = await response.json().catch(() => null);
  return { response, body };
}

function safeError(response, body) {
  const code = oauthErrors.has(body?.error) ? body.error : 'request_failed';
  let hint = '';
  if (code === 'access_denied' && body?.error_description === 'TOKEN_LIMIT_REACHED') {
    hint = '. Revoke an unused token in My account, then start a new request.';
  } else if (code === 'invalid_grant' || code === 'expired_token') {
    hint = '. Start a new request. You can revoke an unused authorization in My account.';
  } else if (response.status === 404 || response.status === 405) {
    hint =
      '. Web authorization is unavailable here. See the manual setup option in the upload guide.';
  }
  return new Error('Web authorization: HTTP ' + response.status + ' ' + code + hint);
}

async function start(origin, flags) {
  const operation = flags.get('--operation');
  const scope = flags.get('--scope') ?? 'works:publish';
  const fields = { operation, scope };
  if (
    operation === 'update' &&
    scope === 'works:publish' &&
    flags.has('--work') &&
    !['--title', '--slug', '--visibility'].some((key) => flags.has(key))
  ) {
    fields.work = flags.get('--work');
  } else if (
    operation === 'create' &&
    !flags.has('--work') &&
    flags.has('--slug') &&
    flags.has('--title') &&
    ['works:publish', 'works:runtime:create'].includes(scope)
  ) {
    fields.slug = flags.get('--slug');
    fields.title = flags.get('--title');
    fields.visibility = flags.get('--visibility') ?? 'private';
    if (
      !['private', 'public'].includes(fields.visibility) ||
      (scope === 'works:runtime:create' && fields.visibility !== 'private')
    ) {
      throw new Error('Choose a supported visibility to pop this Popo.');
    }
  } else {
    throw new Error(
      'Use --operation create with --slug and --title, or --operation update with --work.',
    );
  }

  const root = await taskRoot();
  // A stopped host may leave expired task files. Only inspect this OS user's private directory.
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (entry.isDirectory() && taskPattern.test(entry.name)) {
      const directory = path.join(root, entry.name);
      const info = await lstat(directory).catch(() => null);
      if (info && info.mtimeMs + lifetime < Date.now()) {
        await rm(directory, { recursive: true, force: true });
      }
    }
  }
  const started = Date.now();
  const { response, body } = await exchangeRequest(origin, 'device_authorization', fields);
  if (!response.ok) {
    throw safeError(response, body);
  }
  if (
    !userCodePattern.test(body?.user_code) ||
    typeof body.device_code !== 'string' ||
    !/^[A-Za-z0-9_-]{43}$/.test(body.device_code) ||
    !Number.isInteger(body.expires_in) ||
    body.expires_in <= 0 ||
    body.expires_in > 900 ||
    !Number.isInteger(body.interval) ||
    body.interval < 1 ||
    body.interval > body.expires_in
  ) {
    throw new Error('Invalid device authorization response.');
  }
  const verification = new URL('/activate', origin);
  verification.hash = 'user_code=' + body.user_code;
  if (
    body.verification_uri_complete !== verification.href ||
    body.verification_uri !== new URL('/activate', origin).href
  ) {
    throw new Error('Unexpected device verification URL.');
  }
  const task = randomUUID();
  const directory = path.join(root, task);
  await mkdir(directory, { mode: 0o700 });
  const expiresAt = started + body.expires_in * 1000;
  await persist(directory, {
    origin: origin.origin,
    deviceCode: body.device_code,
    scope,
    expiresAt,
    interval: body.interval,
    nextPoll: started + body.interval * 1000,
  });
  return {
    task,
    userCode: body.user_code,
    verificationUrl: verification.href,
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

async function readTask(origin, task) {
  if (!taskPattern.test(task ?? '')) {
    throw new Error('Provide a valid task identifier returned by auth start.');
  }
  const directory = path.join(await taskRoot(), task);
  await privateDirectory(directory);
  const file = await open(
    path.join(directory, 'state'),
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
  );
  let state;
  try {
    const info = await file.stat();
    if (
      !info.isFile() ||
      info.nlink !== 1 ||
      info.size > 8192 ||
      (process.getuid && (info.uid !== process.getuid() || info.mode & 0o077))
    ) {
      throw new Error('Invalid private task file.');
    }
    const contents = await file.readFile('utf8');
    try {
      state = JSON.parse(contents);
    } catch {
      throw new Error('Invalid private task file.');
    }
  } finally {
    await file.close();
  }
  if (state?.origin !== origin.origin) {
    throw new Error('The task belongs to a different POPO origin.');
  }
  if (!Number.isFinite(state.expiresAt) || state.expiresAt <= Date.now()) {
    await rm(directory, { recursive: true, force: true });
    throw new Error('The authorization expired. Start a new request.');
  }
  return { directory, state };
}

const accountResult = (task, state) => ({
  task,
  status: state.confirmed ? 'ready' : 'confirm_account',
  accountId: state.account.id,
  accountLabel: state.account.email,
  expiresAt: new Date(state.expiresAt).toISOString(),
});

async function waitForApproval(origin, task, directory, state) {
  if (state.token) {
    return accountResult(task, state);
  }
  const pending = () => ({
    task,
    status: 'pending',
    retryAfter: Math.max(1, Math.ceil((state.nextPoll - Date.now()) / 1000)),
  });
  if (state.nextPoll - Date.now() > 5000) {
    return pending();
  }
  await delay(Math.max(0, state.nextPoll - Date.now()));
  if (Date.now() >= state.expiresAt) {
    throw new Error('The authorization expired. Start a new request.');
  }
  let reply;
  try {
    reply = await exchangeRequest(origin, 'token', {
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      device_code: state.deviceCode,
    });
  } catch {
    state.interval = Math.min(state.interval * 2, 120);
    state.nextPoll = Date.now() + state.interval * 1000;
    await persist(directory, state);
    return pending();
  }
  const { response, body } = reply;
  if (response.ok) {
    if (
      !credentialPattern.test(body?.access_token) ||
      body.token_type !== 'Bearer' ||
      body.scope !== state.scope ||
      !Number.isInteger(body.expires_in) ||
      body.expires_in < 1 ||
      typeof body.account?.id !== 'string' ||
      !/^[A-Za-z0-9-]{1,64}$/.test(body.account.id) ||
      body.account.id.includes(state.deviceCode) ||
      typeof body.account.email !== 'string' ||
      body.account.email.length > 254 ||
      !/^[^\s@]+@[^\s@]+$/.test(body.account.email) ||
      body.account.email.includes(body.access_token) ||
      body.account.email.includes(state.deviceCode)
    ) {
      throw new Error('Invalid web authorization credential response.');
    }
    const authorized = {
      origin: state.origin,
      expiresAt: Math.min(state.expiresAt, Date.now() + body.expires_in * 1000),
      token: body.access_token,
      account: { id: body.account.id, email: body.account.email },
      confirmed: false,
    };
    await persist(directory, authorized);
    return accountResult(task, authorized);
  }
  if (
    body?.error === 'authorization_pending' ||
    body?.error === 'slow_down' ||
    response.status === 429 ||
    response.status >= 500
  ) {
    if (body?.error === 'slow_down') {
      state.interval += 5;
    } else if (response.status >= 500) {
      state.interval = Math.min(state.interval * 2, 120);
    }
    const retry = Number(response.headers.get('retry-after'));
    state.nextPoll =
      Date.now() + Math.max(state.interval, Number.isFinite(retry) ? retry : 0) * 1000;
    await persist(directory, state);
    return pending();
  }
  await rm(directory, { recursive: true, force: true });
  throw safeError(response, body);
}

export async function deviceAuthCommand(action, flags, origin) {
  if (action === 'start') {
    return start(origin, flags);
  }
  const task = flags.get('--task');
  const { directory } = await readTask(origin, task);
  const lockFile = path.join(directory, 'writer');
  // Poll and account confirmation update the same file. A crashed writer expires with its task.
  let lock;
  try {
    lock = await open(lockFile, 'wx', 0o600);
  } catch (error) {
    if (error.code === 'EEXIST') {
      throw new Error(
        'Another command is updating this authorization. Retry, or start a new request if it stopped.',
      );
    }
    throw error;
  }
  try {
    const { state } = await readTask(origin, task);
    if (action === 'close') {
      await rm(directory, { recursive: true, force: true });
      return { closed: true };
    }
    if (action === 'wait') {
      return await waitForApproval(origin, task, directory, state);
    }
    if (
      action !== 'confirm-account' ||
      !state.token ||
      state.account.id !== flags.get('--account')
    ) {
      throw new Error(
        'Confirm the exact authorized account shown by auth wait before you pop this Popo.',
      );
    }
    state.confirmed = true;
    await persist(directory, state);
    return accountResult(task, state);
  } finally {
    await lock.close();
    await unlink(lockFile).catch((error) => {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    });
  }
}

export async function taskCredential(origin, task) {
  const { state } = await readTask(origin, task);
  if (!state.confirmed || !credentialPattern.test(state.token)) {
    throw new Error(
      'Complete web authorization and confirm its account in the original conversation first.',
    );
  }
  return state.token;
}
