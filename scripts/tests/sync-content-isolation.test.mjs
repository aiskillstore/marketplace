import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parse } from 'yaml';
import { main } from '../continue-merged-publications.mjs';
import { successfulPush, publicationRoot } from './fixtures/publication-baseline.mjs';

const read = path => readFileSync(path, 'utf8');
const jobs = parse(read('.github/workflows/sync-to-supabase.yml')).jobs;
const step = id => jobs.sync.steps.find(s => s.id === id);
const valid = '---\nname: demo\ndescription: example\n---\n# demo\n';
const bom = '\uFEFF' + valid;
function workspace(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'sync-content-'));
  t.after(() => rmSync(cwd, {recursive:true, force:true}));
  return cwd;
}

test('production discovery rejects BOM before planning, preserving bytes and giving a repair hint', t => {
  const cwd = workspace(t);
  writeFileSync(join(cwd,'SKILL.md'), bom);
  const result = JSON.parse(execFileSync(process.execPath, ['scripts/discover-submission-skills.mjs',
    '--source-dir', cwd, '--report-rejection']));
  assert.equal(result.reasonCode, 'invalid_skill_frontmatter');
  assert.match(result.reason, /UTF-8 without BOM/);
  assert.equal(result.skills, undefined);
  assert.equal(read(join(cwd,'SKILL.md')), bom);
  const notify = parse(read('.github/workflows/process-submission.yml')).jobs.notify.steps
    .find(s => s.name.endsWith('Submission rejected'));
  assert.match(notify.run, /UTF-8 without BOM/);
});

// Run the actual provider shell, offline. The fake only succeeds for clean inputs.
function run(t, contents, mode = 'normal') {
  const cwd = workspace(t);
  const git = (...args) => execFileSync('git', args, {cwd,encoding:'utf8'}).trim();
  git('init','-q'); git('config','user.name','Fixture'); git('config','user.email','fixture@example.invalid');
  git('commit','-qm','base','--allow-empty');
  const base = git('rev-parse','HEAD');
  const correlations = [];
  const paths = contents.map((body,i) => {
    const p = 'owner/s'+i;
    const dir = join(cwd,'skills',p);
    mkdirSync(dir,{recursive:true});
    writeFileSync(join(dir,'SKILL.md'),body);
    const content_hash = createHash('sha256').update(body).digest('hex');
    writeFileSync(join(dir,'skill-report.json'),JSON.stringify({meta:{slug:'owner-s'+i,content_hash}}));
    const id = 'submission-pr-'+(i+1)+'-'+'a'.repeat(40)+'-'+'b'.repeat(40);
    correlations.push(id);
    git('add','skills');
    git('commit','-qm','Approve [submission: 00000000-0000-0000-0000-00000000000'+i+']\n\nAgentCrew-Publication: '+id);
    return p;
  });
  const env = { PATH:process.env.PATH, GITHUB_WORKSPACE:cwd, GITHUB_OUTPUT:join(cwd,'out'),
    GITHUB_STEP_SUMMARY:join(cwd,'summary'), SYNC_MODE:'incremental', GITHUB_EVENT_NAME:'push',
    SYNC_COMMIT_SHA:git('rev-parse','HEAD'), PUSH_BEFORE:base, BASE_SHA:base, MODE:mode,
    CORRELATION_IDS:JSON.stringify(correlations), CHANGED_SKILLS:paths.join(' ') };
  const shell = code => spawnSync('bash',['-eo','pipefail','-c',code],{cwd,encoding:'utf8',env});
  if (step('admission')) {
    assert.match(step('admission').run,/node scripts\/sync-content-admission.mjs/);
    const plan = spawnSync(process.execPath,[join(process.cwd(),'scripts/sync-content-admission.mjs')],{cwd,encoding:'utf8',env});
    assert.equal(plan.status,0,plan.stderr);
  }
  const result = shell(`
    update-ca-certificates(){ :; }; sudo(){ :; }; apt-get(){ :; }
    timeout(){
      echo "$*" >> calls
      if [[ "$MODE" = timeout ]]; then echo 'connection lost'; return 124; fi
      if [[ "$MODE" = after-write ]]; then echo '✓ Synced: owner-s0'; echo 'Invalid SKILL.md'; echo 'Sync complete: 1 synced, 0 errors'; return 1; fi
      if [[ "$MODE" = wrong-set ]]; then echo '✓ Synced: owner-s1'; echo 'Sync complete: 1 synced, 0 errors'; return 0; fi
      if [[ "$MODE" = unknown ]]; then echo '✓ Synced: owner-s0'; return 0; fi
      while [[ "$1" != --slugs ]]; do shift; done
      local n=0
      for p in \${2//,/ }; do
        if [[ "$(head -1 "$p/SKILL.md")" != --- ]]; then echo 'Invalid SKILL.md'; return 1; fi
        echo "✓ Synced: owner-\${p##*/}"; n=$((n+1))
      done
      echo "Sync complete: $n synced, 0 errors"
    }
    ${step('sync').run}`);
  const file = name => existsSync(join(cwd,name)) ? read(join(cwd,name)) : '';
  return {result,file,env,shell,correlations};
}

function continuation(result) {
  return main(endpoint => {
    const pr = {number:42, changed_files:1, created_at:'2026-12-01T00:00:00Z',merged_at:'2026-12-01T01:00:00Z',
      base:{ref:'main'}, head:{sha:'a'.repeat(40),ref:'submission/next',repo:{full_name:'aiskillstore/marketplace'}},
      merge_commit_sha:'c'.repeat(40),user:{id:254047988,login:'ai-skill-store[bot]'}};
    if (endpoint.endsWith('/git/trees/main')) return publicationRoot({path:'pending',sha:'next'});
    const path = 'owner/next/skill-report.json';
    if (endpoint.includes('/git/trees/next?')) return {tree:[{path,sha:'next-report'}]};
    if (endpoint.includes('/git/trees/')) return publicationRoot();
    if (endpoint.includes('/pulls?')) return [pr];
    if (endpoint.endsWith('/pulls/42')) return pr;
    if (endpoint.includes('/pulls/42/files?')) return [{filename:'pending/'+path,sha:'next-report'}];
    if (endpoint.includes('/matching-refs/')) return [];
    if (endpoint.includes('/actions/workflows/')) return {workflow_runs:endpoint.includes('sync-to-supabase')
      ? [{...successfulPush,conclusion:result.status===0?'success':'failure'}] : []};
    if (endpoint.includes('/statuses?')) return [];
    throw new Error(endpoint);
  });
}

test('mixed batch sends only healthy paths, excludes bad callback and continues',t=>{
  const {result,file,shell,correlations} = run(t,[valid,bom,valid]);
  assert.equal(result.status,0,result.stderr+result.stdout);
  assert.doesNotMatch(file('calls'),/owner\/s1/);
  assert.equal(file('synced-slugs.txt'),'owner-s0\nowner-s2\n');
  assert.match(file('summary'),/owner-s1.*BOM/);
  assert.deepEqual(JSON.parse(file('sync-quarantine.json')).map(r=>r.correlation),[correlations[1]]);
  const callbacks = shell(step('published_submissions').run);
  assert.equal(callbacks.status,0,callbacks.stderr);
  assert.deepEqual(JSON.parse(file('published-submissions.json')).flatMap(r=>r.skill_slugs),['owner-s0','owner-s2']);
  const record = jobs.sync.steps.find(s => s.name === 'Record durable publication provider result').run;
  const decision = record.slice(record.indexOf('STATE=failure'),record.indexOf('gh api --method POST'));
  assert.ok(!decision.includes('gh api') && decision.includes('JOB_STATUS'));
  for (const [i,id] of correlations.entries()) {
    const status = shell('JOB_STATUS=success; CORRELATION_ID='+id+'\n'+decision+'\necho "$STATE"');
    assert.equal(status.status,0,status.stderr);
    assert.equal(status.stdout.trim(),i===1?'failure':'success');
  }
  const next = continuation(result);
  assert.equal(next.outcome,'ready');
  assert.deepEqual(next.prNumbers,[42]);
});

test('fully invalid push has no provider call or cache consumers',t=>{
  const {result,file} = run(t,['# missing','---\nname: [\n---\n']);
  assert.equal(result.status,0,result.stderr);
  assert.equal(file('calls'),'');
  assert.match(file('out'),/synced_count=0/);
  assert.match(jobs['cache-invalidate'].if,/synced_skill_count != '0'/);
});

for (const mode of ['timeout','unknown','after-write','wrong-set']) test(mode+' stops without replay even alongside a bad item',t=>{
  const {result,file} = run(t,[valid,bom],mode);
  assert.notEqual(result.status,0);
  assert.equal(file('calls').trim().split('\n').length,1);
  assert.doesNotMatch(file('calls'),/owner\/s1/);
  assert.doesNotMatch(file('out'),/synced_count=/);
  assert.equal(continuation(result).outcome,'blocked');
});

test('lost callback ownership evidence stops instead of reporting an empty success',t=>{
  const {result,shell} = run(t,[valid]);
  assert.equal(result.status,0);
  const callbacks = shell('export BASE_SHA=unavailable-history\n'+step('published_submissions').run);
  assert.notEqual(callbacks.status,0);
});
