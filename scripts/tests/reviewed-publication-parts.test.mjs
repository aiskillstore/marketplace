import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reviewedApproval, completedPartReceipt, partCallback, partIdentity, reviewedPartition, verifyCompletedPart, verifyPartPush, verifyPartTrees, verifyProviderPart } from '../reviewed-publication-parts.mjs';

const approval = reviewedApproval(4514);
const roots = Array.from({ length: 144 }, (_, index) => `pending/requiredtruth/igneos-test-${String(index).padStart(3, '0')}`);
const files = roots.flatMap((root, index) => ['SKILL.md', 'skill-report.json', ...(index < 6 ? ['references/products.json'] : [])].map(name => `${root}/${name}`));
const tree = 'a'.repeat(40), before = 'b'.repeat(40), after = 'c'.repeat(40);
const slugs = selected => selected.map(root => root.slice(8).replace('/', '-'));
function history(part) {
  const start = (Number(part) - 1) * 64, end = Number(part) * 64;
  return args => {
    if (args[0] === 'cat-file') return `tree ${tree}\nparent ${approval.base}\nparent ${approval.head}\n\nreviewed`;
    if (args[0] === 'diff') {
      if (args.includes(approval.base)) return files.map(path => `A\t${path}`).join('\n');
      return files.filter(path => roots.slice(start, end).includes(path.split('/').slice(0, 3).join('/'))).flatMap(path => [`D\t${path}`, `A\t${path.replace('pending/', 'skills/')}`]).join('\n');
    }
    if (args[0] === 'ls-tree') {
      if (args[1] === approval.base) return '';
      const moved = args[1] === before ? start : args[1] === after ? end : 0;
      return roots.map((root, index) => `040000 tree ${tree}\t${index < moved ? root.replace('pending/', 'skills/') : root}`).join('\n');
    }
    if (args.includes('--format=%P') || args[0] === 'rev-parse') return before;
    if (args.includes('--format=%B')) return `part\n\nAgentCrew-Publication: ${partIdentity(approval, part).correlation}`;
    if (args[0] === 'merge-base') return '';
    if (args[0] === 'show') return JSON.stringify({ meta: { slug: slugs([roots[0]])[0] } });
    assert.fail(`Unexpected git ${args}`);
  };
}

test('only the exact fresh reviewed moves partition into 64/64/16; final callback covers 144', () => {
  const selected = [], digests = new Set();
  for (const part of ['1', '2', '3']) {
    const read = history(part);
    const plan = reviewedPartition(approval, part, files, read);
    assert.equal(plan.selected.length, part === '3' ? 16 : 64);
    selected.push(...plan.selected); digests.add(partIdentity(approval, part).digest);
    verifyPartPush(approval, part, before, after, read);
    assert.throws(() => verifyPartPush(approval, part, after, after, read));
    assert.throws(() => verifyPartPush(approval, part, before, after, args => args[0] === 'diff' && args.includes(after) ? `${read(args)}\nM\tunreviewed` : read(args)));
    assert.throws(() => verifyPartTrees(approval, plan, after, read), 'repeat of same part');
    assert.throws(() => reviewedPartition(approval, part, files.slice(1), read));
    assert.throws(() => partCallback(approval, part, slugs(plan.selected.slice(1)), read));
    assert.deepEqual(partCallback(approval, part, slugs(plan.selected), read), part === '3' ? [{submission_id: approval.submission, skill_slugs: slugs(roots)}] : []);
  }
  assert.deepEqual(selected, roots); assert.equal(digests.size, 3);
  assert.throws(() => partIdentity(approval, '0')); assert.throws(() => partIdentity(approval, '4'));
  assert.throws(() => verifyPartTrees(approval, reviewedPartition(approval, '2', files, history('2')), before, history('1')), 'out-of-order part');
});

test('next part requires the original outbox, owner, push SHA, successful sync and exact artifact', () => {
  const part = '1', { digest } = partIdentity(approval, part), attempt = '1796530000000-1';
  const url = 'https://github.com/aiskillstore/marketplace/actions/runs/123';
  const common = { head_branch: 'main', head_repository: { full_name: 'aiskillstore/marketplace' }, status: 'completed', conclusion: 'success' };
  const refs = [{ ref: `refs/tags/agentcrew-dispatch-outbox/publication/${digest}/${attempt}`, object: { sha: approval.merge, type: 'commit' } }];
  const statuses = [{ context: `agentcrew/publication/${digest}`, state: 'success', description: 'Correlated provider sync completed', target_url: url, creator: {login:'github-actions[bot]',id:41898282} },
    { context: `agentcrew/publication-attempt/${digest}/${attempt}`, state:'success', description:`Published part commit ${after}`, target_url:url, creator:{login:'ai-skill-store[bot]',id:254047988} }];
  const owner = { ...common, id:123, run_attempt:1, display_title:`Publication batch ${digest}`, event:'workflow_dispatch', path:'.github/workflows/publish-approved-batch.yml' };
  const sync = { ...common, id:124, head_sha:after, path:'.github/workflows/sync-to-supabase.yml', event:'push' };
  const api = path => path.startsWith('git/matching-refs/') ? refs : path === 'actions/runs/123' ? owner : { total_count:1, workflow_runs:[sync] };
  const check = () => verifyCompletedPart(approval, part, statuses, api, () => slugs(roots.slice(0,64)), history(part));
  check();
  assert.throws(() => verifyCompletedPart(approval, part, statuses, api, () => slugs(roots.slice(1,65)), history(part)));
  assert.throws(() => completedPartReceipt(approval, part, [], statuses, api));
  sync.conclusion = 'failure'; assert.throws(check); sync.conclusion = 'success';
  owner.display_title = 'Different publication'; assert.throws(check); owner.display_title = `Publication batch ${digest}`;
  owner.head_sha = 'b'.repeat(40);
  refs[0].ref = refs[0].ref.replace('/' + attempt, '/v2/' + approval.merge + '/' + owner.head_sha + '/' + attempt);
  refs[0].object.sha = owner.head_sha;
  check();
  owner.head_sha = 'c'.repeat(40); assert.throws(check); owner.head_sha = refs[0].object.sha;
  statuses[1].creator.id = 1; assert.throws(check);
});

test('a withdrawn or non-approved provider row blocks the full-set callback', async () => {
  for (const row of [{status:'approved',distribution_state:'withdrawn'}, {status:'pending',distribution_state:'active'}]) {
    await assert.rejects(verifyProviderPart(approval, '1', after, async () => [row], () => assert.fail('must reject before artifact check'), history('1')), /Not an active approved Skill/);
  }
});

test('the two-part approvals require exact two-part inventories, target history and full-set closure', () => {
  for (const [number, owner] of [[4272, 'devinchen2014'], [4275, 'product-metrics'], [4737, 'copymom']]) {
    const entry = reviewedApproval(number);
    const roots = Array.from({ length: entry.skills }, (_, i) => `pending/${owner}/test-${String(i).padStart(3, '0')}`);
    const targets = roots.map(root => root.replace('pending/', 'skills/'));
    const files = roots.flatMap(root => [`${root}/SKILL.md`, `${root}/skill-report.json`]);
    const support = entry.files - files.length;
    for (let i = 0; i < support; i++) {
      files.push(roots[i % roots.length] + (entry.updates ? '/agents/openai.yaml' : `/references/file-${i}.md`));
    }
    const previous = 'd'.repeat(40);
    const treeLines = pairs => pairs.map(([path, oid]) => `040000 tree ${oid}\t${path}`).join('\n');
    const read = args => {
      if (args[0] === 'cat-file') return `tree ${tree}\nparent ${entry.base}\nparent ${entry.head}\n\nreviewed`;
      if (args[0] === 'diff') return files.map(path => `A\t${path}`).join('\n');
      if (args[0] === 'ls-tree') {
        if (args[1] === entry.base) return treeLines(entry.updates ? targets.filter(t => args.slice(3).includes(t)).map(t => [t, previous]) : []);
        if (args[1] === before) return treeLines([...roots.map(r => [r, tree]), ...(entry.updates ? targets.map(t => [t, previous]) : [])]);
        return treeLines(roots.map(r => [r, tree]));
      }
      assert.fail(`Unexpected git ${args}`);
    };
    const first = reviewedPartition(entry, '1', files, read);
    const last = reviewedPartition(entry, '2', files, read);
    assert.equal(first.selected.length, 64);
    assert.equal(last.selected.length, entry.skills - 64);
    assert.deepEqual(first.selected.concat(last.selected), roots);
    verifyPartTrees(entry, first, before, read);
    assert.throws(() => verifyPartTrees(entry, last, before, read));
    assert.throws(() => verifyPartTrees(entry, first, before, args => args[1] === before
      ? read(args).replace(tree, previous) : read(args)));
    assert.throws(() => reviewedPartition(entry, '1', files.slice(1), read));
    assert.throws(() => partIdentity(entry, '3'));
    assert.deepEqual(partCallback(entry, '1', slugs(first.selected), read), []);
    assert.deepEqual(partCallback(entry, '2', slugs(last.selected), read), [{ submission_id: entry.submission, skill_slugs: slugs(roots) }]);
    if (entry.updates) {
      assert.throws(() => verifyPartTrees(entry, first, before, args => args[1] === before
        ? read(args).replace(previous, after) : read(args)), 'updated destination drift must reject the batch');
    }
  }
  assert.equal(reviewedApproval(4273), undefined);
});
