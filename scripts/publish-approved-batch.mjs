import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { publicationIdentity, chooseAttempt, batchIdentity, preflightContext, retryableSourcePreflight, maxBatchSkills, publicationFiles, pushCoversSkills } from './continue-merged-publications.mjs';
import { resolveApprovedSubmission, PublicationValidationError } from './resolve-approved-submission.mjs';
import { recoveredPushSync } from './recovered-push-sync.mjs';
import { batchEvidenceReader, reconcilePrepushReservations, readPublicationJobLog, stoppedBeforePush } from './publication-prepush-recovery.mjs';
import { assertPublicationInScope } from './publication-scope.mjs';
import { reservationRef, splitApproval, partNumbers, partIdentity, reviewedPartition, verifyPartTrees, verifyPartPush, verifyCompletedPart } from './reviewed-publication-parts.mjs';
import { artifactSlugs } from './reconcile-submission-sync.mjs';

export { batchIdentity } from './continue-merged-publications.mjs';

const repository = 'aiskillstore/marketplace';
// Re-read on receipt: the planner's decision is not authority to replay
// a parent, a future part, or any attempt with possible publication writes.
export function assertPartAvailable(statuses, refs, digest, requestedDigest, now) {
  const history = statuses.filter(s => s.context === preflightContext(digest));
  if (refs.length || statuses.some(s => s.context === `agentcrew/publication/${digest}`
    || s.context.startsWith(`agentcrew/publication-attempt/${digest}/`))
    || (history.length && (digest !== requestedDigest || !retryableSourcePreflight(history, now)))) {
    throw new Error(`Existing receipt for ${digest}; reconcile before replay`);
  }
}

export function validateBatchPlans(rows) {
  const roots = new Set();
  for (const { plan } of rows) for (const skill of plan.skills) {
    if ([...roots].some(root => root === skill.targetDir || root.startsWith(`${skill.targetDir}/`) || skill.targetDir.startsWith(`${root}/`))) throw new Error(`Overlapping batch target: ${skill.targetDir}`);
    roots.add(skill.targetDir);
  }
  if (roots.size < 1 || roots.size > maxBatchSkills) throw new Error(`Batch must contain 1..${maxBatchSkills} distinct skills`);
  return roots;
}
function git(args, input) {
  return execFileSync('git', args, { encoding: 'utf8', input, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trim();
}
// Accept only independent pending additions. The first-parent walk also
// catches a protected change reverted before the last read. No script,
// workflow, approval, published tree or distribution-policy change is safe.
function requireIndependentAdvance(base, tip, roots) {
  const stop = () => { throw new Error('Main advanced; re-preflight required'); };
  if (!/^[a-f0-9]{40}$/.test(tip)) stop();
  git(['fetch', '--no-tags', '--filter=blob:none', '--depth=65', 'origin', 'refs/heads/main']);
  if (git(['rev-parse', 'FETCH_HEAD']) !== tip) stop();
  const chain = git(['rev-list', '--first-parent', '--max-count=65', tip]).split('\n');
  const steps = chain.indexOf(base);
  if (steps < 1) stop();
  for (let i = 0; i < steps; i++) {
    if (/^AgentCrew-Publication:/m.test(git(['log', '-1', '--format=%B', chain[i]]))) stop();
    const changes = git(['diff', '--raw', '--no-abbrev', '--no-renames', '-z', chain[i + 1], chain[i]]).split('\0');
    for (let j = 0; j < changes.length - 1; j += 2) {
      const path = changes[j + 1];
      if (!/^:000000 100(?:644|755) [a-f0-9]{40} [a-f0-9]{40} A$/.test(changes[j])
        || !/^pending\/[^/]+\/.+/.test(path) || path.split('/').includes('.gitattributes')
        || roots.some(root => path === root || path.startsWith(root + '/') || root.startsWith(path + '/')
          || (/\/(SKILL\.md|skill-report\.json)$/.test(path) && root.startsWith(dirname(path) + '/')))) stop();
    }
  }
}

const remoteMain = () => git(['ls-remote', 'origin', 'refs/heads/main']).split(/\s/)[0];

function preparePush(base, rows, part, tip) {
  if (tip === base) return git(['rev-parse', 'HEAD']);
  if (part) throw new Error('Main advanced; re-preflight required');
  requireIndependentAdvance(base, tip, rows.flatMap(row => row.roots));
  const commits = git(['rev-list', '--reverse', base + '..HEAD']).split('\n');
  if (commits.length !== rows.length) throw new Error('Unexpected publication history');
  // Replay only our local commits. Require identical path, mode and blob
  // deltas and owner messages, not just a conflict-free cherry-pick.
  const delta = sha => git(['diff', '--raw', '--no-abbrev', '--no-renames', '-z', sha + '^', sha]);
  const message = sha => git(['log', '-1', '--format=%B', sha]);
  git(['checkout', '--detach', tip]);
  let parent = tip;
  for (const commit of commits) {
    git(['cherry-pick', commit]);
    const current = git(['rev-parse', 'HEAD']);
    if (git(['rev-parse', current + '^']) !== parent || delta(commit) !== delta(current)
      || message(commit) !== message(current)) throw new Error('Publication replay changed; re-preflight required');
    parent = current;
  }
  return parent;
}

function api(path, data) {
  const args = ['api', `repos/${repository}/${path}`];
  if (data) args.push('--method', 'POST', '--input', '-');
  const read = () => execFileSync('gh', args, { encoding: 'utf8', input: data ? JSON.stringify(data) : undefined, maxBuffer: 32 * 1024 * 1024 });
  let result;
  try { result = read(); } catch (error) {
    // One retry of the exact inventory GET only. Never retry a POST.
    if (data || !/^pulls\/\d+\/files\?/.test(path) || !/TLS handshake timeout/.test(String(error.stderr))) throw error;
    result = read();
  }
  return result.trim() ? JSON.parse(result) : null;
}
function all(path) {
  return JSON.parse(execFileSync('gh', ['api', '--paginate', '--slurp', `repos/${repository}/${path}`], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })).flat();
}
function assertDirectoryAncestors(path) {
  const pieces = path.split('/');
  for (let i = 1; i <= pieces.length; i++) {
    const partial = pieces.slice(0, i).join('/');
    if (existsSync(partial)) {
      const stat = lstatSync(partial);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new PublicationValidationError(`Unsafe publication ancestor: ${partial}`);
    }
    const entry = git(['ls-tree', 'HEAD', '--', partial]);
    if (entry && !/^040000 tree /.test(entry)) throw new PublicationValidationError(`Unsafe Git publication ancestor: ${partial}`);
  }
}
async function callback(row) {
  if (!row.submissionId) return;
  const duplicateOnly = row.plan.skills.every(skill => skill.duplicate);
  const payload = { submission_id: row.submissionId, event: duplicateOnly ? 'rejected' : 'merged', pr_number: row.pr.number,
    pr_url: row.pr.html_url,
    ...(duplicateOnly ? { rejected_by: row.pr.merged_by.login,
      reason: 'All reviewed skills already exist at the same immutable source and canonical tree.' }
      : { merged_by: row.pr.merged_by.login }),
    workflow_run_id: Number(process.env.GITHUB_RUN_ID), workflow_run_url: row.owner };
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(`${process.env.SKILLSTORE_API_URL}/api/submit/callback`, {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.SKILLSTORE_CALLBACK_TOKEN}`,
        'Content-Type': 'application/json', 'X-Skillstore-Callback': 'true', 'User-Agent': 'GitHub-Actions/SkillstoreBot',
        'Idempotency-Key': `publication-resolved-${row.correlation}` }, body: JSON.stringify(payload), signal: AbortSignal.timeout(30000),
    });
    if (response.ok) return;
    if (attempt === 2) throw new Error(`Merged callback failed for #${row.pr.number}: HTTP ${response.status}`);
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
}
const deniedReservation = 'Reservation refused: GitHub POST git/refs HTTP 403; no publication push. Inspect App access and workflow revision.';

function createReservation(row, anchor, setStatus) {
  const ref = reservationRef(row.digest, row.pr.merge_commit_sha, anchor, row.attempt);
  try {
    api('git/refs', { ref, sha: anchor });
  } catch (error) {
    // Do not age out or replay an ambiguous write. Only a definite refusal
    // is a preflight rejection. Keep it local to this merge and part digest.
    if (/^gh: Resource not accessible by integration \(HTTP 403\)\s*$/.test(String(error.stderr).trim())) {
      setStatus(row, preflightContext(row.digest), 'failure', deniedReservation);
    } else {
      setStatus(row, row.attemptContext, 'error', 'Reservation outcome unknown; reconcile exact ref before replay');
    }
    throw error;
  }
  const saved = api(`git/ref/${ref.slice(5)}`);
  if (saved.ref !== ref || saved.object?.type !== 'commit' || saved.object.sha !== anchor) throw new Error('Outbox readback mismatch');
  return ref;
}

export async function main() {
  const numbers = String(process.env.PR_NUMBERS || '').split(',').map(x => x.trim());
  const part = process.env.REVIEWED_PART || '';
  let approval;
  if (part && (numbers.length !== 1 || process.env.GITHUB_RUN_ATTEMPT !== '1')) throw new Error('Reviewed parts require the exact PR and a fresh run');
  if (!numbers.length || numbers.length > 25 || new Set(numbers).size !== numbers.length || numbers.some(n => !/^[1-9]\d*$/.test(n))) throw new Error('Expected 1..25 unique PR numbers');
  if (process.env.GITHUB_REF !== 'refs/heads/main' || process.env.GITHUB_REPOSITORY !== repository) throw new Error('Batch publication requires trusted main');
  if (!process.env.SKILLSTORE_API_URL || !process.env.SKILLSTORE_CALLBACK_TOKEN) throw new Error('Missing callback configuration');
  const rows = numbers.map(number => {
    const pr = api(`pulls/${number}`);
    assertPublicationInScope(pr);
    const identity = publicationIdentity(pr);
    const inventory = publicationFiles(pr, endpoint => api(endpoint.slice(`repos/${repository}/`.length)));
    if (part) approval = splitApproval(pr, inventory);
    const files = inventory.map(f => f.filename);
    const roots = [...new Set(files.filter(f => /\/(SKILL\.md|skill-report\.json)$/.test(f)).map(f => f.slice(0, f.lastIndexOf('/'))))];
    if (!roots.length || roots.some(r => !/^pending\/[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)?$/.test(r) || r.split('/').some(s => s === '.' || s === '..'))) throw new Error('Invalid batch pending roots');
    return { pr, ...identity, files, roots, submissionId: pr.body?.match(/Submission ID.*`([0-9a-f-]{36})`/)?.[1],
      owner: `https://github.com/${repository}/actions/runs/${process.env.GITHUB_RUN_ID}` };
  });
  if ((part ? partIdentity(approval, part).digest : batchIdentity(rows.map(r => r.correlation))) !== process.env.BATCH_ID) throw new Error('Batch identity does not bind exact merged PRs and part');
  const syncs = api('actions/workflows/sync-to-supabase.yml/runs?per_page=100').workflow_runs;
  if (syncs.some(r => r.status !== 'completed')) throw new Error('Previous provider sync remains active');
  const last = syncs.filter(r => r.event === 'push').sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (!last || (last.conclusion !== 'success'
    && !recoveredPushSync(last, syncs, path => api(path.slice(`repos/${repository}/`.length))))) {
    throw new Error('Previous push sync is not fully successful');
  }
  git(['config', 'credential.helper', '!gh auth git-credential']);
  git(['fetch', ...(part ? [] : ['--depth=1']), 'origin', 'main', ...new Set(rows.flatMap(r => [r.pr.base.sha, r.pr.merge_commit_sha]))]);
  const base = git(['rev-parse', 'origin/main']);
  // Recheck the actual base after dispatch, before reserving or mutating anything.
  if (!pushCoversSkills(last, git(['rev-parse', `${base}:skills`]), api)) {
    throw new Error('Previous push sync does not cover the current skills tree');
  }
  // Imported runtime must still match the base used for validation.
  const checkout = git(['rev-parse', 'HEAD']);
  if (checkout !== base) requireIndependentAdvance(checkout, base, rows.flatMap(row => row.roots));
  git(['checkout', '--detach', base]);
  if (part) {
    const row = rows[0];
    if (row.pr.head.sha !== approval.head || row.pr.merge_commit_sha !== approval.merge || row.pr.base.sha !== approval.base || row.submissionId !== approval.submission) throw new Error('Reviewed approval identity changed');
    git(['merge-base', '--is-ancestor', approval.merge, base]);
    const plan = reviewedPartition(approval, part, row.files);
    verifyPartTrees(approval, plan, base);
    const statuses = all(`commits/${approval.merge}/statuses?per_page=100`);
    for (const digest of [row.digest, ...partNumbers(approval).slice(Number(part) - 1).map(index => partIdentity(approval, index).digest)]) {
      const refs = api(`git/matching-refs/tags/agentcrew-dispatch-outbox/publication/${digest}/`);
      assertPartAvailable(statuses, refs, digest, partIdentity(approval, part).digest, Date.now());
    }
    for (let index = 1; index < Number(part); index++) verifyCompletedPart(approval, String(index), statuses, api, artifactSlugs);
    row.parentCorrelation = row.correlation;
    Object.assign(row, partIdentity(approval, part), { roots: plan.selected, files: plan.paths });
  }
  const paths = rows.flatMap(r => r.roots.flatMap(p => [p, p.replace(/^pending\//, 'skills/')]));
  const rejected = [];
  const preflightEvidence = batchEvidenceReader({ request: api, readJobLog: readPublicationJobLog });
  const claimEvidence = batchEvidenceReader({ request: api, readJobLog: readPublicationJobLog });
  const rejectPreflight = (row, error) => {
    if (!(error instanceof PublicationValidationError)) throw error;
    api(`statuses/${row.pr.merge_commit_sha}`, { context: preflightContext(row.digest), state: 'failure',
      description: `No publication mutations: ${error.message}`.slice(0, 140), target_url: row.owner });
    console.error(`::error::#${row.pr.number}: ${error.message}`);
    rejected.push(row.pr.number);
  };
  for (const row of rows) {
    try {
      for (const path of row.roots.flatMap(p => [p, p.replace(/^pending\//, 'skills/')])) assertDirectoryAncestors(path);
    } catch (error) { rejectPreflight(row, error); }
  }
  if (rejected.length) throw new Error(`Unsafe publication paths for PRs ${rejected.join(', ')}; no reservations or publication writes`);
  git(['sparse-checkout', 'set', '--no-cone', '--stdin'], ['/scripts/', ...paths.map(p => `/${p}/`)].join('\n') + '\n');
  if (part) git(['diff', '--quiet', 'HEAD', '--', ...paths]);
  for (const row of rows) {
    try {
      row.plan = resolveApprovedSubmission({ repositoryRoot: process.cwd(), changedFiles: row.files, enforceDistribution: true,
        ...(part ? {} : { reportOnlyBaseCommit: row.pr.base.sha, reportOnlyMergeCommit: row.pr.merge_commit_sha }) });
      if (part && row.plan.skills.some(skill => skill.duplicate)) {
        throw new PublicationValidationError('Duplicate target cannot enter an exact provider part');
      }
    } catch (error) {
      rejectPreflight(row, error);
      // The sync owner verifies the exact submitted digest. Never silently
      // shrink it. End before any claims; workflow_run replans without this PR.
      if (error.message.startsWith('Source distribution verification unavailable')) break;
      continue;
    }
    const refs = api(`git/matching-refs/tags/agentcrew-dispatch-outbox/publication/${row.digest}/`);
    const statuses = all(`commits/${row.pr.merge_commit_sha}/statuses?per_page=100`);
    if (part) assertPartAvailable(statuses, refs, row.digest, row.digest, Date.now());
    else {
      const history = statuses.filter(s => s.context === preflightContext(row.digest));
      if (history.length && (rows.length !== 1 || refs.length || !retryableSourcePreflight(history, Date.now()))) {
        throw new Error('Stale or non-isolated publication preflight');
      }
    }
    const reconciled = reconcilePrepushReservations({ refs, statuses, digest: row.digest, merge: row.pr.merge_commit_sha, prNumber: row.pr.number },
      preflightEvidence);
    for (const proof of reconciled.proofs) console.log(JSON.stringify({ prepushReconciliation: proof, prNumber: row.pr.number }));
    const decision = chooseAttempt({ refs, ...reconciled, digest: row.digest, merge: row.pr.merge_commit_sha, now: Date.now() });
    if (!decision.attempt) throw new Error(`#${row.pr.number}: ${decision.wait}`);
    row.attempt = decision.attempt;
    row.context = `agentcrew/publication/${row.digest}`;
    row.attemptContext = `agentcrew/publication-attempt/${row.digest}/${row.attempt}`;
  }
  // Preserve the exact batch identity and single atomic push. The next
  // continuation dispatch excludes these conclusively unmodified failures.
  if (rejected.length) throw new Error(`Preflight rejected PRs ${rejected.join(', ')}; no reservations or publication writes. Continue independent approvals in a new exact batch.`);
  validateBatchPlans(rows);
  const claimed = [];
  let pushStarted = false;
  let pushed = false;
  const setStatus = (row, context, state, description) => api(`statuses/${row.pr.merge_commit_sha}`, { context, state, description, target_url: row.owner });
  try {
    for (const row of rows) {
      // checkout is the run's main SHA. Any permitted intervening main
      // changes are pending-only, so it carries the same workflow tree.
      const ref = createReservation(row, checkout, setStatus);
      // Recheck after the durable outbox write, before any business mutation.
      const statuses = all(`commits/${row.pr.merge_commit_sha}/statuses?per_page=100`);
      const refs = api(`git/matching-refs/tags/agentcrew-dispatch-outbox/publication/${row.digest}/`);
      const reconciled = reconcilePrepushReservations({ refs, statuses, digest: row.digest, merge: row.pr.merge_commit_sha, prNumber: row.pr.number },
        claimEvidence);
      if (refs.filter(r => r.ref === ref && r.object?.type === 'commit' && r.object.sha === checkout).length !== 1
        || refs.some(r => r.ref !== ref && !reconciled.prepushSafeRefs.includes(r.ref))) throw new Error('Concurrent publication outbox');
      if (reconciled.statuses.some(s => s.context === row.context || s.context.startsWith(`agentcrew/publication-attempt/${row.digest}/`))) throw new Error('Concurrent receiver reservation');
      claimed.push(row);
      setStatus(row, row.attemptContext, 'pending', 'Exact publication attempt is running');
      setStatus(row, row.context, 'pending', 'Correlated publication is running');
    }
    git(['config', 'user.name', 'ai-skill-store[bot]']);
    git(['config', 'user.email', '2628292+ai-skill-store[bot]@users.noreply.github.com']);
    for (const row of rows) {
      for (const skill of row.plan.skills) {
        assertDirectoryAncestors(skill.pendingDir); assertDirectoryAncestors(skill.targetDir);
        if (skill.duplicate) {
          // Canonical content and immutable source match the published target.
          // Resolve the submission by deleting its pending evidence only.
          rmSync(skill.pendingDir, { recursive: true });
          continue;
        }
        if (skill.update) rmSync(skill.targetDir, { recursive: true });
        else if (existsSync(skill.targetDir)) throw new Error('Unexpected published target');
        mkdirSync(dirname(skill.targetDir), { recursive: true });
        renameSync(skill.pendingDir, skill.targetDir);
      }
      git(['add', '-A', '-f', '--', ...row.plan.skills.flatMap(s => [s.pendingDir, s.targetDir])]);
      git(['commit', '-m', `Approve reviewed skills for PR #${row.pr.number}${part ? ` (part ${part}/${partNumbers(approval).length})` : row.submissionId ? ` [submission: ${row.submissionId}]` : ''}`,
        '-m', `AgentCrew-Publication: ${row.correlation}`]);
    }
    const tip = remoteMain();
    const published = preparePush(base, rows, part, tip);
    if (part) verifyPartPush(approval, part, base, published);
    const providerSyncRequired = git(['diff', '--name-only', base, published, '--', 'skills/']) !== '';
    if (remoteMain() !== tip) throw new Error('Main advanced; re-preflight required');
    // A failed push or ref read can still mean main changed. Cross this
    // boundary BEFORE invoking git, not after receiving acknowledgement.
    pushStarted = true;
    git(['push', 'origin', 'HEAD:main']);
    const remote = git(['ls-remote', 'origin', 'refs/heads/main']).split(/\s/)[0];
    if (remote !== published) throw new Error('Publication push outcome requires inspection');
    pushed = true;
    for (const row of rows) if (!part || part === partNumbers(approval).at(-1)) await callback({ ...row, correlation: row.parentCorrelation ?? row.correlation });
    for (const row of rows) setStatus(row, row.attemptContext, 'success', part ? `Published part commit ${published}` : 'Exact publication attempt completed');
    // Pending-only deletion cannot trigger the skills/** push workflow. Match
    // the single receiver's terminal no-provider-change result in that case.
    if (!providerSyncRequired) for (const row of rows) {
      setStatus(row, row.context, 'success', 'Publication completed; no provider changes required');
    }
    console.log(JSON.stringify({ published, batch: process.env.BATCH_ID, prs: numbers, skills: rows.flatMap(r => r.plan.skills.map(s => s.reportSlug)) }));
  } catch (error) {
    for (const row of claimed) {
      setStatus(row, row.attemptContext, 'failure', 'Exact publication attempt failed');
      setStatus(row, row.context, 'failure', !pushStarted ? stoppedBeforePush
        : `Batch publication ${pushed ? 'partially completed' : 'requires inspection'}; no automatic replay`);
    }
    throw error;
  }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch(error => { console.error(error.message); process.exitCode = 1; });
