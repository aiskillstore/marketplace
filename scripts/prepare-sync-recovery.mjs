import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { verifiedPublicationRecovery } from './publication-postpush-recovery.mjs';
import { loadUnstartedProviderRecovery, verifyUnstartedProviderRecovery, verifyNoOtherRecovery } from './unstarted-provider-recovery.mjs';
import { publicationRoots, verifyRootIdentity, verifyProviderProjection, artifactSlugs, providerRead, submissionIdentity, inspectedUpdate, rejectedUpdate, createGithubEvidenceReader } from './reconcile-submission-sync.mjs';

const repo = 'aiskillstore/marketplace';
const sha = /^[a-f0-9]{40}$/;
const api = path => JSON.parse(execFileSync('gh', ['api', `repos/${repo}/${path}`], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }));
const git = args => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).trim();

export function recoveryPlan({ run, jobs, latestPush, files, reports, trees, approvals, providerEvidence, publicationRecovered = false, unstartedRecovery }) {
  assert.ok(Number.isSafeInteger(run.id) && run.id > 0 && sha.test(run.head_sha));
  assert.ok(run.event === 'push' && run.status === 'completed' && run.conclusion === 'failure'
    && run.path === '.github/workflows/sync-to-supabase.yml' && run.head_branch === 'main'
    && run.head_repository?.full_name === repo && latestPush.id === run.id, 'Not the latest failed main provider push');
  assert.ok(jobs.jobs?.length && jobs.total_count === jobs.jobs.length, 'Incomplete original jobs');
  const steps = jobs.jobs.flatMap(j => j.steps ?? []);
  const providerSteps = steps.filter(s => s.name === 'Sync skills to Supabase');
  if (unstartedRecovery) {
    assert.ok(!publicationRecovered, 'Cannot mix recovery proofs');
    assert.deepEqual(unstartedRecovery.run, run, 'Unstarted proof belongs to another run');
    verifyUnstartedProviderRecovery(unstartedRecovery);
    assert.deepEqual(unstartedRecovery.attempts.at(-1).jobs, jobs, 'Unstarted proof does not cover the current jobs');
  } else assert.equal(providerSteps.length, 1, 'Missing provider execution evidence');
  const initialSync = publicationRecovered || Boolean(unstartedRecovery);
  const providerComplete = providerSteps[0]?.conclusion === 'success';
  const required = unstartedRecovery ? [] : [['Wait for authoritative publication completion', publicationRecovered ? 'failure' : 'success'], ['Sync skills to Supabase', publicationRecovered ? 'skipped' : providerComplete ? 'success' : 'failure']];
  if (providerComplete) required.push(['Upload provider-complete synced slugs artifact', 'success'], ['Notify skillstore - Published submissions', 'failure']);
  for (const [name, conclusion] of required) {
    const matches = steps.filter(s => s.name === name);
    assert.ok(matches.length === 1 && matches[0].conclusion === conclusion, `Unverified original stage: ${name}`);
  }
  assert.ok(files.length > 0 && files.length <= 10000, 'Incomplete or oversized recovery range');
  for (const f of files) assert.ok(/^[AMD]$/.test(f.status), 'Unsafe recovery file');
  const roots = publicationRoots(files);
  assert.ok(roots.length <= 25 && reports.length === roots.length && trees.length === roots.length);
  assert.ok(approvals.length === 1, 'Recovery requires one approved publication');
  for (const pr of approvals) assert.ok(pr.merged === true && pr.base?.ref === 'main'
    && pr.base.repo?.full_name === repo && pr.head?.repo?.full_name === repo
    && pr.head.ref?.startsWith('submission/') && pr.user?.id === 254047988
    && pr.user.login === 'ai-skill-store[bot]' && sha.test(pr.head.sha) && sha.test(pr.merge_commit_sha), 'Untrusted recovery approval');
  if (unstartedRecovery) {
    assert.equal(verifyUnstartedProviderRecovery(unstartedRecovery).correlation,
      `submission-pr-${approvals[0].number}-${approvals[0].head.sha}-${approvals[0].merge_commit_sha}`, 'Unstarted proof approval mismatch');
  }
  const slugs = [];
  for (const root of roots) {
    const report = reports.filter(r => r.root === root);
    const tree = trees.filter(t => t.root === root);
    assert.ok(report.length === 1 && tree.length === 1);
    const { meta } = report[0], t = tree[0];
    verifyRootIdentity(root, meta);
    assert.ok(sha.test(t.published) && t.published === t.current && t.published === t.approved, 'Recovery would overwrite a newer or unapproved tree');
    assert.ok(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(meta.slug)
      && /^[a-f0-9]{64}$/.test(meta.content_hash) && /^[a-f0-9]{64}$/.test(meta.tree_hash), 'Incomplete report identity');
    slugs.push(meta.slug);
    if (initialSync) {
      const matching = providerEvidence?.projections?.filter(p => p.root === root);
      assert.ok(providerEvidence?.projections?.length === roots.length && matching?.length === 1, 'Missing initial-provider projections');
      assert.deepEqual(matching[0].skills, [], 'Initial provider already exists; inspect prior effects before recovery');
      assert.deepEqual(matching[0].artifacts, [], 'Initial artifact already exists; inspect prior effects before recovery');
    }
    if (providerComplete) {
      assert.ok(providerEvidence?.projections?.length === roots.length, 'Missing provider-complete projections');
      const matching = providerEvidence.projections.filter(p => p.root === root);
      assert.equal(matching.length, 1, 'Missing/duplicate provider projection');
      verifyProviderProjection({root,slug:meta.slug,content_hash:meta.content_hash,tree_hash:meta.tree_hash,marketplace_commit_sha:run.head_sha}, matching[0].skills, matching[0].artifacts);
    }
  }
  assert.equal(new Set(slugs).size, roots.length, 'Duplicate recovery slugs');
  if (providerComplete) assert.deepEqual([...providerEvidence.slugs].sort(), [...slugs].sort(), 'Original synced artifact scope mismatch');
  if (providerComplete || initialSync) {
    assert.equal(providerEvidence?.callback?.status, 'approved', 'Callback already received or state unknown; do not replay');
    assert.equal(providerEvidence.callback.published_at, null);
    assert.ok(providerEvidence.callback.published_skill_slugs == null || (Array.isArray(providerEvidence.callback.published_skill_slugs) && providerEvidence.callback.published_skill_slugs.length === 0));
  }
  return { commit: run.head_sha, roots, slugs, providerMode: providerComplete ? 'ancillary-only' : initialSync ? 'initial-sync' : 'resume-current', ...(providerComplete ? {providerComplete:true} : {}) };
}

export async function verifyRejectedUpdate({ run, jobs, submissionId, roots, reports, readProvider, log }) {
  assert.equal(submissionId, rejectedUpdate.submission);
  assert.deepEqual(roots, [rejectedUpdate.root]);
  const sync = jobs.jobs.filter(job => job.id === rejectedUpdate.job && job.name === 'sync');
  assert.equal(sync.length, 1);
  const steps = sync[0].steps;
  for (const [name, conclusion] of [['Sync skills to Supabase', 'failure'], ['Upload provider-complete synced slugs artifact', 'skipped'],
    ['Notify skillstore - Published submissions', 'skipped'], ['Record durable publication provider result', 'success']]) {
    assert.deepEqual(steps.filter(step => step.name === name).map(step => step.conclusion), [conclusion]);
  }
  const outcomes = log.split(/\r?\n/).map(line => line.replace(/^\d{4}-\d\d-\d\dT[0-9:.]+Z /, ''))
    .filter(line => /^(?:✗ Error syncing |ℹ Sync complete:|✓ Synced )/.test(line));
  assert.deepEqual(outcomes, [`✗ Error syncing ${rejectedUpdate.slug}: Source distribution is suppressed or could not be verified`,
    'ℹ Sync complete: 0 synced, 1 errors']);
  const callback = await readProvider('submissions', ['id', submissionId], 'status,pr_number,workflow_run_id,published_at,published_skill_slugs');
  assert.equal(callback.length, 1);
  assert.equal(callback[0].pr_number, rejectedUpdate.pr);
  assert.equal(String(callback[0].workflow_run_id), String(rejectedUpdate.publisher));
  assert.equal(callback[0].status, 'approved');
  assert.equal(callback[0].published_at, null);
  assert.ok(callback[0].published_skill_slugs == null || (Array.isArray(callback[0].published_skill_slugs) && !callback[0].published_skill_slugs.length));
  const fields = 'id,slug,status,distribution_state,plugin_path,marketplace_commit_sha,content_hash,tree_hash,current_artifact_version_id,artifact_revision';
  const old = await readProvider('skills', ['slug', rejectedUpdate.slug], fields);
  assert.equal(old.length, 1);
  assert.equal(old[0].status, 'approved');
  assert.equal(old[0].distribution_state, 'active');
  assert.equal(old[0].artifact_revision, 16);
  const artifacts = await readProvider('skill_artifact_versions', ['id', old[0].current_artifact_version_id],
    'id,skill_id,source_path,marketplace_commit_sha,content_hash,tree_hash,artifact_revision,snapshot_status');
  verifyProviderProjection({root: rejectedUpdate.root, slug: rejectedUpdate.slug, marketplace_commit_sha: rejectedUpdate.prior,
    tree_hash: reports[0].meta.previous_tree_hash, content_hash: '0b995266eaa9f4191c7d8fc63e43d66f41c0adb534dc19a63cce8a0c955cd33f'}, old, artifacts);
  assert.deepEqual(await readProvider('skill_artifact_versions', ['marketplace_commit_sha', run.head_sha], 'id'), []);
}

export async function main() {
  const id = process.env.RESUME_FAILED_RUN;
  assert.ok(/^[1-9][0-9]*$/.test(id ?? '') && process.env.GITHUB_REF === 'refs/heads/main'
    && process.env.GITHUB_EVENT_NAME === 'workflow_dispatch' && process.env.GITHUB_REPOSITORY === repo);
  assert.ok(!process.env.INPUT_SLUGS && !process.env.CORRELATION_ID && !process.env.MERGE_COMMIT_SHA, 'Recovery cannot mix scope inputs');
  const run = api(`actions/runs/${id}`);
  assert.ok(sha.test(run.head_sha) && sha.test(process.env.GITHUB_SHA));
  const runs = api('actions/workflows/sync-to-supabase.yml/runs?per_page=100').workflow_runs
    .filter(r => r.event === 'push').sort((a,b) => b.created_at.localeCompare(a.created_at));
  const index = runs.findIndex(r => r.id === run.id);
  const baseline = runs[index + 1];
  assert.ok(index === 0 && baseline?.status === 'completed' && baseline.conclusion === 'success' && sha.test(baseline.head_sha), 'No complete preceding push baseline');
  git(['fetch', '--no-tags', 'origin', run.head_sha, baseline.head_sha]);
  const commit = api(`git/commits/${run.head_sha}`);
  const parent = commit.parents?.length === 1 ? api(`git/commits/${commit.parents[0].sha}`) : null;
  const update = inspectedUpdate(run, commit, baseline);
  if (!update && /^AgentCrew-Publication: .+-part-/m.test(commit.message)) {
    const { prepareReviewedPart } = await import('./batch-provider-recovery.mjs');
    return prepareReviewedPart(id);
  }
  if (!update && parent?.message.includes('AgentCrew-Publication: submission-pr-')) {
    const { prepareBatch } = await import('./batch-provider-recovery.mjs');
    return prepareBatch(id);
  }
  const trailers = [...commit.message.matchAll(/^AgentCrew-Publication: submission-pr-([1-9][0-9]*)-([a-f0-9]{40})-([a-f0-9]{40})$/gm)];
  assert.ok(trailers.length === 1, 'Recovery requires one publication correlation');
  const approvals = trailers.map(([,number,head,merge]) => {
    const pr = api(`pulls/${number}`);
    assert.equal(pr.head.sha, head); assert.equal(pr.merge_commit_sha, merge);
    git(['fetch', '--no-tags', 'origin', head]);
    return pr;
  });
  const entries = git(['diff', '--name-status', '-z', '--no-renames', baseline.head_sha, run.head_sha, '--', 'skills/']).split('\0').filter(Boolean);
  assert.equal(entries.length % 2, 0);
  const files = [];
  for (let i=0; i<entries.length; i+=2) files.push({ status: entries[i], path: entries[i+1] });
  const roots = publicationRoots(files);
  const reports = [], trees = [];
  for (const root of roots) {
    assert.match(root, /^skills\/[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)?$/);
    const published = git(['rev-parse', `${run.head_sha}:${root}`]);
    const current = git(['rev-parse', `${process.env.GITHUB_SHA}:${root}`]);
    const owners = approvals.filter(pr => {
      try { return git(['rev-parse', `${pr.head.sha}:${root.replace(/^skills\//, 'pending/')}`]) === published; }
      catch { return false; }
    });
    assert.equal(owners.length, 1, 'Recovery tree needs exactly one approval');
    trees.push({ root, published, current, approved: published });
    reports.push({ root, meta: JSON.parse(git(['show', `${run.head_sha}:${root}/skill-report.json`])).meta });
  }
  const submissionId = submissionIdentity(approvals[0], commit.message);
  const jobs = api(`actions/runs/${id}/attempts/${run.run_attempt}/jobs?per_page=100`);
  let providerEvidence;
  if (jobs.jobs?.flatMap(j => j.steps ?? []).some(s => s.name === 'Sync skills to Supabase' && s.conclusion === 'success')) {
    const callbacks = await providerRead('submissions',['id',submissionId],'status,published_at,published_skill_slugs');
    assert.equal(callbacks.length, 1, 'Missing callback receiver state');
    providerEvidence = {callback:callbacks[0],slugs:artifactSlugs(run.id),projections:[]};
    for (const {root,meta} of reports) {
      const skills = await providerRead('skills',['slug',meta.slug],'id,slug,plugin_path,marketplace_commit_sha,content_hash,tree_hash,current_artifact_version_id,artifact_revision');
      assert.equal(skills.length,1);
      const artifacts = await providerRead('skill_artifact_versions',['id',skills[0].current_artifact_version_id],'id,skill_id,source_path,marketplace_commit_sha,content_hash,tree_hash,artifact_revision,snapshot_status');
      providerEvidence.projections.push({root,skills,artifacts});
    }
  }
  const publicationProof = verifiedPublicationRecovery(run,path=>api(path.slice(`repos/${repo}/`.length)));
  const publicationRecovered = Boolean(publicationProof);
  let unstartedRecovery;
  if (!publicationRecovered && !jobs.jobs?.flatMap(j => j.steps ?? []).some(s => s.name === 'Sync skills to Supabase' && ['success','failure'].includes(s.conclusion))) {
    const read = path => api(path.slice(`repos/${repo}/`.length));
    verifyNoOtherRecovery(run, Number(process.env.GITHUB_RUN_ID), read);
    unstartedRecovery = loadUnstartedProviderRecovery(run, commit, read);
    git(['merge-base', '--is-ancestor', approvals[0].merge_commit_sha, run.head_sha]);
  }
  if (publicationRecovered || unstartedRecovery) {
    const callbacks = await providerRead('submissions',['id',submissionId],'status,pr_number,workflow_run_id,published_at,published_skill_slugs');
    assert.equal(callbacks.length, 1, 'Missing initial-provider callback state');
    assert.equal(callbacks[0].pr_number, approvals[0].number, 'Initial-provider callback PR mismatch');
    const publisherId = unstartedRecovery ? verifyUnstartedProviderRecovery(unstartedRecovery).publisherId
      : publicationProof.display_title.match(/ using publisher ([1-9][0-9]*)$/)[1];
    assert.equal(String(callbacks[0].workflow_run_id), String(publisherId), 'Initial-provider callback publisher mismatch');
    providerEvidence = {callback:callbacks[0],projections:[]};
    for (const {root,meta} of reports) {
      const skills = await providerRead('skills',['slug',meta.slug],'id');
      const artifacts = await providerRead('skill_artifact_versions',['source_path',root],'id');
      providerEvidence.projections.push({root,skills,artifacts});
    }
  }
  const plan = recoveryPlan({run, latestPush:runs[0], jobs, files, reports, trees, approvals, providerEvidence, publicationRecovered, unstartedRecovery});
  if (update) {
    assert.equal(process.env.GITHUB_RUN_ATTEMPT, '1');
    assert.equal(plan.providerMode, 'resume-current');
    assert.equal(approvals[0].number, rejectedUpdate.pr);
    verifyNoOtherRecovery(run, Number(process.env.GITHUB_RUN_ID), endpoint => api(endpoint.slice(`repos/${repo}/`.length)));
    const log = createGithubEvidenceReader()(`repos/${repo}/actions/jobs/${rejectedUpdate.job}/logs`).toString('utf8');
    await verifyRejectedUpdate({run, jobs, submissionId, roots, reports, readProvider: providerRead, log});
    plan.providerMode = 'verified-prior-update';
  }
  appendFileSync(process.env.GITHUB_OUTPUT, `sync_commit_sha=${plan.commit}\nrecovery_slugs=${plan.slugs.join(',')}\nprovider_complete=${plan.providerComplete === true}\nprovider_mode=${plan.providerMode}\nrecovery_submission_id=${submissionId}\n`);
  console.log(JSON.stringify({ failedRunId:run.id, publicationSha:plan.commit, slugs:plan.slugs, mode:plan.providerMode }));
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch(error => { console.error(error.message); process.exitCode=1; });
