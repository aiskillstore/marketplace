import assert from 'node:assert/strict';
import { readReservation } from './reviewed-publication-parts.mjs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual, stripVTControlCharacters } from 'node:util';

export function readPublicationJobLog(id) {
  const args = ['api', `repos/aiskillstore/marketplace/actions/jobs/${id}/logs`];
  const options = { encoding: 'utf8', stdio: 'pipe', maxBuffer: 16 * 1024 * 1024, timeout: 60000 };
  try {
    return stripVTControlCharacters(execFileSync('gh', [...args, '--allow-escape-sequences'], options));
  } catch (error) {
    if (!String(error.stderr).split(/\r?\n/).includes('unknown flag: --allow-escape-sequences')) throw error;
    return stripVTControlCharacters(execFileSync('gh', args, options));
  }
}

// Pin the WHOLE audited execution (workflow, checkout, imports and receiver),
// not just an error string or one script. In an audited execution the exact
// terminal error below precedes the sole push/callback/provider path. Other
// executions/outcomes stay blocked, even with an unchanged receiver blob.
export const executionFiles = [
  '.github/workflows/publish-approved-batch.yml',
  ...['publish-approved-batch', 'continue-merged-publications', 'resolve-approved-submission', 'recovered-push-sync',
    'publication-prepush-recovery', 'publication-scope', 'reviewed-publication-parts', 'reconcile-submission-sync',
    'cache-only-reconciliation', 'ancillary-sync-reconciliation', 'publication-postpush-recovery',
    'unstarted-provider-recovery', 'reconcile-audit-sync', 'batch-provider-recovery', 'audit-publication-admission',
  ].map(name => `scripts/${name}.mjs`),
];
// Blob SHAs of every execution file, so an unrelated commit (every merged
// submission moves main) does not turn a proved pre-push failure into a stall.
// The list lives outside the execution files: registering never changes them.
const auditedExecutions = JSON.parse(readFileSync(new URL('./publication-audited-executions.json', import.meta.url), 'utf8'));
export const isAuditedExecution = files => auditedExecutions.some(entry => isDeepStrictEqual(entry.files, files));

function readExecutionFiles(revision, request) {
  assert.match(revision, /^[a-f0-9]{40}$/, 'Untrusted receiver run');
  const listed = new Map(['scripts', '.github/workflows'].flatMap(directory => {
    const entries = request(`contents/${directory}?ref=${revision}`);
    assert.ok(Array.isArray(entries) && entries.length < 1000, 'Unverified execution inventory');
    return entries.filter(entry => entry.type === 'file').map(entry => [entry.path, entry.sha]);
  }));
  return Object.fromEntries(executionFiles.map(file => [file, listed.get(file)]));
}

// Revisions audited before executions were pinned by file content.
const auditedReceiverRevisions = new Map([
  ['70175e06306db8eab43d3f63538b9553d73b8caa', '409eab1ea2f03cc79bbc8a125a266a21055d6eb4'],
  // Same pinned workflow/validation dependencies; added read-only pre-push
  // reconciliation preserves the sole push/callback boundary. See runbook audit.
  ['9898ee93fc8e1da796c7b3ea7e9c582bae316f25', '99e203b5bf8a47478db755e2845f2653bdbf6805'],
  // Independently inspected 2026-11-12 execution: unchanged workflow/imports;
  // only the preceding audited revision registration and tests differ.
  ['51965b79d69e82e99d7adf2602fca28be16788d5', '99e203b5bf8a47478db755e2845f2653bdbf6805'],
  // #4914 run 51841724360: rejected by the pre-push main check after #4916 merged.
  ['9e230bb26f644e9a8396b92b7ccd92a8361d7923', '115d461bd87a96215cb90145fd0cf6676ee963b0'],
]);
const repo = 'aiskillstore/marketplace';

// This receiver reached its sole push; do NOT allow its revision in the
// earlier, pre-push-only recovery table. See the incident audit in the runbook.
const mainRefRejection = {
  runId: 47280216926,
  jobId: 144863712788,
  prNumber: 4506,
  batchId: '5e064c27fe3a9e0d7947987431f9f1f5c048b289c702dc7047cf2ff8f1ccf1fd',
  merge: '55c8d4fecbece81eb038cc6171100740981a1c26',
  attempt: '1796365086180-1',
  revision: 'fc14ce2b54b1185c19570ab61710b6a259a5ea07',
  receiverBlob: '99e203b5bf8a47478db755e2845f2653bdbf6805',
  observedMain: '0f590b1653f61b93a1a3b2f9dd17c1e1f24b92de',
  concurrentHead: '72db875d6758c1b25747b4cc53af263b355648a5',
};

// Action step names are part of the proof. Bind both run and post to
// the audited workflow, never accept either pin independently from the log.
const historicalTokenPin = '64ab729a6294000f5aa4a4bc0b73d1f32bc45510';
const tokenByWorkflow = new Map([
  ['0229dab5e12d292f5ebb7fb3440c59e185c03fd3', historicalTokenPin],
  ['a234d654091c571f2a512e02781b700ba1f3b703', 'acaece7d8da19e4b5d04e168913c70a76932682e'],
  ['2988511879ac3d5e2b8867b33895fcefde763043', 'acaece7d8da19e4b5d04e168913c70a76932682e'],
]);

function failedReceiverEvidence({ run, jobs, log, prNumber }, tokenPin = historicalTokenPin) {
  assert.ok(Number.isSafeInteger(run.id) && run.id > 0 && run.run_attempt === 1, 'Unverified prior attempts');
  assert.ok(run.event === 'workflow_dispatch' && run.status === 'completed' && run.conclusion === 'failure'
    && run.path === '.github/workflows/publish-approved-batch.yml' && run.head_branch === 'main'
    && run.head_repository?.full_name === repo && /^[a-f0-9]{40}$/.test(run.head_sha), 'Untrusted receiver run');
  const batchId = /^Publication batch ([a-f0-9]{64})$/.exec(run.display_title ?? '')?.[1];
  assert.ok(batchId, 'Unbound publication batch');
  assert.ok(jobs.total_count === 1 && jobs.jobs?.length === 1, 'Incomplete receiver job inventory');
  const job = jobs.jobs[0];
  assert.ok(job.name === 'publish' && job.conclusion === 'failure' && Number.isSafeInteger(job.id), 'Untrusted receiver job');
  const before = ['Set up job', `Run actions/create-github-app-token@${tokenPin}`,
    'Run actions/checkout@fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09', 'Run actions/setup-node@a0853c24544627f65ddf259abe73b1d18a591444'];
  const after = ['Post Run actions/setup-node@a0853c24544627f65ddf259abe73b1d18a591444',
    'Post Run actions/checkout@fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09',
    `Post Run actions/create-github-app-token@${tokenPin}`, 'Complete job'];
  assert.deepEqual(job.steps.map(s => s.name), [...before, 'Verify every approval and publish one atomic batch', ...after], 'Unreviewed execution steps');
  assert.ok(job.steps.slice(0, before.length).every(s => s.conclusion === 'success'), 'Unverified checkout/setup');
  const step = job.steps.filter(s => s.name === 'Verify every approval and publish one atomic batch');
  assert.ok(step.length === 1 && step[0].conclusion === 'failure', 'Unverified failed publication step');
  const lines = log.split(/\r?\n/).map(line => line.replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z /, ''));
  const numbers = lines.filter(line => /^  PR_NUMBERS: /.test(line));
  assert.equal(numbers.length, 1, 'Ambiguous publication inputs');
  const input = numbers[0].slice('  PR_NUMBERS: '.length).split(',');
  assert.ok(input.length > 0 && input.length <= 25 && input.every(n => /^[1-9][0-9]*$/.test(n))
    && new Set(input).size === input.length && input.includes(String(prNumber)), 'Unbound PR input');
  assert.deepEqual(lines.filter(line => /^  BATCH_ID: /.test(line)), [`  BATCH_ID: ${batchId}`], 'Batch input mismatch');
  return { job, batchId, input, lines };
}

// A failure posted by the catch block is NOT by itself evidence: a push can
// land even if git or the subsequent ref read fails. New audited receivers
// distinguish "never invoked push" from "no successful acknowledgement".
export const stoppedBeforePush = 'Batch publication stopped before push';
const legacyFailure = 'Batch publication requires inspection; no automatic replay';
const trustedBot = s => s.creator?.id === 254047988 && s.creator.login === 'ai-skill-store[bot]';

function verifyInterruptedClaim({ run, lines, input }, request) {
  // Older audited receivers first create BOTH pending statuses for EVERY
  // member. A complete status history ending in the failure pair but missing
  // the correlated pending receipt proves the claim loop was interrupted.
  // The same POST error with both pending receipts could be cleanup AFTER push.
  const start = lines.indexOf('##[group]Run node scripts/publish-approved-batch.mjs');
  const body = lines.indexOf('##[endgroup]', start + 1);
  const end = lines.indexOf('Post job cleanup.', body + 1);
  const step = lines.slice(body + 1, end);
  const command = /^Command failed: gh api repos\/aiskillstore\/marketplace\/statuses\/([a-f0-9]{40}) --method POST --input -$/;
  const sha = command.exec(step.at(-4))?.[1];
  assert.ok(start >= 0 && body > start && end > body && sha
    && lines.slice(start, body).some(line => line.trimEnd() === '  REVIEWED_PART:')
    && step.at(-5) === 'unexpected end of JSON input' && step.at(-3) === step.at(-5)
    && step.at(-2) === '' && step.at(-1) === '##[error]Process completed with exit code 1.'
    && step.slice(0, -5).every(line => !/push|Command failed:|##\[error\]|unexpected end of JSON input/i.test(line)),
    'No exact interrupted status write');
  const owners = request(`commits/${sha}/pulls?per_page=100`);
  assert.ok(Array.isArray(owners) && owners.length < 100, 'Incomplete failed merge inventory');
  const matches = owners.filter(p => p.merge_commit_sha === sha && input.includes(String(p.number)));
  assert.ok(matches.length === 1 && /^[a-f0-9]{40}$/.test(matches[0].head?.sha), 'Unbound failed merge');
  const [pr] = matches;
  const digest = createHash('sha256').update(`submission-pr-${pr.number}-${pr.head.sha}-${sha}`).digest('hex');
  const statuses = request(`commits/${sha}/statuses?per_page=100`);
  assert.ok(Array.isArray(statuses) && statuses.length < 100, 'Incomplete failed claim history');
  const history = statuses.filter(s => s.target_url === `https://github.com/${repo}/actions/runs/${run.id}`);
  assert.ok(history.every(trustedBot) && [2, 3].includes(history.length)
    && history[0].context === `agentcrew/publication/${digest}`
    && history[0].state === 'failure' && history[0].description === legacyFailure
    && history[1].state === 'failure' && history[1].description === 'Exact publication attempt failed'
    && new RegExp(`^agentcrew/publication-attempt/${digest}/[0-9]{13}-[1-9][0-9]*$`).test(history[1].context)
    && (history.length === 2 || (history[2].context === history[1].context && history[2].state === 'pending'
      && history[2].description === 'Exact publication attempt is running')), 'Unproved interrupted claim');
  const attempt = history[1].context.split('/').at(-1);
  const path = `tags/agentcrew-dispatch-outbox/publication/${digest}/${attempt}`;
  const ref = request(`git/ref/${path}`);
  assert.ok(ref.ref === `refs/${path}` && ref.object.type === 'commit' && ref.object.sha === sha, 'Unbound interrupted outbox');
  return sha;
}

function verifyUnpublishedMain(revision, prNumber, request) {
  const main = request('git/ref/heads/main');
  const head = main.object?.sha;
  assert.ok(main.ref === 'refs/heads/main' && main.object.type === 'commit' && /^[a-f0-9]{40}$/.test(head), 'Unverified main');
  if (head === revision) return head;
  const comparison = request(`compare/${revision}...${head}?per_page=100`);
  const commits = comparison.commits;
  assert.ok(comparison.status === 'ahead' && comparison.behind_by === 0 && comparison.base_commit?.sha === revision
    && comparison.merge_base_commit?.sha === revision && Array.isArray(commits) && commits.length <= 100
    && commits.length === comparison.total_commits && commits.length === comparison.ahead_by && commits.at(-1)?.sha === head
    && commits.every(c => typeof c.commit?.message === 'string'
      && !c.commit.message.includes(`AgentCrew-Publication: submission-pr-${prNumber}-`)), 'Published or incomplete main history');
  return head;
}

export function verifyPrepushFailure(evidence, reservation, request) {
  const { run, receiverBlob, files } = evidence;
  let tokenPin = historicalTokenPin;
  if (auditedReceiverRevisions.has(run.head_sha)) {
    assert.equal(receiverBlob, auditedReceiverRevisions.get(run.head_sha), 'Unaudited execution revision');
  } else {
    assert.ok(files?.['scripts/publish-approved-batch.mjs'] === receiverBlob && isAuditedExecution(files),
      'Unaudited execution revision');
    tokenPin = tokenByWorkflow.get(files['.github/workflows/publish-approved-batch.yml']);
    assert.ok(tokenPin, 'Unaudited token step');
  }
  const { job, batchId, lines, input } = failedReceiverEvidence(evidence, tokenPin);
  const phased = files && auditedExecutions.some(entry => entry.prepushReceipt === true && isDeepStrictEqual(entry.files, files));
  if (phased || (files && reservation && !lines.includes('Main advanced; re-preflight required'))) {
    assert.ok(job.run_id === run.id && job.run_attempt === 1 && job.status === 'completed'
      && job.head_sha === run.head_sha && job.head_branch === run.head_branch, 'Unbound receiver job');
    const { history, context, attemptContext } = reservation;
    const failures = history.filter(s => s.state === 'failure');
    assert.ok(failures.length === 2 && failures[0].context === context
      && failures[0].description === (phased ? stoppedBeforePush : legacyFailure)
      && failures[1].context === attemptContext && failures[1].description === 'Exact publication attempt failed',
      'No exact pre-push failure pair');
    const interruptedMerge = phased ? undefined : verifyInterruptedClaim({ run, lines, input }, request);
    const verifiedMain = verifyUnpublishedMain(run.head_sha, evidence.prNumber, request);
    return { runId: run.id, jobId: job.id, batchId, verifiedMain, interruptedMerge,
      kind: phased ? 'stopped-before-push' : 'interrupted-claim' };
  }
  const failure = lines.indexOf('Main advanced; re-preflight required');
  assert.ok(failure >= 0 && lines.lastIndexOf('Main advanced; re-preflight required') === failure
    && lines[failure + 1] === '##[error]Process completed with exit code 1.', 'No exact terminal pre-push failure');
  return { runId: run.id, jobId: job.id, batchId };
}

function verifyMainRefRejection(evidence, { digest, merge, refName, history, context, attemptContext }, request) {
  const audit = mainRefRejection;
  const { run, receiverBlob, prNumber } = evidence;
  assert.ok(run.id === audit.runId && run.head_sha === audit.revision && receiverBlob === audit.receiverBlob,
    'Unaudited main-ref rejection execution');
  const { job, batchId, input, lines } = failedReceiverEvidence(evidence);
  assert.ok(job.id === audit.jobId && job.run_id === run.id && job.run_attempt === run.run_attempt
    && job.head_sha === run.head_sha && job.head_branch === run.head_branch && job.status === 'completed',
    'Unbound main-ref rejection job');
  // This is a single-PR batch, so the PR correlation digest is also the batch ID.
  assert.ok(batchId === audit.batchId && digest === batchId && merge === audit.merge && prNumber === audit.prNumber
    && input.length === 1 && input[0] === String(prNumber)
    && refName === `refs/tags/agentcrew-dispatch-outbox/publication/${digest}/${audit.attempt}`,
    'Unbound main-ref rejection batch, PR or outbox');
  const statusIds = [];
  for (const [key, pair] of [
    [context, [[60637138625, 'failure', 'Batch publication requires inspection; no automatic replay'],
      [60637134298, 'pending', 'Correlated publication is running']]],
    [attemptContext, [[60637137408, 'failure', 'Exact publication attempt failed'],
      [60637133539, 'pending', 'Exact publication attempt is running']]],
  ]) {
    const statuses = history.filter(s => s.context === key);
    assert.deepEqual(statuses.map(s => [s.id, s.state, s.description]), pair, 'Unbound main-ref rejection bot statuses');
    statusIds.push(...statuses.map(s => s.id));
  }

  const stepStart = lines.indexOf('##[group]Run node scripts/publish-approved-batch.mjs');
  const bodyStart = lines.indexOf('##[endgroup]', stepStart + 1);
  const bodyEnd = lines.indexOf('Post job cleanup.', bodyStart + 1);
  assert.ok(stepStart >= 0 && bodyStart > stepStart && bodyEnd > bodyStart
    && lines.slice(stepStart + 1, bodyStart).includes(`  BATCH_ID: ${batchId}`)
    && lines.slice(stepStart + 1, bodyStart).includes(`  PR_NUMBERS: ${prNumber}`), 'Unbound main-ref rejection transcript');
  const expectedMain = audit.revision; // This run's fetched base also equals its execution revision.
  const { observedMain } = audit;
  const pushOutput = [
    'remote: Bypassed rule violations for refs/heads/main:', 'remote:',
    'remote: - Changes must be made through a pull request.', 'remote:',
    'remote: - Required status check "publication-admission" is expected.', 'remote:',
    `To https://github.com/${repo}`,
    ` ! [remote rejected]   HEAD -> main (cannot lock ref 'refs/heads/main': is at ${observedMain} but expected ${expectedMain})`,
    `error: failed to push some refs to 'https://github.com/${repo}'`,
  ];
  // execFileSync prints push stderr and the catch prints it once more. The
  // complete step output must report exactly one rejected ref in both copies.
  const expectedOutput = [
    `From https://github.com/${repo}`, ' * branch              main       -> FETCH_HEAD',
    ' * branch              3a13192889f5dd5655c6b4b159b77ad5cf23c95e -> FETCH_HEAD',
    ` * branch              ${merge} -> FETCH_HEAD`, ' * [new branch]        main       -> origin/main',
    'HEAD is now at fc14ce2b Merge pull request #4483 from aiskillstore/submission/xiaozhu-ai-skills-92de2d20-c4de-451c-9dc9-2da665438e55',
    ...pushOutput, 'Command failed: git push origin HEAD:main', ...pushOutput, '',
    '##[error]Process completed with exit code 1.',
  ];
  // Do not echo unrecognized job output in the planner's warning.
  assert.ok(isDeepStrictEqual(lines.slice(bodyStart + 1, bodyEnd).map(line => line.trimEnd()), expectedOutput),
    'No exact terminal single-ref rejection');

  const main = request('git/ref/heads/main');
  const verifiedMain = main.object?.sha;
  assert.ok(main.ref === 'refs/heads/main' && main.object?.type === 'commit'
    && /^[a-f0-9]{40}$/.test(verifiedMain), 'Unverified current main');
  const compared = request(`compare/${merge}...${verifiedMain}?per_page=100`);
  const commits = compared.commits;
  assert.ok(compared.status === 'ahead' && compared.behind_by === 0
    && compared.base_commit?.sha === merge && compared.merge_base_commit?.sha === merge
    && Array.isArray(commits) && commits.length <= 100
    && commits.length === compared.total_commits && commits.length === compared.ahead_by
    && commits.at(-1)?.sha === verifiedMain, 'Incomplete main history after the merged PR');
  const rejectedAt = commits.find(c => c.sha === observedMain);
  assert.ok(commits.some(c => c.sha === expectedMain), 'Expected main absent from history');
  assert.deepEqual(rejectedAt?.parents?.map(p => p.sha), [expectedMain, audit.concurrentHead], 'Unverified concurrent main advance');
  assert.ok(commits.every(c => typeof c.commit?.message === 'string'
    && !c.commit.message.includes(`AgentCrew-Publication: submission-pr-${prNumber}-`)), 'Publication commit present in main history');
  return { kind: 'remote-main-ref-rejected', runId: run.id, jobId: job.id, batchId, prNumber,
    merge, outboxRef: refName, statusIds, expectedMain, observedMain, verifiedMain };
}

// Per phase only. Reuse immutable inputs, never a decision or mutable ref,
// status, run attempt count, or source-authority result. A new main SHA
// necessarily selects a different comparison. Failed reads are not stored.
export function batchEvidenceReader({ request, readJobLog }) {
  const cache = new Map();
  function once(key, read) {
    if (!cache.has(key)) cache.set(key, read());
    return cache.get(key);
  }
  return {
    request(path) {
      if (/^actions\/runs\/\d+\/attempts\/1\/jobs\?per_page=100$/.test(path)
        || /^contents\/(scripts(?:\/publish-approved-batch\.mjs)?|\.github\/workflows)\?ref=[a-f0-9]{40}$/.test(path)
        || /^compare\/[a-f0-9]{40}\.\.\.[a-f0-9]{40}\?per_page=100$/.test(path)) {
        return once(path, () => request(path));
      }
      return request(path);
    },
    readJobLog: id => once('log:' + id, () => readJobLog(id)),
  };
}

// Read-only reconciliation: keep the durable history, but exclude only the
// exact reservations independently proved not to have updated main. Both
// the planner and receiver use this function, including the post-claim check.
export function reconcilePrepushReservations({ statuses, refs, digest, merge, prNumber }, { request, readJobLog }) {
  const context = `agentcrew/publication/${digest}`;
  const attemptPrefix = `agentcrew/publication-attempt/${digest}/`;
  const relevant = statuses.filter(s => s.context === context || s.context.startsWith(attemptPrefix));
  if (!relevant.length) return { statuses, prepushSafeRefs: [], proofs: [] };
  const runs = new Map();
  for (const status of relevant) {
    assert.ok(['pending', 'failure'].includes(status.state) && trustedBot(status), 'Reservation is not a trusted no-push failure');
    const id = /^https:\/\/github\.com\/aiskillstore\/marketplace\/actions\/runs\/([1-9][0-9]*)$/.exec(status.target_url ?? '')?.[1];
    assert.ok(id, 'Unbound receiver reservation');
    if (!runs.has(id)) runs.set(id, []);
    runs.get(id).push(status);
  }
  const prepushSafeRefs = [], proofs = [];
  for (const [id, history] of runs) {
    const contexts = [...new Set(history.map(s => s.context))];
    const attemptContexts = contexts.filter(c => c.startsWith(attemptPrefix));
    assert.ok(contexts.includes(context) && attemptContexts.length === 1 && contexts.length === 2, 'Incomplete attempt reservation history');
    for (const c of contexts) assert.equal(history.find(s => s.context === c).state, 'failure', 'Receiver still active');
    const attempt = attemptContexts[0].slice(attemptPrefix.length);
    assert.match(attempt, /^\d{13}-[1-9]\d*$/);
    const matched = refs.filter(r => r.ref.endsWith('/' + attempt));
    assert.equal(matched.length, 1, 'Missing exact failed outbox');
    const refName = matched[0].ref;
    assert.ok(!prepushSafeRefs.includes(refName), 'Reused receiver outbox');
    const claim = readReservation(matched[0], digest, merge);
    const run = request(`actions/runs/${id}`);
    assert.equal(String(run.id), id, 'Run identity mismatch');
    if (claim.anchor) assert.equal(claim.anchor, run.head_sha, 'Outbox does not bind receiver revision');
    const jobs = request(`actions/runs/${id}/attempts/1/jobs?per_page=100`);
    assert.ok(jobs.jobs?.length === 1, 'Unbound job logs');
    const receiver = request(`contents/scripts/publish-approved-batch.mjs?ref=${run.head_sha}`);
    const log = readJobLog(jobs.jobs[0].id);
    const evidence = { run, jobs, receiverBlob: receiver.sha, log, prNumber };
    if (run.id !== mainRefRejection.runId && !auditedReceiverRevisions.has(run.head_sha)) {
      evidence.files = readExecutionFiles(run.head_sha, request);
    }
    proofs.push(run.id === mainRefRejection.runId
      ? verifyMainRefRejection(evidence, { digest, merge, refName, history, context, attemptContext: attemptContexts[0] }, request)
      : verifyPrepushFailure(evidence, { history, context, attemptContext: attemptContexts[0] }, request));
    prepushSafeRefs.push(refName);
  }
  return { statuses: statuses.filter(s => !relevant.includes(s)), prepushSafeRefs, proofs };
}
