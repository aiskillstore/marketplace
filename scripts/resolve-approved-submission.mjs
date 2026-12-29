#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { posix, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

let enforceSourceAuthority = false;
export class PublicationValidationError extends Error {}
function fail(message) { throw new PublicationValidationError(message); }

// Issue #3703: this exact reviewed pending report is superseded and must not
// publish when the unrelated provider gate clears. Keep the bytes and audit
// history intact. A different blob is NOT approval; all ordinary checks remain.
export function assertPublicationReportNotHeld(reportPath, blobSha) {
  if (reportPath === 'pending/cagdasyurekli/agy-worker/skill-report.json'
    && blobSha === '9db4ee7c8a2fe82d3dd189dfb36198d10ffd583f') {
    fail('Publication hold: Issue #3703 requires safe replacement of the superseded agy-worker report before release');
  }
}

// Read committed suppression records even in sparse publication worktrees.
// No report or PR label can authorize removal of one of these records.
export function assertDistributionAllowed(repositoryRoot, report, targetDir, ref = 'HEAD', verifySource = verifyDistributionSource, enforce = enforceSourceAuthority) {
  const probe = spawnSync('git', ['rev-parse', '--git-dir'], {cwd:repositoryRoot,encoding:'utf8'});
  if (probe.status !== 0) {
    // Non-git fixture trees cannot publish; the production caller is always git-backed.
    if (existsSync(resolve(repositoryRoot,'.git'))) fail('Cannot read distribution authority');
    return;
  }
  const paths = gitBuffer(repositoryRoot,['ls-tree','-r','--name-only',ref,'--','governance/distribution/']).toString('utf8').trim().split('\n').filter(Boolean);
  const identity=sourceIdentity(report,'distribution candidate');
  let verifiedId=enforce?verifySource(report.meta.source_url,identity.path):undefined;
  for(const path of paths) {
    if(!path.endsWith('.json')) continue;
    const record=JSON.parse(gitBuffer(repositoryRoot,['show',`${ref}:${path}`]).toString('utf8'));
    if(record.schema!==1 || !['active','withdrawn','erased'].includes(record.state)) fail('Invalid distribution authority');
    if(record.state==='active') continue;
    const u=new URL(record.repository);
    const repository=u.pathname.split('/').filter(Boolean).slice(0,2).join('/').replace(/\.git$/,'').toLowerCase();
    if(verifiedId===undefined) verifiedId=verifySource(report.meta.source_url,identity.path);
    if(record.slug===report.meta.slug || record.path===targetDir || ((repository===identity.repository || record.repositoryId===verifiedId) && record.upstreamPath===identity.path)) {
      fail(`Distribution suppressed for ${report.meta.slug}; reviewed restoration is required`);
    }
  }
}

export function verifyDistributionSource(repository,upstreamPath,{secret=process.env.CACHE_INVALIDATE_SECRET,spawn=spawnSync}={}) {
  if(!secret) fail('Source distribution verification is not configured');
  // Header travels through stdin, never the process arguments or error output.
  const result=spawn('curl',['--config','-','--silent','--show-error','--fail','--max-time','20',
    '--write-out','\n%{http_code}',
    '-X','POST','https://skillstore.io/api/automation/skill-distribution/source',
    '-H','Content-Type: application/json','--data',JSON.stringify({repository,upstreamPath})],
    {encoding:'utf8',input:`header = "Authorization: Bearer ${secret}"\n`,timeout:25000});
  const output=String(result.stdout??'');
  const split=output.lastIndexOf('\n');
  const code=output.slice(split+1);
  // Never log response bodies, stderr, child errors or credential-bearing options.
  // Keep the original fail-closed preflight contract; expose only numeric evidence.
  const http=split>=0 && /^[1-5][0-9]{2}$/.test(code)?code:'unknown';
  if(result.status!==0) fail(`Source distribution verification unavailable (HTTP ${http}; curl exit ${Number.isInteger(result.status)?result.status:'unavailable'})`);
  let response;try{response=JSON.parse(output.slice(0,split));}catch{fail('Invalid distribution authority response');}
  if(response.allowed!==true || !Number.isSafeInteger(response.repositoryId)) fail('Distribution suppressed or identity unavailable');
  return response.repositoryId;
}

export function publicationReportBlobSha(bytes) {
  const raw = Buffer.from(bytes);
  return createHash('sha1').update(`blob ${raw.length}\0`).update(raw).digest('hex');
}
// Bind preflight rejection to this validator version. A deployed validation fix
// rechecks old failures without replaying a receiver that already made changes.
export const publicationValidatorRevision = createHash('sha256')
  .update(readFileSync(new URL(import.meta.url))).digest('hex');

function readOption(args, name, { required = true } = {}) {
  const index = args.indexOf(name);
  if (index === -1) {
    if (required) fail(`missing required option ${name}`);
    return null;
  }
  if (index === args.length - 1 || args[index + 1].startsWith('--')) {
    fail(`missing value for ${name}`);
  }
  return args[index + 1];
}

function normalizeFrozenPath(path) {
  const normalized = String(path ?? '').trim();
  if (!normalized) return null;
  if (
    normalized.startsWith('/')
    || normalized.includes('\\')
    || posix.normalize(normalized) !== normalized
    || normalized.split('/').some((segment) => !segment || segment === '.' || segment === '..')
  ) {
    fail(`invalid frozen path ${JSON.stringify(normalized)}`);
  }
  return normalized;
}

function ensureInsideRoot(repositoryRoot, absolutePath, label) {
  const relativePath = relative(repositoryRoot, absolutePath);
  if (relativePath === '' || relativePath.startsWith(`..${sep}`) || relativePath === '..') {
    fail(`${label} escapes repository root`);
  }
}

function readJson(path, label) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    fail(`${label} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function sourceIdentity(report, label) {
  const sourceUrl = report?.meta?.source_url;
  const sourceRef = report?.meta?.source_ref;
  if (typeof sourceUrl !== 'string' || typeof sourceRef !== 'string' || sourceRef === '') {
    fail(`${label} is missing source_url or source_ref`);
  }
  let url;
  try {
    url = new URL(sourceUrl);
  } catch {
    fail(`${label} has an invalid source_url`);
  }
  if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.search || url.hash
    || url.username || url.password || url.port) {
    fail(`${label} source_url must be a plain HTTPS GitHub URL`);
  }
  let segments;
  try {
    segments = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    fail(`${label} source_url contains invalid percent encoding`);
  }
  const [owner, repo, kind, encodedRef, ...skillPath] = segments;
  if (!owner || !repo || kind !== 'tree' || encodedRef !== sourceRef
    || skillPath.some((segment) => segment.includes('/'))
    || segments.some((segment) => segment === '.' || segment === '..' || segment.includes('\\') || /[\u0000-\u001f\u007f]/u.test(segment))) {
    fail(`${label} source_url does not match source_ref`);
  }
  const canonicalPath = `/${owner}/${repo}/tree/${encodeURIComponent(sourceRef)}${skillPath.length > 0
    ? `/${skillPath.map(encodeURIComponent).join('/')}`
    : ''}`;
  if (url.pathname !== canonicalPath && url.pathname !== `${canonicalPath}/`) {
    fail(`${label} source_url is not canonical`);
  }
  return {
    repository: `${owner}/${repo}`.toLowerCase(),
    path: skillPath.join('/'),
    ref: sourceRef,
  };
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function isSystemTempFile(name) {
  return name === '.DS_Store' || name.endsWith('~') || name.endsWith('.tmp') || name.endsWith('.temp');
}

function collectCanonicalEntries(repositoryRoot, directory, baseDirectory) {
  const absoluteDirectory = resolve(repositoryRoot, ...directory.split('/'));
  const entries = [];
  const dirents = readdirSync(absoluteDirectory, { withFileTypes: true })
    .filter((entry) => !isSystemTempFile(entry.name) && entry.name !== '.git')
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'variant' }));
  for (const dirent of dirents) {
    const relativePath = `${directory}/${dirent.name}`;
    const treePath = relative(baseDirectory, relativePath).split(sep).join('/');
    const absolutePath = resolve(repositoryRoot, ...relativePath.split('/'));
    const fileStat = lstatSync(absolutePath);
    if (fileStat.isSymbolicLink() || (!fileStat.isDirectory() && !fileStat.isFile())) {
      fail(`pending tree contains an unsupported file type: ${relativePath}`);
    }
    if (fileStat.isDirectory()) {
      entries.push(...collectCanonicalEntries(repositoryRoot, relativePath, baseDirectory));
      continue;
    }
    if (treePath === 'skill-report.json') continue;
    const bytes = readFileSync(absolutePath);
    entries.push({
      path: treePath,
      mode: (fileStat.mode & 0o111) ? '100755' : '100644',
      sha256: createHash('sha256').update(bytes).digest('hex'),
      size: bytes.byteLength,
    });
  }
  return entries;
}

export function calculateCanonicalTreeHash(repositoryRoot, skillDirectory) {
  const entries = collectCanonicalEntries(repositoryRoot, skillDirectory, skillDirectory)
    .sort((a, b) => a.path.localeCompare(b.path, 'en', { sensitivity: 'variant' }));
  return createHash('sha256').update(entries.map((entry) => JSON.stringify(entry)).join('\n')).digest('hex');
}

function gitBuffer(repositoryRoot, args) {
  const result = spawnSync('git', ['-C', repositoryRoot, ...args], {
    encoding: 'buffer',
    maxBuffer: 100 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr.toString('utf8').trim()}`);
  }
  return result.stdout;
}

function gitPathBytes(repositoryRoot, commit, path) {
  return gitBuffer(repositoryRoot, ['show', `${commit}:${path}`]);
}

function gitTreeManifest(repositoryRoot, commit, directory) {
  const listing = gitBuffer(repositoryRoot, [
    'ls-tree', '-rz', '-r', '--full-tree', commit, '--', directory,
  ]);
  let listingText;
  try {
    listingText = new TextDecoder('utf-8', { fatal: true }).decode(listing);
  } catch {
    fail(`committed pending tree contains a non-UTF-8 path: ${directory}`);
  }
  const entries = new Map();
  for (const record of listingText.split('\0').filter(Boolean)) {
    const tab = record.indexOf('\t');
    const [mode, type, object] = record.slice(0, tab).split(' ');
    const path = record.slice(tab + 1);
    if (tab < 0 || type !== 'blob' || !['100644', '100755'].includes(mode)
      || !/^[0-9a-f]{40,64}$/.test(object) || !path.startsWith(`${directory}/`)) {
      fail(`committed pending tree contains an unsupported entry: ${path || directory}`);
    }
    entries.set(path, { mode, object });
  }
  return entries;
}

function sameGitEntry(left, right) {
  return left?.mode === right?.mode && left?.object === right?.object;
}

function changedPathsBetween(baseEntries, mergeEntries) {
  return [...new Set([...baseEntries.keys(), ...mergeEntries.keys()])]
    .filter((path) => !sameGitEntry(baseEntries.get(path), mergeEntries.get(path)))
    .sort();
}

function gitChangedPaths(repositoryRoot, baseCommit, mergeCommit) {
  const output = gitBuffer(repositoryRoot, [
    'diff', '--name-only', '-z', '--no-renames', baseCommit, mergeCommit,
  ]);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(output);
  } catch {
    fail('merged PR contains a non-UTF-8 pending path');
  }
  return text.split('\0').filter(Boolean).map(normalizeFrozenPath).sort();
}

function assertSameCommittedTree(pendingDir, expectedEntries, actualEntries, label) {
  if (expectedEntries.size !== actualEntries.size
    || [...expectedEntries.keys()].some((path) => !actualEntries.has(path))) {
    fail(`${pendingDir} ${label} pending subtree path set drifted after the reviewed merge`);
  }
  for (const [path, expected] of expectedEntries) {
    if (!sameGitEntry(expected, actualEntries.get(path))) {
      fail(`${pendingDir} ${label} pending subtree blob or mode drifted after the reviewed merge: ${path}`);
    }
  }
}

function explicitCrlf(repositoryRoot, commit, path) {
  const attributes = gitBuffer(repositoryRoot, [
    'check-attr', `--source=${commit}`, '-z', 'text', 'eol', 'filter', 'ident', 'working-tree-encoding', '--', path,
  ]).toString('utf8').split('\0');
  // With -z, Git emits one (path, attribute, value) triple per attribute.
  const [text, eol, ...transforms] = attributes.filter((_, index) => index % 3 === 2);
  return text === 'set' && eol === 'crlf' && transforms.length === 3
    && transforms.every(value => value === 'unspecified');
}

function matchesCheckoutBytes(repositoryRoot, path, object, actual) {
  const blob = gitBuffer(repositoryRoot, ['cat-file', 'blob', object]);
  if (actual.equals(blob)) return true;

  // Only admit the exact LF -> CRLF checkout of an explicitly marked text
  // payload. Keep report identity byte-exact; never invoke clean/smudge filters
  // or let unstaged/staged attributes redefine the reviewed conversion.
  if (path.endsWith('/skill-report.json') || actual.length <= blob.length
    || blob.includes(0) || blob.includes(13)) return false;
  if (!explicitCrlf(repositoryRoot, 'HEAD', path)) return false;

  // Compare bytes, not decoded strings: every LF must gain exactly one CR.
  let offset = 0;
  for (const byte of blob) {
    if (byte === 10 && actual[offset++] !== 13) return false;
    if (actual[offset++] !== byte) return false;
  }
  return offset === actual.length;
}

function assertExactCurrentTree(repositoryRoot, pendingDir, mergeEntries) {
  const currentMainEntries = gitTreeManifest(repositoryRoot, 'HEAD', pendingDir);
  assertSameCommittedTree(pendingDir, mergeEntries, currentMainEntries, 'current main');

  const currentFiles = listRegularFiles(repositoryRoot, pendingDir);
  if (currentFiles.length !== currentMainEntries.size
    || currentFiles.some((path) => !currentMainEntries.has(path))) {
    fail(`${pendingDir} current pending subtree path set drifted after the reviewed merge`);
  }
  for (const path of currentFiles) {
    const absolutePath = resolve(repositoryRoot, ...path.split('/'));
    const stat = lstatSync(absolutePath);
    const mode = (stat.mode & 0o111) === 0 ? '100644' : '100755';
    const expected = currentMainEntries.get(path);
    if (mode !== expected.mode || !matchesCheckoutBytes(repositoryRoot, path, expected.object, readFileSync(absolutePath))) {
      fail(`${pendingDir} current pending subtree blob or mode drifted after the reviewed merge: ${path}`);
    }
  }
}

function verifyPendingReaudit({ repositoryRoot, pendingDir, baseCommit, mergeCommit, report, publicationMode }) {
  const skillPath = `${pendingDir}/SKILL.md`;
  const reportPath = `${pendingDir}/skill-report.json`;
  const mergedReport = gitPathBytes(repositoryRoot, mergeCommit, reportPath);
  const currentReport = readFileSync(resolve(repositoryRoot, ...reportPath.split('/')));
  if (!mergedReport.equals(currentReport)) {
    fail(`${pendingDir} current pending report does not match the exact merged commit`);
  }

  const priorReport = JSON.parse(gitPathBytes(repositoryRoot, baseCommit, reportPath).toString('utf8'));
  const priorIdentity = sourceIdentity(priorReport, `${pendingDir}/prior skill-report.json`);
  const currentIdentity = sourceIdentity(report, `${pendingDir}/skill-report.json`);
  if (currentIdentity.repository !== priorIdentity.repository || currentIdentity.path !== priorIdentity.path
    || report.meta.source_type !== priorReport?.meta?.source_type
    || report.meta.slug !== priorReport?.meta?.slug) {
    fail(`${pendingDir} source provenance does not match the trusted prior pending report`);
  }
  if (!/^[0-9a-f]{40}$/.test(currentIdentity.ref)
    || (publicationMode !== 'report-only' && currentIdentity.ref === priorIdentity.ref)) {
    fail(`${pendingDir} re-audit must reference a new immutable source commit`);
  }
  if (publicationMode === 'report-only') {
    const priorSkill = gitPathBytes(repositoryRoot, baseCommit, skillPath);
    const mergedSkill = gitPathBytes(repositoryRoot, mergeCommit, skillPath);
    if (!priorSkill.equals(mergedSkill)
      || report.meta.content_hash !== priorReport?.meta?.content_hash
      || report.meta.tree_hash !== priorReport?.meta?.tree_hash) {
      fail(`${pendingDir} report-only re-audit changed prior pending content`);
    }
  }
}

export function calculateCanonicalTreeHashAtCommit(repositoryRoot, commit, skillDirectory) {
  const normalizedDirectory = normalizeFrozenPath(skillDirectory);
  if (!normalizedDirectory?.startsWith('skills/')) fail('committed skill directory must be under skills/');
  const resolvedCommit = gitBuffer(repositoryRoot, ['rev-parse', '--verify', `${commit}^{commit}`])
    .toString('utf8').trim();
  if (!/^[0-9a-f]{40}$/.test(resolvedCommit)) fail(`invalid resolved commit: ${resolvedCommit}`);
  const listing = gitBuffer(repositoryRoot, [
    'ls-tree', '-rz', '--full-tree', resolvedCommit, '--', normalizedDirectory,
  ]);
  let listingText;
  try {
    listingText = new TextDecoder('utf-8', { fatal: true }).decode(listing);
  } catch {
    fail(`committed skill tree contains a non-UTF-8 path: ${normalizedDirectory}`);
  }
  const entries = [];
  for (const record of listingText.split('\0').filter(Boolean)) {
    const tab = record.indexOf('\t');
    const header = record.slice(0, tab).split(' ');
    const path = record.slice(tab + 1);
    if (tab < 0 || header.length !== 3 || !path.startsWith(`${normalizedDirectory}/`)) {
      fail(`invalid committed tree entry for ${normalizedDirectory}`);
    }
    const [mode, type, object] = header;
    const treePath = path.slice(normalizedDirectory.length + 1);
    if (treePath === 'skill-report.json' || treePath.split('/').some(isSystemTempFile)
      || treePath.split('/').includes('.git')) continue;
    if (type !== 'blob' || !['100644', '100755'].includes(mode) || !/^[0-9a-f]{40,64}$/.test(object)) {
      fail(`committed skill tree contains an unsupported entry: ${path}`);
    }
    let bytes = gitBuffer(repositoryRoot, ['cat-file', 'blob', object]);
    // Classification hashes checkout bytes. Reconstruct only the explicit
    // text conversion at this exact commit (also used for HEAD^ after rebase).
    // Never read the worktree or run a configured checkout filter.
    if (bytes.includes(10) && explicitCrlf(repositoryRoot, resolvedCommit, path)) {
      if (bytes.includes(0) || bytes.includes(13)) fail(`non-canonical CRLF source blob: ${path}`);
      // latin1 is a one-to-one byte mapping, including non-UTF-8 payloads.
      bytes = Buffer.from(bytes.toString('latin1').replaceAll('\n', '\r\n'), 'latin1');
    }
    entries.push({
      path: treePath,
      mode,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      size: bytes.byteLength,
    });
  }
  entries.sort((a, b) => a.path.localeCompare(b.path, 'en', { sensitivity: 'variant' }));
  return createHash('sha256').update(entries.map((entry) => JSON.stringify(entry)).join('\n')).digest('hex');
}

function validateSegment(segment, label) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(segment) || segment === 'pending') {
    fail(`${label} contains invalid or reserved segment ${JSON.stringify(segment)}`);
  }
}

function listRegularFiles(repositoryRoot, directory) {
  const absoluteDirectory = resolve(repositoryRoot, ...directory.split('/'));
  const files = [];
  for (const entry of readdirSync(absoluteDirectory, { withFileTypes: true })) {
    const relativePath = `${directory}/${entry.name}`;
    const absolutePath = resolve(repositoryRoot, ...relativePath.split('/'));
    ensureInsideRoot(repositoryRoot, absolutePath, relativePath);
    const fileStat = lstatSync(absolutePath);
    if (fileStat.isSymbolicLink() || (!fileStat.isDirectory() && !fileStat.isFile())) {
      fail(`pending tree contains an unsupported file type: ${relativePath}`);
    }
    if (fileStat.isDirectory()) files.push(...listRegularFiles(repositoryRoot, relativePath));
    else files.push(relativePath);
  }
  return files.sort();
}

function rootFromPublicationIdentityFile(path) {
  const segments = path.split('/');
  const basename = segments.at(-1);
  if ((basename !== 'SKILL.md' && basename !== 'skill-report.json') || segments[0] !== 'pending') return null;
  if (segments.length !== 3 && segments.length !== 4) {
    fail(`pending publication identity must be pending/<skill>/{SKILL.md,skill-report.json} or pending/<owner>/<skill>/{SKILL.md,skill-report.json}: ${path}`);
  }
  for (const [index, segment] of segments.slice(1, -1).entries()) {
    validateSegment(segment, `pending path segment ${index + 1}`);
  }
  return segments.slice(0, -1).join('/');
}

export function resolveApprovedSubmission({
  repositoryRoot,
  changedFiles,
  enforceDistribution = enforceSourceAuthority,
  reportOnlyBaseCommit = null,
  reportOnlyMergeCommit = null,
}) {
  const root = realpathSync(repositoryRoot);
  const normalizedInput = changedFiles.map(normalizeFrozenPath).filter(Boolean);
  const normalizedFiles = [...new Set(normalizedInput)].sort();
  if (normalizedFiles.length !== normalizedInput.length) fail('submission contains duplicate changed-file evidence');
  const nonPendingFiles = normalizedFiles.filter((path) => path !== 'pending' && !path.startsWith('pending/'));
  if (nonPendingFiles.length > 0) {
    fail(`submission contains file(s) outside pending: ${nonPendingFiles.slice(0, 5).join(', ')}`);
  }
  const pendingFiles = normalizedFiles;
  if (pendingFiles.length === 0) fail('submission contains no pending files');

  const hasBaseCommit = reportOnlyBaseCommit !== null;
  const hasMergeCommit = reportOnlyMergeCommit !== null;
  if (hasBaseCommit !== hasMergeCommit) fail('publication history requires both exact base and merge commit identities');
  const exactHistory = hasBaseCommit && hasMergeCommit;
  if (exactHistory) {
    if (!/^[0-9a-f]{40}$/.test(reportOnlyBaseCommit) || !/^[0-9a-f]{40}$/.test(reportOnlyMergeCommit)) {
      fail('publication history requires exact lowercase 40-hex commit identities');
    }
    // Read immutable headers instead of revision walking: checkout/fetch may be
    // shallow. Normal merges bind their first parent; squash/rebase may be linear.
    let cursor = reportOnlyMergeCommit;
    let reachedBase = false;
    // ponytail: GitHub PR history capped at 250 commits; larger histories require review.
    for (let count = 0; count < 250; count++) {
      if (cursor !== reportOnlyMergeCommit
        && spawnSync('git', ['-C', root, 'cat-file', '-e', `${cursor}^{commit}`], { stdio: 'ignore' }).status !== 0) {
        gitBuffer(root, ['fetch', '--no-tags', '--depth=1', 'origin', cursor]);
      }
      const headers = gitBuffer(root, ['cat-file', '-p', cursor]).toString('utf8').split(/\r?\n\r?\n/, 1)[0];
      const parents = headers.split(/\r?\n/).filter(line => line.startsWith('parent ')).map(line => line.slice(7));
      if (![1, 2].includes(parents.length) || parents.some(parent => !/^[0-9a-f]{40}$/.test(parent))) break;
      if (parents[0] === reportOnlyBaseCommit) { reachedBase = true; break; }
      // A linear rebase may span multiple commits; do not accept an unrelated
      // merge-base or cross a merge that did not use this exact reviewed base.
      if (parents.length !== 1) break;
      cursor = parents[0];
    }
    if (!reachedBase) fail('publication base is not the exact first parent of the merge commit or its linear rebase');
    const actualChangedPaths = gitChangedPaths(root, reportOnlyBaseCommit, reportOnlyMergeCommit);
    if (JSON.stringify(actualChangedPaths) !== JSON.stringify(pendingFiles)) {
      fail('merged PR changed-file evidence does not match the exact first-parent pending diff');
    }
  }

  const pendingRoots = [...new Set(pendingFiles.map(rootFromPublicationIdentityFile).filter(Boolean))].sort();
  if (pendingRoots.length === 0) fail('submission contains no canonical pending publication identity file');
  for (const path of pendingFiles) {
    if (!pendingRoots.some((pendingRoot) => path.startsWith(`${pendingRoot}/`))) {
      fail(`pending file is outside the frozen skill set: ${path}`);
    }
  }

  const frozenFileSet = new Set(pendingFiles);
  const publicationModeByRoot = new Map();
  const reauditRoots = new Set();
  if (exactHistory) {
    for (const pendingRoot of pendingRoots) {
      const changedInRoot = pendingFiles.filter((path) => path.startsWith(`${pendingRoot}/`));
      const changedInRootSet = new Set(changedInRoot);
      const baseEntries = gitTreeManifest(root, reportOnlyBaseCommit, pendingRoot);
      const mergeEntries = gitTreeManifest(root, reportOnlyMergeCommit, pendingRoot);
      const rootDiff = changedPathsBetween(baseEntries, mergeEntries);
      if (JSON.stringify(rootDiff) !== JSON.stringify(changedInRoot)) {
        fail(`${pendingRoot} changed-file evidence does not match its exact Git tree delta`);
      }
      const skillPath = `${pendingRoot}/SKILL.md`;
      const reportPath = `${pendingRoot}/skill-report.json`;
      if (!mergeEntries.has(skillPath) || !mergeEntries.has(reportPath)) {
        fail(`${pendingRoot} exact merged tree is missing a publication identity file`);
      }
      if (baseEntries.size === 0) {
        publicationModeByRoot.set(pendingRoot, 'full');
      } else {
        if (!baseEntries.has(skillPath) || !baseEntries.has(reportPath)) {
          fail(`${pendingRoot} prior pending tree has an incomplete publication identity`);
        }
        reauditRoots.add(pendingRoot);
        const reportOnly = changedInRoot.length === 1 && changedInRoot[0] === reportPath;
        const omittedCurrentFiles = [...mergeEntries.keys()]
          .filter((path) => !changedInRootSet.has(path));
        if (reportOnly) {
          publicationModeByRoot.set(pendingRoot, 'report-only');
        } else if (omittedCurrentFiles.length === 0) {
          publicationModeByRoot.set(pendingRoot, 'full');
        } else {
          if (!changedInRootSet.has(skillPath) || !changedInRootSet.has(reportPath)) {
            fail(`${pendingRoot} partial re-audit must change both SKILL.md and skill-report.json`);
          }
          publicationModeByRoot.set(pendingRoot, 'partial-reaudit');
        }
      }
      assertExactCurrentTree(root, pendingRoot, mergeEntries);
    }
  } else {
    for (const path of pendingFiles) {
      const absolutePath = resolve(root, ...path.split('/'));
      ensureInsideRoot(root, absolutePath, path);
      if (!existsSync(absolutePath)) fail(`frozen pending file is missing after merge: ${path}`);
      const fileStat = lstatSync(absolutePath);
      if (!fileStat.isFile() || fileStat.isSymbolicLink()) {
        fail(`frozen pending path is not a regular file: ${path}`);
      }
    }
    for (const pendingRoot of pendingRoots) {
      const changedInRoot = pendingFiles.filter((path) => path.startsWith(`${pendingRoot}/`));
      const skillPath = `${pendingRoot}/SKILL.md`;
      const reportPath = `${pendingRoot}/skill-report.json`;
      if (!frozenFileSet.has(skillPath)) {
        if (changedInRoot.length !== 1 || changedInRoot[0] !== reportPath) {
          fail(`${pendingRoot} report-only publication may change only skill-report.json`);
        }
        fail(`${pendingRoot} report-only publication requires exact prior and merged commit identities`);
      }
      publicationModeByRoot.set(pendingRoot, 'full');
      const unfrozen = listRegularFiles(root, pendingRoot).filter((path) => !frozenFileSet.has(path));
      if (unfrozen.length > 0) {
        fail(`${pendingRoot} contains file(s) outside the frozen PR/artifact set: ${unfrozen.slice(0, 5).join(', ')}`);
      }
    }
  }

  const skills = pendingRoots.map((pendingDir) => {
    const segments = pendingDir.split('/');
    const sourceType = segments.length === 2 ? 'official' : 'community';
    const skillPath = resolve(root, pendingDir, 'SKILL.md');
    const reportPath = resolve(root, pendingDir, 'skill-report.json');
    ensureInsideRoot(root, skillPath, `${pendingDir}/SKILL.md`);
    ensureInsideRoot(root, reportPath, `${pendingDir}/skill-report.json`);
    if (!existsSync(skillPath) || !lstatSync(skillPath).isFile()) fail(`${pendingDir}/SKILL.md is missing`);
    if (!existsSync(reportPath) || !lstatSync(reportPath).isFile()) fail(`${pendingDir}/skill-report.json is missing`);
    if (lstatSync(skillPath).isSymbolicLink() || lstatSync(reportPath).isSymbolicLink()) {
      fail(`${pendingDir} contains a symlinked publication identity file`);
    }

    assertPublicationReportNotHeld(`${pendingDir}/skill-report.json`, publicationReportBlobSha(readFileSync(reportPath)));
    const report = readJson(reportPath, `${pendingDir}/skill-report.json`);
    const publicationMode = publicationModeByRoot.get(pendingDir);
    if (reauditRoots.has(pendingDir)) {
      verifyPendingReaudit({
        repositoryRoot: root,
        pendingDir,
        baseCommit: reportOnlyBaseCommit,
        mergeCommit: reportOnlyMergeCommit,
        report,
        publicationMode,
      });
    }
    if (report?.meta?.source_type !== sourceType) {
      fail(`${pendingDir} source_type does not match its pending path shape`);
    }
    if (typeof report?.meta?.slug !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(report.meta.slug)) {
      fail(`${pendingDir} has an invalid report slug`);
    }
    const expectedSlug = sourceType === 'official'
      ? segments[1]
      : `${segments[1]}-${segments[2]}`;
    if (report.meta.slug !== expectedSlug) {
      fail(`${pendingDir} report slug does not match its publication path`);
    }
    const expectedContentHash = report?.meta?.content_hash;
    const actualContentHash = sha256(skillPath);
    if (!/^[0-9a-f]{64}$/.test(expectedContentHash ?? '') || expectedContentHash !== actualContentHash) {
      fail(`${pendingDir} report content_hash does not match SKILL.md raw bytes`);
    }
    const expectedTreeHash = report?.meta?.tree_hash;
    const actualTreeHash = calculateCanonicalTreeHash(root, pendingDir);
    if (!/^[0-9a-f]{64}$/.test(expectedTreeHash ?? '') || expectedTreeHash !== actualTreeHash) {
      fail(`${pendingDir} report tree_hash does not match the canonical skill tree`);
    }

    const targetDir = `skills/${segments.slice(1).join('/')}`;
    assertDistributionAllowed(root,report,targetDir,'HEAD',verifyDistributionSource,enforceDistribution);
    const targetPath = resolve(root, targetDir);
    let update = existsSync(targetPath);
    let duplicate = false;
    let previousSourceRef = null;
    if (update) {
      const targetStat = lstatSync(targetPath);
      if (targetStat.isSymbolicLink() || !targetStat.isDirectory()) {
        fail(`${targetDir} must be a non-symlink directory`);
      }
      const publishedReportPath = resolve(targetPath, 'skill-report.json');
      if (!existsSync(publishedReportPath) || lstatSync(publishedReportPath).isSymbolicLink()
        || !lstatSync(publishedReportPath).isFile()) {
        fail(`${targetDir}/skill-report.json is missing or unsafe`);
      }
      const publishedReport = readJson(publishedReportPath, `${targetDir}/skill-report.json`);
      const publishedTreeHash = calculateCanonicalTreeHash(root, targetDir);
      const nextIdentity = sourceIdentity(report, `${pendingDir}/skill-report.json`);
      const previousIdentity = sourceIdentity(publishedReport, `${targetDir}/skill-report.json`);
      duplicate = publishedTreeHash === actualTreeHash
        && report.meta.source_type === publishedReport?.meta?.source_type
        && report.meta.slug === publishedReport?.meta?.slug
        && nextIdentity.repository === previousIdentity.repository
        && nextIdentity.path === previousIdentity.path
        && /^[0-9a-f]{40}$/.test(nextIdentity.ref)
        && nextIdentity.ref === previousIdentity.ref;
      if (duplicate) {
        update = false;
      } else {
        const expectedPreviousTreeHash = report?.meta?.previous_tree_hash;
        const expectedPreviousSourceRef = report?.meta?.previous_source_ref;
        if (!/^[0-9a-f]{64}$/.test(expectedPreviousTreeHash ?? '')
          || typeof expectedPreviousSourceRef !== 'string' || expectedPreviousSourceRef === ''
          || publishedTreeHash !== expectedPreviousTreeHash
          || previousIdentity.ref !== expectedPreviousSourceRef) {
          fail(`${pendingDir} reviewed update snapshot does not match the published target`);
        }
        if (report.meta.source_type !== publishedReport?.meta?.source_type
          || report.meta.slug !== publishedReport?.meta?.slug
          || nextIdentity.repository !== previousIdentity.repository) {
          fail(`${pendingDir} source identity does not match the published target`);
        }
        if (!/^[0-9a-f]{40}$/.test(nextIdentity.ref)
          || (nextIdentity.ref === previousIdentity.ref && nextIdentity.path === previousIdentity.path)) {
          fail(`${pendingDir} update must use an immutable source commit or a new source path`);
        }
        previousSourceRef = expectedPreviousSourceRef;
      }
    }
    return {
      contentHash: actualContentHash,
      duplicate,
      treeHash: actualTreeHash,
      pendingDir,
      publicationMode: publicationModeByRoot.get(pendingDir),
      reportSlug: report.meta.slug,
      sourceType,
      targetDir,
      update,
      previousSourceRef,
    };
  });

  const targets = new Set();
  const slugs = new Set();
  for (const skill of skills) {
    if (targets.has(skill.targetDir)) fail(`duplicate publication target ${skill.targetDir}`);
    if (slugs.has(skill.reportSlug)) fail(`duplicate report slug ${skill.reportSlug}`);
    targets.add(skill.targetDir);
    slugs.add(skill.reportSlug);
  }

  return { schemaVersion: 1, skills };
}

function main() {
  const args = process.argv.slice(2);
  enforceSourceAuthority = args.includes('--enforce-distribution');
  if (args.includes('--check-distribution-plan')) {
    const root=readOption(args,'--repo-root');
    const plan=JSON.parse(readFileSync(readOption(args,'--plan'),'utf8'));
    for(const skill of plan.skills) {
      const report=JSON.parse(readFileSync(resolve(root,skill.targetDir,'skill-report.json'),'utf8'));
      assertDistributionAllowed(root,report,skill.targetDir,'HEAD^');
    }
    return;
  }
  if (args.includes('--tree-hash-at-commit')) {
    process.stdout.write(`${calculateCanonicalTreeHashAtCommit(
      readOption(args, '--repo-root'),
      readOption(args, '--commit'),
      readOption(args, '--skill-dir'),
    )}\n`);
    return;
  }
  const repositoryRoot = readOption(args, '--repo-root');
  const filesPath = readOption(args, '--files');
  const outputPath = readOption(args, '--output');
  const reportOnlyBaseCommit = readOption(args, '--report-only-base-commit', { required: false });
  const reportOnlyMergeCommit = readOption(args, '--report-only-merge-commit', { required: false });
  const changedFiles = readFileSync(filesPath, 'utf8').split(/\r?\n/).filter(Boolean);
  const plan = resolveApprovedSubmission({
    repositoryRoot,
    changedFiles,
    reportOnlyBaseCommit,
    reportOnlyMergeCommit,
  });
  writeFileSync(outputPath, `${JSON.stringify(plan, null, 2)}\n`, { mode: 0o600 });
  process.stdout.write(`Resolved ${plan.skills.length} frozen pending skill(s)\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    main();
  } catch (error) {
    console.error(`::error::Pending publication plan failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
