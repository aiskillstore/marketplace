import assert from 'node:assert/strict';
import { test } from 'node:test';
import { approval, completedPartReceipt, partCallback, partIdentity, reviewedPartition, verifyCompletedPart, verifyPartPush, verifyPartTrees, verifyProviderPart } from '../reviewed-publication-parts.mjs';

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
    if (args.includes('--format=%B')) return `part\n\nAgentCrew-Publication: ${partIdentity(part).correlation}`;
    if (args[0] === 'merge-base') return '';
    if (args[0] === 'show') return JSON.stringify({ meta: { slug: slugs([roots[0]])[0] } });
    assert.fail(`Unexpected git ${args}`);
  };
}

test('only the exact fresh reviewed moves partition into 64/64/16; final callback covers 144', () => {
  const selected = [], digests = new Set();
  for (const part of ['1', '2', '3']) {
    const read = history(part);
    const plan = reviewedPartition(part, files, read);
    assert.equal(plan.selected.length, part === '3' ? 16 : 64);
    selected.push(...plan.selected); digests.add(partIdentity(part).digest);
    verifyPartPush(part, before, after, read);
    assert.throws(() => verifyPartPush(part, after, after, read));
    assert.throws(() => verifyPartPush(part, before, after, args => args[0] === 'diff' && args.includes(after) ? `${read(args)}\nM\tunreviewed` : read(args)));
    assert.throws(() => verifyPartTrees(plan, after, read), 'repeat of same part');
    assert.throws(() => reviewedPartition(part, files.slice(1), read));
    assert.throws(() => partCallback(part, slugs(plan.selected.slice(1)), read));
    assert.deepEqual(partCallback(part, slugs(plan.selected), read), part === '3' ? [{submission_id: approval.submission, skill_slugs: slugs(roots)}] : []);
  }
  assert.deepEqual(selected, roots); assert.equal(digests.size, 3);
  assert.throws(() => partIdentity('0')); assert.throws(() => partIdentity('4'));
  assert.throws(() => verifyPartTrees(reviewedPartition('2', files, history('2')), before, history('1')), 'out-of-order part');
});

test('next part requires the original outbox, owner, push SHA, successful sync and exact artifact', () => {
  const part = '1', { digest } = partIdentity(part), attempt = '1796530000000-1';
  const url = 'https://github.com/aiskillstore/marketplace/actions/runs/123';
  const common = { head_branch: 'main', head_repository: { full_name: 'aiskillstore/marketplace' }, status: 'completed', conclusion: 'success' };
  const refs = [{ ref: `refs/tags/agentcrew-dispatch-outbox/publication/${digest}/${attempt}`, object: { sha: approval.merge, type: 'commit' } }];
  const statuses = [{ context: `agentcrew/publication/${digest}`, state: 'success', description: 'Correlated provider sync completed', target_url: url, creator: {login:'github-actions[bot]',id:41898282} },
    { context: `agentcrew/publication-attempt/${digest}/${attempt}`, state:'success', description:`Published part commit ${after}`, target_url:url, creator:{login:'ai-skill-store[bot]',id:254047988} }];
  const owner = { ...common, id:123, run_attempt:1, display_title:`Publication batch ${digest}`, event:'workflow_dispatch', path:'.github/workflows/publish-approved-batch.yml' };
  const sync = { ...common, id:124, head_sha:after, path:'.github/workflows/sync-to-supabase.yml', event:'push' };
  const api = path => path.startsWith('git/matching-refs/') ? refs : path === 'actions/runs/123' ? owner : { total_count:1, workflow_runs:[sync] };
  const check = () => verifyCompletedPart(part, statuses, api, () => slugs(roots.slice(0,64)), history(part));
  check();
  assert.throws(() => verifyCompletedPart(part, statuses, api, () => slugs(roots.slice(1,65)), history(part)));
  assert.throws(() => completedPartReceipt(part, [], statuses, api));
  sync.conclusion = 'failure'; assert.throws(check); sync.conclusion = 'success';
  owner.display_title = 'Different publication'; assert.throws(check); owner.display_title = `Publication batch ${digest}`;
  statuses[1].creator.id = 1; assert.throws(check);
});

test('a withdrawn or non-approved provider row blocks the full-set callback', async () => {
  for (const row of [{status:'approved',distribution_state:'withdrawn'}, {status:'pending',distribution_state:'active'}]) {
    await assert.rejects(verifyProviderPart('1', after, async () => [row], () => assert.fail('must reject before artifact check'), history('1')), /Not an active approved Skill/);
  }
});
