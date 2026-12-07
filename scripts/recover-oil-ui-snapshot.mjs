import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Incident-specific correction, not an alternate publisher or relaxed validator.
// These immutable values were independently inspected before recovery review.
export const INCIDENT = Object.freeze({
  number: 3671, slug: 'oil-oil-oil-ui', upstream: 'oil-oil/oil-ui', upstreamPath: '',
  submission: '639e9449-9c6c-4491-b526-48333d0c087e', branch: 'submission/recover-oil-ui-3671-snapshot',
  head: '4b85b545be916371fb7eeaa9d2d999fddc074653',
  merge: '6f4b33012f276898d109099ccd1d735c06f6a39a',
  sourceBranch: 'submission/oil-ui-639e9449-9c6c-4491-b526-48333d0c087e',
  pending: 'pending/oil-oil/oil-ui', target: 'skills/oil-oil/oil-ui',
  pendingTree: 'c4fd7bfc921031a433b55b2bf480e1ed0e20a13b',
  publishedTree: 'dd69021639954aed29dad075b5113fb843fc3c02',
  reportBlob: '07a9e0976ffff42eb107a9badfb7bc2894819e18',
  previousRef: 'b7004ab84654f04d9a0820dbaacd9f555bbb269a',
  nextRef: '48518fd02946ccbda54cd3544f8bd102413128cf',
  previousTreeHash: '74dfcc43cd92eb80de5c25761160452842152842998f71db5053d996e5d148f7',
  contentHash: 'b0cb831880a5c7b06680c69a1fb58377e3880c6b39f3cac99ebc6dd647b7e05f',
  treeHash: 'a1ededc25c8944a52727a8d0e2d657af08e24ca8883570b3b2c0a58c9e1085ec',
  preflight: 'agentcrew/publication-preflight/38214431643158e74a545536b3fc3b4f70103c1e576f1878900af3d0baa9af26',
  failure: 'No publication mutations: pending/oil-oil/oil-ui reviewed update snapshot does not match the published target',
  failedRun: 'https://github.com/aiskillstore/marketplace/actions/runs/37313430404',
});
export const X402_UPDATE = Object.freeze({
  number: 4463, slug: 'x402socks-x402socks', upstream: 'x402socks/skill', upstreamPath: 'skills/x402socks',
  submission: '40bb9483-4822-4d92-9b12-9da244a6c61f', branch: 'submission/recover-x402socks-4463-snapshot',
  head: 'c75028b08550295be8538d3de782ce0c9df26ddd', merge: '012f2d2e6864d75f337c198c5278645e44dc2dd7',
  sourceBranch: 'submission/skill-40bb9483-4822-4d92-9b12-9da244a6c61f',
  pending: 'pending/x402socks/x402socks', target: 'skills/x402socks/x402socks',
  pendingTree: 'd7adbcfd08a07ef61887a866641d86957b65a951', publishedTree: '36db8926fae402c90bbfba7f3546bf6417509775',
  reportBlob: 'f8d8d941067838e07874ee2263b8b8e42a9b2edf',
  previousRef: '8a4a9ff617ce83f789d4371d1a3ad53f280eb27a', nextRef: 'fe771452492a214a07465a376edcc7c806b64d67',
  previousTreeHash: '3343210a0c210612f7294d33277f325028207ad9c57825a46a6bdc6dd570b7c5',
  staleRef: '82ed8eec0a3cb02a6cbc54c58646f1ccffe03667', staleTree: '04bc534d175816c28b2151d0f5162a5f09265a6b755543771173b43f683a9412',
  contentHash: 'f56fac231c7eddeef5b6d263b4e5e68a714b546250be1773ff0d903607e18b1e', treeHash: '1b8f02fd171b2ffd564b1bc5fb30dde7c0f70c78eb36adc9ea253f55271742ff',
  preflight: 'agentcrew/publication-preflight/4c155c100d6f03d54774c9a0967394d77727da18de0802dfe83afbdb126a8634',
  failure: 'No publication mutations: pending/x402socks/x402socks reviewed update snapshot does not match the published target',
  failedRun: 'https://github.com/aiskillstore/marketplace/actions/runs/47266929589',
});
const repo = 'aiskillstore/marketplace';

export function validateEvidence(e, incident = INCIDENT) {
  const reportPath = `${incident.pending}/skill-report.json`;
  const p = e.pr;
  assert.equal(p.number, incident.number); assert.equal(p.merged, true);
  assert.equal(p.user.id, 254047988); assert.equal(p.user.login, 'ai-skill-store[bot]');
  assert.equal(p.head.sha, incident.head); assert.equal(p.merge_commit_sha, incident.merge);
  assert.equal(p.head.ref, incident.sourceBranch); assert.equal(p.head.repo.full_name, repo);
  assert.equal(p.base.ref, 'main'); assert.equal(p.base.repo.full_name, repo);
  assert.deepEqual([...String(p.body).matchAll(/Submission ID[^\r\n]*?`([0-9a-f-]{36})`/g)].map(m=>m[1]),
    [incident.submission]);
  assert.equal(e.priorCorrections.length, 0, 'Prior correction PR exists; do not replay even if branch was deleted');
  assert.deepEqual(e.reportEntry, {sha:incident.reportBlob,mode:'100644',type:'blob'});
  assert.equal(e.pendingTree, incident.pendingTree); assert.equal(e.originalPendingTree, incident.pendingTree);
  assert.equal(e.publishedTree, incident.publishedTree);
  assert(e.files.length > 1 && e.files.length < 100);
  assert(e.files.every(f => f.startsWith(`${incident.pending}/`) && !f.includes('..') && !f.includes('\\')));
  assert(e.files.includes(reportPath)); assert(e.files.includes(`${incident.pending}/SKILL.md`));
  assert.equal(e.outbox.length, 0, 'Prior dispatch evidence forbids automatic correction');
  assert.equal(e.statuses.length, 1, 'Any new status requires independent inspection');
  const s = e.statuses[0];
  assert.equal(s.creator?.id, 254047988); assert.equal(s.creator?.login, 'ai-skill-store[bot]');
  assert.equal(s.context, incident.preflight); assert.equal(s.state, 'failure');
  assert.equal(s.description, incident.failure); assert.equal(s.target_url, incident.failedRun);
  assert.equal(e.comparison.status, 'ahead'); assert.equal(e.comparison.behind_by, 0);
  assert.equal(e.comparison.ahead_by, 1); assert.equal(e.comparison.merge_base_commit.sha, incident.previousRef);
}

export function correctedReport(raw, incident = INCIDENT) {
  const report = JSON.parse(raw);
  const m = report.meta;
  assert.equal(m.slug, incident.slug); assert.equal(m.source_type, 'community');
  assert.equal(m.source_ref, incident.nextRef);
  assert.equal(m.source_url, `https://github.com/${incident.upstream}/tree/${incident.nextRef}/${incident.upstreamPath}`);
  assert.equal(m.content_hash, incident.contentHash); assert.equal(m.tree_hash, incident.treeHash);
  if (incident.staleRef) {
    assert.equal(m.previous_source_ref, incident.staleRef);
    assert.equal(m.previous_tree_hash, incident.staleTree);
  } else {
    assert(!Object.hasOwn(m, 'previous_tree_hash')); assert(!Object.hasOwn(m, 'previous_source_ref'));
  }
  m.previous_tree_hash = incident.previousTreeHash;
  m.previous_source_ref = incident.previousRef;
  return `${JSON.stringify(report, null, 2)}\n`;
}
function api(path, data) {
  const args = ['api', path];
  if (data) args.push('--method', 'POST', '--input', '-');
  return JSON.parse(execFileSync('gh', args, {
    encoding: 'utf8', input: data ? JSON.stringify(data) : undefined,
    maxBuffer: 8 * 1024 * 1024, timeout: 60_000,
  }));
}
const endpoint = path => `repos/${repo}/${path}`;
function treeAt(commit, path) {
  const value = api(endpoint(`git/trees/${commit}:${path}`));
  assert.equal(value.truncated, false); return value.sha;
}
function gitBlob(content) {
  const bytes = Buffer.from(content);
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}
export function main() {
  const apply = process.argv.includes('--apply');
  const requested = process.env.SNAPSHOT_PR || '3671';
  const incident = [INCIDENT, X402_UPDATE].find(entry => String(entry.number) === requested);
  assert.ok(incident, 'Unsupported snapshot correction');
  const branch = incident.branch, reportPath = `${incident.pending}/skill-report.json`;
  if (apply) {
    assert.equal(process.env.GITHUB_REPOSITORY, repo);
    assert.equal(process.env.GITHUB_REF, 'refs/heads/main');
    assert.equal(process.env.GITHUB_EVENT_NAME, 'workflow_dispatch');
    assert.match(process.env.GITHUB_SHA ?? '', /^[a-f0-9]{40}$/);
  }
  const base = api(endpoint('git/ref/heads/main')).object.sha;
  if (apply) assert.equal(base, process.env.GITHUB_SHA, 'Main advanced; review before another dispatch');
  const correlation = `submission-pr-${incident.number}-${incident.head}-${incident.merge}`;
  const digest = createHash('sha256').update(correlation).digest('hex');
  const e = {
    pr: api(endpoint(`pulls/${incident.number}`)),
    priorCorrections: api(endpoint(`pulls?state=all&head=aiskillstore:${branch}&per_page=100`)),
    reportEntry: (() => {
      const entry = api(endpoint(`git/trees/${incident.pendingTree}`)).tree.find(t=>t.path==='skill-report.json');
      return {sha:entry?.sha,mode:entry?.mode,type:entry?.type};
    })(),
    pendingTree: treeAt(base, incident.pending), publishedTree: treeAt(base, incident.target),
    originalPendingTree: treeAt(incident.merge, incident.pending),
    files: api(endpoint(`pulls/${incident.number}/files?per_page=100`)).map(f => f.filename),
    statuses: api(endpoint(`commits/${incident.merge}/statuses?per_page=100`)),
    outbox: api(endpoint(`git/matching-refs/tags/agentcrew-dispatch-outbox/publication/${digest}/`)),
    comparison: api(`repos/${incident.upstream}/compare/${incident.previousRef}...${incident.nextRef}`),
  };
  validateEvidence(e, incident);
  const existing = api(endpoint(`git/matching-refs/heads/${branch}`));
  assert.equal(existing.length, 0, 'Recovery branch already exists; inspect its PR, never replay');
  const blob = api(endpoint(`git/blobs/${incident.reportBlob}`));
  assert.equal(blob.encoding, 'base64');
  const raw = Buffer.from(blob.content, 'base64').toString('utf8');
  assert.equal(gitBlob(raw), incident.reportBlob);
  const content = correctedReport(raw, incident);
  if (!apply) return console.log(JSON.stringify({mode:'read-only',base,pr:incident.number,branch,changed:[reportPath],expectedBlob:gitBlob(content)}));

  // The only business effect is a new reviewable bot PR. Never changes main,
  // the original report/PR/status, or provider data. Deterministic branch fences
  // replay; any failed/unknown effect requires inspection, not automatic retry.
  assert.equal(api(endpoint('git/ref/heads/main')).object.sha, base);
  const newBlob = api(endpoint('git/blobs'), {content,encoding:'utf-8'});
  assert.equal(newBlob.sha, gitBlob(content));
  const baseTree = api(endpoint(`git/commits/${base}`)).tree.sha;
  const newTree = api(endpoint('git/trees'), {base_tree:baseTree,tree:[{path:reportPath,mode:'100644',type:'blob',sha:newBlob.sha}]});
  const commit = api(endpoint('git/commits'), {message:`Bind reviewed update snapshot for PR #${incident.number}`,tree:newTree.sha,parents:[base]});
  const check = api(endpoint(`commits/${commit.sha}`));
  assert.deepEqual(check.files.map(f=>f.filename), [reportPath]);
  assert.equal(check.files[0].sha, newBlob.sha);
  assert.equal(api(endpoint(`contents/${reportPath}?ref=${commit.sha}`)).sha, newBlob.sha);
  api(endpoint('git/refs'), {ref:`refs/heads/${branch}`,sha:commit.sha});
  assert.equal(api(endpoint(`git/ref/heads/${branch}`)).object.sha,commit.sha);
  const pr = api(endpoint('pulls'), {title:`Recover ${incident.slug} update snapshot (PR #${incident.number})`,head:branch,base:'main',body:
    `Supersedes blocked publication of https://github.com/${repo}/pull/${incident.number}.\n\nBinds previous_tree_hash and previous_source_ref in the exact reviewed report; all Skill bytes and other report values are unchanged. Published target is pinned to tree ${incident.publishedTree}, source ${incident.previousRef}. Next source ${incident.nextRef} is its direct successor.\n\nOriginal preflight recorded zero publication mutations. No original status is overwritten. This new trusted PR must pass normal CI/review/merge/publication/provider sync.\n\nSubmission ID: \`${incident.submission}\`\nOriginal head: ${incident.head}; merge: ${incident.merge}.`});
  const readback = api(endpoint(`pulls/${pr.number}`));
  assert.equal(readback.head.sha,commit.sha); assert.equal(readback.user.id,254047988);
  api(endpoint(`issues/${pr.number}/labels`),{labels:['pending-review']});
  assert(api(endpoint(`issues/${pr.number}/labels`)).some(l=>l.name==='pending-review'));
  console.log(JSON.stringify({pr:pr.html_url,head:commit.sha,base,changed:[reportPath]}));
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
