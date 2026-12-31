import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { recoveryPlan } from '../prepare-sync-recovery.mjs';
import { verifySubmissionRecovery } from '../reconcile-submission-sync.mjs';
import { partIdentity } from '../reviewed-publication-parts.mjs';
import * as batchRecovery from '../batch-provider-recovery.mjs';

const repo = 'aiskillstore/marketplace';
const submissionId = '59fba2da-6f0a-475c-a554-2497715d197e';
const prNumber = 5080;
const baseSha = '1'.repeat(40);
const headSha = '2'.repeat(40);
const mergeSha = '3'.repeat(40);
const part1Sha = '4'.repeat(40);
const interveningSha = '5'.repeat(40);
const part2Sha = '6'.repeat(40);
const currentMainSha = '7'.repeat(40);
const treeSha = '8'.repeat(40);
const blobSha = '9'.repeat(40);

const totalSkills = 110;
const allPendingRoots = Array.from({ length: totalSkills }, (_, i) => `pending/ahmedbsahar/skill-${String(i).padStart(3, '0')}`);
const part1PendingRoots = allPendingRoots.slice(0, 64);
const part2PendingRoots = allPendingRoots.slice(64);
const publishedPath = root => root.replace(/^pending\//, 'skills/');
const slugOf = root => root.replace(/^(?:pending|skills)\//, '').replace('/', '-');
const allSlugs = allPendingRoots.map(slugOf).sort();
const part1Slugs = part1PendingRoots.map(slugOf).sort();
const part2Slugs = part2PendingRoots.map(slugOf).sort();
const failedSlugs = part2Slugs.slice(14, 19); // 5 source-gate failures
const syncedSlugs = part2Slugs.filter(slug => !failedSlugs.includes(slug)); // 41 already written

const approvalStub = { number: prNumber, head: headSha, merge: mergeSha, skills: totalSkills };
const part1Id = partIdentity(approvalStub, '1');
const part2Id = partIdentity(approvalStub, '2');

function reportFor(pendingRoot) {
  const slug = slugOf(pendingRoot);
  const content_hash = createHash('sha256').update(`content:${slug}`).digest('hex');
  const tree_hash = createHash('sha256').update(`tree:${slug}`).digest('hex');
  return { meta: { slug, content_hash, tree_hash } };
}

function makeFixture({
  part = '2',
  isPartialSync = true,
  mutator,
} = {}) {
  const isPart2 = part === '2';
  const activeSha = isPart2 ? part2Sha : part1Sha;
  const activeBefore = isPart2 ? interveningSha : mergeSha;
  const activeBaselineSha = isPart2 ? part1Sha : baseSha;
  const activeId = isPart2 ? part2Id : part1Id;
  const activePendingRoots = isPart2 ? part2PendingRoots : part1PendingRoots;
  const activeSlugs = isPart2 ? part2Slugs : part1Slugs;
  const activeFailed = isPart2 ? failedSlugs : part1Slugs.slice(0, 5);
  const activeSynced = activeSlugs.filter(s => !activeFailed.includes(s));
  const publisherRunId = isPart2 ? 52660207471 : 52652408420;
  const failedRunId = isPart2 ? 52660423631 : 52652681009;
  const failedJobId = 162967106713;
  const recoveryRunId = 53000000001;
  const attemptSuffix1 = '1798593203953-1';
  const attemptSuffix2 = '1798596551218-1';
  const activeAttemptSuffix = isPart2 ? attemptSuffix2 : attemptSuffix1;

  const state = {
    part,
    failedRunId,
    recoveryRunId,
    publisherRunId,
    currentMainSha,
    env: {
      GITHUB_RUN_ID: String(recoveryRunId),
      GITHUB_RUN_ATTEMPT: '1',
      GITHUB_SHA: currentMainSha,
      GITHUB_REF: 'refs/heads/main',
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      GITHUB_REPOSITORY: repo,
    },
    failedRun: {
      id: failedRunId,
      run_attempt: 1,
      event: 'push',
      status: 'completed',
      conclusion: 'failure',
      head_sha: activeSha,
      head_branch: 'main',
      head_repository: { full_name: repo },
      path: '.github/workflows/sync-to-supabase.yml',
      created_at: '2026-12-30T02:09:23Z',
    },
    baselineRun: {
      id: 52652681000,
      run_attempt: 1,
      event: 'push',
      status: 'completed',
      conclusion: 'success',
      head_sha: activeBaselineSha,
      head_branch: 'main',
      head_repository: { full_name: repo },
      path: '.github/workflows/sync-to-supabase.yml',
      created_at: '2026-12-30T01:13:42Z',
    },
    extraPushRuns: [],
    dispatchRuns: [],
    recoveryRun: {
      id: recoveryRunId,
      run_attempt: 1,
      event: 'workflow_dispatch',
      status: 'completed',
      conclusion: 'success',
      head_sha: currentMainSha,
      head_branch: 'main',
      head_repository: { full_name: repo },
      path: '.github/workflows/sync-to-supabase.yml',
      display_title: `Recover provider sync ${failedRunId}`,
      created_at: '2026-12-31T13:00:00Z',
    },
    originalJobs: {
      total_count: 1,
      jobs: [{
        id: failedJobId,
        name: 'sync',
        conclusion: 'failure',
        steps: [
          { name: 'Wait for authoritative publication completion', conclusion: 'success' },
          { name: 'Sync skills to Supabase', conclusion: 'failure' },
          { name: 'Upload provider-complete synced slugs artifact', conclusion: 'skipped' },
          { name: 'Notify skillstore - Published submissions', conclusion: 'skipped' },
          { name: 'Record durable publication provider result', conclusion: 'success' },
        ],
      }],
    },
    recoveryJobs: {
      total_count: 3,
      jobs: [
        {
          id: 9001,
          name: 'sync',
          conclusion: 'success',
          steps: [
            { name: 'Validate trusted sync correlation', conclusion: 'success' },
            { name: 'Sync skills to Supabase', conclusion: 'success' },
            { name: 'Upload provider-complete synced slugs artifact', conclusion: 'success' },
            { name: 'Read back reviewed part from the provider', conclusion: 'success' },
            { name: 'Notify skillstore - Published submissions', conclusion: isPart2 ? 'success' : 'skipped' },
            { name: 'Verify complete reviewed submission callback', conclusion: isPart2 ? 'success' : 'skipped' },
          ],
        },
        { id: 9002, name: 'calculate-scores', conclusion: 'success', steps: [] },
        { id: 9003, name: 'cache-invalidate', conclusion: 'success', steps: [] },
      ],
    },
    commit: {
      sha: activeSha,
      parents: [{ sha: activeBefore }],
      message: `Approve reviewed skills for PR #${prNumber} (part ${part}/2)\n\nAgentCrew-Publication: ${activeId.correlation}`,
    },
    pr: {
      number: prNumber,
      merged: true,
      merge_commit_sha: mergeSha,
      base: { ref: 'main', sha: baseSha, repo: { full_name: repo } },
      head: { ref: `submission/creative-studio-ai-skills-${submissionId}`, sha: headSha, repo: { full_name: repo } },
      user: { id: 254047988, login: 'ai-skill-store[bot]' },
      body: `## Approved Skill Submission\n\n**Submission ID**: \`${submissionId}\`\n`,
    },
    part1Publisher: {
      id: 52652408420,
      run_attempt: 1,
      event: 'workflow_dispatch',
      status: 'completed',
      conclusion: 'success',
      head_sha: mergeSha,
      head_branch: 'main',
      head_repository: { full_name: repo },
      path: '.github/workflows/publish-approved-batch.yml',
      display_title: `Publication batch ${part1Id.digest}`,
    },
    part2Publisher: {
      id: 52660207471,
      run_attempt: 1,
      event: 'workflow_dispatch',
      status: 'completed',
      conclusion: 'success',
      head_sha: interveningSha,
      head_branch: 'main',
      head_repository: { full_name: repo },
      path: '.github/workflows/publish-approved-batch.yml',
      display_title: `Publication batch ${part2Id.digest}`,
    },
    part1SyncRun: {
      id: 52652681009,
      run_attempt: 1,
      event: 'push',
      status: 'completed',
      conclusion: 'success',
      head_sha: part1Sha,
      head_branch: 'main',
      head_repository: { full_name: repo },
      path: '.github/workflows/sync-to-supabase.yml',
      created_at: '2026-12-30T01:13:42Z',
    },
    statuses: [
      ...(isPart2 ? [
        {
          context: `agentcrew/publication/${part1Id.digest}`,
          state: 'success',
          description: 'Correlated provider sync completed',
          target_url: `https://github.com/${repo}/actions/runs/52652408420`,
          creator: { id: 41898282, login: 'github-actions[bot]' },
        },
        {
          context: `agentcrew/publication-attempt/${part1Id.digest}/${attemptSuffix1}`,
          state: 'success',
          description: `Published part commit ${part1Sha}`,
          target_url: `https://github.com/${repo}/actions/runs/52652408420`,
          creator: { id: 254047988, login: 'ai-skill-store[bot]' },
        },
      ] : []),
      {
        context: `agentcrew/publication/${activeId.digest}`,
        state: 'failure',
        description: 'Correlated provider sync failed; inspection required',
        target_url: `https://github.com/${repo}/actions/runs/${publisherRunId}`,
        creator: { id: 41898282, login: 'github-actions[bot]' },
      },
      {
        context: `agentcrew/publication-attempt/${activeId.digest}/${activeAttemptSuffix}`,
        state: 'success',
        description: `Published part commit ${activeSha}`,
        target_url: `https://github.com/${repo}/actions/runs/${publisherRunId}`,
        creator: { id: 254047988, login: 'ai-skill-store[bot]' },
      },
    ],
    pushCommitStatuses: [],
    outboxRefs: {
      [part1Id.digest]: [{
        ref: `refs/tags/agentcrew-dispatch-outbox/publication/${part1Id.digest}/v2/${mergeSha}/${mergeSha}/${attemptSuffix1}`,
        object: { sha: mergeSha, type: 'commit' },
      }],
      [part2Id.digest]: [{
        ref: `refs/tags/agentcrew-dispatch-outbox/publication/${part2Id.digest}/v2/${mergeSha}/${interveningSha}/${attemptSuffix2}`,
        object: { sha: interveningSha, type: 'commit' },
      }],
    },
    log: [
      `2026-12-30T02:10:28.000Z || grep -q '✗ Error syncing ' "$OUTPUT_FILE"; then`,
      ...activeSynced.map(s => `2026-12-30T02:11:00.000Z ✓ Synced: ${s}`),
      ...activeFailed.map(s => `2026-12-30T02:16:59.000Z ✗ Error syncing ${s}: Source distribution is suppressed or could not be verified`),
      `2026-12-30T02:21:19.834Z ℹ Sync complete: ${activeSynced.length} synced, ${activeFailed.length} errors`,
    ].join('\n'),
    gitOverrides: {},
    treeAtCurrent: Object.fromEntries(activePendingRoots.map(r => [publishedPath(r), treeSha])),
    diffBaselineToParentSkills: '',
    diffHeadToCurrentSkills: '',
    recoveryArtifactSlugs: [...activeSlugs],
    part1ArtifactSlugs: [...part1Slugs],
    providerSkills: new Map(),
    providerArtifacts: new Map(),
    submissionRow: isPartialSync
      ? {
          id: submissionId,
          status: isPart2 ? 'approved' : 'pr_created',
          pr_number: prNumber,
          workflow_run_id: isPart2 ? publisherRunId : 52650000000,
          published_at: null,
          published_skill_slugs: null,
        }
      : {
          id: submissionId,
          status: isPart2 ? 'published' : 'pr_created',
          pr_number: prNumber,
          workflow_run_id: publisherRunId,
          published_at: isPart2 ? '2026-12-31T13:10:00Z' : null,
          published_skill_slugs: isPart2 ? [...allSlugs] : null,
        },
  };

  // Seed provider rows: part 1 always present if recovering part 2; active part has synced rows (or all rows after recovery).
  const seedSkill = (pendingRoot, commitSha) => {
    const root = publishedPath(pendingRoot);
    const { meta } = reportFor(pendingRoot);
    const skillId = `skill-${meta.slug}`;
    const artifactId = `art-${meta.slug}`;
    state.providerSkills.set(meta.slug, [{
      id: skillId,
      slug: meta.slug,
      status: 'approved',
      distribution_state: 'active',
      plugin_path: root,
      marketplace_commit_sha: commitSha,
      content_hash: meta.content_hash,
      tree_hash: meta.tree_hash,
      current_artifact_version_id: artifactId,
      artifact_revision: 1,
    }]);
    state.providerArtifacts.set(artifactId, [{
      id: artifactId,
      skill_id: skillId,
      source_path: root,
      marketplace_commit_sha: commitSha,
      content_hash: meta.content_hash,
      tree_hash: meta.tree_hash,
      artifact_revision: 1,
      snapshot_status: 'exact',
    }]);
    state.providerArtifacts.set(root, state.providerArtifacts.get(artifactId));
  };

  if (isPart2) for (const r of part1PendingRoots) seedSkill(r, part1Sha);
  for (const r of activePendingRoots) {
    const slug = slugOf(r);
    if (!isPartialSync || activeSynced.includes(slug)) seedSkill(r, activeSha);
  }

  if (mutator) mutator(state);

  const request = path => {
    if (path === `actions/runs/${state.failedRun.id}`) return state.failedRun;
    if (path === `actions/runs/${state.recoveryRun.id}`) return state.recoveryRun;
    if (path === `actions/runs/${state.part1Publisher.id}`) return state.part1Publisher;
    if (path === `actions/runs/${state.part2Publisher.id}`) return state.part2Publisher;
    if (path === `actions/runs/${state.failedRun.id}/attempts/${state.failedRun.run_attempt}/jobs?per_page=100`) return state.originalJobs;
    if (path === `actions/runs/${state.recoveryRun.id}/attempts/${state.recoveryRun.run_attempt}/jobs?per_page=100`) return state.recoveryJobs;
    if (path === 'actions/workflows/sync-to-supabase.yml/runs?per_page=100') {
      return { workflow_runs: [...state.extraPushRuns, state.failedRun, state.baselineRun] };
    }
    if (path.startsWith('actions/workflows/sync-to-supabase.yml/runs?event=workflow_dispatch&created=')) {
      return { total_count: state.dispatchRuns.length, workflow_runs: state.dispatchRuns };
    }
    if (path === `actions/workflows/sync-to-supabase.yml/runs?branch=main&event=push&head_sha=${part1Sha}&per_page=2`) {
      return { total_count: 1, workflow_runs: [state.part1SyncRun] };
    }
    if (path === `git/commits/${activeSha}`) return state.commit;
    if (path === `pulls/${prNumber}`) return state.pr;
    if (path.startsWith(`commits/${mergeSha}/statuses?per_page=100`)) {
      return path.endsWith('page=2') ? [] : state.statuses;
    }
    if (path.startsWith(`commits/${activeSha}/statuses?per_page=100`)) {
      return path.endsWith('page=2') ? [] : state.pushCommitStatuses;
    }
    if (path.startsWith('git/matching-refs/tags/agentcrew-dispatch-outbox/publication/')) {
      const digest = path.split('/').at(-2);
      return state.outboxRefs[digest] ?? [];
    }
    throw new Error(`Unexpected API request: ${path}`);
  };

  const gitRead = args => {
    if (state.gitOverrides.custom) {
      const overridden = state.gitOverrides.custom(args);
      if (overridden !== undefined) return overridden;
    }
    if (args[0] === 'fetch' || args[0] === 'merge-base') return '';
    if (args[0] === 'cat-file' && args[1] === '-p' && args[2] === mergeSha) {
      return `tree ${treeSha}\nparent ${baseSha}\nparent ${headSha}\n\nmerged`;
    }
    if (args[0] === 'show' && args[1] === '-s' && args[2] === '--format=%P') {
      if (args[3] === mergeSha) return `${baseSha} ${headSha}`;
      if (args[3] === part1Sha) return mergeSha;
      if (args[3] === part2Sha) return interveningSha;
    }
    if (args[0] === 'show' && args[1] === '-s' && args[2] === '--format=%B') {
      if (args[3] === headSha) return `Add 110 pending skills [submission: ${submissionId}]`;
      if (args[3] === part1Sha) return `Approve reviewed skills for PR #${prNumber} (part 1/2)\n\nAgentCrew-Publication: ${part1Id.correlation}`;
      if (args[3] === part2Sha) return state.commit.message;
    }
    if (args[0] === 'show' && args[1]?.endsWith('/skill-report.json')) {
      const [, fullPath] = args[1].split(':');
      const pendingRoot = fullPath.replace(/^skills\//, 'pending/').replace(/\/skill-report\.json$/, '');
      return JSON.stringify(reportFor(pendingRoot));
    }
    if (args[0] === 'diff' && args.includes('--raw')) {
      return allPendingRoots.flatMap(r => [
        `:000000 100644 ${'0'.repeat(40)} ${blobSha} A\0${r}/SKILL.md\0`,
        `:000000 100644 ${'0'.repeat(40)} ${blobSha} A\0${r}/skill-report.json\0`,
      ]).join('');
    }
    if (args[0] === 'diff' && args.includes('--name-only') && args.includes('--') && args.at(-1) === 'skills/') {
      const [from, to] = args.slice(-4, -2);
      if (from === activeBaselineSha && to === activeBefore) return state.diffBaselineToParentSkills;
      if (from === activeSha && to === state.currentMainSha) return state.diffHeadToCurrentSkills;
      if (from === activeBefore && to === activeSha) {
        const paths = activePendingRoots.flatMap(r => [`${publishedPath(r)}/SKILL.md`, `${publishedPath(r)}/skill-report.json`]);
        return args.includes('-z') ? `${paths.join('\0')}\0` : paths.join('\n');
      }
    }
    if (args[0] === 'diff' && args.includes('--name-only') && args.includes('-z')) {
      const [from, to] = args.slice(-2);
      const selected = to === part1Sha ? part1PendingRoots : part2PendingRoots;
      return selected.flatMap(r => [
        `${r}/SKILL.md`, `${r}/skill-report.json`,
        `${publishedPath(r)}/SKILL.md`, `${publishedPath(r)}/skill-report.json`,
      ]).join('\0') + '\0';
    }
    if (args[0] === 'ls-tree') {
      const ref = args[1];
      const requested = args.slice(3);
      if (ref === baseSha) return '';
      if (ref === mergeSha || ref === headSha) {
        return allPendingRoots.filter(r => requested.includes(r)).map(r => `040000 tree ${treeSha}\t${r}`).join('\n');
      }
      if (ref === part1Sha || ref === interveningSha) {
        const present = new Set([...part1PendingRoots.map(publishedPath), ...part2PendingRoots]);
        return requested.filter(p => present.has(p)).map(p => `040000 tree ${treeSha}\t${p}`).join('\n');
      }
      if (ref === part2Sha) {
        const present = new Set(allPendingRoots.map(publishedPath));
        return requested.filter(p => present.has(p)).map(p => `040000 tree ${treeSha}\t${p}`).join('\n');
      }
    }
    if (args[0] === 'rev-parse') {
      const spec = args[1];
      if (spec === `${part1Sha}^`) return mergeSha;
      if (spec === `${part2Sha}^`) return interveningSha;
      const [ref, path] = spec.split(':');
      if (ref === headSha && path.startsWith('pending/')) return treeSha;
      if (ref === activeSha && path.startsWith('skills/')) return treeSha;
      if (ref === state.currentMainSha && path.startsWith('skills/')) return state.treeAtCurrent[path] ?? treeSha;
    }
    throw new Error(`Unexpected git args: ${JSON.stringify(args)}`);
  };

  const readProvider = async (table, filter) => {
    if (table === 'submissions') return state.submissionRow ? [state.submissionRow] : [];
    if (table === 'skills') return state.providerSkills.get(filter[1]) ?? [];
    if (table === 'skill_artifact_versions') return state.providerArtifacts.get(filter[1]) ?? [];
    throw new Error(`Unexpected provider read: ${table}`);
  };

  const readRaw = endpoint => {
    if (endpoint === `repos/${repo}/actions/jobs/${failedJobId}/logs`) return Buffer.from(state.log, 'utf8');
    throw new Error(`Unexpected raw read: ${endpoint}`);
  };

  const readArtifact = runId => {
    if (runId === state.part1SyncRun.id) return state.part1ArtifactSlugs;
    if (runId === state.recoveryRun.id) return state.recoveryArtifactSlugs;
    throw new Error(`Unexpected artifact read: ${runId}`);
  };

  return { state, deps: { request, gitRead, readProvider, readRaw, readArtifact, env: state.env } };
}

test('reviewed-part trailer matches only -part-N trailers and rejects non-part or malformed ones', () => {
  assert.equal(typeof batchRecovery.reviewedPartTrailer, 'function', 'reviewedPartTrailer must be exported');
  assert.deepEqual(
    batchRecovery.reviewedPartTrailer(`Approve reviewed skills for PR #5080 (part 2/2)\n\nAgentCrew-Publication: ${part2Id.correlation}`),
    { correlation: part2Id.correlation, number: prNumber, head: headSha, merge: mergeSha, part: '2' },
  );
  assert.equal(batchRecovery.reviewedPartTrailer(`Publish\n\nAgentCrew-Publication: submission-pr-5080-${headSha}-${mergeSha}`), null);
  assert.equal(batchRecovery.reviewedPartTrailer(`Publish\n\nAgentCrew-Publication: submission-pr-5080-${headSha}-${mergeSha}-part-0`), null);
  assert.equal(batchRecovery.reviewedPartTrailer(
    `AgentCrew-Publication: ${part1Id.correlation}\nAgentCrew-Publication: ${part2Id.correlation}`,
  ), null);
});

test('non-part single-PR recovery still enforces the strict 25-skill limit (46 skills rejected)', () => {
  const make26 = count => {
    const roots = Array.from({ length: count }, (_, i) => `skills/owner/s-${String(i).padStart(2, '0')}`);
    return {
      run: { id: 1, event: 'push', status: 'completed', conclusion: 'failure', head_sha: 'a'.repeat(40), path: '.github/workflows/sync-to-supabase.yml', head_branch: 'main', head_repository: { full_name: repo } },
      latestPush: { id: 1 },
      jobs: { total_count: 1, jobs: [{ steps: [{ name: 'Wait for authoritative publication completion', conclusion: 'success' }, { name: 'Sync skills to Supabase', conclusion: 'failure' }] }] },
      files: roots.flatMap(r => [{ path: `${r}/SKILL.md`, filename: `${r}/SKILL.md`, status: 'added' }, { path: `${r}/skill-report.json`, filename: `${r}/skill-report.json`, status: 'added' }]),
      reports: roots.map(r => ({ root: r, meta: { slug: r.slice(7).replace('/', '-'), content_hash: 'c'.repeat(64), tree_hash: 'd'.repeat(64) } })),
      trees: roots.map(r => ({ root: r, published: 'b'.repeat(40), current: 'b'.repeat(40), approved: 'b'.repeat(40) })),
      approvals: [{ merged: true, base: { ref: 'main', repo: { full_name: repo } }, head: { ref: 'submission/demo', sha: 'e'.repeat(40), repo: { full_name: repo } }, merge_commit_sha: 'f'.repeat(40), user: { id: 254047988, login: 'ai-skill-store[bot]' } }],
    };
  };
  for (const count of [26, 46]) {
    const e = make26(count);
    assert.throws(() => recoveryPlan({ ...e, files: e.files.map(f => ({ path: f.path, status: 'A' })) }), /oversized|25/);
    const req = ['Sync skills to Supabase', 'Upload provider-complete synced slugs artifact', 'Reconcile durable security change events', 'Notify skillstore - Published submissions'];
    assert.throws(() => verifySubmissionRecovery({
      push: { ...e.run, run_attempt: 1, created_at: '2026-10-01T00:00:00Z' },
      recovery: { ...e.run, id: 2, run_attempt: 1, event: 'workflow_dispatch', conclusion: 'success', created_at: '2026-10-01T01:00:00Z' },
      baseline: { head_sha: '0'.repeat(40), conclusion: 'success' },
      commit: { parents: [{ sha: 'f'.repeat(40) }], message: `Publish\n\nAgentCrew-Publication: submission-pr-1-${'e'.repeat(40)}-${'f'.repeat(40)}` },
      pr: { ...e.approvals[0], number: 1 },
      files: e.files,
      reports: e.reports,
      slugs: e.reports.map(r => r.meta.slug),
      originalJobs: e.jobs,
      recoveryJobs: { total_count: 3, jobs: [{ name: 'sync', conclusion: 'success', steps: req.map(name => ({ name, conclusion: 'success' })) }, { name: 'calculate-scores', conclusion: 'success' }, { name: 'cache-invalidate', conclusion: 'success' }] },
    }), /oversized|25/);
  }
});

test('reviewed part 2/2 (46 skills: 41 written + 5 source-gate errors) prepares partial reuse and reconciles with full 110-skill callback', async t => {
  assert.equal(typeof batchRecovery.prepareReviewedPart, 'function', 'prepareReviewedPart must be exported');
  assert.equal(typeof batchRecovery.reconcileReviewedPart, 'function', 'reconcileReviewedPart must be exported');
  const tmp = mkdtempSync(join(process.cwd(), '.reviewed-part-test-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));

  const outFile = join(tmp, 'prepare.out');
  const planFile = join(tmp, 'batch-recovery-plan.json');
  const prep = makeFixture({ part: '2', isPartialSync: true });
  prep.deps.env.GITHUB_OUTPUT = outFile;
  await batchRecovery.prepareReviewedPart(String(prep.state.failedRunId), { ...prep.deps, planFile });

  const outText = readFileSync(outFile, 'utf8');
  const outputs = Object.fromEntries(outText.trim().split('\n').map(line => {
    const i = line.indexOf('=');
    return [line.slice(0, i), line.slice(i + 1)];
  }));
  assert.equal(outputs.sync_commit_sha, part2Sha);
  assert.equal(outputs.provider_mode, 'partial-batch');
  assert.equal(outputs.provider_complete, 'false');
  assert.equal(outputs.batch_recovery, 'false');
  assert.equal(outputs.reviewed_pr, String(prNumber));
  assert.equal(outputs.reviewed_part, '2');
  assert.equal(outputs.reviewed_final, 'true');
  assert.deepEqual(outputs.recovery_slugs.split(',').sort(), part2Slugs);
  assert.deepEqual(outputs.batch_reused_slugs.split(',').sort(), syncedSlugs);
  assert.deepEqual(outputs.batch_pending_paths.split(' ').sort(), failedSlugs.map(s => s.replace(/^ahmedbsahar-/, 'ahmedbsahar/')).sort());

  const savedPlan = JSON.parse(readFileSync(planFile, 'utf8'));
  assert.equal(savedPlan.reports.length, 46);
  assert.deepEqual(savedPlan.callbacks, [{ submission_id: submissionId, skill_slugs: allSlugs }]);
  assert.equal(savedPlan.callbacks[0].skill_slugs.length, 110);

  const recOut = join(tmp, 'reconcile.out');
  const rec = makeFixture({ part: '2', isPartialSync: false });
  rec.deps.env.GITHUB_OUTPUT = recOut;
  await batchRecovery.reconcileReviewedPart(String(rec.state.failedRunId), rec.state.recoveryRun, rec.deps);
  assert.equal(readFileSync(recOut, 'utf8').trim(), `publication_sha=${part2Sha}`);
});

test('non-final reviewed part (part 1/2) prepares without final callback and reconciles without published submission', async t => {
  const tmp = mkdtempSync(join(process.cwd(), '.reviewed-part1-test-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const outFile = join(tmp, 'prepare.out');
  const planFile = join(tmp, 'plan.json');
  const prep = makeFixture({ part: '1', isPartialSync: true });
  prep.deps.env.GITHUB_OUTPUT = outFile;
  await batchRecovery.prepareReviewedPart(String(prep.state.failedRunId), { ...prep.deps, planFile });
  const outText = readFileSync(outFile, 'utf8');
  assert.match(outText, /^reviewed_part=1$/m);
  assert.match(outText, /^reviewed_final=false$/m);
  assert.deepEqual(JSON.parse(readFileSync(planFile, 'utf8')).callbacks, []);

  const recOut = join(tmp, 'reconcile.out');
  const rec = makeFixture({ part: '1', isPartialSync: false });
  rec.deps.env.GITHUB_OUTPUT = recOut;
  await batchRecovery.reconcileReviewedPart(String(rec.state.failedRunId), rec.state.recoveryRun, rec.deps);
  assert.equal(readFileSync(recOut, 'utf8').trim(), `publication_sha=${part1Sha}`);
});

test('counterexample 1 (wrong batch): rejects wrong part, publisher, PR, trailer, missing prior part or unrelated skills diff', async t => {
  const tmp = mkdtempSync(join(process.cwd(), '.ce1-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const cases = [
    s => { s.commit.message = `Part 3\n\nAgentCrew-Publication: submission-pr-${prNumber}-${headSha}-${mergeSha}-part-3`; },
    s => { s.commit.message = `No part\n\nAgentCrew-Publication: submission-pr-${prNumber}-${headSha}-${mergeSha}`; },
    s => { s.part2Publisher.display_title = 'Publication batch ' + '0'.repeat(64); },
    s => { s.part2Publisher.path = '.github/workflows/on-pr-merge.yml'; },
    s => { s.pr.merged = false; },
    s => { s.pr.user.id = 999; },
    s => { s.pr.body = 'No submission id'; },
    s => { s.diffBaselineToParentSkills = 'skills/other/unrelated/SKILL.md'; },
    s => { s.outboxRefs[part2Id.digest] = []; },
    s => { s.part1SyncRun.conclusion = 'failure'; },
    s => { s.part1ArtifactSlugs = part1Slugs.slice(1); },
  ];
  for (const mutate of cases) {
    const f = makeFixture({ part: '2', isPartialSync: true, mutator: mutate });
    f.deps.env.GITHUB_OUTPUT = join(tmp, 'out');
    await assert.rejects(batchRecovery.prepareReviewedPart(String(f.state.failedRunId), { ...f.deps, planFile: join(tmp, 'p.json') }));
  }
});

test('counterexample 2 (suppressed source): rejects withdrawn/erased/non-approved rows in part 2, orphan missing rows, or withdrawn part 1 rows', async t => {
  const tmp = mkdtempSync(join(process.cwd(), '.ce2-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const mutations = [
    s => { s.providerSkills.get(syncedSlugs[0])[0].distribution_state = 'withdrawn'; },
    s => { s.providerSkills.get(syncedSlugs[0])[0].distribution_state = 'erased'; },
    s => { s.providerSkills.get(syncedSlugs[0])[0].status = 'pending'; },
    s => { s.providerSkills.set(failedSlugs[0], [{ id: 'tomb', slug: failedSlugs[0], status: 'approved', distribution_state: 'withdrawn' }]); },
    s => { s.providerArtifacts.set(publishedPath(part2PendingRoots[14]), [{ id: 'orphan' }]); },
    s => { s.providerSkills.get(part1Slugs[0])[0].distribution_state = 'withdrawn'; },
  ];
  for (const mutate of mutations) {
    const f = makeFixture({ part: '2', isPartialSync: true, mutator: mutate });
    f.deps.env.GITHUB_OUTPUT = join(tmp, 'out');
    await assert.rejects(batchRecovery.prepareReviewedPart(String(f.state.failedRunId), { ...f.deps, planFile: join(tmp, 'p.json') }));
  }
  const recWithdrawn = makeFixture({
    part: '2',
    isPartialSync: false,
    mutator: s => { s.providerSkills.get(part1Slugs[0])[0].distribution_state = 'withdrawn'; },
  });
  recWithdrawn.deps.env.GITHUB_OUTPUT = join(tmp, 'rec-out');
  await assert.rejects(batchRecovery.reconcileReviewedPart(String(recWithdrawn.state.failedRunId), recWithdrawn.state.recoveryRun, recWithdrawn.deps));
});

test('counterexample 3 (directory content drift): rejects changed skills/ after failure or drifted tree SHA', async t => {
  const tmp = mkdtempSync(join(process.cwd(), '.ce3-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  for (const mutate of [
    s => { s.diffHeadToCurrentSkills = `${publishedPath(part2PendingRoots[0])}/SKILL.md`; },
    s => { s.treeAtCurrent[publishedPath(part2PendingRoots[0])] = 'f'.repeat(40); },
    s => {
      s.gitOverrides.custom = args => {
        if (args[0] === 'rev-parse' && args[1] === `${headSha}:${part2PendingRoots[0]}`) return 'e'.repeat(40);
      };
    },
  ]) {
    const prep = makeFixture({ part: '2', isPartialSync: true, mutator: mutate });
    prep.deps.env.GITHUB_OUTPUT = join(tmp, 'out');
    await assert.rejects(batchRecovery.prepareReviewedPart(String(prep.state.failedRunId), { ...prep.deps, planFile: join(tmp, 'p.json') }));
    const rec = makeFixture({ part: '2', isPartialSync: false, mutator: mutate });
    rec.deps.env.GITHUB_OUTPUT = join(tmp, 'rec-out');
    await assert.rejects(batchRecovery.reconcileReviewedPart(String(rec.state.failedRunId), rec.state.recoveryRun, rec.deps));
  }
});

test('counterexample 4 (newer push exists): rejects both prepare and reconcile when a newer push sync occurred', async t => {
  const tmp = mkdtempSync(join(process.cwd(), '.ce4-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const addNewerPush = s => {
    s.extraPushRuns.push({
      ...s.failedRun,
      id: s.failedRun.id + 100,
      head_sha: currentMainSha,
      conclusion: 'success',
      created_at: '2026-12-31T00:00:00Z',
    });
  };
  const prep = makeFixture({ part: '2', isPartialSync: true, mutator: addNewerPush });
  prep.deps.env.GITHUB_OUTPUT = join(tmp, 'out');
  await assert.rejects(batchRecovery.prepareReviewedPart(String(prep.state.failedRunId), { ...prep.deps, planFile: join(tmp, 'p.json') }), /newer provider push/);

  const rec = makeFixture({ part: '2', isPartialSync: false, mutator: addNewerPush });
  rec.deps.env.GITHUB_OUTPUT = join(tmp, 'rec-out');
  await assert.rejects(batchRecovery.reconcileReviewedPart(String(rec.state.failedRunId), rec.state.recoveryRun, rec.deps), /newer provider push/);
});

test('counterexample 5 (written count mismatch): rejects log vs part count mismatch or Supabase count vs log mismatch', async t => {
  const tmp = mkdtempSync(join(process.cwd(), '.ce5-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const mutations = [
    // Only 40 in Supabase while log says 41 synced, 5 errors
    s => {
      s.providerSkills.delete(syncedSlugs[0]);
      s.providerArtifacts.delete(publishedPath(part2PendingRoots[0]));
    },
    // 42 in Supabase while log says 41 synced, 5 errors
    s => {
      const extraRoot = part2PendingRoots[14];
      const { meta } = reportFor(extraRoot);
      const skillId = `skill-${meta.slug}`;
      const artId = `art-${meta.slug}`;
      s.providerSkills.set(meta.slug, [{
        id: skillId, slug: meta.slug, status: 'approved', distribution_state: 'active',
        plugin_path: publishedPath(extraRoot), marketplace_commit_sha: part2Sha,
        content_hash: meta.content_hash, tree_hash: meta.tree_hash,
        current_artifact_version_id: artId, artifact_revision: 1,
      }]);
      s.providerArtifacts.set(artId, [{
        id: artId, skill_id: skillId, source_path: publishedPath(extraRoot),
        marketplace_commit_sha: part2Sha, content_hash: meta.content_hash,
        tree_hash: meta.tree_hash, artifact_revision: 1, snapshot_status: 'exact',
      }]);
    },
    // Log summary disagrees (40 synced, 5 errors instead of 41 synced, 5 errors)
    s => { s.log = s.log.replace('41 synced, 5 errors', '40 synced, 5 errors'); },
    // Log omits one synced receipt (40 synced lines + 5 errors != 46)
    s => { s.log = s.log.replace(`✓ Synced: ${syncedSlugs[0]}\n`, '').replace('41 synced, 5 errors', '40 synced, 5 errors'); },
    // Mixed non-source-gate CLI error in log
    s => { s.log += '\n2026-12-30T02:17:00.000Z ✗ Error syncing foreign-skill: Network timeout'; },
  ];
  for (const mutate of mutations) {
    const prep = makeFixture({ part: '2', isPartialSync: true, mutator: mutate });
    prep.deps.env.GITHUB_OUTPUT = join(tmp, 'out');
    await assert.rejects(batchRecovery.prepareReviewedPart(String(prep.state.failedRunId), { ...prep.deps, planFile: join(tmp, 'p.json') }));
  }
});

test('counterexample 6 (duplicate dispatch): rejects concurrent/prior recovery runs, reruns, already reconciled or already published', async t => {
  const tmp = mkdtempSync(join(process.cwd(), '.ce6-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const mutations = [
    s => { s.dispatchRuns.push({ id: s.recoveryRunId - 1, display_title: `Recover provider sync ${s.failedRunId}`, status: 'in_progress' }); },
    s => { s.dispatchRuns.push({ id: s.recoveryRunId - 2, display_title: `Recover provider sync ${s.failedRunId}`, status: 'completed', conclusion: 'failure' }); },
    s => { s.env.GITHUB_RUN_ATTEMPT = '2'; },
    s => { s.pushCommitStatuses.push({ context: `agentcrew/provider-reconciliation/${s.failedRunId}`, state: 'success' }); },
    s => { s.submissionRow.status = 'published'; },
    s => { s.submissionRow.published_at = '2026-12-30T03:00:00Z'; },
    s => { s.submissionRow.published_skill_slugs = [...allSlugs]; },
  ];
  for (const mutate of mutations) {
    const prep = makeFixture({ part: '2', isPartialSync: true, mutator: mutate });
    prep.deps.env.GITHUB_OUTPUT = join(tmp, 'out');
    await assert.rejects(batchRecovery.prepareReviewedPart(String(prep.state.failedRunId), { ...prep.deps, planFile: join(tmp, 'p.json') }));
  }
  // Duplicate dispatch also blocks reconciliation when another conflicting recovery run exists
  const recDup = makeFixture({
    part: '2',
    isPartialSync: false,
    mutator: s => {
      s.dispatchRuns.push(
        { id: s.recoveryRunId, display_title: `Recover provider sync ${s.failedRunId}` },
        { id: s.recoveryRunId + 1, display_title: `Recover provider sync ${s.failedRunId}` },
      );
    },
  });
  recDup.deps.env.GITHUB_OUTPUT = join(tmp, 'rec-out');
  await assert.rejects(batchRecovery.reconcileReviewedPart(String(recDup.state.failedRunId), recDup.state.recoveryRun, recDup.deps), /Another recovery exists/);
});

test('counterexample 7 (final-part callback manifest completeness): rejects partial 46-slug callback or incomplete recovery stages', async t => {
  const tmp = mkdtempSync(join(process.cwd(), '.ce7-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const mutations = [
    // Only part 2's 46 slugs instead of all 110 slugs!
    s => { s.submissionRow.published_skill_slugs = [...part2Slugs]; },
    // Missing one slug from part 1 (109 instead of 110)
    s => { s.submissionRow.published_skill_slugs = allSlugs.slice(1); },
    // Recovery artifact has 110 instead of part 2's 46
    s => { s.recoveryArtifactSlugs = [...allSlugs]; },
    // Recovery skipped callback verification or provider readback
    s => { s.recoveryJobs.jobs[0].steps.find(x => x.name === 'Verify complete reviewed submission callback').conclusion = 'skipped'; },
    s => { s.recoveryJobs.jobs[0].steps.find(x => x.name === 'Read back reviewed part from the provider').conclusion = 'skipped'; },
    s => { s.recoveryJobs.jobs[0].steps.find(x => x.name === 'Notify skillstore - Published submissions').conclusion = 'skipped'; },
  ];
  for (const mutate of mutations) {
    const rec = makeFixture({ part: '2', isPartialSync: false, mutator: mutate });
    rec.deps.env.GITHUB_OUTPUT = join(tmp, 'rec-out');
    await assert.rejects(batchRecovery.reconcileReviewedPart(String(rec.state.failedRunId), rec.state.recoveryRun, rec.deps));
  }
});

test('workflow wiring forwards reviewed part recovery outputs and SYNC_COMMIT_SHA without invoking --resume-current for partial-batch', () => {
  const workflow = readFileSync('.github/workflows/sync-to-supabase.yml', 'utf8');
  assert.match(workflow, /REVIEWED_PR: \$\{\{ steps\.publication-correlation\.outputs\.reviewed_pr \|\| steps\.trusted-correlation\.outputs\.reviewed_pr \}\}/);
  assert.match(workflow, /REVIEWED_PART: \$\{\{ steps\.publication-correlation\.outputs\.reviewed_part \|\| steps\.trusted-correlation\.outputs\.reviewed_part \}\}/);
  assert.match(workflow, /steps\.publication-correlation\.outputs\.reviewed_part != '' \|\| steps\.trusted-correlation\.outputs\.reviewed_part != ''/);
  assert.match(workflow, /steps\.publication-correlation\.outputs\.reviewed_final == 'true' \|\| steps\.trusted-correlation\.outputs\.reviewed_final == 'true'/);
  assert.match(workflow, /if \[ "\$PROVIDER_MODE" = resume-current \]; then resume_args\+=\(--resume-current\); fi/);
  const partsScript = readFileSync('scripts/reviewed-publication-parts.mjs', 'utf8');
  assert.match(partsScript, /process\.env\.SYNC_COMMIT_SHA \|\| process\.env\.GITHUB_SHA/);
  const prepareScript = readFileSync('scripts/prepare-sync-recovery.mjs', 'utf8');
  assert.match(prepareScript, /prepareReviewedPart/);
  const reconcileScript = readFileSync('scripts/reconcile-submission-sync.mjs', 'utf8');
  assert.match(reconcileScript, /reconcileReviewedPart/);
});
