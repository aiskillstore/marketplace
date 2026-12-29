import { successfulPush, publicationRoot } from './fixtures/publication-baseline.mjs';
import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { verifyPrepushFailure, reconcilePrepushReservations } from '../publication-prepush-recovery.mjs';
import { chooseAttempt, main, publicationIdentity } from '../continue-merged-publications.mjs';
import { readFileSync } from 'node:fs';

// Frozen historical run data, independent of the current workflow's Action pins.
const { before: beforeSteps, after: afterSteps } = JSON.parse(readFileSync(new URL('./fixtures/publication-prepush-job-steps.json', import.meta.url), 'utf8'));
const fixture = () => ({
  run: { id: 12, run_attempt: 1, event: 'workflow_dispatch', status: 'completed', conclusion: 'failure',
    path: '.github/workflows/publish-approved-batch.yml', head_branch: 'main', head_sha: '70175e06306db8eab43d3f63538b9553d73b8caa',
    head_repository: { full_name: 'aiskillstore/marketplace' }, display_title: `Publication batch ${'b'.repeat(64)}` },
  jobs: { total_count: 1, jobs: [{ id: 34, name: 'publish', conclusion: 'failure', steps: [
    ...beforeSteps.map(name => ({ name, conclusion: 'success' })),
    { name: 'Verify every approval and publish one atomic batch', conclusion: 'failure' },
    ...afterSteps.map(name => ({ name, conclusion: 'success' })),
  ] }] },
  receiverBlob: '409eab1ea2f03cc79bbc8a125a266a21055d6eb4',
  log: [
    '2026-11-06T17:27:38.105Z   PR_NUMBERS: 11,13',
    `2026-11-06T17:27:38.105Z   BATCH_ID: ${'b'.repeat(64)}`,
    '2026-11-06T17:28:35.189Z Main advanced; re-preflight required',
    '2026-11-06T17:28:35.199Z ##[error]Process completed with exit code 1.',
  ].join('\n'),
  prNumber: 11,
});

const digest = 'd'.repeat(64), merge = 'e'.repeat(40), attempt = '1793986072706-1';
const reservation = () => {
  const owner = 'https://github.com/aiskillstore/marketplace/actions/runs/12';
  const context = `agentcrew/publication/${digest}`;
  return {
    digest, merge, prNumber: 11,
    refs: [{ ref: `refs/tags/agentcrew-dispatch-outbox/publication/${digest}/${attempt}`, object: { type: 'commit', sha: merge } }],
    statuses: [context, `agentcrew/publication-attempt/${digest}/${attempt}`].flatMap(context => ['failure', 'pending'].map(state => ({
      id: `${context}-${state}`, context, state, target_url: owner,
      creator: { id: 254047988, login: 'ai-skill-store[bot]' },
    }))),
  };
};
function readers(value = fixture()) {
  return {
    request(path) {
      if (path === 'actions/runs/12') return structuredClone(value.run);
      if (path === 'actions/runs/12/attempts/1/jobs?per_page=100') return structuredClone(value.jobs);
      if (path === `contents/scripts/publish-approved-batch.mjs?ref=${value.run.head_sha}`) return { sha: value.receiverBlob };
      throw new Error(`Unexpected query ${path}`);
    },
    readJobLog: id => { assert.equal(id, 34); return value.log; },
  };
}

test('accepts the audited #4914 execution revision and still binds its receiver blob', () => {
  const value = fixture();
  value.run.head_sha = '9e230bb26f644e9a8396b92b7ccd92a8361d7923';
  value.receiverBlob = '115d461bd87a96215cb90145fd0cf6676ee963b0';
  assert.deepEqual(verifyPrepushFailure(value), { runId: 12, jobId: 34, batchId: 'b'.repeat(64) });
  value.receiverBlob = '99e203b5bf8a47478db755e2845f2653bdbf6805';
  assert.throws(() => verifyPrepushFailure(value), /Unaudited execution revision/);
});

// Any later commit that leaves the audited execution files untouched.
const laterRevision = 'a'.repeat(40);
const auditedFiles = JSON.parse(readFileSync(new URL('../publication-audited-executions.json', import.meta.url), 'utf8'))[0].files;
function laterRun(files = auditedFiles) {
  const value = fixture();
  value.run.head_sha = laterRevision;
  value.receiverBlob = files['scripts/publish-approved-batch.mjs'];
  const io = readers(value);
  const request = path => {
    const directory = /^contents\/(scripts|\.github\/workflows)\?ref=a{40}$/.exec(path)?.[1];
    if (!directory) return io.request(path);
    return Object.entries(files).filter(([file, sha]) => sha && file.slice(0, file.lastIndexOf('/')) === directory)
      .map(([file, sha]) => ({ type: 'file', path: file, sha }));
  };
  return { request, readJobLog: io.readJobLog };
}

test('a later commit with byte-identical audited execution files reconciles without a new registration', () => {
  const input = reservation();
  assert.deepEqual(reconcilePrepushReservations(input, laterRun()).prepushSafeRefs, input.refs.map(r => r.ref));
});

test('current workflow requires matching token run and post steps, distinct from historical pins', () => {
  const records = JSON.parse(readFileSync(new URL('../publication-audited-executions.json', import.meta.url), 'utf8'));
  const workflow = '.github/workflows/publish-approved-batch.yml';
  const bytes = readFileSync(new URL('../../' + workflow, import.meta.url));
  const blob = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  const upgraded = records.filter(({ files }) => files[workflow] === blob);
  assert.ok(upgraded.length > 0);
  const oldPin = beforeSteps.find(step => step.includes('create-github-app-token@')).split('@')[1];
  const newPin = /uses: actions\/create-github-app-token@([0-9a-f]{40})\b/.exec(bytes.toString())[1];
  assert.notEqual(oldPin, newPin);
  for (const { files, prepushReceipt } of upgraded) {
    const value = fixture();
    value.run.head_sha = laterRevision;
    value.files = files;
    value.receiverBlob = files['scripts/publish-approved-batch.mjs'];
    const steps = value.jobs.jobs[0].steps.filter(step => step.name.includes('create-github-app-token@'));
    assert.equal(steps.length, 2);
    assert.throws(() => verifyPrepushFailure(value), /Unreviewed execution steps/);
    steps[0].name = steps[0].name.replace(oldPin, newPin);
    assert.throws(() => verifyPrepushFailure(value), /Unreviewed execution steps/);
    steps[1].name = steps[1].name.replace(oldPin, newPin);
    if (prepushReceipt) {
      // A matching token alone cannot replace the bound job and phase receipt.
      assert.throws(() => verifyPrepushFailure(value), /Unbound receiver job/);
    } else {
      assert.equal(verifyPrepushFailure(value).runId, 12);
    }
    assert.throws(() => verifyPrepushFailure({ ...value, files: auditedFiles,
      receiverBlob: auditedFiles['scripts/publish-approved-batch.mjs'] }), /Unreviewed execution steps/);
    assert.throws(() => verifyPrepushFailure({ ...value, log: value.log.replace('Main advanced; re-preflight required',
      'Publication push outcome requires inspection') }), prepushReceipt ? /Unbound receiver job/ : /No exact terminal/);
  }
});

for (const file of Object.keys(auditedFiles)) {
  test(`a later commit stays blocked when ${file} changed or is missing`, () => {
    for (const sha of ['0'.repeat(40), undefined]) {
      assert.throws(() => reconcilePrepushReservations(reservation(), laterRun({ ...auditedFiles, [file]: sha })));
    }
  });
}

test('only proved pre-push reservations allow one fresh attempt; history is unmodified', () => {
  const input = reservation(), before = structuredClone(input);
  const result = reconcilePrepushReservations(input, readers());
  assert.deepEqual(input, before);
  assert.deepEqual(result.statuses, []);
  assert.deepEqual(result.prepushSafeRefs, input.refs.map(r => r.ref));
  assert.deepEqual(result.proofs, [{ runId: 12, jobId: 34, batchId: 'b'.repeat(64) }]);
  assert.ok(chooseAttempt({ ...input, ...result, now: 1793986072800 }).attempt);
  assert.ok(chooseAttempt({ ...input, now: 1793986072800 }).wait);
});

test('planner can dispatch only a verified no-push retry through the existing receiver', () => {
  const pr = { number: 11, changed_files: 1, created_at: '2026-11-05T00:00:00Z', merged_at: '2026-11-06T00:00:00Z',
    base: { ref: 'main' }, user: { id: 254047988, login: 'ai-skill-store[bot]' },
    head: { ref: 'submission/test', sha: 'a'.repeat(40), repo: { full_name: 'aiskillstore/marketplace' } }, merge_commit_sha: merge };
  const actual = publicationIdentity(pr).digest;
  const value = reservation();
  for (const status of value.statuses) status.context = status.context.replace(digest, actual);
  value.refs[0].ref = value.refs[0].ref.replace(digest, actual);
  const io = readers(), writes = [];
  const request = (path, data) => {
    path = path.replace('repos/aiskillstore/marketplace/', '');
    if (data) { writes.push({ path, data }); return; }
    if (path === 'git/trees/main') return publicationRoot({ path: 'pending', sha: 'tree' });
    if (path.endsWith(`git/trees/${successfulPush.head_sha}`)) return publicationRoot();
    if (path === 'git/trees/tree?recursive=1') return { tree: [{ path: 'owner/skill/skill-report.json', sha: 'report' }] };
    if (path.includes('actions/workflows/sync-to-supabase')) return { workflow_runs: [successfulPush] };
    if (path.includes('actions/workflows/')) return { workflow_runs: [] };
    if (path.startsWith('pulls?')) return [pr];
    if (path === 'pulls/11') return pr;
    if (path.startsWith('pulls/11/files?')) return [{ filename: 'pending/owner/skill/skill-report.json', sha: 'report' }];
    if (path.startsWith('git/matching-refs/')) return value.refs;
    if (path.startsWith('commits/')) return value.statuses;
    return io.request(path);
  };
  process.argv.push('--apply');
  try {
    assert.equal(main(request, io.readJobLog).outcome, 'dispatched');
    assert.equal(writes.length, 1);
    assert.equal(writes[0].path, 'actions/workflows/publish-approved-batch.yml/dispatches');
    assert.equal(writes[0].data.inputs.pr_numbers, '11');
    value.statuses[0].state = 'success'; writes.length = 0;
    assert.equal(main(request, io.readJobLog).outcome, 'blocked');
    assert.equal(writes.length, 0);
  } finally { process.argv.pop(); }
});

test('receiver reconciles both before choosing attempt and after claiming its outbox', () => {
  const source = readFileSync(new URL('../publish-approved-batch.mjs', import.meta.url), 'utf8');
  assert.equal((source.match(/reconcilePrepushReservations\(/g) ?? []).length, 2);
});

test('never hides successful/unknown, foreign-writer, unbound or concurrent reservation evidence', () => {
  const mutations = [
    v => { v.statuses[0].state = 'success'; },
    v => { v.statuses[0].state = 'error'; },
    v => { v.statuses[0].creator.id = 123; },
    v => { v.statuses[0].target_url += '/attempts/1'; },
    v => { v.refs[0].object.sha = 'f'.repeat(40); },
    v => { v.refs = []; },
    v => { v.statuses = v.statuses.filter(s => !s.context.includes('/publication-attempt/')); },
    v => { v.statuses.unshift({ ...v.statuses[0], state: 'pending' }); },
    v => { v.statuses.push({ ...v.statuses[0], target_url: 'https://github.com/aiskillstore/marketplace/actions/runs/99' }); },
  ];
  for (const mutate of mutations) {
    const value = reservation(); mutate(value);
    assert.throws(() => reconcilePrepushReservations(value, readers()));
  }
});

test('recognizes only the pinned receiver failure before its sole push/callback path', () => {
  assert.deepEqual(verifyPrepushFailure(fixture()), { runId: 12, jobId: 34, batchId: 'b'.repeat(64) });
});

test('recognizes the separately audited recovery-enabled execution revision without changing history', () => {
  const value = fixture();
  value.run.head_sha = '9898ee93fc8e1da796c7b3ea7e9c582bae316f25';
  value.receiverBlob = '99e203b5bf8a47478db755e2845f2653bdbf6805';
  assert.deepEqual(verifyPrepushFailure(value), { runId: 12, jobId: 34, batchId: 'b'.repeat(64) });
  const input = reservation(), before = structuredClone(input);
  const result = reconcilePrepushReservations(input, readers(value));
  assert.deepEqual(input, before);
  assert.deepEqual(result.statuses, []);
  assert.deepEqual(result.prepushSafeRefs, input.refs.map(r => r.ref));
});

test('recognizes the separately audited 2026-11-12 pre-push execution without relaxing its proof', () => {
  const value = fixture();
  value.run.head_sha = '51965b79d69e82e99d7adf2602fca28be16788d5';
  value.receiverBlob = '99e203b5bf8a47478db755e2845f2653bdbf6805';
  assert.deepEqual(verifyPrepushFailure(value), { runId: 12, jobId: 34, batchId: 'b'.repeat(64) });
  const input = reservation(), before = structuredClone(input);
  const result = reconcilePrepushReservations(input, readers(value));
  assert.deepEqual(input, before);
  assert.deepEqual(result.statuses, []);
  assert.deepEqual(result.prepushSafeRefs, input.refs.map(r => r.ref));
  for (const mutate of [
    v => { v.run.head_sha = 'a'.repeat(40); },
    v => { v.receiverBlob = 'c'.repeat(40); },
    v => { v.run.run_attempt = 2; },
    v => { v.jobs.jobs[0].steps.unshift({ name: 'Unreviewed write', conclusion: 'success' }); },
    v => { v.log = v.log.replace('Main advanced; re-preflight required', 'Publication push outcome requires inspection'); },
  ]) {
    const invalid = structuredClone(value); mutate(invalid);
    assert.throws(() => verifyPrepushFailure(invalid));
  }
});

test('the newly audited receiver still rejects an unreviewed execution revision or invalid proof', () => {
  const mutations = [
    v => { v.run.head_sha = 'a'.repeat(40); },
    v => { v.receiverBlob = 'c'.repeat(40); },
    v => { v.run.run_attempt = 2; },
    v => { v.jobs.jobs[0].steps.unshift({ name: 'Unreviewed write', conclusion: 'success' }); },
    v => { v.log = v.log.replace('Main advanced; re-preflight required', 'Publication push outcome requires inspection'); },
  ];
  for (const mutate of mutations) {
    const value = fixture();
    value.run.head_sha = '9898ee93fc8e1da796c7b3ea7e9c582bae316f25';
    value.receiverBlob = '99e203b5bf8a47478db755e2845f2653bdbf6805';
    mutate(value);
    assert.throws(() => verifyPrepushFailure(value));
  }
});

test('rejects partial/unknown push outcomes and absent exact terminal failure', () => {
  for (const message of ['Publication push outcome requires inspection', 'socket closed', 'Main advanced; re-preflight required (untrusted)']) {
    const value = fixture(); value.log = value.log.replace('Main advanced; re-preflight required', message);
    assert.throws(() => verifyPrepushFailure(value));
  }
});

test('does not infer safe recovery from a rerun, missing jobs, untrusted source or another PR', () => {
  const mutations = [
    v => { v.run.run_attempt = 2; },
    v => { v.run.head_sha = 'a'.repeat(40); },
    v => { v.jobs.jobs[0].steps.unshift({ name: 'Unreviewed business write', conclusion: 'success' }); },
    v => { v.run.event = 'pull_request'; },
    v => { v.run.head_branch = 'submission/other'; },
    v => { v.run.head_repository.full_name = 'outsider/marketplace'; },
    v => { v.run.path = '.github/workflows/other.yml'; },
    v => { v.run.status = 'in_progress'; },
    v => { v.receiverBlob = 'c'.repeat(40); },
    v => { v.prNumber = 99; },
    v => { v.jobs.total_count = 2; },
    v => { v.jobs.jobs[0].steps[4].conclusion = 'success'; },
    v => { v.jobs.jobs[0].steps.shift(); },
    v => { v.log = v.log.replace('b'.repeat(64), 'c'.repeat(64)); },
  ];
  for (const mutate of mutations) { const value = fixture(); mutate(value); assert.throws(() => verifyPrepushFailure(value)); }
});

function rejectedMainFixture() {
  const expectedMain = 'fc14ce2b54b1185c19570ab61710b6a259a5ea07';
  const observedMain = '0f590b1653f61b93a1a3b2f9dd17c1e1f24b92de';
  const submissionMerge = '55c8d4fecbece81eb038cc6171100740981a1c26';
  const digest = '5e064c27fe3a9e0d7947987431f9f1f5c048b289c702dc7047cf2ff8f1ccf1fd';
  const attempt = '1796365086180-1';
  const head = '900fbf92e3706f7c89190b61e360dba760e496ca';
  const value = fixture();
  Object.assign(value.run, { id: 47280216926, head_sha: expectedMain, display_title: `Publication batch ${digest}` });
  Object.assign(value.jobs.jobs[0], { id: 144863712788, run_id: value.run.id, run_attempt: 1,
    head_sha: expectedMain, head_branch: 'main', status: 'completed' });
  const output = [
    'remote: Bypassed rule violations for refs/heads/main:', 'remote:',
    'remote: - Changes must be made through a pull request.', 'remote:',
    'remote: - Required status check "publication-admission" is expected.', 'remote:',
    'To https://github.com/aiskillstore/marketplace',
    ` ! [remote rejected]   HEAD -> main (cannot lock ref 'refs/heads/main': is at ${observedMain} but expected ${expectedMain})`,
    "error: failed to push some refs to 'https://github.com/aiskillstore/marketplace'",
  ];
  value.log = [
    '##[group]Run node scripts/publish-approved-batch.mjs', 'node scripts/publish-approved-batch.mjs',
    'shell: /usr/bin/bash -e {0}', 'env:', '  PR_NUMBERS: 4506', `  BATCH_ID: ${digest}`, '##[endgroup]',
    'From https://github.com/aiskillstore/marketplace', ' * branch              main       -> FETCH_HEAD',
    ' * branch              3a13192889f5dd5655c6b4b159b77ad5cf23c95e -> FETCH_HEAD',
    ` * branch              ${submissionMerge} -> FETCH_HEAD`, ' * [new branch]        main       -> origin/main',
    'HEAD is now at fc14ce2b Merge pull request #4483 from aiskillstore/submission/xiaozhu-ai-skills-92de2d20-c4de-451c-9dc9-2da665438e55',
    ...output, 'Command failed: git push origin HEAD:main', ...output, '',
    '##[error]Process completed with exit code 1.', 'Post job cleanup.',
  ].map(line => `2026-12-04T06:18:14.7717432Z ${line}`).join('\n');
  const status = (context, state, id, description) => ({ context, state, id, description,
    target_url: `https://github.com/aiskillstore/marketplace/actions/runs/${value.run.id}`,
    creator: { id: 254047988, login: 'ai-skill-store[bot]' } });
  const correlated = `agentcrew/publication/${digest}`, exact = `agentcrew/publication-attempt/${digest}/${attempt}`;
  const ref = `refs/tags/agentcrew-dispatch-outbox/publication/${digest}/${attempt}`;
  const input = { digest, merge: submissionMerge, prNumber: 4506, refs: [{ ref, object: { type: 'commit', sha: submissionMerge } }],
    statuses: [status(correlated, 'failure', 60637138625, 'Batch publication requires inspection; no automatic replay'),
      status(exact, 'failure', 60637137408, 'Exact publication attempt failed'),
      status(correlated, 'pending', 60637134298, 'Correlated publication is running'),
      status(exact, 'pending', 60637133539, 'Exact publication attempt is running')] };
  const comparison = { status: 'ahead', behind_by: 0, ahead_by: 4, total_commits: 4,
    base_commit: { sha: submissionMerge }, merge_base_commit: { sha: submissionMerge }, commits: [
      { sha: expectedMain, commit: { message: 'Merge PR #4483' } },
      { sha: '72db875d6758c1b25747b4cc53af263b355648a5', commit: { message: 'Add pending skill' } },
      { sha: observedMain, parents: [{ sha: expectedMain }, { sha: '72db875d6758c1b25747b4cc53af263b355648a5' }],
        commit: { message: 'Merge PR #4485' } },
      { sha: head, commit: { message: 'Merge PR #4509' } },
    ] };
  const io = {
    request(path) {
      if (path === 'actions/runs/47280216926') return value.run;
      if (path === 'actions/runs/47280216926/attempts/1/jobs?per_page=100') return value.jobs;
      if (path === `contents/scripts/publish-approved-batch.mjs?ref=${value.run.head_sha}`) return { sha: value.receiverBlob };
      if (path === 'git/ref/heads/main') return { ref: 'refs/heads/main', object: { type: 'commit', sha: head } };
      if (path === `compare/${submissionMerge}...${head}?per_page=100`) return comparison;
      throw new Error(`Unexpected query ${path}`);
    },
    readJobLog: () => value.log,
  };
  value.receiverBlob = '99e203b5bf8a47478db755e2845f2653bdbf6805';
  return { input, io, value, comparison, expectedMain, observedMain, head, ref };
}

test('reconciles only the audited single-ref rejection, without rewriting the original reservations', () => {
  const { input, io, expectedMain, observedMain, head, ref } = rejectedMainFixture();
  const original = structuredClone(input);
  const result = reconcilePrepushReservations(input, io);
  assert.deepEqual(input, original);
  assert.deepEqual(result.statuses, []);
  assert.deepEqual(result.prepushSafeRefs, [ref]);
  assert.deepEqual(result.proofs, [{ kind: 'remote-main-ref-rejected', runId: 47280216926, jobId: 144863712788,
    batchId: input.digest, prNumber: 4506, merge: input.merge, outboxRef: ref,
    statusIds: [60637138625, 60637134298, 60637137408, 60637133539], expectedMain, observedMain, verifiedMain: head }]);
  assert.ok(chooseAttempt({ ...input, ...result, now: 1796365086200 }).attempt);
});

for (const [name, change] of Object.entries({
  'network timeout': v => { v.log = v.log.replace('error: failed to push', 'fatal: Connection timed out\nerror: failed to push'); },
  'unknown push outcome': v => { v.log = v.log.replace('Command failed: git push origin HEAD:main', 'Publication push outcome requires inspection'); },
  'post-push failure': v => { v.log = v.log.replace('To https://github.com/aiskillstore/marketplace', '   fc14ce2b..c0123456  HEAD -> main\nMerged callback failed for #4506: HTTP 500\nTo https://github.com/aiskillstore/marketplace'); },
  'additional ref update': v => { v.log = v.log.replace('error: failed to push', ' * [new tag]          v1 -> v1\nerror: failed to push'); },
  'unaudited execution SHA with the same receiver blob': v => { v.run.head_sha = 'a'.repeat(40); },
  'other job': v => { v.jobs.jobs[0].id++; },
  'mismatched job run': v => { v.jobs.jobs[0].run_id++; },
  'mismatched job execution SHA': v => { v.jobs.jobs[0].head_sha = 'a'.repeat(40); },
  'other batch input': v => { v.log = v.log.replace('  BATCH_ID: 5', '  BATCH_ID: 6'); },
  'additional PR in batch': v => { v.log = v.log.replace('PR_NUMBERS: 4506', 'PR_NUMBERS: 4506,4507'); },
  'different expected main': v => { v.log = v.log.replace('but expected fc14ce2b', 'but expected ac14ce2b'); },
  'different observed main': v => { v.log = v.log.replace('is at 0f590b16', 'is at 1f590b16'); },
})) {
  test(`main-ref rejection proof rejects ${name}`, () => {
    const { value, input, io } = rejectedMainFixture();
    change(value);
    assert.throws(() => reconcilePrepushReservations(input, io));
  });
}

for (const [name, change] of Object.entries({
  'other PR': ({ input }) => { input.prNumber++; },
  'different outbox': ({ input }) => {
    input.refs[0].ref = input.refs[0].ref.replace('-1', '-2');
    input.statuses.forEach(s => { s.context = s.context.replace('-1', '-2'); });
  },
  'missing bot pending status': ({ input }) => { input.statuses.pop(); },
  'different bot failure status': ({ input }) => { input.statuses[0].id++; },
  'bot evidence of a post-push failure': ({ input }) => { input.statuses[0].description = 'Batch publication partially completed; no automatic replay'; },
  'truncated history': ({ comparison }) => { comparison.total_commits++; },
  'diverged history': ({ comparison }) => { comparison.status = 'diverged'; },
  'missing expected first parent': ({ comparison }) => { comparison.commits[2].parents.reverse(); },
  'a later publication in main history': ({ comparison }) => {
    comparison.commits[3].commit.message += '\n\nAgentCrew-Publication: submission-pr-4506-9bb6f8194029e4a362ba9e7c81dce81b86f562f2-55c8d4fecbece81eb038cc6171100740981a1c26';
  },
})) {
  test(`main-ref rejection proof rejects ${name}`, () => {
    const incident = rejectedMainFixture();
    change(incident);
    assert.throws(() => reconcilePrepushReservations(incident.input, incident.io));
  });
}

// A status POST is also possible AFTER push or in the failure handler. Require
// the exact failed claim and a complete, non-divergent main readback.
function interruptedClaim(files = auditedFiles) {
  const input = reservation(), v = fixture();
  const revision = 'a'.repeat(40), main = 'c'.repeat(40), failed = 'f'.repeat(40);
  v.run.head_sha = revision;
  Object.assign(v.jobs.jobs[0], { run_id: 12, run_attempt: 1, head_sha: revision, head_branch: 'main', status: 'completed' });
  const lines = ['##[group]Run node scripts/publish-approved-batch.mjs', '  PR_NUMBERS: 11,13',
    '  BATCH_ID: ' + 'b'.repeat(64), '  REVIEWED_PART: ', '##[endgroup]',
    'HEAD is now at aaaaaaaa test', 'unexpected end of JSON input',
    `Command failed: gh api repos/aiskillstore/marketplace/statuses/${failed} --method POST --input -`,
    'unexpected end of JSON input', '', '##[error]Process completed with exit code 1.', 'Post job cleanup.'];
  const descriptions = ['Batch publication requires inspection; no automatic replay', 'Correlated publication is running',
    'Exact publication attempt failed', 'Exact publication attempt is running'];
  input.statuses.forEach((s,i) => { s.description = descriptions[i]; });
  const owner = { number: 13, merge_commit_sha: failed, head: { sha: '7'.repeat(40), ref:'submission/test', repo:v.run.head_repository },
    merged_at: '2026-12-27T01:00:00Z', base: { ref:'main' }, user: input.statuses[0].creator };
  const failedDigest = publicationIdentity(owner).digest;
  const outbox = input.refs[0].ref.replace(digest, failedDigest);
  const interrupted = input.statuses.filter(s => s.state === 'failure').map(s => ({ ...s, context: s.context.replace(digest, failedDigest) }));
  const compared = { status: 'ahead', behind_by: 0, ahead_by: 1, total_commits: 1, base_commit: { sha: revision },
    merge_base_commit: { sha: revision }, commits: [{ sha: main, commit: { message: 'unrelated merge' } }] };
  const responses = {
    'actions/runs/12': v.run, 'actions/runs/12/attempts/1/jobs?per_page=100': v.jobs,
    [`contents/scripts/publish-approved-batch.mjs?ref=${revision}`]: {sha: files['scripts/publish-approved-batch.mjs']},
    [`commits/${failed}/statuses?per_page=100`]: interrupted,
    [`commits/${failed}/pulls?per_page=100`]: [owner],
    [`git/ref/${outbox.slice(5)}`]: {ref:outbox,object:{type:'commit',sha:failed}},
    'git/ref/heads/main': {ref:'refs/heads/main', object:{type:'commit',sha:main}},
    [`compare/${revision}...${main}?per_page=100`]: compared,
  };
  const io = {
    readJobLog(id) { assert.equal(id, 34); return lines.join('\n'); },
    request(path) {
      if (path in responses) return responses[path];
      if (path.startsWith('contents/')) return laterRun(files).request(path);
      throw new Error('Unexpected ' + path);
    },
  };
  return { input, v, lines, interrupted, compared, io, owner, responses, revision };
}

test('exact interrupted status reservation frees an earlier claim, retaining its outbox and history', () => {
  const { input, io } = interruptedClaim();
  const before = structuredClone(input);
  const result = reconcilePrepushReservations(input, io);
  assert.deepEqual(result.prepushSafeRefs, [input.refs[0].ref]);
  assert.deepEqual(input, before);
  assert.equal(chooseAttempt({ ...input, ...result, now:1793986072800 }).attempt, '1793986072800-2');
});

for (const [name, change] of [
  ['published despite a failed POST', x => { x.compared.commits[0].commit.message = 'AgentCrew-Publication: submission-pr-11-already-published'; }],
  ['incomplete history', x => { x.compared.total_commits++; }],
  ['different failed head', x => { x.owner.head.sha = '0'.repeat(40); }],
  ['missing failed outbox', x => { delete x.responses[Object.keys(x.responses).find(k=>k.startsWith('git/ref/tags'))]; }],
  ['different job', x => { x.v.jobs.jobs[0].run_id++; }],
  ['missing claim', x => { x.interrupted.length = 0; }],
  ['foreign claim', x => { x.interrupted[0].creator = {id:1}; }],
  ['completed reservation', x => { x.interrupted.push({...x.interrupted[0], state:'pending'}); }],
  ['post-push status', x => { x.input.statuses[0].description = 'Batch publication partially completed; no automatic replay'; }],
  ['nonterminal error', x => { x.lines.splice(-2,0,'git push origin HEAD:main'); }],
  ['unknown push', x => { x.lines.splice(6,0,'Command failed: git push origin HEAD:main'); }],
  ['different batch member', x => { x.lines[1] = '  PR_NUMBERS: 11,14'; }],
]) test('interrupted claim rejects ' + name, () => {
  const x = interruptedClaim(); change(x);
  assert.throws(() => reconcilePrepushReservations(x.input, x.io));
});

test('only a phase-aware audited receiver can certify an arbitrary pre-push failure', () => {
  const current = JSON.parse(readFileSync(new URL('../publication-audited-executions.json', import.meta.url), 'utf8')).at(-1);
  const x = interruptedClaim(current.files);
  const workflow = readFileSync(new URL('../../.github/workflows/publish-approved-batch.yml', import.meta.url), 'utf8');
  const pin = /uses: actions\/create-github-app-token@([0-9a-f]{40})\b/.exec(workflow)[1];
  for (const step of x.v.jobs.jobs[0].steps) {
    step.name = step.name.replace(/create-github-app-token@[0-9a-f]{40}/, 'create-github-app-token@' + pin);
  }
  x.lines.splice(6, 4, 'network error');
  assert.throws(() => reconcilePrepushReservations(x.input, x.io));
  x.input.statuses[0].description = 'Batch publication stopped before push';
  assert.equal(reconcilePrepushReservations(x.input, x.io).proofs[0].kind, 'stopped-before-push');
  const ref = x.input.refs[0];
  ref.ref = ref.ref.replace('/' + attempt, '/v2/' + merge + '/' + x.revision + '/' + attempt);
  ref.object.sha = x.revision;
  const result = reconcilePrepushReservations(x.input, x.io);
  assert.deepEqual(result.prepushSafeRefs, [ref.ref]);
  assert.ok(chooseAttempt({ ...x.input, ...result, now:1793986072800 }).attempt);
  const wrong = structuredClone(x.input);
  wrong.refs[0].object.sha = 'c'.repeat(40);
  wrong.refs[0].ref = ref.ref.replace(x.revision, wrong.refs[0].object.sha);
  assert.throws(() => reconcilePrepushReservations(wrong, x.io), /receiver revision/);
  x.compared.commits[0].commit.message = 'AgentCrew-Publication: submission-pr-11-published';
  assert.throws(() => reconcilePrepushReservations(x.input, x.io));
  const old = interruptedClaim();
  old.input.statuses[0].description = x.input.statuses[0].description;
  assert.throws(() => reconcilePrepushReservations(old.input, old.io));
});

test('batch evidence reuse never freezes authority or transfers a PR decision', async () => {
  const { batchEvidenceReader } = await import('../publication-prepush-recovery.mjs');
  const value = fixture(), source = readers(value);
  let logs = 0, calls = 0;
  const io = batchEvidenceReader({
    request(path) {
      if (path.startsWith('actions/') || path.startsWith('contents/')) return source.request(path);
      return ++calls;
    },
    readJobLog(id) {
      if (++logs === 1) throw Error('read unavailable');
      return source.readJobLog(id);
    },
  });
  const row = reservation();
  assert.throws(() => reconcilePrepushReservations(row, io), /unavailable/);
  assert.equal(reconcilePrepushReservations(row, io).proofs.length, 1);
  assert.throws(() => reconcilePrepushReservations({ ...row, prNumber: 14 }, io), /Unbound PR input/);
  assert.equal(logs, 2);
  value.run.run_attempt++;
  assert.throws(() => reconcilePrepushReservations(row, io), /prior attempts/);
  for (const path of ['git/ref/heads/main', 'git/ref/tags/x', 'commits/x/statuses?per_page=100']) {
    assert.notEqual(io.request(path), io.request(path));
  }
  const compare = 'compare/' + 'a'.repeat(40) + '...' + 'b'.repeat(40) + '?per_page=100';
  assert.equal(io.request(compare), io.request(compare));
  assert.notEqual(io.request(compare), io.request(compare.replace(/b{40}/, 'c'.repeat(40))));
});
