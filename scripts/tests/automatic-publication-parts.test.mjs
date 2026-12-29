import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { main, preflightContext, publicationIdentity } from '../continue-merged-publications.mjs';
import * as parts from '../reviewed-publication-parts.mjs';
import { successfulPush, publicationRoot } from './fixtures/publication-baseline.mjs';

const id = '11111111-1234-4567-8888-aaaaaaaaaaaa';
const pr = { number: 123456, created_at: '2026-12-01T00:00:00Z', merged_at: '2026-12-02T00:00:00Z',
  base: {ref:'main',sha:'1'.repeat(40)}, merge_commit_sha: '2'.repeat(40),
  head: {ref:'submission/test-' + id, sha:'3'.repeat(40), repo:{full_name:'aiskillstore/marketplace'}},
  user: {id:254047988, login:'ai-skill-store[bot]'}, body: '**Submission ID**: `' + id + '`' };
const files = n => Array.from({length:n}, (_,i) => ['SKILL.md','skill-report.json'].map(name => ({
  filename:'pending/owner/test-' + String(i).padStart(3,'0') + '/' + name, status:'added', sha:'a'.repeat(40) }))).flat();

function plan(n, { change = {}, statuses = [], omit = 0, refs = [], parent = pr.base.sha } = {}) {
  const inventory = files(n);
  const detail = {...pr, changed_files:inventory.length, ...change};
  const request = (path, data) => {
    assert.equal(data, undefined);
    if (path.endsWith('/git/trees/main')) return publicationRoot({ path:'pending',sha:'t' });
    if (path.endsWith('/git/trees/' + successfulPush.head_sha)) return publicationRoot();
    if (path.includes('/git/trees/t?')) return {tree:inventory.slice(2*omit).map(f=>({path:f.filename.slice(8),sha:f.sha}))};
    if (path.includes('actions/workflows/sync-to-supabase')) return {workflow_runs:[successfulPush]};
    if (path.includes('/actions/workflows/')) return {workflow_runs:[]};
    if (path.includes('/pulls?')) return [detail];
    if (path.endsWith('/pulls/' + pr.number)) return detail;
    if (path.includes('/files?')) {
      const start = 100 * (Number(path.split('page=').at(-1)) - 1);
      return inventory.slice(start, start + 100);
    }
    if (path.endsWith('/git/commits/' + pr.merge_commit_sha)) return {sha:pr.merge_commit_sha,parents:[{sha:parent},{sha:pr.head.sha}]};
    if (path.endsWith('/git/commits/' + pr.head.sha)) return {sha:pr.head.sha,message:'Add skills [submission: ' + id + ']'};
    if (path.includes('/git/matching-refs/')) return refs.filter(r => path.includes(r.digest));
    if (path.includes('/statuses?')) return statuses;
    throw Error(path);
  };
  return main(request);
}

test('trusted unlisted merged approval starts one bounded part, not a full batch', () => {
  for (const n of [65,79,128,142,193]) {
    const result = plan(n);
    assert.equal(result.outcome,'ready');
    assert.equal(result.skillCount,64);
    assert.deepEqual(result.prNumbers,[pr.number]);
    assert.match(result.reason,/part 1 /);
  }
  assert.equal(plan(64).skillCount,64);
});

test('never replace missing approval evidence or replay an ambiguous part', () => {
  const approval = parts.splitApproval({...pr,changed_files:158},files(79));
  const digest = parts.partIdentity(approval,'1').digest;
  for (const opts of [{omit:1}, {change:{body:''}}, {change:{merged_at:null}}, {parent:'4'.repeat(40)},
    {change:{user:{login:'other',id:1}}}, {refs:[{digest}]},
    ...['agentcrew/publication/'+digest, 'agentcrew/publication-attempt/'+digest+'/x',
      preflightContext(digest), preflightContext(publicationIdentity(pr).digest),
      'agentcrew/publication/'+parts.partIdentity(approval,'2').digest].map(context=>({statuses:[{context,state:'failure'}]}))]) {
    assert.equal(plan(79, opts).outcome,'blocked');
  }
});

test('complete inventory, exact pinned identities and canonical part numbers are mandatory', () => {
  const detail = {...pr,changed_files:386}, entries = files(193);
  const a = parts.splitApproval(detail,entries);
  assert.deepEqual(parts.partNumbers(a),['1','2','3','4']);
  for (const part of ['0','04','5']) assert.throws(()=>parts.partIdentity(a,part));
  assert.throws(()=>parts.splitApproval({...detail,body:detail.body+'\n'+detail.body},entries));
  for (const wrong of [{status:'modified'}, {filename:'other/extra'}, {filename:'pending/owner/not-owned/a'}, {filename:'pending/owner/test-000/../x'}]) {
    assert.throws(()=>parts.splitApproval(detail,[{...entries[0],...wrong},...entries.slice(1)]));
  }
  assert.equal(parts.splitApproval({...detail, number:4514},entries),parts.reviewedApproval(4514));
  const sync = readFileSync('.github/workflows/sync-to-supabase.yml','utf8');
  assert.doesNotMatch(sync,/part-\(?\[123\]/);
  assert.equal(sync.split('part-').filter(s=>/^\(?\[1-9\]\[0-9\]\*/.test(s)).length,3);
});

test('receiver and sync agree on the immutable fourth part, including mixed targets and UTF-8 files', () => {
  const entries = [...files(193), {filename:'pending/owner/test-192/附件.md',sha:'a'.repeat(40),status:'added'}];
  const approval = parts.splitApproval({...pr,changed_files:entries.length},entries);
  const {roots,base,head,merge} = approval;
  const before = '4'.repeat(40), after = '5'.repeat(40);
  const trailer = 'AgentCrew-Publication: ' + parts.partIdentity(approval,'4').correlation;
  const target = root => root.replace('pending/','skills/');
  const tree = (path,oid='a') => '040000 tree '+oid.repeat(40)+'\t'+path;
  const read = args => {
    if (args[0]==='merge-base') return '';
    if (args[0]==='cat-file') return 'parent '+base+'\nparent '+head+'\n\nmerged';
    if (args.includes('--format=%P')) return args.at(-1)===merge ? base+' '+head : before;
    if (args.includes('--format=%B')) return args.at(-1)===head ? '[submission: '+id+']' : trailer;
    if (args.includes('--raw')) return entries.map(e=>':000000 100644 '+'0'.repeat(40)+' '+e.sha+' A\0'+e.filename+'\0').join('');
    if (args.includes('--name-only')) return [roots[192]+'/附件.md',target(roots[192])+'/附件.md',''].join('\0');
    if (args[0]==='ls-tree') {
      if (args[1]===base) return args.includes(target(roots[192])) ? tree(target(roots[192]),'b') : '';
      if (args[1]===before) return [...roots.slice(0,192).map(root=>tree(target(root))),tree(roots[192]),tree(target(roots[192]),'b')].join('\n');
      return roots.map(root=>tree(args[1]===after?target(root):root)).join('\n');
    }
    assert.fail('Unexpected git '+args);
  };
  const rebuilt = parts.pushApproval(String(pr.number),after,read);
  for (const a of [approval,rebuilt]) {
    const plan = parts.verifyPartPush(a,'4',before,after,read);
    assert.deepEqual(plan.selected,[roots[192]]);
    assert.equal(plan.paths.length,3);
    assert.equal(parts.partCallback(a,'4',['owner-test-192'],read)[0].skill_slugs.length,193);
  }
  const wrong = (flag,alter) => args => args.includes(flag) ? alter(read(args)) : read(args);
  for (const fn of [wrong('--raw',s=>s.replace('100644','120000')), wrong('--raw',s=>s.replace('a'.repeat(40),'b'.repeat(40))),
    wrong('--name-only',s=>s+'unrelated\0'), wrong('--format=%B',s=>s.replace(id,'wrong')),wrong(before,s=>s.replace('b'.repeat(40),'c'.repeat(40)))]) {
    assert.throws(()=>parts.verifyPartPush(approval,'4',before,after,fn));
  }
  assert.throws(()=>parts.pushApproval('123457',after,read));
  const workflow = readFileSync('.github/workflows/sync-to-supabase.yml','utf8');
  assert.match(workflow,/node scripts\/sync-content-admission\.mjs[\s\S]*length == 0[\s\S]*sync-admitted\.txt/);
});

test('only a due untouched source outage on the next part may pass planner and receiver', async () => {
  const { assertPartAvailable } = await import('../publish-approved-batch.mjs');
  const approval = parts.splitApproval({...pr,changed_files:158},files(79));
  const { digest } = parts.partIdentity(approval, '1');
  const later = parts.partIdentity(approval, '2').digest;
  const now = Date.now(), minute = 60_000;
  const outage = {
    creator: pr.user, state: 'failure', context: preflightContext(digest),
    created_at: new Date(now - 15 * minute).toISOString(),
    target_url: 'https://github.com/aiskillstore/marketplace/actions/runs/52379281624',
    description: 'No publication mutations: Source distribution verification unavailable (HTTP unknown; curl exit 56)',
  };
  const due = plan(79, { statuses: [outage] });
  assert.equal(due.outcome, 'ready');
  assert.equal(due.skillCount, 64);
  assert.match(due.reason, /part 1 /);
  assert.doesNotThrow(() => assertPartAvailable([outage], [], digest, digest, now));
  assert.throws(() => assertPartAvailable([outage], [], digest, digest, now - 1));
  for (const statuses of [
    [{ ...outage, created_at: new Date(now).toISOString() }],
    [outage, { ...outage, target_url: outage.target_url + '1' }],
    [outage, { context: 'agentcrew/publication/' + digest, state: 'success' }],
    [outage, { context: 'agentcrew/publication-attempt/' + digest + '/1', state: 'failure' }],
    [outage, { ...outage, target_url: outage.target_url + '2', description: 'No publication mutations: security audit blocked' }],
  ]) {
    assert.equal(plan(79, { statuses }).outcome, 'blocked');
    assert.throws(() => assertPartAvailable(statuses, [], digest, digest, now));
  }
  for (const other of [later, publicationIdentity(pr).digest]) {
    const statuses = [{ ...outage, context: preflightContext(other) }];
    assert.equal(plan(79, { statuses }).outcome, 'blocked');
    assert.throws(() => assertPartAvailable(statuses, [], other, digest, now));
  }
  assert.equal(plan(79, { statuses: [outage], refs: [{digest}] }).outcome, 'blocked');
  assert.throws(() => assertPartAvailable([outage], [{digest}], digest, digest, now));
});
