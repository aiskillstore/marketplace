import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { verifyCacheOnlyStages, verifiedWarmArtifact } from './cache-only-reconciliation.mjs';
import { verifyAncillaryStages, verifiedScoreArtifact } from './ancillary-sync-reconciliation.mjs';
import { verifiedPublicationRecovery, verifyPostpushLineage } from './publication-postpush-recovery.mjs';
import { loadUnstartedProviderRecovery, verifyUnstartedProviderRecovery, verifyNoOtherRecovery } from './unstarted-provider-recovery.mjs';

const repo = 'aiskillstore/marketplace';
const prefix = `repos/${repo}`;
const sha40 = /^[a-f0-9]{40}$/;
const sha64 = /^[a-f0-9]{64}$/;
const syncPath = '.github/workflows/sync-to-supabase.yml';

// Original attempt 1 entered CLI 2.18.2, rejected the sole source before the
// first Skill/artifact write, and skipped its published callback. Its parent
// is the preceding successful push for a different, already completed PR.
export const rejectedUpdate = Object.freeze({
  run: 47770669524, job: 146466114558, publisher: 47770597943, pr: 4096,
  sha: 'cd1738f044552d94ebfee5a3d37a15ecf20b8654', parent: 'ab27f2498f8a508987582e877d7a41ddb7f986e4',
  prior: '90969b50562eaf7f5c69872d50feeb11e0119801', slug: 'cagdasyurekli-agy-worker', root: 'skills/cagdasyurekli/agy-worker',
  submission: '7e6b215a-ca41-4936-a5ce-b384457de3d8',
});
export function inspectedUpdate(run, commit, baseline) {
  if (run.id !== rejectedUpdate.run) return false;
  trustedRun(run, 'push', 'failure');
  assert.equal(run.run_attempt, 1);
  assert.equal(run.head_sha, rejectedUpdate.sha);
  assert.equal(commit.sha, rejectedUpdate.sha);
  assert.equal(baseline.head_sha, rejectedUpdate.parent);
  assert.deepEqual(commit.parents.map(p => p.sha), [rejectedUpdate.parent]);
  return true;
}

export function publicationRoots(files, maxRoots = 25) {
  assert.ok(Number.isSafeInteger(maxRoots) && maxRoots >= 1 && maxRoots <= 1000);
  assert.ok(Array.isArray(files) && files.length > 0 && files.length <= 10000);
  const paths = files.map(f => f.filename ?? f.path);
  assert.equal(new Set(paths).size, paths.length, 'Duplicate publication files');
  for (const path of paths) assert.ok(typeof path === 'string' && !path.split('/').some(s => !s || s === '.' || s === '..') && !path.includes('\\\\'), 'Unsafe publication path');
  const roots = [...new Set(paths.map(path => path.match(/^(skills\/[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)?)\/(?:SKILL\.md|skill-report\.json)$/)?.[1]).filter(Boolean))].sort();
  assert.ok(roots.length > 0 && roots.length <= maxRoots, 'Missing or oversized publication roots');
  for (const path of paths) assert.equal(roots.filter(root => path.startsWith(`${root}/`)).length, 1, 'Ambiguous or unfrozen publication file');
  return roots;
}

// This only proves set coverage. Callers must independently verify each run,
// immutable source tree, provider projection and final callback before closing.
// A larger publication does not increase the per-run production write limit.
export function verifyBoundedRecoveryCoverage(expectedSlugs, batches) {
  const validSlug = value => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]*$/.test(value);
  assert.ok(Array.isArray(expectedSlugs) && expectedSlugs.length > 0 && expectedSlugs.length <= 1000);
  assert.ok(expectedSlugs.every(validSlug) && new Set(expectedSlugs).size === expectedSlugs.length, 'Invalid expected slug set');
  assert.ok(Array.isArray(batches) && batches.length > 0 && batches.length <= 100, 'Invalid recovery run inventory');
  const runIds = new Set();
  const covered = new Set();
  for (const { runId, slugs } of batches) {
    assert.ok(Number.isSafeInteger(runId) && runId > 0 && !runIds.has(runId), 'Duplicate or invalid recovery run');
    runIds.add(runId);
    assert.ok(Array.isArray(slugs) && slugs.length > 0 && slugs.length <= 64, 'Recovery batch exceeds production limit');
    for (const slug of slugs) {
      assert.ok(validSlug(slug) && !covered.has(slug), 'Duplicate or invalid recovered slug');
      covered.add(slug);
    }
  }
  const actual = [...covered].sort();
  assert.deepEqual(actual, [...expectedSlugs].sort(), 'Recovery coverage differs from exact publication');
  return actual;
}

export function verifyRootIdentity(root, meta) {
  if (root.split('/').length === 2) {
    assert.equal(meta.source_type, 'official', 'Flat publication must be official');
    assert.equal(meta.slug, root.split('/')[1]);
    assert.ok(sha40.test(meta.source_ref));
    assert.equal(meta.source_url, `https://github.com/anthropics/skills/tree/${meta.source_ref}/skills/${meta.slug}`, 'Untrusted official source');
  }
}
export function submissionIdentity(pr, message) {
  const fromPr = [...String(pr.body ?? '').matchAll(/Submission ID[^`\n]*`([0-9a-f-]{36})`/g)].map(m => m[1]);
  const fromCommit = [...String(message).matchAll(/\[submission:\s*([0-9a-f-]{36})\]/g)].map(m => m[1]);
  assert.equal(fromPr.length, 1, 'Missing/ambiguous PR submission identity');
  assert.equal(fromCommit.length, 1, 'Missing/ambiguous publication submission identity');
  assert.match(fromPr[0], /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);
  assert.equal(fromPr[0], fromCommit[0], 'Callback identity differs from approved submission');
  return fromPr[0];
}

export function verifyPublishedSubmission(slugs, rows) {
  assert.equal(rows.length, 1, 'Missing/ambiguous callback receiver');
  assert.equal(rows[0].status, 'published', 'Published callback has not committed');
  assert.ok(Number.isFinite(Date.parse(rows[0].published_at)), 'Missing publication timestamp');
  assert.ok(Array.isArray(rows[0].published_skill_slugs));
  assert.deepEqual([...rows[0].published_skill_slugs].sort(), [...slugs].sort(), 'Published callback scope mismatch');
}

function closedJobs(result) {
  assert.ok(result.jobs?.length > 0 && result.total_count === result.jobs.length, 'Incomplete jobs evidence');
  return result.jobs;
}
function step(jobs, name, conclusion) {
  const matches = jobs.flatMap(j => j.steps ?? []).filter(s => s.name === name);
  assert.ok(matches.length === 1 && matches[0].conclusion === conclusion, `Missing closed step: ${name}`);
}
function trustedRun(run, event, conclusion, path = syncPath) {
  assert.ok(Number.isSafeInteger(run.id) && run.id > 0 && Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0);
  assert.ok(run.event === event && run.status === 'completed' && run.conclusion === conclusion
    && run.head_branch === 'main' && run.head_repository?.full_name === repo
    && run.path === path && sha40.test(run.head_sha), 'Untrusted run');
}

// Bounded intentionally: one linear submission publication, <=25 canonical roots.
// Accumulated/multi-publication pushes need their own explicit inspected proof.
export function verifySubmissionRecovery(e, readCommit) {
  trustedRun(e.push, 'push', 'failure');
  const cacheOnly = e.recovery.path === '.github/workflows/warm-cache.yml';
  trustedRun(e.recovery, 'workflow_dispatch', 'success', cacheOnly ? '.github/workflows/warm-cache.yml' : syncPath);
  if (cacheOnly) assert.equal(e.recovery.head_sha, e.push.head_sha, 'Cache recovery source tree mismatch');
  const resumed = e.recovery.display_title === `Recover provider sync ${e.push.id}`;
  assert.ok((e.recovery.head_sha === e.push.head_sha || resumed) && e.recovery.id !== e.push.id
    && Date.parse(e.recovery.created_at) > Date.parse(e.push.created_at), 'Recovery version mismatch');
  assert.ok(e.baseline?.conclusion === 'success' && sha40.test(e.baseline.head_sha));
  const trailers = [...e.commit.message.matchAll(/^AgentCrew-Publication: (submission-pr-([1-9][0-9]*)-([a-f0-9]{40})-([a-f0-9]{40}))$/gm)];
  assert.equal(trailers.length, 1, 'Requires one publication correlation');
  const [, , number, head, merge] = trailers[0];
  if (e.unstartedRecovery) {
    assert.ok(resumed && !cacheOnly && !e.scoreRecovery && !e.publicationRecovered, 'Unstarted recovery requires inspected provider resume');
    assert.equal(e.parentContainsMerge, true, 'Publication parent does not contain the approved merge');
    assert.deepEqual(e.unstartedRecovery.run, e.push, 'Unstarted proof belongs to another push');
    assert.deepEqual(e.unstartedRecovery.commit, e.commit, 'Unstarted proof belongs to another publication');
    verifyUnstartedProviderRecovery(e.unstartedRecovery);
    assert.deepEqual(e.unstartedRecovery.attempts.at(-1).jobs, e.originalJobs, 'Unstarted proof does not cover current original jobs');
  }
  assert.ok(e.commit.parents?.length === 1 && sha40.test(e.commit.parents[0].sha)
    && (e.unstartedRecovery || e.publicationRecovered || (resumed && inspectedUpdate(e.push, e.commit, e.baseline)) || e.commit.parents[0].sha === merge), 'Not a linear submission publication');
  if (e.publicationRecovered) assert.ok(resumed && !cacheOnly && !e.scoreRecovery, 'Postpush recovery requires inspected provider resume');
  const p = e.pr;
  assert.ok(p.number === Number(number) && p.merged === true && p.merge_commit_sha === merge
    && p.user?.id === 254047988 && p.user.login === 'ai-skill-store[bot]'
    && p.head?.sha === head && p.head.ref?.startsWith('submission/')
    && p.head.repo?.full_name === repo && p.base?.ref === 'main' && p.base.repo?.full_name === repo, 'Untrusted publication owner');
  if (e.publicationRecovered) verifyPostpushLineage(e.baseline.head_sha,e.commit,p,readCommit);
  const original = closedJobs(e.originalJobs), recovered = closedJobs(e.recoveryJobs);
  if (resumed) {
    step(recovered, 'Validate trusted sync correlation', 'success');
    assert.ok(e.recoveryTrees?.length === e.reports.length, 'Missing resumed tree evidence');
    for (const { root } of e.reports) {
      const matches = e.recoveryTrees.filter(t => t.root === root);
      assert.ok(matches.length === 1 && sha40.test(matches[0].published)
        && matches[0].published === matches[0].recovered, 'Resumed source tree mismatch');
    }
  }
  if (e.scoreRecovery) {
    assert.ok(cacheOnly, 'Separate scoring requires exact cache recovery');
    trustedRun(e.scoreRecovery, 'workflow_dispatch', 'success', '.github/workflows/recalculate-scores.yml');
    assert.ok(e.scoreRecovery.head_sha === e.push.head_sha && e.scoreRecovery.id !== e.push.id
      && e.scoreRecovery.id !== e.recovery.id, 'Score recovery version mismatch');
    verifyAncillaryStages(e, original, recovered);
  } else if (cacheOnly) {
    verifyCacheOnlyStages(e, original, recovered);
  } else {
    const originalProvider = original.flatMap(j => j.steps ?? []).filter(s => s.name === 'Sync skills to Supabase');
    if (!e.unstartedRecovery) {
      step(original, 'Wait for authoritative publication completion', e.publicationRecovered ? 'failure' : 'success');
      assert.equal(originalProvider.length, 1);
      if (originalProvider[0].conclusion === 'success') {
        assert.ok(resumed, 'Provider-complete recovery requires inspected resume mode');
        step(original, 'Upload provider-complete synced slugs artifact', 'success');
        step(original, 'Notify skillstore - Published submissions', 'failure');
      } else step(original, 'Sync skills to Supabase', e.publicationRecovered ? 'skipped' : 'failure');
    }
    for (const name of ['Sync skills to Supabase', 'Upload provider-complete synced slugs artifact',
      'Notify skillstore - Published submissions']) step(recovered, name, 'success');
    step(recovered, 'Reconcile durable security change events', originalProvider[0]?.conclusion === 'success' ? 'skipped' : 'success');
    for (const name of ['calculate-scores', 'cache-invalidate']) {
      const matches = recovered.filter(j => j.name === name);
      assert.ok(matches.length === 1 && matches[0].conclusion === 'success', `Incomplete ${name}`);
    }
  }
  assert.ok(e.files.length > 0 && e.files.length < 300, 'Incomplete changed files');
  const roots = new Set(publicationRoots(e.files));
  for (const f of e.files) assert.ok(['added','modified'].includes(f.status) && !f.previous_filename, 'Unsafe publication range');
  assert.ok(roots.size > 0 && roots.size <= 25 && e.reports.length === roots.size);
  const seen = new Set();
  const plan = e.reports.map(({root,meta}) => {
    assert.ok(roots.has(root) && !seen.has(root)); seen.add(root);
    verifyRootIdentity(root, meta);
    assert.ok(/^[a-z0-9][a-z0-9._-]*$/.test(meta.slug) && sha64.test(meta.content_hash) && sha64.test(meta.tree_hash), 'Missing pinned identity');
    assert.ok(e.files.some(f => f.filename === `${root}/SKILL.md`) && e.files.some(f => f.filename === `${root}/skill-report.json`));
    return {root,slug:meta.slug,content_hash:meta.content_hash,tree_hash:meta.tree_hash,marketplace_commit_sha:e.push.head_sha};
  }).sort((a,b)=>a.slug.localeCompare(b.slug));
  assert.equal(new Set(plan.map(p=>p.slug)).size, plan.length, 'Duplicate slugs');
  assert.deepEqual([...e.slugs].sort(), plan.map(p=>p.slug).sort(), 'Recovery must cover exact changed slug set');
  return plan;
}

export function verifyProviderProjection(expected, skills, artifacts) {
  assert.equal(skills.length,1,'Missing/ambiguous provider skill');
  assert.equal(artifacts.length,1,'Missing/ambiguous current artifact');
  const s=skills[0], a=artifacts[0];
  assert.ok(s.id && s.current_artifact_version_id && Number.isSafeInteger(s.artifact_revision) && s.artifact_revision>0);
  assert.equal(s.slug,expected.slug); assert.equal(s.plugin_path,expected.root);
  assert.equal(a.id,s.current_artifact_version_id); assert.equal(a.skill_id,s.id);
  assert.equal(a.source_path,expected.root); assert.equal(a.artifact_revision,s.artifact_revision);
  assert.equal(a.snapshot_status,'exact');
  for(const field of ['marketplace_commit_sha','content_hash','tree_hash']) {
    assert.equal(s[field],expected[field],`Provider projection ${field}`);
    assert.equal(a[field],expected[field],`Current artifact ${field}`);
  }
}
export function createGithubEvidenceReader(execute = execFileSync) {
  let allowsEscapes;
  const capture = { maxBuffer: 2 * 1024 * 1024, timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] };
  return endpoint => {
    const args = ['api', endpoint];
    if (/\/actions\/(?:artifacts\/[1-9][0-9]*\/zip|jobs\/[1-9][0-9]*\/logs)$/.test(endpoint)) {
      // New gh guards non-JSON output even when piped. These bytes go only to
      // bounded process buffers and strict verifiers, never a terminal or shell.
      // Probe local help once, so older supported gh versions remain usable.
      if (allowsEscapes === undefined) {
        const help = execute('gh', ['api', '--help'], capture).toString('utf8');
        allowsEscapes = /^[ \t]*--allow-escape-sequences(?:\[=true\|false\])?(?:\s|$)/m.test(help);
      }
      if (allowsEscapes) args.push('--allow-escape-sequences');
    }
    return execute('gh', args, capture);
  };
}
const rawApi = createGithubEvidenceReader();
const api = endpoint => JSON.parse(rawApi(endpoint));
function sourceArtifact(runId) {
  const result=api(`${prefix}/actions/runs/${runId}/artifacts?per_page=100`);
  assert.ok(result.total_count === result.artifacts.length && result.total_count < 100);
  const matches=result.artifacts.filter(a=>a.name==='synced-slugs');
  assert.equal(matches.length,1,'One exact provider artifact required');
  const a=matches[0];
  assert.ok(!a.expired && a.size_in_bytes>0 && a.size_in_bytes<=65536 && /^sha256:[a-f0-9]{64}$/.test(a.digest), 'Invalid artifact metadata');
  return a;
}
export function artifactSlugs(runId) {
  const a = sourceArtifact(runId);
  return verifiedArtifactSlugs(rawApi(`${prefix}/actions/artifacts/${a.id}/zip`), a);
}
export function verifiedArtifactSlugs(zip,a) {
  assert.ok(!a.expired && a.size_in_bytes===zip.length && zip.length>0 && zip.length<=65536);
  assert.equal(`sha256:${createHash('sha256').update(zip).digest('hex')}`,a.digest,'Artifact digest mismatch');
  // stdlib, no filesystem extraction and no archive paths used as commands.
  const text=execFileSync('python3',['-c',`import sys,io,zipfile,stat\nz=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))\ni=z.infolist()\nassert len(i)==1 and i[0].filename=='synced-slugs.txt' and i[0].file_size<=8192\nassert not stat.S_ISLNK(i[0].external_attr >> 16)\nsys.stdout.buffer.write(z.read(i[0]))`],{input:zip,maxBuffer:8192,timeout:10000}).toString('utf8');
  return text.trim().split('\n').map(s=>s.trim());
}
export async function providerRead(table, filter, select) {
  const base=new URL(process.env.SUPABASE_URL);
  assert.ok(base.protocol==='https:' && !base.username && !base.password);
  const url=new URL(`/rest/v1/${table}`,base);
  url.searchParams.set('select',select); url.searchParams.set(filter[0],`eq.${filter[1]}`); url.searchParams.set('limit','2');
  const key=process.env.SUPABASE_SERVICE_KEY;
  assert.ok(key,'Missing runtime provider handle');
  const response=await fetch(url,{method:'GET',redirect:'error',signal:AbortSignal.timeout(15000),headers:{apikey:key,Authorization:`Bearer ${key}`,'Accept-Profile':'skillstore'}});
  assert.ok(response.ok,`Provider read failed: HTTP ${response.status}`);
  const text=await response.text(); assert.ok(text.length<=16384,'Oversized provider evidence');
  return JSON.parse(text);
}
export async function main() {
  if (process.env.AUDIT_PR) {
    assert.ok(!process.env.SCORE_RECOVERY_RUN_ID, 'Cannot mix score recovery and audit scope');
    const { mainAuditRecovery } = await import('./reconcile-audit-sync.mjs');
    return mainAuditRecovery();
  }
  assert.equal(process.env.GITHUB_EVENT_NAME,'workflow_dispatch');
  assert.equal(process.env.GITHUB_REF,'refs/heads/main');
  assert.equal(process.env.GITHUB_REPOSITORY,repo);
  const ids=[process.env.FAILED_RUN_ID,process.env.RECOVERY_RUN_ID];
  assert.ok(ids.every(id=>/^[1-9][0-9]*$/.test(id)) && ids[0]!==ids[1]);
  const [push,recovery]=ids.map(id=>api(`${prefix}/actions/runs/${id}`));
  const inventory=api(`${prefix}/actions/workflows/sync-to-supabase.yml/runs?per_page=100`).workflow_runs;
  // Exact historical run is outside bounded inventory -> visible failure, not guessed coverage.
  assert.ok(inventory.some(r=>r.id===push.id),'Failed push outside bounded inventory');
  const baseline=inventory.filter(r=>r.event==='push' && r.status==='completed' && r.created_at<push.created_at)
    .sort((a,b)=>b.created_at.localeCompare(a.created_at))[0];
  trustedRun(baseline,'push','success');
  const commit=api(`${prefix}/git/commits/${push.head_sha}`);
  const parent=commit.parents?.length===1 ? api(`${prefix}/git/commits/${commit.parents[0].sha}`) : null;
  const update = inspectedUpdate(push, commit, baseline);
  if(!update && /^AgentCrew-Publication: .+-part-/m.test(commit.message)) {
    assert.ok(!process.env.SCORE_RECOVERY_RUN_ID, 'Reviewed part recovery cannot mix scoring modes');
    const { reconcileReviewedPart } = await import('./batch-provider-recovery.mjs');
    return reconcileReviewedPart(push.id, recovery);
  }
  if(!update && parent?.message.includes('AgentCrew-Publication: submission-pr-')) {
    assert.ok(!process.env.SCORE_RECOVERY_RUN_ID, 'Batch recovery cannot mix scoring modes');
    const { reconcileBatch }=await import('./batch-provider-recovery.mjs');
    return reconcileBatch(push.id,recovery);
  }
  let comparison=api(`${prefix}/compare/${baseline.head_sha}...${push.head_sha}`);
  assert.equal(comparison.status,'ahead'); assert.ok(comparison.files.length<300,'Truncated comparison');
  const trailer=commit.message.match(/^AgentCrew-Publication: submission-pr-([1-9][0-9]*)-[a-f0-9]{40}-[a-f0-9]{40}$/m);
  assert.ok(trailer,'No exact submission publication');
  const pr=api(`${prefix}/pulls/${trailer[1]}`);
  const publicationRecovered=Boolean(verifiedPublicationRecovery(push,api));
  const originalJobs=api(`${prefix}/actions/runs/${push.id}/attempts/${push.run_attempt}/jobs?per_page=100`);
  let unstartedRecovery, parentContainsMerge;
  if (!publicationRecovered && !originalJobs.jobs?.flatMap(j=>j.steps??[]).some(s=>s.name==='Sync skills to Supabase' && ['success','failure'].includes(s.conclusion))) {
    verifyNoOtherRecovery(push, recovery.id, api);
    unstartedRecovery=loadUnstartedProviderRecovery(push,commit,api);
    assert.ok(commit.parents?.length===1 && sha40.test(commit.parents[0].sha));
    const lineage=api(`${prefix}/compare/${pr.merge_commit_sha}...${commit.parents[0].sha}`);
    assert.ok(['ahead','identical'].includes(lineage.status), 'Publication parent does not contain approved merge');
    parentContainsMerge=true;
    // A publisher may advance onto newer main while another submission is merged.
    // Verify only this exact, already-owned publication, never discard unrelated files.
    comparison=api(`${prefix}/compare/${commit.parents[0].sha}...${push.head_sha}`);
    assert.ok(comparison.status==='ahead' && comparison.files?.length>0 && comparison.files.length<300);
    assert.ok(comparison.files.every(f=>f.status==='renamed' && f.filename.startsWith('skills/')
      && f.previous_filename===f.filename.replace(/^skills\//,'pending/')), 'Unstarted recovery is not an exact pending-to-published move');
    comparison.files=comparison.files.map(({previous_filename,...f})=>({...f,status:'added'}));
  }
  if (publicationRecovered) comparison.files=comparison.files.flatMap(f=> {
    if (f.filename.startsWith('pending/') && f.status==='removed') return [];
    if (f.filename.startsWith('skills/') && f.status==='renamed' && f.previous_filename===f.filename.replace(/^skills\//,'pending/')) {
      const {previous_filename,...file}=f;return [{...file,status:'added'}];
    }
    return [f];
  });
  if (update) {
    verifyNoOtherRecovery(push, recovery.id, api);
    assert.equal(recovery.display_title, `Recover provider sync ${push.id}`);
    assert.equal(recovery.run_attempt, 1);
    assert.equal(submissionIdentity(pr, commit.message), rejectedUpdate.submission);
    assert.ok(comparison.files.every(f => (f.filename.startsWith(rejectedUpdate.root + '/') && f.status === 'modified')
      || (f.filename.startsWith(rejectedUpdate.root.replace('skills/', 'pending/') + '/') && f.status === 'removed')));
    comparison.files = comparison.files.filter(f => f.status === 'modified');
  }
  const roots=publicationRoots(comparison.files);
  assert.ok(roots.length>0 && roots.length<=25);
  const recoveryTrees=[];
  const reports=roots.map(root=> {
    assert.ok(/^skills\/[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)?$/.test(root));
    const pinned=api(`${prefix}/contents/${root}?ref=${push.head_sha}`);
    const pending=api(`${prefix}/contents/${root.replace(/^skills\//,'pending/')}?ref=${pr.head.sha}`);
    const entries=list=> {
      assert.ok(Array.isArray(list) && list.length>0 && list.length<1000 && list.every(f=>['file','dir'].includes(f.type)));
      assert.ok(['SKILL.md','skill-report.json'].every(n=>list.some(f=>f.name===n && f.type==='file')));
      return list.map(f=>({name:f.name,type:f.type,sha:f.sha})).sort((a,b)=>a.name.localeCompare(b.name));
    };
    assert.deepEqual(entries(pinned),entries(pending),'Publication differs from trusted pending tree');
    if (recovery.display_title === `Recover provider sync ${push.id}`) {
      const recovered=api(`${prefix}/contents/${root}?ref=${recovery.head_sha}`);
      assert.deepEqual(entries(pinned),entries(recovered),'Recovery main has a different source tree');
      // Tree IDs are computed from authenticated GitHub directory entries.
      const digest=list=>createHash('sha1').update(JSON.stringify(entries(list))).digest('hex');
      recoveryTrees.push({root,published:digest(pinned),recovered:digest(recovered)});
    }
    const report=api(`${prefix}/contents/${root}/skill-report.json?ref=${push.head_sha}`);
    assert.equal(report.encoding,'base64'); assert.ok(report.size<=1024*1024);
    const {meta}=JSON.parse(Buffer.from(report.content,'base64').toString('utf8'));
    return {root,meta:{slug:meta.slug,source_type:meta.source_type,source_ref:meta.source_ref,source_url:meta.source_url,content_hash:meta.content_hash,tree_hash:meta.tree_hash}};
  });
  const jobs=run=>api(`${prefix}/actions/runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`);
  const recoveryJobs = jobs(recovery);
  const cacheOnly = recovery.path === '.github/workflows/warm-cache.yml';
  let cacheEvidence, slugs;
  if (cacheOnly) {
    const a = sourceArtifact(push.id);
    slugs = verifiedArtifactSlugs(rawApi(`${prefix}/actions/artifacts/${a.id}/zip`), a);
    const inventory = api(`${prefix}/actions/runs/${recovery.id}/artifacts?per_page=100`);
    assert.equal(inventory.total_count, inventory.artifacts.length);
    const artifacts = inventory.artifacts.filter(a => a.name === `warm-cache-verification-${recovery.id}`);
    assert.equal(artifacts.length, 1, 'One exact warm artifact required');
    const artifact = artifacts[0];
    assert.ok(artifact.workflow_run?.id === recovery.id && artifact.workflow_run.head_sha === recovery.head_sha);
    const warmJobs = closedJobs(recoveryJobs).filter(j => j.name === 'warm');
    assert.equal(warmJobs.length, 1);
    assert.ok(Number.isSafeInteger(warmJobs[0].id) && warmJobs[0].id > 0);
    cacheEvidence = { sourceArtifact: a,
      ...verifiedWarmArtifact(rawApi(`${prefix}/actions/artifacts/${artifact.id}/zip`), artifact),
      log: rawApi(`${prefix}/actions/jobs/${warmJobs[0].id}/logs`).toString('utf8') };
  } else slugs = artifactSlugs(recovery.id);
  let scoreRecovery, scoreJobs, scoreEvidence;
  if (process.env.SCORE_RECOVERY_RUN_ID) {
    assert.ok(cacheOnly && /^[1-9][0-9]*$/.test(process.env.SCORE_RECOVERY_RUN_ID), 'Invalid score recovery input');
    scoreRecovery = api(`${prefix}/actions/runs/${process.env.SCORE_RECOVERY_RUN_ID}`);
    scoreJobs = jobs(scoreRecovery);
    const inventory = api(`${prefix}/actions/runs/${scoreRecovery.id}/artifacts?per_page=100`);
    assert.ok(inventory.total_count === inventory.artifacts.length && inventory.total_count < 100);
    const matches = inventory.artifacts.filter(a => a.name === `score-closure-${scoreRecovery.id}`);
    assert.equal(matches.length, 1, 'One exact score artifact required');
    const a = matches[0];
    assert.ok(a.workflow_run?.id === scoreRecovery.id && a.workflow_run.head_sha === scoreRecovery.head_sha);
    scoreEvidence = verifiedScoreArtifact(rawApi(`${prefix}/actions/artifacts/${a.id}/zip`), a);
  }
  const plan=verifySubmissionRecovery({push,recovery,baseline,commit,pr,files:comparison.files,reports,recoveryTrees,slugs,originalJobs,recoveryJobs,cacheEvidence,scoreRecovery,scoreJobs,scoreEvidence,publicationRecovered,unstartedRecovery,parentContainsMerge}, sha=>api(`${prefix}/git/commits/${sha}`));
  for(const expected of plan) {
    const skills=await providerRead('skills',['slug',expected.slug],'id,slug,plugin_path,marketplace_commit_sha,content_hash,tree_hash,current_artifact_version_id,artifact_revision');
    assert.equal(skills.length,1);
    const artifacts=await providerRead('skill_artifact_versions',['id',skills[0].current_artifact_version_id],'id,skill_id,source_path,marketplace_commit_sha,content_hash,tree_hash,artifact_revision,snapshot_status');
    verifyProviderProjection(expected,skills,artifacts);
  }
  const submissionId = submissionIdentity(pr, commit.message);
  const callback = await providerRead('submissions',['id',submissionId],'status,published_at,published_skill_slugs');
  verifyPublishedSubmission(plan.map(p=>p.slug),callback);
  // Output only safe control identifiers, never provider response or credentials.
  console.log(JSON.stringify({failedRunId:push.id,recoveryRunId:recovery.id,publicationSha:push.head_sha,verifiedSlugs:plan.map(p=>p.slug)}));
  const {appendFileSync}=await import('node:fs');
  appendFileSync(process.env.GITHUB_OUTPUT,`publication_sha=${push.head_sha}\n`);
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href) main().catch(error=>{console.error('Exact recovery reconciliation rejected; no provider writes or status closure performed.'); console.error('Evidence failure locations:', [...String(error?.stack ?? '').matchAll(/(?:scripts\/)?([a-z0-9-]+\.mjs):(\d+):(\d+)/g)].map(m=>`${m[1]}:${m[2]}:${m[3]}`).slice(0,8).join(', ')); if(Number.isInteger(error?.status)) console.error('Evidence subprocess exit:',error.status); process.exitCode=1;});
