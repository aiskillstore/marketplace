import { successfulPush, publicationRoot } from './fixtures/publication-baseline.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { trustedMerged, publicationIdentity, chooseAttempt, preflightContext, publicationFiles, main, reportContinuation } from '../continue-merged-publications.mjs';

test('61-skill approvals fit the bound; unattempted oversized approvals cannot block independent work', async () => {
  const { main } = await import('../continue-merged-publications.mjs');
  const counts = [61, 3, 1], writes = [];
  let oldestStatuses = [], oldestRefs = [];
  const prs = counts.map((_, i) => ({ number: i + 1, get changed_files() { return counts[i]; }, created_at: '2026-11-05T00:00:00Z', merged_at: `2026-09-01T00:00:0${i}Z`,
    base: { ref: 'main' }, user: { id: 254047988, login: 'ai-skill-store[bot]' },
    head: { repo: { full_name: 'aiskillstore/marketplace' }, ref: 'submission/test', sha: 'a'.repeat(40) },
    merge_commit_sha: String(i + 1).repeat(40) }));
  const files = n => Array.from({ length: counts[n - 1] }, (_, i) =>
    ({ filename: `pending/owner/s${n}-${i}/skill-report.json`, sha: `r${n}-${i}` }));
  const request = (endpoint, data) => {
    if (data) { writes.push(data); return; }
    if (endpoint.endsWith('/git/trees/main')) return publicationRoot({ path: 'pending', sha: 'tree' });
    if (endpoint.endsWith(`git/trees/${successfulPush.head_sha}`)) return publicationRoot();
    if (endpoint.includes('/git/trees/tree?')) return { tree: prs.flatMap(p => files(p.number)
      .map(f => ({ path: f.filename.slice('pending/'.length), sha: f.sha }))) };
    if (endpoint.includes('/pulls?')) return prs;
    const file = endpoint.match(/\/pulls\/(\d+)\/files/);
    if (file) return files(Number(file[1]));
    const pr = endpoint.match(/\/pulls\/(\d+)$/);
    if (pr) return prs[Number(pr[1]) - 1];
    if (endpoint.includes('actions/workflows/sync-to-supabase')) return { workflow_runs: [successfulPush] };
    if (endpoint.includes('/actions/workflows/')) return { workflow_runs: [] };
    if (endpoint.includes('/statuses?')) return endpoint.includes(prs[0].merge_commit_sha) ? oldestStatuses : [];
    if (endpoint.includes('/git/matching-refs/')) return endpoint.includes(publicationIdentity(prs[0]).digest) ? oldestRefs : [];
    throw new Error(`Unexpected ${endpoint}`);
  };
  process.argv.push('--apply');
  try {
    main(request);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].inputs.pr_numbers, '1,2', '61 plus 3 fits; the next Skill must wait');
    counts[0] = 65; writes.length = 0;
    main(request);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].inputs.pr_numbers, '2,3', 'never split or dispatch the oversized approval');
    const { digest } = publicationIdentity(prs[0]);
    for (const state of ['pending', 'failure', 'success']) {
      writes.length = 0;
      oldestStatuses = [{ context: `agentcrew/publication/${digest}`, state }];
      assert.equal(main(request).outcome, 'dispatched');
      assert.deepEqual(writes.map(w => w.inputs.pr_numbers), ['2,3'], 'quarantine only the oversized approval');
    }
    oldestStatuses = [];
    oldestRefs = [{ ref: `refs/tags/agentcrew-dispatch-outbox/publication/${digest}/1700000000000-1`, object: { type: 'commit', sha: prs[0].merge_commit_sha } }];
    writes.length = 0;
    assert.deepEqual(main(request).prNumbers, [2, 3]);
    assert.deepEqual(writes.map(w => w.inputs.pr_numbers), ['2,3'], 'age alone cannot prove an outbox had no effects');
    writes.length = 0;
    oldestRefs = [];
    counts.splice(0, 3, 1, 1, 1);
    prs[0].created_at = '2026-11-04T14:22:00Z';
    prs[1].created_at = '2026-11-04T14:23:00.928Z';
    main(request);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].inputs.pr_numbers, '3', 'old pending owners do not resume after dependency reconciliation');
  } finally { process.argv.pop(); }
});

test('only authoritative merged submissions continue; unknown effects never auto-replay', () => {
  const pr = { number: 12, created_at: '2026-11-05T00:00:00Z', merged_at: '2026-09-08T00:00:00Z', base: { ref: 'main' }, user: { id: 254047988, login: 'ai-skill-store[bot]' }, head: { repo: { full_name: 'aiskillstore/marketplace' }, ref: 'submission/test', sha: 'a'.repeat(40) }, merge_commit_sha: 'b'.repeat(40) };
  assert.ok(trustedMerged(pr));
  assert.equal(Boolean(trustedMerged({ ...pr, merged_at: null })), false);
  assert.equal(Boolean(trustedMerged({ ...pr, user: { id: 1 } })), false);
  const { digest, correlation } = publicationIdentity(pr);
  assert.ok(preflightContext(digest).length <= 100);
  assert.equal(correlation, `submission-pr-12-${'a'.repeat(40)}-${'b'.repeat(40)}`);
  const input = { refs: [], statuses: [], digest, merge: pr.merge_commit_sha, now: 1788800000000 };
  assert.equal(chooseAttempt(input).attempt, '1788800000000-1');
  for (const state of ['pending', 'success', 'failure', 'error']) {
    assert.ok(chooseAttempt({ ...input, statuses: [{ context: `agentcrew/publication/${digest}`, state }] }).wait);
  }
  assert.ok(chooseAttempt({ ...input, statuses: [{ context: `agentcrew/publication-attempt/${digest}/1`, state: 'pending' }] }).wait);
  const ref = { ref: `refs/tags/agentcrew-dispatch-outbox/publication/${digest}/${input.now}-1`, object: { type: 'commit', sha: input.merge } };
  assert.ok(chooseAttempt({ ...input, refs: [ref] }).wait);
  assert.equal(chooseAttempt({ ...input, refs: [ref], now: input.now + 900001 }).outcome, 'blocked');
  assert.throws(() => chooseAttempt({ ...input, refs: [{ ...ref, object: { type: 'commit', sha: 'c'.repeat(40) } }] }));
  assert.ok(chooseAttempt({ ...input, refs: Array(8).fill(ref) }).wait);
});

test('merged-only continuation runs trusted main code and reuses the existing receiver', () => {
  const source = readFileSync('.github/workflows/continue-merged-publications.yml', 'utf8');
  const workflow = parse(source);
  assert.deepEqual(workflow.on.push.branches, ['main']);
  assert.ok(workflow.on.schedule.length);
  assert.equal(workflow.jobs.continue.steps[0].with.ref, 'main');
  assert.equal(workflow.jobs.continue.steps[0].with['persist-credentials'], false);
  assert.ok(workflow.on.workflow_run.workflows.includes('Reconcile submission provider sync'));
  assert.equal(workflow.jobs.continue.outputs.outcome, '${{ steps.continue.outputs.outcome }}');
  assert.equal(workflow.jobs.continue.steps.at(-1).id, 'continue');
  assert.equal(workflow.jobs.continue.steps.at(-1)['continue-on-error'], undefined);
  const script = readFileSync('scripts/continue-merged-publications.mjs', 'utf8');
  assert.match(script, /publish-approved-batch.yml\/dispatches/);
  assert.match(script, /syncRuns.some\(r => r.status !== 'completed'\)/);
  assert.doesNotMatch(script, /\/merge['`"]|update-branch|safe_to_publish|is_blocked|risk_level/);
});

test('sync baseline selection sorts workflow runs newest first', () => {
  const source = readFileSync('.github/workflows/sync-to-supabase.yml', 'utf8');
  assert.match(source, /sort_by\(\.created_at\) \| reverse\[\]/);
});

test('current pending inventory stops after its exact owners; fresh A holds only A', async () => {
  const { main } = await import('../continue-merged-publications.mjs');
  const makePr = (number, date, sha) => ({ number, changed_files: 1, created_at: '2026-11-05T00:00:00Z', merged_at: date, base: { ref: 'main' }, user: { id: 254047988, login: 'ai-skill-store[bot]' }, head: { repo: { full_name: 'aiskillstore/marketplace' }, ref: 'submission/test', sha: 'a'.repeat(40) }, merge_commit_sha: sha.repeat(40) });
  const a = makePr(1, '2026-09-01T00:00:00Z', 'b');
  const b = makePr(2, '2026-09-02T00:00:00Z', 'c');
  const { digest } = publicationIdentity(a);
  const calls = [];
  let syncRuns = [successfulPush];
  const request = (endpoint, data) => {
    calls.push(endpoint);
    assert.equal(data, undefined, 'dry run must prevent every write');
    if (endpoint.endsWith('/git/trees/main')) return publicationRoot({ path: 'pending', sha: 'tree' });
    if (endpoint.endsWith(`git/trees/${successfulPush.head_sha}`)) return publicationRoot();
    if (endpoint.includes('/git/trees/tree?')) return { tree: [{ path: 'owner/a/skill-report.json', sha: 'ra' }, { path: 'owner/b/skill-report.json', sha: 'rb' }] };
    if (endpoint.includes('/pulls?')) {
      assert.ok(endpoint.endsWith('page=1'), 'do not scan 1000 old PRs after finding all current owners');
      return [b, a, ...Array(98).fill({ merged_at: null })];
    }
    if (endpoint.includes('/pulls/1/files')) return [{ filename: 'pending/owner/a/skill-report.json', sha: 'ra' }];
    if (endpoint.includes('/pulls/2/files')) return [{ filename: 'pending/owner/b/skill-report.json', sha: 'rb' }];
    if (endpoint.includes('/actions/workflows/')) return { workflow_runs: endpoint.includes('sync-to-supabase') ? syncRuns : [] };
    if (endpoint.endsWith('/pulls/1')) return a;
    if (endpoint.endsWith('/pulls/2')) return b;
    if (endpoint.includes(publicationIdentity(b).digest)) return [];
    if (endpoint.includes('/git/matching-refs/')) return [{ ref: `refs/tags/agentcrew-dispatch-outbox/publication/${digest}/${Date.now()}-1`, object: { type: 'commit', sha: a.merge_commit_sha } }];
    if (endpoint.includes('/statuses?')) return [];
    throw new Error(`Unexpected request: ${endpoint}`);
  };
  assert.deepEqual(main(request).prNumbers, [2]);
  syncRuns = [{ id: 12, event: 'push', status: 'completed', conclusion: 'failure', created_at: '2026-09-08T00:00:00Z' }];
  calls.length = 0;
  assert.equal(main(request).outcome, 'blocked');
  assert.ok(!calls.some(p => p.includes('/pulls')), 'blocked dependencies must not rescan all approvals');
  syncRuns = [{id:13,status:'pending',created_at:new Date(Date.now()-3_600_001).toISOString()}];
  assert.throws(() => main(request), /stalled over 60 minutes: 13/);
});

test('repeated failed dependencies stay blocked without writes; only verified reconciliation releases the next batch', () => {
  const sha = 'b'.repeat(40);
  const push = { id: 41, event: 'push', status: 'completed', conclusion: 'failure', head_sha: sha, created_at: '2026-01-01T00:00:00Z' };
  const pr = { number: 7, changed_files: 1, created_at: '2026-11-05T00:00:00Z', merged_at: '2026-01-01T01:00:00Z', base: { ref: 'main' },
    user: { id: 254047988, login: 'ai-skill-store[bot]' },
    head: { repo: { full_name: 'aiskillstore/marketplace' }, ref: 'submission/test', sha: 'a'.repeat(40) }, merge_commit_sha: 'c'.repeat(40) };
  const proof = { id: 42, run_attempt: 1, event: 'workflow_dispatch', status: 'completed', conclusion: 'success',
    path: '.github/workflows/reconcile-submission-sync.yml', head_branch: 'main', head_repository: { full_name: 'aiskillstore/marketplace' },
    display_title: 'Reconcile submission push 41 using recovery 40', created_at: '2026-01-01T02:00:00Z' };
  const attestation = { context: 'agentcrew/provider-reconciliation/41', state: 'success',
    creator: { id: 41898282, login: 'github-actions[bot]' }, target_url: 'https://github.com/aiskillstore/marketplace/actions/runs/42' };
  let statuses = [], runs = [push], brokenApi = false, truncated = false;
  const calls = [], writes = [];
  const request = (endpoint, data) => {
    calls.push(endpoint);
    if (data) { writes.push({ endpoint, data }); return; }
    if (endpoint.endsWith('/git/trees/main')) return publicationRoot({ path: 'pending', sha: 'tree' });
    if (endpoint.endsWith(`git/trees/${successfulPush.head_sha}`)) return publicationRoot();
    if (endpoint.includes('/git/trees/tree?')) return { truncated, tree: [{ path: 'owner/demo/skill-report.json', sha: 'blob' }] };
    if (endpoint.includes('/actions/workflows/sync-to-supabase')) {
      if (brokenApi) throw new Error('GitHub API unavailable');
      return { workflow_runs: runs };
    }
    if (endpoint.includes(`/commits/${sha}/statuses?`)) return statuses;
    if (endpoint.endsWith('/actions/runs/42')) return proof;
    if (endpoint.includes('/actions/runs/42/attempts/1/jobs?')) return { total_count: 1, jobs: [{ steps:
      ['Verify exact recovery and provider state', 'Record separate reconciliation result'].map(name => ({ name, conclusion: 'success' })) }] };
    if (endpoint.includes('/actions/workflows/')) return { workflow_runs: [] };
    if (endpoint.includes('/pulls?')) return [pr];
    if (endpoint.includes('/pulls/7/files?')) return [{ filename: 'pending/owner/demo/skill-report.json', sha: 'blob' }];
    if (endpoint.endsWith('/pulls/7')) return pr;
    if (endpoint.includes('/git/matching-refs/') || endpoint.includes('/statuses?')) return [];
    throw new Error(`Unexpected ${endpoint}`);
  };
  process.argv.push('--apply');
  try {
    for (const conclusion of ['failure', 'cancelled', 'timed_out', 'failure']) {
      push.conclusion = conclusion;
      const result = main(request);
      assert.equal(result.outcome, 'blocked');
      assert.deepEqual(result.runIds, [41]);
      assert.match(result.reason, /verified reconciliation/);
    }
    assert.equal(writes.length, 0);
    assert.ok(!calls.some(p => p.includes('/pulls')), 'do not inventory or dispatch while blocked');
    runs = [{ ...push, status: 'in_progress', created_at: new Date().toISOString() }];
    assert.equal(main(request).outcome, 'waiting');
    runs = [push];
    statuses = [{ ...attestation, creator: { id: 1, login: 'untrusted' } }];
    assert.equal(main(request).outcome, 'blocked');
    statuses = [attestation];
    proof.conclusion = 'failure';
    assert.equal(main(request).outcome, 'blocked');
    assert.equal(writes.length, 0);
    proof.conclusion = 'success';
    const result = main(request);
    assert.equal(result.outcome, 'dispatched');
    assert.equal(result.skillCount, 1);
    assert.equal(writes.length, 1);
    assert.match(writes[0].endpoint, /publish-approved-batch.yml\/dispatches$/);
    assert.equal(writes[0].data.inputs.pr_numbers, '7');
    assert.equal(push.conclusion, 'failure', 'never rewrite the original failed run');
    writes.length = 0;
    brokenApi = true;
    assert.throws(() => main(request), /GitHub API unavailable/);
    brokenApi = false; truncated = true;
    assert.throws(() => main(request), /Truncated pending inventory/);
    assert.equal(writes.length, 0);
  } finally { process.argv.pop(); }
});

test('blocked outcomes expose the original dependency and never claim publication succeeded', () => {
  const dir = mkdtempSync(join(tmpdir(), 'publication-outcome-'));
  try {
    const env = { GITHUB_OUTPUT: join(dir, 'outputs'), GITHUB_STEP_SUMMARY: join(dir, 'summary') };
    const result = reportContinuation('blocked', 'Provider needs verified reconciliation', { runIds: [41] }, env);
    const output = readFileSync(env.GITHUB_OUTPUT, 'utf8');
    assert.match(output, /^outcome=blocked\n/);
    assert.deepEqual(JSON.parse(output.split('\n')[1].slice('result='.length)), result);
    const summary = readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8');
    assert.match(summary, /Publication queue: blocked/);
    assert.match(summary, /No publication was dispatched/);
    assert.match(summary, /https:\/\/github.com\/aiskillstore\/marketplace\/actions\/runs\/41/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('automatic continuation dispatches at most 25 approvals and leaves reservations to the receiver', async () => {
  const { main, batchIdentity } = await import('../continue-merged-publications.mjs');
  const prs = Array.from({length:26}, (_,i) => ({number:i+1, changed_files:1, created_at: '2026-11-05T00:00:00Z', merged_at: `2026-09-01T00:00:${String(i).padStart(2,'0')}Z`, base:{ref:'main'}, user:{id:254047988,login:'ai-skill-store[bot]'}, head:{repo:{full_name:'aiskillstore/marketplace'},ref:'submission/test',sha:'a'.repeat(40)},merge_commit_sha:(i+1).toString(16).padStart(40,'0')}));
  const writes=[];
  let preflightStatus = null, receiverStatus = null;
  const request=(endpoint,data)=>{
    if(data){writes.push({endpoint,data});return;}
    if(endpoint.endsWith('/git/trees/main'))return publicationRoot({ path: 'pending', sha: 'tree' });
    if (endpoint.endsWith(`git/trees/${successfulPush.head_sha}`)) return publicationRoot();
    if(endpoint.includes('/git/trees/tree?'))return {tree:prs.map(p=>({path:`owner/s${p.number}/skill-report.json`,sha:`r${p.number}`}))};
    if(endpoint.includes('/pulls?'))return prs;
    const file=endpoint.match(/\/pulls\/(\d+)\/files/);
    if(file)return [{filename:`pending/owner/s${file[1]}/skill-report.json`,sha:`r${file[1]}`}];
    const pr=endpoint.match(/\/pulls\/(\d+)$/);
    if(pr)return prs[Number(pr[1])-1];
    if (endpoint.includes('actions/workflows/sync-to-supabase')) return { workflow_runs: [successfulPush] };
    if(endpoint.includes('/actions/workflows/'))return {workflow_runs:[]};
    if(endpoint.includes('/statuses?'))return endpoint.includes(prs[0].merge_commit_sha)?[preflightStatus,receiverStatus].filter(Boolean):[];
    if(endpoint.includes('/git/matching-refs/'))return [];
    throw new Error(`Unexpected ${endpoint}`);
  };
  process.argv.push('--apply');
  try{main(request);}finally{process.argv.pop();}
  assert.equal(writes.length,1);
  assert.match(writes[0].endpoint,/publish-approved-batch.yml\/dispatches$/);
  assert.deepEqual(writes[0].data,{ref:'main',inputs:{pr_numbers:prs.slice(0,25).map(p=>p.number).join(','),batch_id:batchIdentity(prs.slice(0,25).map(p=>publicationIdentity(p).correlation))}});
  preflightStatus={context:preflightContext(publicationIdentity(prs[0]).digest),state:'failure'};
  writes.length=0;process.argv.push('--apply');try{main(request);}finally{process.argv.pop();}
  assert.equal(writes[0].data.inputs.pr_numbers,prs.slice(1).map(p=>p.number).join(','),'invalid first item must not consume capacity or poison later approvals');
  assert.equal(writes[0].data.inputs.batch_id,batchIdentity(prs.slice(1).map(p=>publicationIdentity(p).correlation)));
  preflightStatus={...preflightStatus, creator:{id:254047988,login:'ai-skill-store[bot]'},
    target_url:'https://github.com/aiskillstore/marketplace/actions/runs/123',
    created_at:new Date(Date.now()-16*60_000).toISOString(),
    description:'No publication mutations: Source distribution verification unavailable (HTTP 503; curl exit 22)'};
  writes.length=0;process.argv.push('--apply');try{main(request);}finally{process.argv.pop();}
  assert.equal(writes.length,1);
  assert.equal(writes[0].data.inputs.pr_numbers,prs.slice(1).map(p=>p.number).join(','),
    'a due 503 retry must not take the batch away from healthy approvals');
  const onlyFirst = endpoint => {
    if(endpoint.includes('/git/trees/tree?')) return {tree:[{path:'owner/s1/skill-report.json',sha:'r1'}]};
    return request(endpoint);
  };
  assert.deepEqual(main(onlyFirst).prNumbers,[1],'when the healthy queue drains, retry the source alone');
  const current = preflightStatus;
  preflightStatus = {...current, context:'agentcrew/publication-preflight/'+'e'.repeat(64)};
  assert.deepEqual(main(request).prNumbers,prs.slice(1).map(p=>p.number),'validator change must not re-mix a known outage');
  assert.deepEqual(main(onlyFirst).prNumbers,[1]);
  preflightStatus=current;
  receiverStatus={context:`agentcrew/publication/${publicationIdentity(prs[0]).digest}`,state:'failure'};
  writes.length=0;process.argv.push('--apply');try{main(request);}finally{process.argv.pop();}
  assert.deepEqual(writes.map(w => w.data.inputs.pr_numbers), [prs.slice(1).map(p=>p.number).join(',')],
    'unknown effects quarantine the receiver, never retry its preflight');
  for (const state of ['success', 'pending', 'error']) {
    receiverStatus.state = state;
    assert.deepEqual(main(request).prNumbers, prs.slice(1).map(p=>p.number), 'never replay a pushed or unresolved PR');
  }
  receiverStatus=null;preflightStatus={...preflightStatus,description:'Unrelated validator failure',context:preflightStatus.context.replace(/[^/]+$/, 'old-validator')};
  writes.length=0;process.argv.push('--apply');try{main(request);}finally{process.argv.pop();}
  assert.match(writes[0].data.inputs.pr_numbers,/^1,/,'a new validator must recheck previous preflight failures');

});

 test('publication file inventory accepts large approvals and rejects incomplete API evidence', () => {
  for (const count of [1, 1000, 2614, 3000]) {
    let pages = 0;
    const result = publicationFiles({number:1,changed_files:count}, endpoint => {
      const page = Number(new URL(`https://api.github.com/${endpoint}`).searchParams.get('page'));
      pages++;
      return Array.from({length:Math.min(100,count-(page-1)*100)}, (_,i)=>({filename:`pending/owner/demo/f${(page-1)*100+i}`}));
    });
    assert.equal(result.length,count);assert.equal(pages,Math.ceil(count/100));
  }
  assert.throws(()=>publicationFiles({number:1,changed_files:3001},()=>[]),/bound/);
  assert.throws(()=>publicationFiles({number:1,changed_files:2},()=>[]),/Incomplete/);
  assert.throws(()=>publicationFiles({number:1,changed_files:2},()=>[{filename:'same'},{filename:'same'}]),/duplicate/);
});

test('final push can recover once after verified transient reads, never after unknown writes', async () => {
  const { retryPublicationRead } = await import('../continue-merged-publications.mjs');
  const push = { id: 71, run_attempt: 1, event: 'push', status: 'completed', conclusion: 'failure',
    path: '.github/workflows/sync-to-supabase.yml', created_at: '2026-12-01T01:00:00Z',
    head_branch: 'main', head_repository: { full_name: 'aiskillstore/marketplace' }, head_sha: 'a'.repeat(40) };
  const job = { name: 'sync', run_id: 71, run_attempt: 1, head_sha: push.head_sha, status: 'completed', conclusion: 'failure',
    steps: [
      ['Guard provider write against workflow reruns', 'success'],
      ['Wait for authoritative publication completion', 'failure'],
      ['Confirm exhausted publication reads before provider write', 'success'],
      ['Sync skills to Supabase', 'skipped'],
      ['Upload provider-complete synced slugs artifact', 'skipped'],
      ['Notify skillstore - Published submissions', 'skipped'],
    ].map(([name, conclusion]) => ({ name, conclusion })) };
  let evidence = { total_count: 1, jobs: [job] }, fresh = push, writes = [];
  const synced = publicationRoot();
  const request = (path, data) => {
    if (data) { writes.push(path); return; }
    if (path.endsWith('/git/trees/main')) return publicationRoot();
    if (path.endsWith(`git/trees/${push.head_sha}`)) return synced;
    if (path.includes('/actions/workflows/sync-to-supabase')) return { workflow_runs: [push] };
    if (path.includes('/statuses?')) return [];
    if (path.endsWith('/attempts/1/jobs?per_page=100')) return evidence;
    if (path.endsWith('/actions/runs/71')) return fresh;
    throw Error(path);
  };
  assert.equal(main(request).outcome, 'blocked');
  for (const change of [{ run_attempt: 2 }, { head_branch: 'other' }, { status: 'queued' }, { head_sha: 'b'.repeat(40) }]) {
    fresh = { ...push, ...change };
    assert.equal(retryPublicationRead(push, [push], request), false);
  }
  fresh = push;
  assert.equal(retryPublicationRead(push, [push, { ...push, id: 72 }], request), false);
  for (const change of [{ total_count: 2 }, { jobs: [] }, { jobs: [{...job, run_attempt: 2}] },
    { jobs: [{...job, steps: job.steps.filter((_, i) => i !== 2)}] },
    ...['success','failure','cancelled',null].map(conclusion => ({ jobs: [{...job,
      steps: job.steps.map((s,i) => i === 3 ? {...s, conclusion} : s)}] }))]) {
    evidence = { total_count: 1, jobs: [job], ...change };
    assert.equal(retryPublicationRead(push, [push], request), false);
  }
  assert.deepEqual(writes, []);
  evidence = { total_count: 1, jobs: [job] };
  const original = process.env.COMPLETED_SYNC_ID;
  process.argv.push('--apply');
  try {
    process.env.COMPLETED_SYNC_ID = '70';
    assert.equal(main(request).outcome, 'blocked');
    process.env.COMPLETED_SYNC_ID = '71';
    synced.tree[0].sha = 'c'.repeat(40);
    assert.equal(main(request).outcome, 'blocked');
    assert.deepEqual(writes, [], 'cannot retry a stale push when skills changed');
    synced.tree[0].sha = publicationRoot().tree[0].sha;
    assert.equal(main(request).outcome, 'waiting');
    assert.deepEqual(writes, ['repos/aiskillstore/marketplace/actions/runs/71/rerun-failed-jobs']);
    push.run_attempt = 2;
    assert.equal(main(request).outcome, 'blocked');
    push.status = 'in_progress'; push.run_started_at = new Date().toISOString();
    assert.equal(main(request).outcome, 'waiting');
    assert.equal(writes.length, 1);
  } finally {
    process.argv.pop();
    if (original === undefined) delete process.env.COMPLETED_SYNC_ID;
    else process.env.COMPLETED_SYNC_ID = original;
  }
});

test('GitHub GET retries discard partial pages, distinguish permanent errors and mark only exhaustion', async () => {
  const { spawnSync } = await import('node:child_process');
  const script = `
    set -euo pipefail
    source scripts/publication-read.sh
    export REPOSITORY=aiskillstore/marketplace
    sleep() { :; }
    gh() {
      [[ "$1 $2 $3 $4" == "api --method GET --paginate" ]] || return 7
      echo called >> "$calls"
      if [[ "$mode" == permanent ]]; then echo 'HTTP 403' >&2; return 1; fi
      if [[ "$mode" == transient && $(wc -l < "$calls") -eq 2 ]]; then echo '[1]'; return 0; fi
      echo '[0]'; echo 'net/http: TLS handshake timeout' >&2; return 1
    }
    publication_read "repos/$REPOSITORY/commits/abc/statuses?per_page=100"
  `;
  for (const [mode, count, code] of [['transient',2,0],['permanent',1,1],['exhausted',3,1]]) {
    const dir = mkdtempSync(join(tmpdir(), 'publication-read-'));
    try {
      const calls = join(dir,'calls'), output = join(dir,'output');
      const result = spawnSync('bash', ['-c', script], { encoding: 'utf8', env: { ...process.env, mode, calls, GITHUB_OUTPUT: output } });
      assert.equal(result.status, code, result.stderr);
      assert.equal(readFileSync(calls,'utf8').trim().split('\n').length, count);
      assert.equal(result.stdout.trim(), code === 0 ? '[1]' : '');
      if (mode === 'exhausted') assert.equal(readFileSync(output,'utf8').trim(), 'transport_exhausted=true');
      else assert.throws(() => readFileSync(output), { code: 'ENOENT' });
    } finally { rmSync(dir,{recursive:true,force:true}); }
  }
});

test('only a pinned split with an unreserved next part can be dispatched', async () => {
  const { reviewedApproval, partIdentity } = await import('../reviewed-publication-parts.mjs');
  const approval = reviewedApproval(4737);
  const pr = { number: 4737, changed_files: 156, created_at: '2026-12-17T21:55:39Z', merged_at: '2026-12-17T21:58:37Z',
    base: {ref: 'main', sha: approval.base}, head: {ref: 'submission/test', sha: approval.head, repo: {full_name: 'aiskillstore/marketplace'}},
    merge_commit_sha: approval.merge, user: {id:254047988, login:'ai-skill-store[bot]'} };
  const files = Array.from({ length:78 }, (_,i) => ['SKILL.md','skill-report.json'].map(name =>
    ({filename:`pending/copymom/s${i}/${name}`,sha:`blob${i}`}))).flat();
  const writes = [], statuses = [];
  const request = (path,data) => {
    if (data) return writes.push(data.inputs);
    if (path.endsWith('/git/trees/main')) return publicationRoot({ path: 'pending', sha: 't' });
    if (path.endsWith(`git/trees/${successfulPush.head_sha}`)) return publicationRoot();
    if (path.includes('/git/trees/t?')) return {tree:files.map(f=>({path:f.filename.slice(8),sha:f.sha}))};
    if (path.includes('actions/workflows/sync-to-supabase')) return { workflow_runs: [successfulPush] };
    if (path.includes('/actions/workflows/')) return {workflow_runs:[]};
    if (path.includes('/pulls?')) return [pr];
    if (path.endsWith('/pulls/4737')) return pr;
    if (path.includes('/pulls/4737/files?')) return path.endsWith('page=1') ? files.slice(0,100) : files.slice(100);
    if (path.includes('/git/matching-refs/')) return [];
    if (path.includes('/statuses?')) return statuses;
    throw Error(path);
  };
  process.argv.push('--apply');
  try {
    assert.equal(main(request).skillCount,64);
    const digest = partIdentity(approval,'1').digest;
    assert.deepEqual(writes, [{pr_numbers:'4737',reviewed_part:'1',batch_id:digest}]);
    pr.head.sha = 'c'.repeat(40);
    assert.equal(main(request).outcome,'blocked');
    pr.head.sha = approval.head;
    statuses.push({context:preflightContext(digest),state:'failure'});
    assert.equal(main(request).outcome,'blocked');
    statuses[0] = {context:`agentcrew/publication/${digest}`,state:'pending'};
    assert.equal(main(request).outcome,'blocked');
    assert.equal(writes.length,1);
  } finally { process.argv.pop(); }
});

test('source rechecks require authentic availability evidence and a cooldown', async () => {
  const { retryableSourcePreflight } = await import('../continue-merged-publications.mjs');
  const now = Date.now(), source = {
    creator: { id:254047988, login:'ai-skill-store[bot]' }, state:'failure',
    created_at:new Date(now - 15 * 60_000).toISOString(),
    target_url:'https://github.com/aiskillstore/marketplace/actions/runs/50960705887',
    description:'No publication mutations: Source distribution verification unavailable (HTTP 503; curl exit 22)',
  };
  assert.ok(retryableSourcePreflight([source],now));
  assert.equal(retryableSourcePreflight([source],now-1),false);
  assert.equal(retryableSourcePreflight([source,source],now),false);
  for (const change of [{ creator:{} }, { target_url:'https://example.org' }, { state:'pending' },
    { created_at:'unknown' }, { description:source.description.replace('503','403') },
    { description:'No publication mutations: Distribution suppressed or identity unavailable' }]) {
    assert.equal(retryableSourcePreflight([{...source,...change}],now),false);
  }
});

test('repeated pre-mutation outages back off from the latest run without permanently freezing', async () => {
  const { retryableSourcePreflight } = await import('../continue-merged-publications.mjs');
  const now = Date.now(), minute = 60_000;
  const outage = i => ({
    creator: { id: 254047988, login: 'ai-skill-store[bot]' }, state: 'failure',
    target_url: 'https://github.com/aiskillstore/marketplace/actions/runs/' + (100 - i),
    created_at: new Date(now - i * 60 * minute).toISOString(),
    description: 'No publication mutations: Source distribution verification unavailable (HTTP 503; curl exit 22)',
  });
  const due = now + 30 * minute;
  assert.equal(retryableSourcePreflight([outage(0), outage(1)], due - 1), false);
  assert.equal(retryableSourcePreflight([outage(0), outage(1)], due), true);
  const many = Array.from({ length: 10 }, (_, i) => outage(i));
  assert.equal(retryableSourcePreflight(many, now + 360 * minute - 1), false);
  assert.equal(retryableSourcePreflight(many, now + 360 * minute), true);
  for (const change of [{ creator: {} }, { created_at: 'bad' }, { state: 'pending' },
    { target_url: outage(0).target_url }, { description: 'No publication mutations: Distribution suppressed or identity unavailable' }]) {
    assert.equal(retryableSourcePreflight([outage(0), { ...outage(1), ...change }], due), false);
  }
});

test('repeat 503 gets only an isolated receiver recheck; rule failures get remediation, not replay', t => {
  const pr = { number: 1, changed_files: 1, created_at: '2026-11-05T00:00:00Z', merged_at: '2026-11-06T00:00:00Z',
    base: { ref: 'main' }, user: { id: 254047988, login: 'ai-skill-store[bot]' },
    head: { repo: { full_name: 'aiskillstore/marketplace' }, ref: 'submission/test', sha: 'a'.repeat(40) },
    merge_commit_sha: 'b'.repeat(40) };
  const { digest } = publicationIdentity(pr);
  const statuses = [1, 2].map(i => ({
    context: preflightContext(digest), state: 'failure', creator: pr.user,
    created_at: new Date(Date.now() - i * 31 * 60_000).toISOString(),
    target_url: 'https://github.com/aiskillstore/marketplace/actions/runs/' + (10 - i),
    description: 'No publication mutations: Source distribution verification unavailable (HTTP 503; curl exit 22)',
  }));
  const writes = [], warnings = [];
  t.mock.method(console, 'warn', message => warnings.push(message));
  const request = (endpoint, data) => {
    if (data) return writes.push({ endpoint, data });
    if (endpoint.endsWith('/git/trees/main')) return publicationRoot({ path: 'pending', sha: 'tree' });
    if (endpoint.endsWith('/git/trees/' + successfulPush.head_sha)) return publicationRoot();
    if (endpoint.includes('/git/trees/tree?')) return { tree: [{ path: 'o/s/skill-report.json', sha: 'r' }] };
    if (endpoint.includes('/pulls?')) return [pr];
    if (endpoint.includes('/pulls/1/files?')) return [{ filename: 'pending/o/s/skill-report.json', sha: 'r' }];
    if (endpoint.endsWith('/pulls/1')) return pr;
    if (endpoint.includes('/actions/workflows/')) return { workflow_runs: endpoint.includes('sync-to-supabase') ? [successfulPush] : [] };
    if (endpoint.includes('/statuses?')) return statuses;
    if (endpoint.includes('/git/matching-refs/')) return [];
    throw new Error(endpoint);
  };
  process.argv.push('--apply');
  try {
    assert.equal(main(request).outcome, 'dispatched');
    assert.equal(writes.length, 1);
    assert.match(writes[0].endpoint, /publish-approved-batch\.yml\/dispatches$/);
    assert.equal(writes[0].data.inputs.pr_numbers, '1');
    statuses.push({ context: 'agentcrew/publication/' + digest, state: 'success' });
    assert.equal(main(request).outcome, 'blocked');
    statuses.pop();
    for (const [reason, hint] of [
      ['merged PR changed-file evidence does not match the exact first-parent pending diff', /rename/],
      ['pending/o/s partial re-audit must change both SKILL.md and skill-report.json', /SKILL\.md and skill-report\.json/],
    ]) {
      statuses[0].description = 'No publication mutations: ' + reason;
      warnings.length = 0;
      assert.equal(main(request).outcome, 'blocked');
      assert.match(warnings.join(' '), hint);
    }
    assert.equal(writes.length, 1);
  } finally { process.argv.pop(); }
});

test('idle requires an empty queue and proof that the latest sync covers the published tree', () => {
  const pending = {path:'pending', type:'tree', sha:'inventory'};
  const root = publicationRoot();
  const drift = publicationRoot();
  drift.tree[0].sha = 'c'.repeat(40);
  const residue = [{path:'author/demo/SKILL.md', type:'blob'}];
  const reports = [{path:'author/demo/skill-report.json', type:'blob', sha:'report'}];
  function inspect({ current = root, synced = root, runs = [successfulPush], entries = [], publishing = false } = {}) {
    return main((path, data) => {
      assert.equal(data, undefined, 'no dispatch or rerun on incomplete evidence');
      if (path.endsWith('/git/trees/main')) return current;
      if (path.includes('/git/trees/inventory?')) return {truncated:false, tree:entries};
      if (path.endsWith('/git/trees/' + successfulPush.head_sha)) return synced;
      if (path.includes('/actions/workflows/sync-to-supabase')) return {workflow_runs:runs};
      if (path.includes('/actions/workflows/')) return {workflow_runs:publishing ? [{id: 9, status:'queued'}] : []};
      if (path.includes('/statuses?')) return [];
      throw new Error('Unexpected request before proof: ' + path);
    });
  }
  process.argv.push('--apply');
  try {
    assert.equal(inspect().outcome, 'idle');
    assert.equal(inspect({current:publicationRoot({path:'docs', type:'tree'})}).outcome, 'idle');
    assert.equal(inspect({synced:drift, publishing:true}).outcome, 'waiting');
    for (const input of [
      {current:{...root,truncated:true}}, {synced:{...root,truncated:true}},
      {current:{tree:[],truncated:false}}, {synced:{tree:[],truncated:false}},
      {current:publicationRoot(pending),entries:residue}, {synced:drift},
      {current:publicationRoot(pending),entries:reports,synced:drift},
      {runs:[]}, {runs:[{...successfulPush,conclusion:'skipped'}]},
      {runs:[{...successfulPush,event:'workflow_dispatch'}]},
    ]) assert.equal(inspect(input).outcome, 'blocked', JSON.stringify(input));
  } finally { process.argv.pop(); }
});

for (const effect of ['already pushed', 'unavailable evidence', 'unknown reservation']) {
  test(`${effect}: isolate only the affected PR between two independent approvals`, () => {
    const prs = [1,2,3].map(number => ({
      number, changed_files: 1, created_at: '2026-11-06T00:00:00Z', merged_at: `2026-11-07T00:00:0${number}Z`,
      user: { id: 254047988, login: 'ai-skill-store[bot]' }, base: {ref:'main'},
      head: {ref:'submission/test', sha:'a'.repeat(40), repo:{full_name:'aiskillstore/marketplace'}},
      merge_commit_sha: String(number).repeat(40),
    }));
    const reports = prs.map(p => ({path:`owner/s${p.number}/skill-report.json`, sha:`r${p.number}`}));
    const writes = [];
    const read = (url, data) => {
      if (data) { writes.push(data.inputs.pr_numbers); return; }
      if (url.endsWith('/git/trees/main')) return publicationRoot({ path:'pending', sha:'inventory' });
      if (url.endsWith('/git/trees/'+successfulPush.head_sha)) return publicationRoot();
      if (url.includes('/git/trees/inventory?')) return { truncated:false, tree:reports };
      if (url.includes('/actions/workflows/')) return { workflow_runs: url.includes('sync-to-supabase') ? [successfulPush] : [] };
      if (url.includes('/pulls?')) return prs;
      const n = Number(url.match(/\/pulls\/(\d+)/)?.[1]);
      if (n && url.includes('/files?')) return [{ filename:'pending/'+reports[n-1].path, sha:reports[n-1].sha }];
      if (n) return prs[n-1];
      if (url.includes('/git/matching-refs/')) return [];
      if (url.includes('/statuses?')) {
        if (!url.includes(prs[1].merge_commit_sha)) return [];
        if (effect === 'unavailable evidence') throw Error('503');
        return [{context:'agentcrew/publication/'+publicationIdentity(prs[1]).digest,
          creator:prs[1].user, state:effect === 'already pushed' ? 'success' : 'failure',
          target_url:'https://github.com/aiskillstore/marketplace/actions/runs/99'}];
      }
      throw Error('Unexpected request');
    };
    process.argv.push('--apply');
    try { main(read); } finally { process.argv.pop(); }
    assert.deepEqual(writes,['1,3']);
  });
}

const tlsTimeout = 'net/http: TLS handshake timeout';
for (const [scenario, target, message, failures, expectedCalls, resumes] of [
  ['pending tree', '/git/trees/tree?', tlsTimeout, 1, 2, true],
  ['closed PR page', '/pulls?', tlsTimeout, 1, 2, true],
  ['file page', '/pulls/4977/files?', tlsTimeout, 1, 2, true],
  ['file count', '/pulls/4977', 'dial tcp: i/o timeout', 1, 3, true], // includes identity recheck
  ['persistent timeout', '/pulls/4977/files?', tlsTimeout, 3, 2, false],
  ['permission failure', '/pulls?', 'HTTP 403', 1, 1, false],
  ['ambiguous dispatch POST', '/dispatches', tlsTimeout, 1, 1, false],
]) {
  test('continuation inventory: ' + scenario, () => {
    const pr = { number: 4977, created_at: '2026-12-27T10:00:00Z', merged_at: '2026-12-27T11:00:00Z',
      base: { ref: 'main' }, user: { id: 254047988, login: 'ai-skill-store[bot]' },
      head: { repo: { full_name: 'aiskillstore/marketplace' }, ref: 'submission/test', sha: 'a'.repeat(40) },
      merge_commit_sha: 'c'.repeat(40) };
    const hits = [], writes = [];
    const failure = Object.assign(new Error(message), { stderr: Buffer.from(message) });
    const request = (endpoint, data) => {
      if (data) writes.push({ endpoint, data });
      if (target.endsWith('?') ? endpoint.includes(target) : endpoint.endsWith(target)) {
        hits.push(endpoint);
        if (hits.length <= failures) throw failure;
      }
      if (data) return;
      if (endpoint.endsWith('/git/trees/main')) return publicationRoot({ path: 'pending', sha: 'tree' });
      if (endpoint.endsWith(successfulPush.head_sha)) return publicationRoot();
      if (endpoint.includes('/git/trees/tree?')) return { tree: [{ path: 'owner/demo/skill-report.json', sha: 'blob' }] };
      if (endpoint.includes('/actions/workflows/')) return { workflow_runs: endpoint.includes('sync-to-supabase') ? [successfulPush] : [] };
      if (endpoint.includes('/pulls?')) return [pr];
      if (endpoint.endsWith('/pulls/4977')) return { ...pr, changed_files: 1 };
      if (endpoint.includes('/pulls/4977/files?')) return [{ filename: 'pending/owner/demo/skill-report.json', sha: 'blob' }];
      if (endpoint.includes('/git/matching-refs/') || endpoint.includes('/statuses?')) return [];
      throw new Error('Unexpected ' + endpoint);
    };
    process.argv.push('--apply');
    try {
      if (resumes) assert.equal(main(request).outcome, 'dispatched');
      else assert.throws(() => main(request), error => error === failure);
    } finally { process.argv.pop(); }
    assert.deepEqual(hits, Array(expectedCalls).fill(hits[0]), 'only repeat the exact request');
    assert.equal(writes.length, resumes || target === '/dispatches' ? 1 : 0);
    if (writes.length) {
      assert.match(writes[0].endpoint, /publish-approved-batch\.yml\/dispatches$/);
      assert.equal(writes[0].data.inputs.pr_numbers, '4977');
    }
  });
}

test('legacy and versioned claims share the attempt budget; an unresolved tag never expires into a retry', () => {
  const digest='d'.repeat(64), merge='a'.repeat(40), anchor='b'.repeat(40);
  const prefix='refs/tags/agentcrew-dispatch-outbox/publication/'+digest+'/';
  const old={ref:prefix+'1796530000000-1',object:{type:'commit',sha:merge}};
  const current={ref:prefix+'v2/'+merge+'/'+anchor+'/1796530000100-2',object:{type:'commit',sha:anchor}};
  const state={digest,merge,refs:[old,current],statuses:[],now:1796531000100};
  for(const safe of [[],[old.ref],[current.ref]]) {
    assert.equal(chooseAttempt({...state,prepushSafeRefs:safe}).outcome,'blocked');
  }
  const safe=state.refs.map(r=>r.ref);
  assert.equal(chooseAttempt({...state,prepushSafeRefs:safe}).attempt,'1796531000100-3');
  assert.equal(chooseAttempt({...state,prepushSafeRefs:safe,statuses:[
    {context:'agentcrew/publication/'+digest,state:'success'}]}).outcome,'blocked');
  for(const ref of [current.ref.replace(merge,anchor),current.ref.replace(anchor,merge),
    current.ref.replace('1796530000100-2','1796530000000-1')]){
    assert.throws(()=>chooseAttempt({...state,refs:[old,{...current,ref}]}));
  }
});

test('network failures use the existing cooldown, not general curl or validation retries', async () => {
  const { retryableSourcePreflight } = await import('../continue-merged-publications.mjs');
  const now = Date.now(), minute = 60_000;
  const failure = (code, http = 'unknown') => ({
    state: 'failure', creator: { id: 254047988, login: 'ai-skill-store[bot]' },
    created_at: new Date(now).toISOString(),
    target_url: 'https://github.com/aiskillstore/marketplace/actions/runs/52379281624',
    description: `No publication mutations: Source distribution verification unavailable (HTTP ${http}; curl exit ${code})`,
  });
  for (const item of [6, 7, 28, 52, 55, 56].map(code => failure(code)).concat(failure(56, 200))) {
    assert.equal(retryableSourcePreflight([item], now + 15 * minute - 1), false);
    assert.equal(retryableSourcePreflight([item], now + 15 * minute), true);
  }
  const history = [];
  for (const delay of [15, 30, 60, 120, 240, 360, 360]) {
    history.push({ ...failure(56), target_url: failure(56).target_url + history.length });
    assert.equal(retryableSourcePreflight(history, now + delay * minute - 1), false);
    assert.equal(retryableSourcePreflight(history, now + delay * minute), true);
  }
  for (const item of [failure(60), failure(22), failure(18), failure('unavailable'), failure(56, 403),
    { ...failure(56), description: failure(56).description.slice('No publication mutations: '.length) },
    { ...failure(56), description: 'No publication mutations: reviewed update snapshot does not match' },
    { ...failure(56), description: 'No publication mutations: security audit blocked' },
    { ...failure(56), creator: { id: 1, login: 'ai-skill-store[bot]' } }]) {
    assert.equal(retryableSourcePreflight([item, ...history], now + 361 * minute), false);
  }
});
