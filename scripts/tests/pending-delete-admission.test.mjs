import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const workflow = readFileSync(new URL('../../.github/workflows/publication-provenance.yml', import.meta.url), 'utf8');
const block = workflow.split('        run: |\n')[1].split('\n      #')[0].split('\n').map(l => l.startsWith('          ') ? l.slice(10) : l).join('\n');
const head='a'.repeat(40), base='b'.repeat(40);
const policy=JSON.parse(readFileSync(new URL('../../governance/confirmed-malicious-blobs.json',import.meta.url),'utf8'));
const known=policy['marketplace-5202'][0];
const removed={filename:'pending/publisher/skill/SKILL.md',status:'removed'};
function run({files=[removed],permission='write',fork=false,stale=false,count=files.length,staleBase=false,deny=policy,permissionFailure=false,pages,author='123',login='maintainer',branch='cleanup/example'}={}) {
 const dir=mkdtempSync(join(tmpdir(),'pending-admission-'));
 try {
  writeFileSync(join(dir,'files.json'),JSON.stringify(pages ?? [files]));
  writeFileSync(join(dir,'deny.json'),JSON.stringify(deny));
  writeFileSync(join(dir,'pr.json'),JSON.stringify({base:{sha:staleBase?head:base},head:{sha:stale?'b'.repeat(40):head},changed_files:count}));
  writeFileSync(join(dir,'permission.json'),JSON.stringify({permission}));
  writeFileSync(join(dir,'gh'),`#!/bin/bash\ncase "$*" in\n *'/contents/governance/confirmed-malicious-blobs.json?ref=${base}') cat "$FIXTURE/deny.json";;\n *'/files?'*) cat "$FIXTURE/files.json";;\n *'/permission'*) ${permissionFailure?'exit 1':'cat "$FIXTURE/permission.json"'};;\n *'/pulls/42'*) cat "$FIXTURE/pr.json";;\n *) exit 90;;\nesac\n`);chmodSync(join(dir,'gh'),0o755);
  const r=spawnSync('bash',['-c',block],{encoding:'utf8',env:{...process.env,PATH:dir+':'+process.env.PATH,FIXTURE:dir,RUNNER_TEMP:dir,GITHUB_RUN_ID:'1',REPOSITORY:'o/r',PR_NUMBER:'42',AUTHOR_ID:author,AUTHOR_LOGIN:login,HEAD_REPOSITORY:fork?'other/fork':'o/r',HEAD_REF:branch,HEAD_SHA:head,BASE_SHA:base}});
  return {status:r.status,output:r.stdout+r.stderr};
 } finally {rmSync(dir,{recursive:true,force:true});}
}
for(const permission of ['admin','maintain','write']) test(`allows same-repo delete-only by ${permission}`,()=>{const r=run({permission});assert.equal(r.status,0,r.output);});
for(const [name,opts] of [
 ['outsider',{permission:'read'}],['triage',{permission:'triage'}],['unknown permission',{permission:null}],['permission lookup failure',{permissionFailure:true}],['fork',{fork:true}],['stale head',{stale:true}],['incomplete listing',{count:2}],
 ['addition',{files:[{...removed,status:'added'}]}],['modification',{files:[{...removed,status:'modified'}]}],['rename',{files:[{...removed,status:'renamed',previous_filename:'skills/a/b/SKILL.md'}]}],['rename metadata',{files:[{...removed,previous_filename:'skills/a/b/SKILL.md'}]}],['mixed workflow deletion',{files:[removed,{filename:'.github/workflows/ci.yml',status:'removed'}]}],['canonical deletion',{files:[removed,{filename:'skills/a/b/SKILL.md',status:'removed'}]}],
 ...['pending/a','pending/a/b','pending/a/b/../secret','pending/a/b/./x','pending/a/b//x','pending/a/b/x\ny','pending/a/b/x\\y'].map(filename=>[filename,{files:[{filename,status:'removed'}]}])
]) test(`rejects maintainer cleanup ${name}`,()=>assert.notEqual(run(opts).status,0));
test('aggregates multiple file pages',()=>{
 const second={...removed,filename:'pending/publisher/skill/skill-report.json'};
 assert.equal(run({pages:[[removed],[second]],count:2}).status,0);
 assert.notEqual(run({pages:[[removed],[{...second,status:'added'}]],count:2}).status,0);
});
test('normal trusted submission remains admitted',()=>assert.equal(run({author:'254047988',login:'ai-skill-store[bot]',branch:'submission/example',files:[{...removed,status:'added',sha:head}]}).status,0));
test('normal platform change remains admitted',()=>assert.equal(run({files:[{filename:'scripts/tool.mjs',status:'modified'}]}).status,0));
test('required checks remain read-only without target-trigger or bypass',()=>{
 assert.match(workflow,/publication-admission:/);assert.doesNotMatch(workflow,/pull_request_target|contents: write|pull-requests: write/);
});

const submission={author:'254047988',login:'ai-skill-store[bot]',branch:'submission/example'};
const clean={filename:'pending/vendor/tool/SKILL.md',status:'added',sha:head};
const copy={filename:'pending/vendor/tool/renamed.txt',status:'added',sha:known};
test('reads the confirmed file list only at the trusted base and checks every page',()=>{
 const r=run({...submission,files:[clean,copy],pages:[[clean],[copy]]});
 assert.notEqual(r.status,0);
 assert.match(r.output,/Confirmed malicious file/);
 for(const opts of [{stale:true},{staleBase:true},{count:2},{deny:{}},{deny:{incident:['invalid']}}]){
   assert.notEqual(run({...submission,files:[clean],...opts}).status,0);
 }
});
test('rejects a known file on source updates, permits replacement and removal',()=>{
 const monitor={...submission,branch:'skill-source-monitor/run-1'};
 const update={...copy,filename:'skills/vendor/tool/renamed.txt',status:'modified'};
 assert.notEqual(run({...monitor,files:[update]}).status,0);
 assert.notEqual(run({...monitor,files:[{...update,status:'renamed',sha:policy['marketplace-2594-2596'][0]}]}).status,0);
 assert.notEqual(run({...monitor,files:[{...update,sha:null}]}).status,0);
 assert.equal(run({...monitor,files:[{...update,sha:head}]}).status,0);
 assert.equal(run({...monitor,files:[{...update,status:'removed'}]}).status,0);
 assert.equal(run({files:[{...removed,sha:known}]}).status,0);
});
test('a risk label alone does not reject a normal multi-file submission',()=>{
 assert.equal(run({...submission,files:[clean,{...copy,sha:base,risk_level:'critical',safe_to_publish:false}]}).status,0);
 assert.notEqual(run({...submission,files:[clean,{...copy,filename:'skills/vendor/tool/check.mjs'}]}).status,0);
});
