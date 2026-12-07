import assert from 'node:assert/strict';
import test from 'node:test';
import { recoveryPlan, verifyRejectedUpdate } from '../prepare-sync-recovery.mjs';
import { unstartedEvidence } from './fixtures/unstarted-provider-evidence.mjs';

import { inspectedUpdate, rejectedUpdate } from '../reconcile-submission-sync.mjs';

const repo='aiskillstore/marketplace';
function evidence() {
  const root='skills/owner/demo', tree='b'.repeat(40);
  return {
    run:{id:1,event:'push',status:'completed',conclusion:'failure',head_sha:'a'.repeat(40),path:'.github/workflows/sync-to-supabase.yml',head_branch:'main',head_repository:{full_name:repo}},
    latestPush:{id:1},
    jobs:{total_count:1,jobs:[{steps:[{name:'Wait for authoritative publication completion',conclusion:'success'},{name:'Sync skills to Supabase',conclusion:'failure'}]}]},
    files:[{path:`${root}/SKILL.md`,status:'M'}],
    reports:[{root,meta:{slug:'owner-demo',content_hash:'c'.repeat(64),tree_hash:'d'.repeat(64)}}],
    trees:[{root,published:tree,current:tree,approved:tree}],
    approvals:[{merged:true,base:{ref:'main',repo:{full_name:repo}},head:{ref:'submission/example',sha:'e'.repeat(40),repo:{full_name:repo}},merge_commit_sha:'f'.repeat(40),user:{id:254047988,login:'ai-skill-store[bot]'}}],
  };
}
test('recovery derives a bounded exact scope from a failed push and unchanged approved trees',()=>{
  assert.deepEqual(recoveryPlan(evidence()),{commit:'a'.repeat(40),roots:['skills/owner/demo'],slugs:['owner-demo'],providerMode:'resume-current'});
});
test('independent publication proof allows only originally skipped provider to start',()=>{
  const e=evidence(); e.publicationRecovered=true;
  e.jobs.jobs[0].steps[0].conclusion='failure';e.jobs.jobs[0].steps[1].conclusion='skipped';
  e.providerEvidence={callback:{status:'approved',published_at:null,published_skill_slugs:null},projections:[{root:'skills/owner/demo',skills:[],artifacts:[]}]};
  assert.deepEqual(recoveryPlan(e),{commit:'a'.repeat(40),roots:['skills/owner/demo'],slugs:['owner-demo'],providerMode:'initial-sync'});
  for (const mutate of [x=>delete x.providerEvidence,x=>x.providerEvidence.callback.status='published',x=>x.providerEvidence.callback.published_at='2026-11-14T00:00:00Z',x=>x.providerEvidence.callback.published_skill_slugs=['owner-demo'],x=>x.providerEvidence.projections=[],x=>x.providerEvidence.projections[0].skills=[{id:'partial'}],x=>x.providerEvidence.projections[0].artifacts=[{id:'partial'}]]) {
    const invalid=structuredClone(e);mutate(invalid);assert.throws(()=>recoveryPlan(invalid));
  }
  e.jobs.jobs[0].steps[1].conclusion='failure';assert.throws(()=>recoveryPlan(e));
});
test('unknown execution, wrong owners, changed trees and incomplete evidence cannot authorize resume',()=>{
  for(const mutate of [e=>e.latestPush.id=2,e=>e.run.event='workflow_dispatch',e=>e.run.conclusion='cancelled',e=>e.run.head_repository.full_name='fork/repo',e=>e.jobs.total_count=2,e=>e.jobs.jobs[0].steps[0].conclusion='failure',e=>e.jobs.jobs[0].steps[1].conclusion='success',e=>e.trees[0].current='9'.repeat(40),e=>e.trees[0].approved='9'.repeat(40),e=>e.reports=[],e=>e.approvals[0].user.id=1,e=>e.approvals[0].merged=false,e=>e.files[0].path='scripts/unsafe.mjs',e=>e.reports[0].meta.tree_hash=null]) {
    const e=evidence();mutate(e);assert.throws(()=>recoveryPlan(e));
  }
});

test('inspected unacquired/guard-skipped attempts permit initial sync only with empty exact provider and callback evidence',()=>{
  const e=evidence(); const proof=unstartedEvidence();
  e.run=proof.run; e.latestPush={id:e.run.id}; e.jobs=proof.attempts[1].jobs;
  e.unstartedRecovery=proof;
  e.approvals[0].number=42;e.approvals[0].head.sha='b'.repeat(40);e.approvals[0].merge_commit_sha='c'.repeat(40);
  e.providerEvidence={callback:{status:'approved',published_at:null,published_skill_slugs:null},projections:[{root:'skills/owner/demo',skills:[],artifacts:[]}]};
  assert.deepEqual(recoveryPlan(e),{commit:e.run.head_sha,roots:['skills/owner/demo'],slugs:['owner-demo'],providerMode:'initial-sync'});
  for (const mutate of [x=>x.approvals[0].number=99,x=>delete x.unstartedRecovery,x=>x.unstartedRecovery.attempts.pop(),x=>x.unstartedRecovery.run={...x.run,id:102},x=>delete x.providerEvidence,x=>x.providerEvidence.callback.status='published',x=>x.providerEvidence.projections[0].skills=[{id:'partial'}],x=>x.providerEvidence.projections[0].artifacts=[{id:'partial'}]]) {
    const invalid=structuredClone(e);mutate(invalid);assert.throws(()=>recoveryPlan(invalid));
  }
});

test('one inspected source rejection can update only its exact previous active artifact', async () => {
  const entry = rejectedUpdate;
  const run = { ...evidence().run, id: entry.run, head_sha: entry.sha, run_attempt: 1 };
  const commit = { sha: entry.sha, parents: [{sha: entry.parent}] };
  assert.equal(inspectedUpdate(run, commit, {head_sha: entry.parent}), true);
  assert.equal(inspectedUpdate({...run, id: 1}, commit, {}), false);
  assert.throws(() => inspectedUpdate({...run, run_attempt: 2}, commit, {head_sha: entry.parent}));
  assert.throws(() => inspectedUpdate(run, commit, {head_sha: 'other'}));
  const common = { marketplace_commit_sha: entry.prior, tree_hash: 'a'.repeat(64),
    content_hash: '0b995266eaa9f4191c7d8fc63e43d66f41c0adb534dc19a63cce8a0c955cd33f', artifact_revision: 16 };
  const skill = {...common, id:'s', slug: entry.slug, status:'approved', distribution_state:'active', plugin_path:entry.root, current_artifact_version_id:'v'};
  const artifact = {...common, id:'v', skill_id:'s', source_path:entry.root, snapshot_status:'exact'};
  const callback = {pr_number:entry.pr, workflow_run_id:entry.publisher, status:'approved', published_at:null, published_skill_slugs:[]};
  const log = `✗ Error syncing ${entry.slug}: Source distribution is suppressed or could not be verified\nℹ Sync complete: 0 synced, 1 errors`;
  const steps = [['Sync skills to Supabase','failure'], ['Upload provider-complete synced slugs artifact','skipped'],
    ['Notify skillstore - Published submissions','skipped'], ['Record durable publication provider result','success']].map(([name,conclusion])=>({name, conclusion}));
  let candidateArtifacts = [];
  const input = {run, jobs:{jobs:[{id:entry.job,name:'sync',steps}]}, submissionId:entry.submission, roots:[entry.root],
    reports:[{meta:{previous_tree_hash:common.tree_hash}}], log,
    readProvider: async (table, filter) => table === 'submissions' ? [callback] : table === 'skills' ? [skill]
      : filter[0] === 'id' ? [artifact] : candidateArtifacts };
  await verifyRejectedUpdate(input);
  await assert.rejects(verifyRejectedUpdate({...input, log:log.replace('0 synced','1 synced')}));
  candidateArtifacts = [{id:'unexpected'}]; await assert.rejects(verifyRejectedUpdate(input)); candidateArtifacts = [];
  artifact.marketplace_commit_sha = entry.sha; await assert.rejects(verifyRejectedUpdate(input)); artifact.marketplace_commit_sha = entry.prior;
  skill.distribution_state = 'withdrawn'; await assert.rejects(verifyRejectedUpdate(input)); skill.distribution_state = 'active';
  callback.status = 'published'; await assert.rejects(verifyRejectedUpdate(input));
});
