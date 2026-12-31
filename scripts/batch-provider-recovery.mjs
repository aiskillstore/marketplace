import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { publicationRoots, verifyRootIdentity, submissionIdentity, providerRead, verifyProviderProjection, verifyPublishedSubmission, artifactSlugs, createGithubEvidenceReader } from './reconcile-submission-sync.mjs';
import { latestStatus } from './recovered-push-sync.mjs';
import { verifyNoOtherRecovery } from './unstarted-provider-recovery.mjs';
import { pushApproval, partNumbers, partIdentity, partLimit, reviewedPartition, verifyPartPush, readReservation, completedPartReceipt, verifyProviderPart } from './reviewed-publication-parts.mjs';

const repo = 'aiskillstore/marketplace';
const workflow = '.github/workflows/sync-to-supabase.yml';
const hash = value => createHash('sha256').update(value).digest('hex');
const api = path => JSON.parse(execFileSync('gh', ['api', `repos/${repo}/${path}`], { encoding:'utf8', maxBuffer:16*1024*1024, timeout:30000 }));
const git = args => execFileSync('git', args, { encoding:'utf8', maxBuffer:16*1024*1024, timeout:120000 }).trim();
const marker = /^AgentCrew-Publication: (submission-pr-([1-9][0-9]*)-([a-f0-9]{40})-([a-f0-9]{40}))$/gm;
const reviewedPartMarker = /^AgentCrew-Publication: (submission-pr-([1-9][0-9]*)-([a-f0-9]{40})-([a-f0-9]{40})-part-([1-9][0-9]*))$/;
const skillColumns = 'id,slug,status,distribution_state,plugin_path,marketplace_commit_sha,content_hash,tree_hash,current_artifact_version_id,artifact_revision';
const artifactColumns = 'id,skill_id,source_path,marketplace_commit_sha,content_hash,tree_hash,artifact_revision,snapshot_status';

export function reviewedPartTrailer(message) {
  const trailers = String(message ?? '').split(/\r?\n/).filter(line => line.startsWith('AgentCrew-Publication:'));
  if (trailers.length !== 1) return null;
  const match = reviewedPartMarker.exec(trailers[0]);
  if (!match) return null;
  const [, correlation, number, head, merge, part] = match;
  return { correlation, number: Number(number), head, merge, part };
}

export function verifyStage(result, name, conclusion) {
  assert.ok(result.jobs?.length && result.total_count === result.jobs.length, 'Incomplete job evidence');
  const steps = result.jobs.flatMap(j => j.steps ?? []).filter(s => s.name === name);
  assert.equal(steps.length, 1, `Missing stage ${name}`);
  assert.equal(steps[0].conclusion, conclusion, `Unclosed stage ${name}`);
}
function trusted(run, event, conclusion, path=workflow) {
  assert.ok(Number.isSafeInteger(run.id) && run.id>0 && Number.isSafeInteger(run.run_attempt) && run.run_attempt>0);
  assert.ok(run.event===event && run.conclusion===conclusion && run.status==='completed' && run.path===path
    && run.head_branch==='main' && run.head_repository?.full_name===repo && /^[a-f0-9]{40}$/.test(run.head_sha), 'Untrusted batch run');
}
const jobs = run => api(`actions/runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`);
export function classifyProjection(expected, skills, artifacts) {
  if (skills.length===0) {
    assert.deepEqual(artifacts, [], 'Orphan artifact requires separate recovery');
    return 'initial';
  }
  assert.equal(skills.length,1);
  assert.ok(skills[0].status==='approved' && skills[0].distribution_state==='active', 'Suppressed or inactive provider cannot be reused');
  verifyProviderProjection(expected, skills, artifacts);
  return 'reuse';
}
export function verifyOriginalOutcomes(log, reports) {
  const synced=[...log.matchAll(/✓ Synced: ([a-z0-9]+(?:-[a-z0-9]+)*)\r?$/gm)].map(m=>m[1]);
  const failed=[...log.matchAll(/✗ Error syncing ([a-z0-9]+(?:-[a-z0-9]+)*): Source distribution is suppressed or could not be verified\r?$/gm)].map(m=>m[1]);
  const allErrors=[...log.matchAll(/✗ Error syncing ([a-z0-9]+(?:-[a-z0-9]+)*): /gm)];
  assert.ok(synced.length>0 && failed.length>0, 'Not an inspected source-gate partial failure');
  assert.equal(allErrors.length, failed.length, 'Mixed or unknown provider failure');
  const all=[...synced,...failed];
  assert.equal(new Set(all).size,all.length,'Ambiguous original provider outcomes');
  assert.deepEqual(all.sort(),reports.map(r=>r.slug).sort(),'Original outcomes do not cover the exact batch');
  const summaries=log.split(/\r?\n/).filter(line=>!line.includes('##[error]') && /Sync complete: \d+ synced, \d+ errors$/.test(line));
  assert.ok(summaries.length===1 && summaries[0].endsWith(`Sync complete: ${synced.length} synced, ${failed.length} errors`),'Missing or ambiguous original summary');
  return {synced,failed};
}

export function verifyCallbacks(reports, callbacks) {
  const expected = [...new Set(reports.map(r=>r.submissionId))].sort();
  assert.deepEqual(callbacks.map(c=>c.submission_id).sort(),expected,'Ambiguous callback ownership');
  for (const c of callbacks) assert.deepEqual([...c.skill_slugs].sort(),reports.filter(r=>r.submissionId===c.submission_id).map(r=>r.slug).sort(),'Callback scope mismatch');
}

// Only a confirmed BOM rejection in a single-skill submission can be
// subtracted from a historical batch. Never retry a content failure as an
// absent source-gate projection, or consume a partial submission callback.
export function partitionBatch(log,reports,callbacks,readBytes) {
  const errors=[...log.matchAll(/✗ Error syncing ([a-z0-9]+(?:-[a-z0-9]+)*): Invalid SKILL\.md - Missing YAML frontmatter \(must start with ---\)\r?$/gm)];
  if (!errors.length) return {reports,callbacks,quarantine:[],outcomes:verifyOriginalOutcomes(log,reports)};
  const synced=[...log.matchAll(/✓ Synced: ([a-z0-9]+(?:-[a-z0-9]+)*)\r?$/gm)].map(m=>m[1]);
  const rejected=errors.map(m=>m[1]);
  assert.ok(synced.length && (log.match(/✗ Error syncing /g)??[]).length===rejected.length,'Mixed or unknown failure');
  const summaries=log.split(/\r?\n/).filter(line=>!line.includes('##[error]') && /Sync complete: \d+ synced, \d+ errors$/.test(line));
  assert.ok(summaries.length===1 && summaries[0].endsWith(`Sync complete: ${synced.length} synced, ${rejected.length} errors`),'Unverified batch summary');
  assert.deepEqual([...synced,...rejected].sort(),reports.map(r=>r.slug).sort(),'Incomplete original outcomes');
  verifyCallbacks(reports,callbacks);
  const quarantine=reports.filter(r=>rejected.includes(r.slug));
  for (const r of quarantine) {
    assert.equal(reports.filter(x=>x.submissionId===r.submissionId).length,1,'Mixed submission requires inspection');
    const bytes=readBytes(r);
    assert.equal(hash(bytes),r.content_hash,'Unverified original SKILL.md');
    assert.ok(/^\uFEFF---\r?\n/.test(bytes.toString('utf8')),'No original BOM');
  }
  return {reports:reports.filter(r=>synced.includes(r.slug)),
    callbacks:callbacks.filter(c=>!quarantine.some(r=>r.submissionId===c.submission_id)),
    quarantine,outcomes:{synced,failed:[]}};
}

// This proof describes the actual atomic publisher push. A later runtime commit
// may contain pending approvals, but may not change any published Skill tree.
export async function loadBatch(id, currentSha=process.env.GITHUB_SHA) {
  assert.match(String(id),/^[1-9][0-9]*$/);
  assert.match(currentSha ?? '',/^[a-f0-9]{40}$/);
  const run=api(`actions/runs/${id}`); trusted(run,'push','failure');
  const runs=api('actions/workflows/sync-to-supabase.yml/runs?per_page=100').workflow_runs;
  const pushes=runs.filter(r=>r.event==='push').sort((a,b)=>b.created_at.localeCompare(a.created_at));
  assert.equal(pushes[0]?.id,run.id,'A newer provider push requires separate inspection');
  const baseline=pushes[1]; trusted(baseline,'push','success');
  assert.equal(run.run_attempt,1,'Batch recovery requires inspection of a single original attempt');
  const originalJobs=jobs(run);
  verifyStage(originalJobs,'Wait for authoritative publication completion','success');
  verifyStage(originalJobs,'Sync skills to Supabase','failure');
  verifyStage(originalJobs,'Notify skillstore - Published submissions','skipped');
  verifyStage(originalJobs,'Record durable publication provider result','success');
  git(['fetch','--no-tags','origin',run.head_sha,baseline.head_sha,currentSha]);
  git(['merge-base','--is-ancestor',run.head_sha,currentSha]);
  const publications=[]; let cursor=run.head_sha;
  while (publications.length<=25) {
    const commit=api(`git/commits/${cursor}`);
    const matches=[...commit.message.matchAll(marker)];
    if (!matches.length) break;
    assert.equal(matches.length,1); assert.equal(commit.parents.length,1,'Nonlinear publisher commit');
    const [,correlation,number,head,merge]=matches[0];
    publications.unshift({commit,sha:cursor,correlation,number:Number(number),head,merge});
    cursor=commit.parents[0].sha;
  }
  assert.ok(publications.length>1 && publications.length<=25,'Not a bounded multi-PR publication');
  assert.equal(new Set(publications.map(p=>p.correlation)).size,publications.length);
  assert.equal(git(['diff','--name-only',baseline.head_sha,cursor,'--','skills/']),'','Unrelated unsynced publication');
  assert.equal(git(['diff','--name-only',run.head_sha,currentSha,'--','skills/']),'','Published skills changed after failure');
  const batch=hash(publications.map(p=>p.correlation).sort().join('\n'));
  let publisherId; const reports=[];
  for (const p of publications) {
    const pr=api(`pulls/${p.number}`);
    assert.ok(pr.merged && pr.head.sha===p.head && pr.merge_commit_sha===p.merge && pr.user?.id===254047988
      && pr.user.login==='ai-skill-store[bot]' && pr.head.ref.startsWith('submission/') && pr.base.ref==='main'
      && pr.base.repo.full_name===repo && pr.head.repo.full_name===repo,'Untrusted batch approval');
    git(['fetch','--no-tags','origin',p.head]);
    git(['merge-base','--is-ancestor',p.merge,p.commit.parents[0].sha]);
    const status=latestStatus(p.merge,`agentcrew/publication/${hash(p.correlation)}`,endpoint=>api(endpoint.slice(`repos/${repo}/`.length)));
    const match=status?.target_url?.match(/^https:\/\/github.com\/aiskillstore\/marketplace\/actions\/runs\/([1-9][0-9]*)$/);
    assert.ok(status?.state==='failure' && status.creator?.id===41898282 && status.creator.login==='github-actions[bot]'
      && status.description==='Correlated provider sync failed; inspection required' && match,'Unexpected provider result');
    const statuses=api(`commits/${p.merge}/statuses?per_page=100`);
    assert.ok(statuses.length<100,'Truncated publication attempts');
    const seen=new Set();
    const attempts=statuses.filter(s=> { if(seen.has(s.context)) return false; seen.add(s.context); return s.context.startsWith(`agentcrew/publication-attempt/${hash(p.correlation)}/`); });
    const completed=attempts.filter(s=>s.state==='success' && s.creator?.id===254047988 && s.creator.login==='ai-skill-store[bot]'
      && s.description==='Exact publication attempt completed' && s.target_url===status.target_url);
    assert.equal(completed.length,1,'Missing unique successful publication attempt');
    if (publisherId) assert.equal(publisherId,match[1],'Mixed publication owners'); else publisherId=match[1];
    const submissionId=submissionIdentity(pr,p.commit.message);
    const paths=git(['diff','--name-only','--no-renames',p.commit.parents[0].sha,p.sha,'--','skills/']).split('\n').filter(Boolean);
    const roots=publicationRoots(paths.map(path=>({path})),64);
    for(const root of roots) {
      const tree=git(['rev-parse',`${p.sha}:${root}`]);
      assert.equal(tree,git(['rev-parse',`${p.head}:${root.replace(/^skills\//,'pending/')}`]),'Unapproved tree');
      assert.equal(tree,git(['rev-parse',`${run.head_sha}:${root}`]),'Batch overwrote another member');
      const {meta}=JSON.parse(git(['show',`${run.head_sha}:${root}/skill-report.json`]));
      verifyRootIdentity(root,meta);
      assert.match(meta.slug,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      for(const field of ['content_hash','tree_hash']) assert.match(meta[field]??'',/^[a-f0-9]{64}$/);
      reports.push({root,slug:meta.slug,content_hash:meta.content_hash,tree_hash:meta.tree_hash,marketplace_commit_sha:run.head_sha,submissionId,prNumber:p.number});
    }
  }
  assert.ok(reports.length<=64 && new Set(reports.map(r=>r.slug)).size===reports.length);
  const actualRoots=publicationRoots(git(['diff','--name-only',cursor,run.head_sha,'--','skills/']).split('\n').map(path=>({path})),64);
  assert.deepEqual(reports.map(r=>r.root).sort(),actualRoots,'Batch root coverage differs');
  const publisher=api(`actions/runs/${publisherId}`); trusted(publisher,'workflow_dispatch','success','.github/workflows/publish-approved-batch.yml');
  assert.equal(publisher.display_title,`Publication batch ${batch}`,'Publisher batch identity mismatch');
  const callbacks=publications.map(p=>({submission_id:reports.find(r=>r.prNumber===p.number).submissionId,skill_slugs:reports.filter(r=>r.prNumber===p.number).map(r=>r.slug).sort()}));
  verifyCallbacks(reports,callbacks);
  const providerJob=originalJobs.jobs.filter(j=>j.steps?.some(s=>s.name==='Sync skills to Supabase'));
  assert.equal(providerJob.length,1);
  const raw=createGithubEvidenceReader();
  const log=raw(`repos/${repo}/actions/jobs/${providerJob[0].id}/logs`).toString('utf8');
  const plan=partitionBatch(log,reports,callbacks,r=>execFileSync('git',['cat-file','blob',`${run.head_sha}:${r.root}/SKILL.md`]));
  return {run,publisherId,...plan};
}
async function projection(r) {
  const skills=await providerRead('skills',['slug',r.slug],skillColumns);
  const artifacts=await providerRead('skill_artifact_versions',skills[0]?.current_artifact_version_id ? ['id',skills[0].current_artifact_version_id] : ['source_path',r.root],artifactColumns);
  return {skills,artifacts};
}
export async function verifyQuarantine(plan,readProjection=projection,read=providerRead) {
  for (const r of plan.quarantine) {
    const p=await readProjection(r);
    assert.equal(classifyProjection(r,p.skills,p.artifacts),'initial','Quarantined projection changed');
    const rows=await read('submissions',['id',r.submissionId],'status,pr_number,workflow_run_id,published_at,published_skill_slugs');
    assert.equal(rows.length,1);
    const [row]=rows;
    assert.ok(row.pr_number===r.prNumber && String(row.workflow_run_id)===String(plan.publisherId)
      && row.status==='approved' && row.published_at===null
      && (row.published_skill_slugs===null || (Array.isArray(row.published_skill_slugs) && !row.published_skill_slugs.length)),
      'Unverified quarantined callback state');
    console.log(JSON.stringify({quarantined:r.slug,reason:'SKILL.md UTF-8 BOM',contentHash:r.content_hash}));
  }
}

export async function prepareBatch(id) {
  const plan=await loadBatch(id);
  await verifyQuarantine(plan);
  const pending=[],reused=[];
  for(const r of plan.reports) {
    const p=await projection(r);
    (classifyProjection(r,p.skills,p.artifacts)==='initial'?pending:reused).push(r);
  }
  assert.deepEqual(reused.map(r=>r.slug).sort(),[...plan.outcomes.synced].sort(),'Unproven provider reuse');
  assert.deepEqual(pending.map(r=>r.slug).sort(),[...plan.outcomes.failed].sort(),'Original failed roots already changed; inspect effects');
  for (const c of plan.callbacks) {
    const rows=await providerRead('submissions',['id',c.submission_id],'status,pr_number,workflow_run_id,published_at,published_skill_slugs');
    assert.equal(rows.length,1); assert.equal(rows[0].pr_number,plan.reports.find(r=>r.submissionId===c.submission_id).prNumber);
    assert.equal(String(rows[0].workflow_run_id),String(plan.publisherId));
    assert.equal(rows[0].status,'approved'); assert.equal(rows[0].published_at,null);
    assert.ok(rows[0].published_skill_slugs==null || rows[0].published_skill_slugs.length===0,'Callback already received');
  }
  writeFileSync('batch-recovery-plan.json',JSON.stringify(plan));
  writeFileSync('batch-recovery-callbacks.json',JSON.stringify(plan.callbacks));
  appendFileSync(process.env.GITHUB_OUTPUT,`sync_commit_sha=${plan.run.head_sha}\nrecovery_slugs=${plan.reports.map(r=>r.slug).join(',')}\nprovider_mode=partial-batch\nprovider_complete=false\nbatch_recovery=true\nbatch_pending_paths=${pending.map(r=>r.root.slice(7)).join(' ')}\nbatch_reused_slugs=${reused.map(r=>r.slug).join(',')}\n`);
  console.log(JSON.stringify({failedRunId:plan.run.id,initial:pending.map(r=>r.slug),reused:reused.map(r=>r.slug)}));
}
export async function verifyBatchProviders(plan, readProjection=projection, read=providerRead) {
  await verifyQuarantine(plan, readProjection, read);
  for (const r of plan.reports) {
    const p=await readProjection(r); assert.equal(classifyProjection(r,p.skills,p.artifacts),'reuse','Provider still absent');
  }
}

function allStatuses(sha, request) {
  const statuses = [];
  for (let page = 1; page <= 10; page++) {
    const batch = request(`commits/${sha}/statuses?per_page=100&page=${page}`);
    assert.ok(Array.isArray(batch) && batch.length <= 100, 'Malformed status list');
    statuses.push(...batch);
    if (batch.length < 100) return statuses;
  }
  throw new Error('Status list limit reached');
}

function projectionReader(readProvider = providerRead) {
  return async r => {
    const skills = await readProvider('skills', ['slug', r.slug], skillColumns);
    const artifacts = await readProvider('skill_artifact_versions',
      skills[0]?.current_artifact_version_id ? ['id', skills[0].current_artifact_version_id] : ['source_path', r.root],
      artifactColumns);
    return { skills, artifacts };
  };
}

// Recover an inspected partial source-gate failure of a single reviewed split part.
// Only verified -part-N publications may exceed the legacy 25-Skill cap (up to partLimit=64).
export function loadReviewedPart(id, currentSha = process.env.GITHUB_SHA, {
  request = api,
  gitRead = git,
  readRaw = createGithubEvidenceReader(),
  readArtifact = artifactSlugs,
} = {}) {
  assert.match(String(id), /^[1-9][0-9]*$/);
  assert.match(currentSha ?? '', /^[a-f0-9]{40}$/);
  const run = request(`actions/runs/${id}`);
  trusted(run, 'push', 'failure');
  const runs = request('actions/workflows/sync-to-supabase.yml/runs?per_page=100').workflow_runs;
  const pushes = runs.filter(r => r.event === 'push').sort((a, b) => b.created_at.localeCompare(a.created_at));
  assert.equal(pushes[0]?.id, run.id, 'A newer provider push requires separate inspection');
  const baseline = pushes[1];
  trusted(baseline, 'push', 'success');
  assert.equal(run.run_attempt, 1, 'Reviewed part recovery requires inspection of a single original attempt');
  const originalJobs = request(`actions/runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`);
  verifyStage(originalJobs, 'Wait for authoritative publication completion', 'success');
  verifyStage(originalJobs, 'Sync skills to Supabase', 'failure');
  verifyStage(originalJobs, 'Upload provider-complete synced slugs artifact', 'skipped');
  verifyStage(originalJobs, 'Notify skillstore - Published submissions', 'skipped');
  verifyStage(originalJobs, 'Record durable publication provider result', 'success');

  const commit = request(`git/commits/${run.head_sha}`);
  assert.equal(commit.sha, run.head_sha, 'Reviewed part commit mismatch');
  assert.ok(commit.parents?.length === 1 && /^[a-f0-9]{40}$/.test(commit.parents[0].sha), 'Nonlinear reviewed part commit');
  const parentSha = commit.parents[0].sha;
  const trailer = reviewedPartTrailer(commit.message);
  assert.ok(trailer, 'Not a single reviewed part publication');
  const { correlation, number, head, merge, part } = trailer;

  gitRead(['fetch', '--no-tags', 'origin', run.head_sha, baseline.head_sha, currentSha, head, merge]);
  gitRead(['merge-base', '--is-ancestor', merge, parentSha]);
  gitRead(['merge-base', '--is-ancestor', baseline.head_sha, parentSha]);
  gitRead(['merge-base', '--is-ancestor', run.head_sha, currentSha]);
  assert.equal(gitRead(['diff', '--name-only', baseline.head_sha, parentSha, '--', 'skills/']), '', 'Unrelated unsynced publication');
  assert.equal(gitRead(['diff', '--name-only', run.head_sha, currentSha, '--', 'skills/']), '', 'Published skills changed after failure');

  const pr = request(`pulls/${number}`);
  assert.ok(pr.number === number && pr.merged === true && pr.head?.sha === head && pr.merge_commit_sha === merge
    && pr.user?.id === 254047988 && pr.user.login === 'ai-skill-store[bot]'
    && pr.head.ref?.startsWith('submission/') && pr.base?.ref === 'main'
    && pr.base.repo?.full_name === repo && pr.head.repo?.full_name === repo, 'Untrusted reviewed part approval');

  const approval = pushApproval(String(number), run.head_sha, gitRead);
  assert.ok(approval && approval.number === number && approval.head === head && approval.merge === merge, 'Reviewed approval identity mismatch');
  assert.equal(pr.base?.sha, approval.base, 'Reviewed approval base mismatch');
  const fromPr = [...String(pr.body ?? '').matchAll(/Submission ID[^`\n]*`([0-9a-f-]{36})`/g)].map(m => m[1]);
  assert.equal(fromPr.length, 1, 'Missing/ambiguous PR submission identity');
  assert.equal(fromPr[0], approval.submission, 'PR submission identity differs from approved head commit');
  const { correlation: expectedCorrelation, digest } = partIdentity(approval, part);
  assert.equal(correlation, expectedCorrelation, 'Reviewed part correlation mismatch');

  const partition = verifyPartPush(approval, part, parentSha, run.head_sha, gitRead);
  assert.ok(partition.selected.length > 0 && partition.selected.length <= partLimit, 'Reviewed part exceeds production limit');

  const statuses = allStatuses(merge, request);
  const status = statuses.find(s => s.context === `agentcrew/publication/${digest}`);
  const match = status?.target_url?.match(/^https:\/\/github\.com\/aiskillstore\/marketplace\/actions\/runs\/([1-9][0-9]*)$/);
  assert.ok(status?.state === 'failure' && status.creator?.id === 41898282 && status.creator.login === 'github-actions[bot]'
    && status.description === 'Correlated provider sync failed; inspection required' && match, 'Unexpected reviewed part provider result');
  const publisherId = match[1];
  const seen = new Set();
  const attempts = statuses.filter(s => {
    if (seen.has(s.context)) return false;
    seen.add(s.context);
    return s.context.startsWith(`agentcrew/publication-attempt/${digest}/`);
  });
  assert.equal(attempts.length, 1, 'Ambiguous reviewed part attempt');
  const attempt = attempts[0];
  assert.ok(attempt.state === 'success' && attempt.creator?.id === 254047988 && attempt.creator.login === 'ai-skill-store[bot]'
    && attempt.description === `Published part commit ${run.head_sha}` && attempt.target_url === status.target_url, 'Missing exact part publication receipt');
  const suffix = attempt.context.split('/').at(-1);
  assert.match(suffix, /^\d{13}-1$/);
  const refs = request(`git/matching-refs/tags/agentcrew-dispatch-outbox/publication/${digest}/`);
  assert.equal(refs.length, 1, 'Missing exact part outbox');
  const claim = readReservation(refs[0], digest, merge);
  assert.equal(claim.attempt, suffix, 'Part outbox attempt mismatch');
  const publisher = request(`actions/runs/${publisherId}`);
  trusted(publisher, 'workflow_dispatch', 'success', '.github/workflows/publish-approved-batch.yml');
  assert.equal(publisher.run_attempt, 1, 'Untrusted part publisher attempt');
  assert.equal(publisher.display_title, `Publication batch ${digest}`, 'Publisher batch identity mismatch');
  assert.ok(!claim.anchor || claim.anchor === publisher.head_sha, 'Part outbox anchor mismatch');

  const priorParts = [];
  const allPartNums = partNumbers(approval);
  const partIdx = allPartNums.indexOf(part);
  assert.ok(partIdx >= 0, 'Invalid part index');
  for (const priorPart of allPartNums.slice(0, partIdx)) {
    const priorRefs = request(`git/matching-refs/tags/agentcrew-dispatch-outbox/publication/${partIdentity(approval, priorPart).digest}/`);
    const priorReceipt = completedPartReceipt(approval, priorPart, priorRefs, statuses, request);
    gitRead(['merge-base', '--is-ancestor', priorReceipt.sha, parentSha]);
    const priorPlan = verifyPartPush(approval, priorPart, gitRead(['rev-parse', `${priorReceipt.sha}^`]), priorReceipt.sha, gitRead);
    assert.deepEqual(
      readArtifact(priorReceipt.sync.id).sort(),
      priorPlan.selected.map(r => r.slice(8).replace('/', '-')).sort(),
      'Prior part synced artifact mismatch',
    );
    priorParts.push({ part: priorPart, sha: priorReceipt.sha });
  }

  const reports = [];
  for (const pendingRoot of partition.selected) {
    const root = pendingRoot.replace(/^pending\//, 'skills/');
    const tree = gitRead(['rev-parse', `${run.head_sha}:${root}`]);
    assert.match(tree, /^[a-f0-9]{40}$/);
    assert.equal(tree, gitRead(['rev-parse', `${head}:${pendingRoot}`]), 'Unapproved tree');
    assert.equal(tree, gitRead(['rev-parse', `${currentSha}:${root}`]), 'Current source tree changed');
    const { meta } = JSON.parse(gitRead(['show', `${run.head_sha}:${root}/skill-report.json`]));
    verifyRootIdentity(root, meta);
    assert.equal(meta.slug, root.slice(7).replace('/', '-'), 'Report slug differs from canonical root');
    assert.match(meta.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    for (const field of ['content_hash', 'tree_hash']) assert.match(meta[field] ?? '', /^[a-f0-9]{64}$/);
    reports.push({
      root, slug: meta.slug, content_hash: meta.content_hash, tree_hash: meta.tree_hash,
      marketplace_commit_sha: run.head_sha, submissionId: approval.submission, prNumber: number,
    });
  }
  assert.equal(new Set(reports.map(r => r.slug)).size, reports.length, 'Duplicate reviewed part slugs');
  const diffPaths = gitRead(['diff', '--name-only', '--no-renames', '-z', parentSha, run.head_sha, '--', 'skills/']).split('\0').filter(Boolean);
  const actualRoots = publicationRoots(diffPaths.map(path => ({ path })), partLimit);
  assert.deepEqual(reports.map(r => r.root).sort(), actualRoots, 'Reviewed part root coverage differs');

  const providerJob = originalJobs.jobs.filter(j => j.steps?.some(s => s.name === 'Sync skills to Supabase'));
  assert.equal(providerJob.length, 1, 'Missing unique provider job');
  const log = readRaw(`repos/${repo}/actions/jobs/${providerJob[0].id}/logs`).toString('utf8');
  const outcomes = verifyOriginalOutcomes(log, reports);

  const isFinal = part === allPartNums.at(-1);
  const allSlugs = partition.roots.map(r => r.slice(8).replace('/', '-')).sort();
  const callbacks = isFinal ? [{ submission_id: approval.submission, skill_slugs: allSlugs }] : [];
  return { run, approval, part, isFinal, publisherId, priorParts, reports, callbacks, allSlugs, quarantine: [], outcomes };
}

export async function prepareReviewedPart(id, {
  request = api,
  gitRead = git,
  readProvider = providerRead,
  readRaw = createGithubEvidenceReader(),
  readArtifact = artifactSlugs,
  env = process.env,
  planFile = 'batch-recovery-plan.json',
} = {}) {
  assert.equal(env.GITHUB_RUN_ATTEMPT, '1', 'Reviewed part recovery requires a fresh attempt');
  const plan = loadReviewedPart(id, env.GITHUB_SHA, { request, gitRead, readRaw, readArtifact });
  const apiReader = endpoint => request(endpoint.slice(`repos/${repo}/`.length));
  verifyNoOtherRecovery(plan.run, Number(env.GITHUB_RUN_ID), apiReader);
  assert.equal(latestStatus(plan.run.head_sha, `agentcrew/provider-reconciliation/${plan.run.id}`, apiReader), null, 'Failed push already reconciled');

  const readProjection = projectionReader(readProvider);
  const pending = [], reused = [];
  for (const r of plan.reports) {
    const p = await readProjection(r);
    (classifyProjection(r, p.skills, p.artifacts) === 'initial' ? pending : reused).push(r);
  }
  assert.deepEqual(reused.map(r => r.slug).sort(), [...plan.outcomes.synced].sort(), 'Unproven provider reuse');
  assert.deepEqual(pending.map(r => r.slug).sort(), [...plan.outcomes.failed].sort(), 'Original failed roots already changed; inspect effects');

  for (const prior of plan.priorParts) {
    await verifyProviderPart(plan.approval, prior.part, prior.sha, readProvider, verifyProviderProjection, gitRead);
  }

  const rows = await readProvider('submissions', ['id', plan.approval.submission], 'status,pr_number,workflow_run_id,published_at,published_skill_slugs');
  assert.equal(rows.length, 1, 'Missing callback receiver state');
  assert.equal(rows[0].published_at, null, 'Callback already received');
  assert.ok(rows[0].published_skill_slugs == null || (Array.isArray(rows[0].published_skill_slugs) && rows[0].published_skill_slugs.length === 0), 'Callback already received');
  if (plan.isFinal) {
    assert.equal(rows[0].pr_number, plan.approval.number, 'Callback PR mismatch');
    assert.equal(String(rows[0].workflow_run_id), String(plan.publisherId), 'Callback publisher mismatch');
    assert.equal(rows[0].status, 'approved', 'Callback already received or state unknown');
  } else {
    assert.notEqual(rows[0].status, 'published', 'Submission already published before final part');
  }

  writeFileSync(planFile, JSON.stringify({
    run: plan.run,
    publisherId: plan.publisherId,
    reports: plan.reports,
    callbacks: plan.callbacks,
    quarantine: [],
    outcomes: plan.outcomes,
  }));
  appendFileSync(env.GITHUB_OUTPUT, [
    `sync_commit_sha=${plan.run.head_sha}`,
    `recovery_slugs=${plan.reports.map(r => r.slug).join(',')}`,
    'provider_mode=partial-batch',
    'provider_complete=false',
    'batch_recovery=false',
    `reviewed_pr=${plan.approval.number}`,
    `reviewed_part=${plan.part}`,
    `reviewed_final=${plan.isFinal}`,
    `batch_pending_paths=${pending.map(r => r.root.slice(7)).join(' ')}`,
    `batch_reused_slugs=${reused.map(r => r.slug).join(',')}`,
    '',
  ].join('\n'));
  console.log(JSON.stringify({
    failedRunId: plan.run.id,
    reviewedPr: plan.approval.number,
    reviewedPart: plan.part,
    reviewedFinal: plan.isFinal,
    initial: pending.map(r => r.slug),
    reused: reused.map(r => r.slug),
  }));
}

export async function reconcileReviewedPart(id, recovery, {
  request = api,
  gitRead = git,
  readProvider = providerRead,
  readRaw = createGithubEvidenceReader(),
  readArtifact = artifactSlugs,
  env = process.env,
} = {}) {
  trusted(recovery, 'workflow_dispatch', 'success');
  assert.equal(recovery.run_attempt, 1, 'Reviewed part reconciliation requires a single recovery attempt');
  assert.equal(recovery.display_title, `Recover provider sync ${id}`);
  const plan = loadReviewedPart(id, recovery.head_sha, { request, gitRead, readRaw, readArtifact });
  assert.ok(Date.parse(recovery.created_at) > Date.parse(plan.run.created_at));
  verifyNoOtherRecovery(plan.run, recovery.id, endpoint => request(endpoint.slice(`repos/${repo}/`.length)));

  const recovered = request(`actions/runs/${recovery.id}/attempts/${recovery.run_attempt}/jobs?per_page=100`);
  for (const name of ['Validate trusted sync correlation', 'Sync skills to Supabase',
    'Upload provider-complete synced slugs artifact', 'Read back reviewed part from the provider']) {
    verifyStage(recovered, name, 'success');
  }
  const finalConclusion = plan.isFinal ? 'success' : 'skipped';
  verifyStage(recovered, 'Notify skillstore - Published submissions', finalConclusion);
  verifyStage(recovered, 'Verify complete reviewed submission callback', finalConclusion);
  for (const name of ['calculate-scores', 'cache-invalidate']) {
    assert.ok(recovered.jobs.filter(j => j.name === name && j.conclusion === 'success').length === 1, `Incomplete ${name}`);
  }
  assert.deepEqual(readArtifact(recovery.id).sort(), plan.reports.map(r => r.slug).sort(), 'Recovery artifact scope mismatch');

  const readProjection = projectionReader(readProvider);
  await verifyBatchProviders(plan, readProjection, readProvider);
  for (const prior of plan.priorParts) {
    await verifyProviderPart(plan.approval, prior.part, prior.sha, readProvider, verifyProviderProjection, gitRead);
  }
  const callbackRows = await readProvider('submissions', ['id', plan.approval.submission], 'status,published_at,published_skill_slugs');
  if (plan.isFinal) {
    verifyPublishedSubmission(plan.allSlugs, callbackRows);
  } else {
    assert.equal(callbackRows.length, 1, 'Missing callback receiver');
    assert.notEqual(callbackRows[0].status, 'published', 'Unexpected published callback on non-final part');
    assert.equal(callbackRows[0].published_at, null, 'Unexpected publication timestamp on non-final part');
    assert.ok(callbackRows[0].published_skill_slugs == null
      || (Array.isArray(callbackRows[0].published_skill_slugs) && callbackRows[0].published_skill_slugs.length === 0),
      'Unexpected published slugs on non-final part');
  }
  appendFileSync(env.GITHUB_OUTPUT, `publication_sha=${plan.run.head_sha}\n`);
  console.log(JSON.stringify({
    failedRunId: plan.run.id,
    recoveryRunId: recovery.id,
    reviewedPr: plan.approval.number,
    reviewedPart: plan.part,
    reviewedFinal: plan.isFinal,
    verifiedSlugs: plan.reports.map(r => r.slug),
    callbackCount: plan.isFinal ? plan.allSlugs.length : 0,
  }));
}
export async function reconcileBatch(id,recovery) {
  trusted(recovery,'workflow_dispatch','success');
  assert.equal(recovery.display_title,`Recover provider sync ${id}`);
  const plan=await loadBatch(id,recovery.head_sha);
  assert.ok(Date.parse(recovery.created_at)>Date.parse(plan.run.created_at));
  const recovered=jobs(recovery);
  for(const name of ['Validate trusted sync correlation','Sync skills to Supabase','Upload provider-complete synced slugs artifact','Notify skillstore - Published submissions']) verifyStage(recovered,name,'success');
  for(const name of ['calculate-scores','cache-invalidate']) assert.ok(recovered.jobs.filter(j=>j.name===name && j.conclusion==='success').length===1,`Incomplete ${name}`);
  assert.deepEqual(artifactSlugs(recovery.id).sort(),plan.reports.map(r=>r.slug).sort());
  await verifyBatchProviders(plan);
  for(const c of plan.callbacks) verifyPublishedSubmission(c.skill_slugs,await providerRead('submissions',['id',c.submission_id],'status,published_at,published_skill_slugs'));
  appendFileSync(process.env.GITHUB_OUTPUT,`publication_sha=${plan.run.head_sha}\n`);
  console.log(JSON.stringify({failedRunId:plan.run.id,recoveryRunId:recovery.id,verifiedSlugs:plan.reports.map(r=>r.slug)}));
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href) {
  assert.equal(process.argv[2],'verify');
  await verifyBatchProviders(JSON.parse(readFileSync('batch-recovery-plan.json','utf8')));
}
