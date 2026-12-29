import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, symlinkSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';
import { parse } from 'yaml';
import { batchIdentity, validateBatchPlans } from '../publish-approved-batch.mjs';
import { publicationIdentity } from '../continue-merged-publications.mjs';
import { calculateCanonicalTreeHash } from '../resolve-approved-submission.mjs';

const script = resolve('scripts/publish-approved-batch.mjs');
const correlation = n => `submission-pr-${n}-${'a'.repeat(40)}-${'b'.repeat(40)}`;
test('batch identity and distinct Skill limits fail closed', () => {
  assert.equal(batchIdentity([correlation(1), correlation(2)]), batchIdentity([correlation(2), correlation(1)]));
  assert.throws(() => batchIdentity([correlation(1), correlation(1)]));
  assert.throws(() => batchIdentity(Array.from({length:26}, (_, i) => correlation(i + 1))));
  assert.throws(() => validateBatchPlans([{plan:{skills:[{targetDir:'skills/a'}, {targetDir:'skills/a/b'}]}}]));
  assert.equal(validateBatchPlans([{plan:{skills:[{targetDir:'skills/a',duplicate:true}]}}]).size, 1);
  assert.equal(validateBatchPlans([{plan:{skills:Array.from({length:61},(_,i)=>({targetDir:`skills/s${i}`}))}}]).size, 61);
  assert.throws(() => validateBatchPlans([{plan:{skills:Array.from({length:65},(_,i)=>({targetDir:`skills/s${i}`}))}}]), /1\.\.64/);
});

for (const {duplicates, staleSync = false, rejectFirst = false, callbackFailure = false, unsafeFirst = false, recoveryState, prepushMode} of [{duplicates:[],staleSync:true}, {duplicates:[]}, {duplicates:[1]}, {duplicates:[1,2]}, {duplicates:[],rejectFirst:true}, {duplicates:[],callbackFailure:true}, {duplicates:[],rejectFirst:true,unsafeFirst:true}, {duplicates:[],recoveryState:'success'}, {duplicates:[],recoveryState:'failure'},
  ...['advance-other','advance-race','advance-related','advance-script','advance-audit','advance-report','advance-target','advance-revert','source-503','ref-403','ref-unknown','prepush','race-pending','race-failure','race-success','proof-fail','main-advanced','claim-error','push-response-lost'].map(prepushMode => ({duplicates:[],prepushMode}))]) test(`batch covers squash, stale sync ${staleSync}, duplicates ${duplicates}, preflight rejection ${rejectFirst}, callback failure ${callbackFailure}, unsafe path ${unsafeFirst}, recovery ${recoveryState}, prepush ${prepushMode}`, async () => {
  const temp = mkdtempSync(join(tmpdir(), 'publish-batch-'));
  const root = join(temp, 'work'), remote = join(temp, 'remote.git'), bin = join(temp, 'bin');
  mkdirSync(root); mkdirSync(bin);
  const git = args => execFileSync('git', args, { cwd: root, encoding:'utf8', stdio:['pipe','pipe','pipe'] }).trim();
  const callbacks=[];
  const server = createServer((req,res) => { let body=''; req.on('data', x=>body+=x); req.on('end',()=> { callbacks.push({headers:req.headers,body:JSON.parse(body)});res.writeHead(callbackFailure?500:200);res.end('{}'); }); });
  server.listen(0,'127.0.0.1'); await once(server,'listening');
  try {
    git(['init','-b','main']);git(['config','user.name','Test']);git(['config','user.email','test@example.com']);
    mkdirSync(join(root,'skills')); writeFileSync(join(root,'skills/README.md'),'existing catalog');
    writeFileSync(join(root,'README.md'),'fixture');git(['add','.']);git(['commit','-m','base']);
    const prs=[],files={},publishedReports={};
    if(unsafeFirst){
      mkdirSync(join(root,'skills/owner'),{recursive:true});
      symlinkSync('../outside',join(root,'skills/owner/skill1'));
      git(['add','.']);git(['commit','-m','unsafe published ancestor']);
    }
    for (const n of duplicates) {
      const target=`skills/owner/skill${n}`;mkdirSync(join(root,target),{recursive:true});
      const content=`# Skill ${n}\n`;writeFileSync(join(root,target,'SKILL.md'),content);
      const report=JSON.stringify({meta:{slug:`owner-skill${n}`,source_type:'community',source_ref:'a'.repeat(40),source_url:`https://github.com/owner/source/tree/${'a'.repeat(40)}/skill${n}`,content_hash:createHash('sha256').update(content).digest('hex'),tree_hash:calculateCanonicalTreeHash(root,target)},security_audit:{safe_to_publish:false},publishedEvidence:'preserve this report'});
      writeFileSync(join(root,target,'skill-report.json'),report);publishedReports[n]=report;
    }
    if (duplicates.length) {git(['add','.']);git(['commit','-m','already published immutable skills']);}

    for (const number of [1,2]) {
      const base=git(['rev-parse','HEAD']), pending=`pending/owner/skill${number}`;
      git(['checkout','-b',`submission/${number}`]);mkdirSync(join(root,pending),{recursive:true});
      const content=`# Skill ${number}\n`;writeFileSync(join(root,pending,'SKILL.md'),content);
      writeFileSync(join(root,pending,'skill-report.json'),JSON.stringify({meta:{slug:`owner-skill${number}`,source_type:'community',source_ref:'a'.repeat(40),source_url:`https://github.com/owner/source/tree/${'a'.repeat(40)}/skill${number}`,content_hash:rejectFirst&&number===1?'0'.repeat(64):createHash('sha256').update(content).digest('hex'),tree_hash:calculateCanonicalTreeHash(root,pending)},security_audit:{safe_to_publish:false}}));
      git(['add','.']);git(['commit','-m','audited skill']);const head=git(['rev-parse','HEAD']);
      git(['checkout','main']);
      if(number===1){git(['merge','--squash',`submission/${number}`]);git(['commit','-m','squashed approval']);}
      else git(['merge','--no-ff','-m','merge approval',`submission/${number}`]);
      const merge=git(['rev-parse','HEAD']);
      prs.push({number,created_at: '2026-11-05T00:00:00Z', merged_at: '2026-09-08T00:00:00Z',base:{ref:'main',sha:base},user:{id:254047988,login:'ai-skill-store[bot]'},head:{ref:`submission/${number}`,sha:head,repo:{full_name:'aiskillstore/marketplace'}},merge_commit_sha:merge,html_url:`https://github.com/aiskillstore/marketplace/pull/${number}`,merged_by:{login:'test'},body:`Submission ID: \`${number.toString().padStart(8,'0')}-0000-0000-0000-000000000000\``});
      files[number]=git(['diff','--name-only',base,merge]).split('\n').map(filename=>({filename}));
      prs.at(-1).changed_files=files[number].length;
    }
    // Simulate a workflow update after both approvals. The fake App
    // below refuses to create refs against the older workflow tree.
    mkdirSync(join(root,'.github/workflows'),{recursive:true});
    writeFileSync(join(root,'.github/workflows/release.yml'),'name: changed');
    git(['add','.']);git(['commit','-m','update workflows']);
    const before=git(['rev-parse','HEAD']);git(['clone','--bare',root,remote]);git(['remote','add','origin',remote]);
    // Real local Git objects, with the bare main advancing only at the receiver's last check.
    let advanced = '';
    if (prepushMode?.startsWith('advance-')) {
      const file = {
        'advance-race': 'pending/owner/third/SKILL.md',
        'advance-other': 'pending/owner/another/SKILL.md',
        'advance-related': 'pending/owner/skill1/SKILL.md',
        'advance-script': 'scripts/resolve-approved-submission.mjs',
        'advance-audit': 'governance/distribution/change.json',
        'advance-report': 'pending/owner/skill2/skill-report.json',
        'advance-target': 'skills/owner/skill1/SKILL.md',
        'advance-revert': 'pending/owner/skill1/SKILL.md',
      }[prepushMode];
      git(['checkout','-b','concurrent']);
      mkdirSync(join(root,file,'..'),{recursive:true});
      writeFileSync(join(root,file),'concurrent change');
      git(['add','.']);git(['commit','-m','concurrent merge']);
      if (prepushMode === 'advance-revert') git(['revert','--no-edit','HEAD']);
      advanced=git(['rev-parse','HEAD']);
      git(['checkout','main']);
      git(['--git-dir='+remote,'fetch',root,'concurrent']);
    }
    const responses = {};
    const syncHead = recoveryState ? 'f'.repeat(40) : before;
    responses[`git/trees/${syncHead}`] = { truncated: false, tree: [
      { path: 'skills', type: 'tree', sha: staleSync ? '1'.repeat(40) : git(['rev-parse', 'HEAD:skills']) },
    ] };
    if (recoveryState) {
      const original = 'f'.repeat(40), parent = 'e'.repeat(40), head = 'd'.repeat(40);
      const syncCorrelation = `source-monitor-pr-90-${head}-${original}-${'c'.repeat(64)}`;
      responses['actions/workflows/sync-to-supabase.yml/runs?per_page=100'] = { workflow_runs: [
        { id: 8, event: 'push', status: 'completed', conclusion: 'success', created_at: '2026-09-07T00:00:00Z', head_sha: parent },
        { id: 9, run_attempt: 1, event: 'push', status: 'completed', conclusion: 'failure', created_at: '2026-09-08T00:00:00Z', head_sha: original },
        { id: 10, run_attempt: 1, event: 'workflow_dispatch', status: 'completed', conclusion: recoveryState,
          created_at: '2026-09-09T00:00:00Z', head_branch: 'main', head_repository: { full_name: 'aiskillstore/marketplace' },
          path: '.github/workflows/sync-to-supabase.yml', display_title: `Provider sync ${syncCorrelation}` },
      ] };
      responses['actions/runs/9/attempts/1/jobs?per_page=100'] = { total_count: 1, jobs: [{ steps: [
        { name: 'Wait for authoritative publication completion', conclusion: 'success' },
        { name: 'Sync skills to Supabase', conclusion: 'failure' },
      ] }] };
      responses[`git/commits/${original}`] = { parents: [{ sha: parent }, { sha: head }] };
      responses['actions/runs/10/attempts/1/jobs?per_page=100'] = { total_count: 1, jobs: [{ steps:
        ['Validate trusted sync correlation', 'Verify durable provider sync dispatch outbox', 'Sync skills to Supabase',
          'Upload provider-complete synced slugs artifact', 'Record durable correlated manual sync result']
          .map(name => ({ name, conclusion: 'success' })) }] };
      responses[`commits/${original}/status`] = { statuses: [{
        context: `agentcrew/provider-sync/${createHash('sha256').update(syncCorrelation).digest('hex')}`,
        state: 'success', target_url: 'https://github.com/aiskillstore/marketplace/actions/runs/10',
      }] };
    }
    const refs={}, statuses={};
    if(prepushMode && !['source-503','ref-403','ref-unknown'].includes(prepushMode)) {
      const oldBatch=batchIdentity(prs.map(p=>publicationIdentity(p).correlation));
      responses['actions/runs/12']={id:12,run_attempt:prepushMode==='proof-fail'?2:1,event:'workflow_dispatch',status:'completed',conclusion:'failure',path:'.github/workflows/publish-approved-batch.yml',head_branch:'main',head_repository:{full_name:'aiskillstore/marketplace'},head_sha:'70175e06306db8eab43d3f63538b9553d73b8caa',display_title:`Publication batch ${oldBatch}`};
      // This is frozen evidence for the audited old revision, not current Action pins.
      const {before:beforeSteps,after:afterSteps}=JSON.parse(readFileSync(new URL('./fixtures/publication-prepush-job-steps.json',import.meta.url),'utf8'));
      responses['actions/runs/12/attempts/1/jobs?per_page=100']={total_count:1,jobs:[{id:34,name:'publish',conclusion:'failure',steps:[...beforeSteps.map(name=>({name,conclusion:'success'})),{name:'Verify every approval and publish one atomic batch',conclusion:'failure'},...afterSteps.map(name=>({name,conclusion:'success'}))]}]};
      responses['contents/scripts/publish-approved-batch.mjs?ref=70175e06306db8eab43d3f63538b9553d73b8caa']={sha:'409eab1ea2f03cc79bbc8a125a266a21055d6eb4'};
      responses['actions/jobs/34/logs']=[`2026-11-06T17:27:38.105Z   PR_NUMBERS: 1,2`,`2026-11-06T17:27:38.105Z   BATCH_ID: ${oldBatch}`,'2026-11-06T17:28:35.189Z Main advanced; re-preflight required','2026-11-06T17:28:35.199Z ##[error]Process completed with exit code 1.'].join('\n');
      for(const pr of prs) {
        const {digest}=publicationIdentity(pr), attempt='1793986072706-1';
        const ref=`refs/tags/agentcrew-dispatch-outbox/publication/${digest}/${attempt}`;
        refs[ref]={ref,object:{type:'commit',sha:pr.merge_commit_sha}};
        statuses[pr.merge_commit_sha]=[`agentcrew/publication/${digest}`,`agentcrew/publication-attempt/${digest}/${attempt}`].flatMap(context=>['failure','pending'].map(state=>({context,state,target_url:'https://github.com/aiskillstore/marketplace/actions/runs/12',creator:{id:254047988,login:'ai-skill-store[bot]'}})));
      }
    }
    const state=join(temp,'state.json');writeFileSync(state,JSON.stringify({prs,files,responses,refs,statuses,writes:[],prepushMode,pushes:0}));
    const realGit=execFileSync('which',['git'],{encoding:'utf8'}).trim();
    // Only pushes need to write fixture state. Forward normal Git calls without starting Node.
    writeFileSync(join(bin, 'git'), `#!/bin/sh
set -eu
if [ "$1" = push ]; then
  "$TEST_NODE" -e '
    const fs = require("node:fs");
    const state = JSON.parse(fs.readFileSync(process.env.TEST_STATE));
    state.pushes++;
    fs.writeFileSync(process.env.TEST_STATE, JSON.stringify(state));
  '
elif [ "$1" = ls-remote ] && [ -n "$ADVANCED" ] && [ ! -e "$TEST_STATE.advanced" ]; then
  "$TEST_REAL_GIT" --git-dir="$REMOTE" update-ref refs/heads/main "$ADVANCED" "$BEFORE"
  touch "$TEST_STATE.advanced"
elif [ "$1" = ls-remote ] && [ "$RACE" = true ]; then
  printf '%s\trefs/heads/main\n' '${'c'.repeat(40)}'
  exit 0
elif [ "$1" = ls-remote ] && [ "$TEST_MAIN_ADVANCED" = true ]; then
  printf '%s\\trefs/heads/main\\n' '${'f'.repeat(40)}'
  exit 0
fi
if [ "$1" = push ] && [ "$TEST_LOSE_PUSH" = true ]; then
  "$TEST_REAL_GIT" "$@" && exit 1
fi
exec "$TEST_REAL_GIT" "$@"
`, { mode: 0o755 });
    writeFileSync(join(bin,'gh'),`#!${process.execPath}\n`+`
const fs=require('node:fs');const args=process.argv.slice(2);const endpoint=args.find(a=>a.startsWith('repos/')).replace('repos/aiskillstore/marketplace/','');
const state=JSON.parse(fs.readFileSync(process.env.TEST_STATE));const post=args.includes('--method');let out;
if(state.prepushMode==='prepush' && endpoint.includes('pulls/2/files') && !state.inventoryRetry){
  state.inventoryRetry=true;fs.writeFileSync(process.env.TEST_STATE,JSON.stringify(state));console.error('net/http: TLS handshake timeout');process.exit(1);
}
if(endpoint.endsWith('/logs'))state.logs=(state.logs??0)+1;
if(post){const body=JSON.parse(fs.readFileSync(0,'utf8'));state.writes.push({endpoint,body});
 if(endpoint==='git/refs'){
  const merge=body.ref.split('/')[6];
  if(body.sha!==process.env.BEFORE || (state.prepushMode==='ref-403' && merge===state.prs[0].merge_commit_sha)){
    fs.writeFileSync(process.env.TEST_STATE,JSON.stringify(state));
    console.error('gh: Resource not accessible by integration (HTTP 403)');process.exit(1);
  }
  state.refs[body.ref]={ref:body.ref,object:{type:'commit',sha:body.sha}};out=state.refs[body.ref];
  if(state.prepushMode==='ref-unknown') {
    fs.writeFileSync(process.env.TEST_STATE,JSON.stringify(state));
    console.error('unexpected end of JSON input');process.exit(1);
  }
  if(state.prepushMode?.startsWith('race-')) { const digest=body.ref.split('/')[4];(state.statuses[merge]??=[]).unshift({context:'agentcrew/publication/'+digest,state:state.prepushMode.slice(5),target_url:'https://github.com/aiskillstore/marketplace/actions/runs/99',creator:{id:254047988,login:'ai-skill-store[bot]'}}); }
 }
 else if(endpoint.startsWith('statuses/')){
  if (state.prepushMode === 'claim-error' && body.state === 'pending') {console.error('unexpected end of JSON input');process.exit(1);}
  (state.statuses[endpoint.slice(9)]??=[]).unshift(body);out=body;}else throw new Error(endpoint);
}else if(state.responses[endpoint])out=state.responses[endpoint];
else if(endpoint.startsWith('pulls/')){const n=Number(endpoint.split('/')[1]);out=endpoint.includes('/files')?state.files[n]:state.prs.find(p=>p.number===n);}
else if(endpoint.startsWith('actions/workflows/'))out={workflow_runs:[{head_sha:'${before}',event:'push',status:'completed',conclusion:'success',created_at:'2026-09-08T00:00:00Z'}]};
else if(endpoint.startsWith('git/matching-refs/'))out=Object.values(state.refs).filter(r=>r.ref.startsWith('refs/'+endpoint.slice('git/matching-refs/'.length)));
else if(endpoint.startsWith('git/ref/'))out=state.refs['refs/'+endpoint.slice(8)];
else if(endpoint.startsWith('commits/'))out=state.statuses[endpoint.split('/')[1]]??[];
else throw new Error(endpoint);
fs.writeFileSync(process.env.TEST_STATE,JSON.stringify(state));process.stdout.write(endpoint.endsWith('/logs')?out:JSON.stringify(args.includes('--slurp')?[out]:out));
`,{mode:0o755});
    writeFileSync(join(bin,'curl'),`#!${process.execPath}\nif(process.env.OUTAGE==='true' && process.argv.some(a=>a.includes('/skill1"'))){process.stdout.write('\\n503');process.exit(22);}process.stdin.resume();process.stdin.on('end',()=>process.stdout.write(JSON.stringify({allowed:true,repositoryId:7})+'\\n200'));`,{mode:0o755});
    const run = (selected=prs) => new Promise(resolveRun => {
      const child=spawn(process.execPath,[script],{cwd:root,env:{...process.env,PATH:`${bin}:${process.env.PATH}`,TEST_STATE:state,
        RACE:String(prepushMode==="advance-race"),ADVANCED:advanced,REMOTE:remote,BEFORE:before,OUTAGE:String(prepushMode==="source-503"),TEST_REAL_GIT: realGit, TEST_LOSE_PUSH: String(prepushMode === 'push-response-lost'), TEST_NODE: process.execPath, TEST_MAIN_ADVANCED: String(prepushMode === 'main-advanced'),
        PR_NUMBERS:selected.map(p=>p.number).join(','),BATCH_ID:batchIdentity(selected.map(p=>publicationIdentity(p).correlation)),GITHUB_REF:'refs/heads/main',GITHUB_REPOSITORY:'aiskillstore/marketplace',GITHUB_RUN_ID:'123',SKILLSTORE_API_URL:`http://127.0.0.1:${server.address().port}`,SKILLSTORE_CALLBACK_TOKEN:'test-only',CACHE_INVALIDATE_SECRET:'local-test-only'}});
      let output='';child.stdout.on('data',s=>output+=s);child.stderr.on('data',s=>output+=s);child.on('close',code=>resolveRun({code,output}));
    });
    const result=await run();
    if(prepushMode==='ref-unknown'){
      assert.notEqual(result.code,0);
      const failed=JSON.parse(readFileSync(state));
      assert.equal(failed.pushes,0);
      assert.equal(failed.writes[1].body.state,'error');
      assert.match(failed.writes[1].body.description,/unknown/);
      assert.notEqual((await run()).code,0);
      assert.equal(JSON.parse(readFileSync(state)).writes.length,2);
      return;
    }
    if(prepushMode==='source-503'||prepushMode==='ref-403'){
      const first=JSON.parse(readFileSync(state));
      assert.equal(first.pushes,0);
      assert.notEqual(result.code,0);
      const failure=first.writes.at(-1);
      assert.equal(failure.endpoint,'statuses/'+prs[0].merge_commit_sha);
      assert.equal(failure.body.state,'failure');
      assert.match(failure.body.context,/^agentcrew\/publication-preflight\//);
      if(prepushMode==='ref-403'){
        assert.equal(first.writes.length,2);
        assert.match(failure.body.description,/git\/refs HTTP 403/);
        assert.equal(Object.keys(first.refs).length,0);
        assert.notEqual((await run()).code,0,'stale dispatch cannot retry the refused POST');
        assert.equal(JSON.parse(readFileSync(state)).writes.length,2);
      }else{
        assert.equal(first.writes.length,1);
        assert.match(failure.body.description,/HTTP 503/);
      }
      // Feed the real failure receipt into the workflow_run continuation.
      const {main}=await import('../continue-merged-publications.mjs');
      const plan=()=>main(endpoint=>{
        const path=endpoint.split('marketplace/')[1];
        if(path==='git/trees/main')return {truncated:false,tree:[...responses['git/trees/'+before].tree,{path:'pending',sha:'t'}]};
        if(path==='git/trees/t?recursive=1')return {truncated:false,tree:prs.map(p=>({path:'owner/skill'+p.number+'/skill-report.json',sha:'r'+p.number}))};
        if(path.startsWith('pulls?'))return prs;
        if(path.startsWith('pulls/')){
          const pr=prs[Number(path.split('/')[1])-1];
          return path.includes('/files')?files[pr.number].map(x=>({...x,sha:'r'+pr.number})):pr;
        }
        if(path.startsWith('commits/'))return (first.statuses[path.split('/')[1]]??[]).map(s=>({...s,creator:prs[0].user,created_at:new Date(Date.now()-16*60_000).toISOString()}));
        if(path.startsWith('git/matching-refs/'))return [];
        if(path.includes('sync-to-supabase'))return {workflow_runs:[{head_sha:before,status:'completed',event:'push',conclusion:'success'}]};
        if(path.startsWith('actions/workflows/'))return {workflow_runs:[]};
        if(path in responses)return responses[path];
        throw Error(path);
      });
      const outcome=plan();
      assert.deepEqual(outcome.prNumbers,[2]);
      assert.deepEqual(plan().prNumbers,[2],'repeated wakeups keep selecting the independent PR');
      const next=await run(prs.filter(p=>outcome.prNumbers.includes(p.number)));
      assert.equal(next.code,0,next.output);
      assert.equal(git(['rev-parse','HEAD:pending/owner/skill1']),git(['rev-parse',before+':pending/owner/skill1']));
      assert.equal(git(['rev-parse','HEAD:skills/owner/skill2']),git(['rev-parse',before+':pending/owner/skill2']));
      assert.deepEqual(callbacks.map(c=>c.body.pr_number),[2]);
      assert.equal(JSON.parse(readFileSync(state)).pushes,1);
      return;
    }
    if(advanced){
      const end=git(['ls-remote','origin','refs/heads/main']).split(/\s/)[0];
      const evidence=JSON.parse(readFileSync(state));
      if(prepushMode!=='advance-other'){
        assert.notEqual(result.code,0);
        assert.match(result.output,/re-preflight required/);
        assert.equal(evidence.pushes,0);assert.equal(end,advanced);assert.equal(callbacks.length,0);
        return;
      }
      assert.equal(result.code,0,result.output);
      assert.equal(git(['rev-parse',end+'~2']),advanced);
      assert.equal(git(['rev-parse',end+':pending/owner/another']),git(['rev-parse',advanced+':pending/owner/another']));
      for(const pr of prs)assert.equal(git(['rev-parse',end+':skills/owner/skill'+pr.number]),git(['rev-parse',before+':pending/owner/skill'+pr.number]));
      assert.equal(callbacks.length,2);assert.equal(evidence.pushes,1);
      const again=await run();
      assert.notEqual(again.code,0);assert.equal(JSON.parse(readFileSync(state)).pushes,1);
      assert.equal(callbacks.length,2);
      return;
    }
    if (staleSync) {
      assert.notEqual(result.code, 0);
      assert.match(result.output, /does not cover the current skills tree/);
      const failed = JSON.parse(readFileSync(state));
      assert.deepEqual(failed.writes, []);
      assert.equal(failed.pushes, 0);
      assert.deepEqual(callbacks, []);
      return;
    }
    if (['claim-error','push-response-lost'].includes(prepushMode)) {
      assert.notEqual(result.code, 0);
      const failed = JSON.parse(readFileSync(state));
      const started = prepushMode === 'push-response-lost';
      assert.equal(failed.pushes, Number(started));
      assert.equal(git(['ls-remote','origin','refs/heads/main']).split(/\s/)[0] !== before, started);
      const failures = failed.writes.filter(w => w.body.state === 'failure' && w.body.context.startsWith('agentcrew/publication/'));
      assert.equal(failures.length, started ? 2 : 1);
      for (const { body } of failures) assert.equal(body.description, started
        ? 'Batch publication requires inspection; no automatic replay' : 'Batch publication stopped before push');
      assert.equal(callbacks.length, 0);
      return;
    }
    if(prepushMode && prepushMode!=='prepush') {
      assert.notEqual(result.code,0,result.output);
      const failed=JSON.parse(readFileSync(state));
      assert.equal(failed.pushes,0,'no publication push after an unproved or concurrent reservation/main drift');
      assert.equal(callbacks.length,0,'no callback before a proved push');
      assert.equal(git(['ls-remote','origin','refs/heads/main']).split(/\s/)[0],before);
      for(const pr of prs) assert.ok(failed.statuses[pr.merge_commit_sha].some(s=>s.target_url==='https://github.com/aiskillstore/marketplace/actions/runs/12'&&s.state==='failure'),'old failure remains unchanged');
      return;
    }
    if(recoveryState === 'failure') {
      assert.notEqual(result.code, 0); assert.match(result.output, /Previous push sync is not fully successful/);
      assert.equal(git(['ls-remote','origin','refs/heads/main']).split(/\s/)[0], before);
      assert.equal(JSON.parse(readFileSync(state)).writes.length, 0); assert.equal(callbacks.length, 0);
      return;
    }
    if(rejectFirst){
      assert.notEqual(result.code,0);assert.match(result.output,unsafeFirst?/#1: Unsafe .*publication ancestor/:/#1: .*content_hash/);
      assert.equal(git(['ls-remote','origin','refs/heads/main']).split(/\s/)[0],before);
      const rejected=JSON.parse(readFileSync(state));assert.equal(Object.keys(rejected.refs).length,0);
      assert.equal(rejected.writes.length,1);assert.match(rejected.writes[0].body.context,/^agentcrew\/publication-preflight\//);
      assert.equal(callbacks.length,0,'preflight failure cannot claim publication or reject a user submission');
      const next=await run([prs[1]]);assert.equal(next.code,0,next.output);
      assert.equal(git(['rev-parse','HEAD:pending/owner/skill1']),git(['rev-parse',`${before}:pending/owner/skill1`]),'invalid snapshot remains identical in Git, even outside sparse checkout');
      assert.equal(existsSync(join(root,'pending/owner/skill2')),false);
      assert.equal(existsSync(join(root,'skills/owner/skill2/SKILL.md')),true);
      return;
    }
    if(callbackFailure){
      assert.notEqual(result.code,0);assert.notEqual(git(['ls-remote','origin','refs/heads/main']).split(/\s/)[0],before);
      const failed=JSON.parse(readFileSync(state));assert.equal(failed.writes.filter(w=>w.body.context?.startsWith('agentcrew/publication-preflight/')).length,0);
      assert.equal(failed.writes.filter(w=>w.body.context?.startsWith('agentcrew/publication/')&&w.body.state==='failure').length,2);
      const replay=await run();assert.notEqual(replay.code,0,'unknown effects must not automatically replay');
      return;
    }
    assert.equal(result.code,0,result.output);
    assert.equal(git(['ls-remote','origin','refs/heads/main']).split(/\s/)[0],git(['rev-parse','HEAD']));
    assert.equal(git(['rev-list','--count',`${before}..HEAD`]),'2');
    for(const n of [1,2]){assert.equal(existsSync(join(root,`pending/owner/skill${n}`)),false);assert.ok(existsSync(join(root,`skills/owner/skill${n}/skill-report.json`)));}
    for (const n of duplicates) {
      assert.equal(readFileSync(join(root,`skills/owner/skill${n}/skill-report.json`),'utf8'),publishedReports[n],'duplicate cleanup preserves the published report');
      assert.equal(git(['diff', '--name-only', before, 'HEAD', '--', `skills/owner/skill${n}`]), '');
    }
    assert.equal(callbacks.length,2);
    assert.deepEqual(callbacks.map(c=>c.body.event),[1,2].map(n=>duplicates.includes(n)?'rejected':'merged'));
    for (const c of callbacks.filter(c=>c.body.event==='rejected')) assert.match(c.body.reason,/same immutable source/);
    assert.deepEqual(callbacks.map(c=>c.body.pr_number),[1,2]);
    const evidence=JSON.parse(readFileSync(state));
    assert.equal(Object.keys(evidence.refs).length,prepushMode?4:2);
    const claims=evidence.writes.filter(w=>w.endpoint==='git/refs');
    assert.equal(claims.length,2);
    for(const [i,{body}] of claims.entries()){
      assert.equal(body.sha,before);
      assert.ok(body.ref.startsWith(`refs/tags/agentcrew-dispatch-outbox/publication/${publicationIdentity(prs[i]).digest}/v2/${prs[i].merge_commit_sha}/${before}/`));
    }
    assert.equal(evidence.pushes,1,'one atomic publication push');
    if(prepushMode==='prepush'){
      assert.equal(evidence.inventoryRetry,true);
      assert.equal(evidence.logs,2,'one read per immutable job per phase, not per PR');
    }
    if(prepushMode) for(const pr of prs) assert.ok(evidence.statuses[pr.merge_commit_sha].some(s=>s.target_url==='https://github.com/aiskillstore/marketplace/actions/runs/12'&&s.state==='failure'),'old failed attempt is not rewritten');
    assert.equal(evidence.writes.filter(w=>w.body.context?.startsWith('agentcrew/publication-attempt/')&&w.body.state==='success').length,2);
    assert.equal(evidence.writes.filter(w=>w.body.context?.startsWith('agentcrew/publication/')&&w.body.state==='success').length,duplicates.length===2?2:0,'only pending-only batches may close without provider sync');
    const prior=git(['rev-parse','HEAD']);const replay=await run();assert.notEqual(replay.code,0);assert.equal(git(['ls-remote','origin','refs/heads/main']).split(/\s/)[0],prior,'replay cannot change main');
  } finally { server.close();rmSync(temp,{recursive:true,force:true}); }
});

test('batch and individual receivers share one writer lock and sync reads the exact push range', () => {
  const single=parse(readFileSync('.github/workflows/on-pr-merge.yml','utf8'));
  const batch=parse(readFileSync('.github/workflows/publish-approved-batch.yml','utf8'));
  assert.equal(batch.concurrency.group,single.concurrency.group);
  assert.deepEqual(batch.jobs.publish['runs-on'], { group: 'ci-marketplace-main' });
  assert.equal(batch.jobs.publish.if,"github.ref == 'refs/heads/main'");
  const sync=readFileSync('.github/workflows/sync-to-supabase.yml','utf8');
  assert.match(sync,/git log --format=%B "\$PUSH_BEFORE\.\.\$PUSH_SHA"/);
  assert.match(sync,/Publication batch \$BATCH_DIGEST/);
  assert.match(sync,/\[ "\$\{#CORRELATIONS\[@\]\}" -le 25 \]/);
});

test('owner wait covers the batch callback wall-clock budget', () => {
  assert.match(readFileSync('.github/workflows/sync-to-supabase.yml', 'utf8'), /for attempt in \{1\.\.360\}/);
});

const bashMajor=Number(execFileSync('bash',['--version'],{encoding:'utf8'}).match(/version (\d+)/)?.[1]);
test('actual sync shell validates every batch owner and closes every provider correlation', {skip:bashMajor<4?'Workflow requires Linux Bash 4+; exercised in CI':false}, () => {
  const temp=mkdtempSync(join(tmpdir(),'batch-provider-'));
  const config=parse(readFileSync('.github/workflows/sync-to-supabase.yml','utf8'));
  const wait=config.jobs.sync.steps.find(s=>s.id==='publication-correlation').run;
  const finish=config.jobs.sync.steps.find(s=>s.name==='Record durable publication provider result').run;
  const ids=[correlation(1),correlation(2)], digest=batchIdentity(ids);
  const state=join(temp,'writes.jsonl'), output=join(temp,'output');writeFileSync(output,'');
  try {
    writeFileSync(join(temp,'git'), '#!/bin/sh\nif [ "$1" = log ]; then printf "%s\\n" "$TEST_MESSAGES"; fi\n',{mode:0o755});
    writeFileSync(join(temp,'gh'),`#!${process.execPath}\n`+`
const fs=require('node:fs');const args=process.argv.slice(2);const endpoint=args.find(a=>a.startsWith('repos/'));
if(args.includes('POST')){fs.appendFileSync(process.env.TEST_WRITES,JSON.stringify(args)+'\\n');process.stdout.write('{}');}
else if(endpoint.includes('/statuses')){
 process.stdout.write(JSON.stringify(JSON.parse(process.env.TEST_IDS).map(id=>({context:'agentcrew/publication/'+require('node:crypto').createHash('sha256').update(id).digest('hex'),state:'pending',target_url:'https://github.com/aiskillstore/marketplace/actions/runs/123'}))));
}else process.stdout.write(JSON.stringify({display_title:process.env.TEST_TITLE,path:'.github/workflows/publish-approved-batch.yml',head_branch:'main',head_repository:{full_name:'aiskillstore/marketplace'},status:'completed',conclusion:'success'}));
`,{mode:0o755});
    const env={...process.env,PATH:`${temp}:${process.env.PATH}`,TEST_WRITES:state,TEST_IDS:JSON.stringify(ids),TEST_MESSAGES:ids.map(id=>`AgentCrew-Publication: ${id}`).join('\n'),TEST_TITLE:`Publication batch ${digest}`,PUSH_BEFORE:'c'.repeat(40),PUSH_SHA:'d'.repeat(40),REPOSITORY:'aiskillstore/marketplace',GITHUB_OUTPUT:output};
    execFileSync('bash',['-c',wait],{env,encoding:'utf8'});
    const result=readFileSync(output,'utf8');assert.ok(result.includes(`correlations=${JSON.stringify(ids)}`));
    execFileSync('bash',['-c',finish],{env:{...env,CORRELATION_ID:ids[1],MERGE_COMMIT_SHA:'b'.repeat(40),CORRELATION_IDS:JSON.stringify(ids),JOB_STATUS:'success'},encoding:'utf8'});
    const writes=readFileSync(state,'utf8').trim().split('\n').map(JSON.parse);assert.equal(writes.length,2);assert.ok(writes.every(args=>args.includes('state=success')));
    assert.throws(()=>execFileSync('bash',['-c',wait],{env:{...env,TEST_TITLE:'Publication batch '+ '0'.repeat(64)},encoding:'utf8',stdio:'pipe'}));
  }finally{rmSync(temp,{recursive:true,force:true});}
});
