import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const approval = Object.freeze({ number: 4514, base: '2b06e12cb1cfec97e240854fb1a9e6e65f097968',
  head: 'cc6b9d389b09682ad9a36385bd52a2d31df02be8', merge: '05177624aa338cce3cb1969bbec9bd7c7b524c67', submission: '5a83d7d8-c98f-4be9-9df3-0cde437b941e' });
const repository = 'aiskillstore/marketplace';
const git = args => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }).trimEnd();
const lines = text => text ? text.split('\n') : [];
const published = path => path.replace(/^pending\//, 'skills/');
const slug = root => root.split('/').slice(1).join('-');

export function partIdentity(part) {
  assert.ok(['1', '2', '3'].includes(part), 'Expected one reviewed publication part: 1, 2 or 3');
  const correlation = `submission-pr-${approval.number}-${approval.head}-${approval.merge}-part-${part}`;
  return { correlation, digest: createHash('sha256').update(correlation).digest('hex') };
}

export function reviewedPartition(part, files, read = git) {
  partIdentity(part);
  const parents = lines(read(['cat-file', '-p', approval.merge]).split('\n\n')[0]).filter(line => line.startsWith('parent '));
  assert.deepEqual(parents, [`parent ${approval.base}`, `parent ${approval.head}`]);
  const changes = lines(read(['diff', '--name-status', '--no-renames', approval.base, approval.merge]));
  const paths = changes.map(change => {
    assert.match(change, /^A\tpending\/requiredtruth\/igneos-[a-z0-9-]+\/(?:SKILL\.md|skill-report\.json|references\/products\.json)$/);
    return change.slice(2);
  });
  assert.equal(paths.length, 294);
  if (files) assert.deepEqual([...files].sort(), [...paths].sort(), 'Complete PR inventory differs from its merge');
  const roots = paths.filter(path => path.endsWith('/skill-report.json')).map(path => path.slice(0, -18)).sort();
  assert.equal(new Set(roots).size, 144);
  assert.ok(roots.every(root => paths.includes(`${root}/SKILL.md`)));
  const offset = (Number(part) - 1) * 64;
  const selected = roots.slice(offset, offset + 64);
  return { roots, selected, prior: roots.slice(0, offset), paths: paths.filter(path => selected.includes(path.split('/').slice(0, 3).join('/'))) };
}

function trees(ref, paths, read) {
  return new Map(lines(read(['ls-tree', ref, '--', ...paths])).map(line => {
    const match = /^040000 tree ([a-f0-9]{40})\t(.+)$/.exec(line);
    assert.ok(match, `Not a directory in ${ref}`);
    return [match[2], match[1]];
  }));
}

export function verifyPartTrees(plan, current, read = git) {
  const approved = trees(approval.merge, plan.roots, read);
  const submitted = trees(approval.head, plan.roots, read);
  assert.equal(approved.size, 144);
  assert.deepEqual(approved, submitted, 'Submitted and merged trees differ');
  assert.equal(trees(approval.base, plan.roots, read).size, 0, 'Only new Skills are supported');
  const actual = trees(current, plan.roots.flatMap(root => [root, published(root)]), read);
  assert.equal(actual.size, approved.size, 'Unexpected pending/published tree count');
  for (const [root, tree] of approved) assert.equal(actual.get(plan.prior.includes(root) ? published(root) : root), tree, `Publication tree drift: ${root}`);
}

export function verifyPartPush(part, before, sha, read = git) {
  assert.match(before, /^[a-f0-9]{40}$/); assert.match(sha, /^[a-f0-9]{40}$/);
  assert.equal(read(['show', '-s', '--format=%P', sha]), before, 'Expected a single publication commit');
  const plan = reviewedPartition(part, null, read);
  verifyPartTrees(plan, before, read);
  const expected = plan.paths.flatMap(path => [`D\t${path}`, `A\t${published(path)}`]).sort();
  assert.deepEqual(lines(read(['diff', '--name-status', '--no-renames', before, sha])).sort(), expected);
  verifyPartTrees({ ...plan, prior: [...plan.prior, ...plan.selected] }, sha, read);
  const trailers = lines(read(['show', '-s', '--format=%B', sha])).filter(line => line.startsWith('AgentCrew-Publication:'));
  assert.deepEqual(trailers, [`AgentCrew-Publication: ${partIdentity(part).correlation}`]);
  return plan;
}

export function completedPartReceipt(part, refs, statuses, api) {
  const { digest } = partIdentity(part);
  const context = `agentcrew/publication/${digest}`;
  const receipt = statuses.find(status => status.context === context);
  assert.ok(receipt?.state === 'success' && receipt.description === 'Correlated provider sync completed'
    && receipt.creator?.id === 41898282 && receipt.creator.login === 'github-actions[bot]', `Part ${part}: provider receipt missing`);
  const urlPrefix = `https://github.com/${repository}/actions/runs/`;
  assert.ok(receipt.target_url.startsWith(urlPrefix));
  const id = receipt.target_url.slice(urlPrefix.length); assert.match(id, /^[1-9]\d*$/);
  const owner = api(`actions/runs/${id}`);
  assert.ok(String(owner.id) === id && owner.path === '.github/workflows/publish-approved-batch.yml' && owner.display_title === `Publication batch ${digest}`
    && owner.head_repository?.full_name === repository && owner.head_branch === 'main' && owner.event === 'workflow_dispatch'
    && owner.status === 'completed' && owner.conclusion === 'success' && owner.run_attempt === 1, 'Untrusted part publisher');
  const attempts = statuses.filter(status => status.context.startsWith(`agentcrew/publication-attempt/${digest}/`));
  assert.equal(new Set(attempts.map(status => status.context)).size, 1, 'Ambiguous part attempt');
  const attempt = attempts[0];
  assert.ok(attempt.state === 'success' && attempt.target_url === receipt.target_url && attempt.creator?.id === 254047988 && attempt.creator.login === 'ai-skill-store[bot]');
  const suffix = attempt.context.split('/').at(-1);
  assert.match(suffix, /^\d{13}-1$/);
  assert.ok(refs.length === 1 && refs[0].ref === `refs/tags/agentcrew-dispatch-outbox/publication/${digest}/${suffix}` && refs[0].object?.type === 'commit' && refs[0].object.sha === approval.merge, 'Missing exact part outbox');
  const match = /^Published part commit ([a-f0-9]{40})$/.exec(attempt.description); assert.ok(match, 'Missing published commit receipt');
  const sha = match[1];
  const inventory = api(`actions/workflows/sync-to-supabase.yml/runs?branch=main&event=push&head_sha=${sha}&per_page=2`);
  assert.equal(inventory.total_count, 1); assert.equal(inventory.workflow_runs.length, 1);
  const sync = inventory.workflow_runs[0];
  assert.ok(sync.head_sha === sha && sync.path === '.github/workflows/sync-to-supabase.yml' && sync.event === 'push'
    && sync.head_repository?.full_name === repository && sync.head_branch === 'main' && sync.status === 'completed' && sync.conclusion === 'success', 'Incomplete exact push sync');
  return { sha, sync, owner: receipt.target_url };
}

export function verifyCompletedPart(part, statuses, api, readArtifact, read = git) {
  const refs = api(`git/matching-refs/tags/agentcrew-dispatch-outbox/publication/${partIdentity(part).digest}/`);
  const { sha, sync, owner } = completedPartReceipt(part, refs, statuses, api);
  read(['merge-base', '--is-ancestor', sha, 'HEAD']);
  const plan = verifyPartPush(part, read(['rev-parse', `${sha}^`]), sha, read);
  assert.deepEqual(readArtifact(sync.id).sort(), plan.selected.map(slug).sort(), 'Synced Skills differ from the approved part');
  console.log(JSON.stringify({ confirmedPart: part, count: plan.selected.length, publication: owner, sync: sync.html_url, sha }));
}

export function partCallback(part, synced, read = git) {
  const plan = reviewedPartition(part, null, read);
  assert.deepEqual([...synced].sort(), plan.selected.map(slug).sort(), 'Provider part inventory mismatch');
  return part === '3' ? [{ submission_id: approval.submission, skill_slugs: plan.roots.map(slug).sort() }] : [];
}

export async function verifyProviderPart(part, sha, readProvider, checkProjection, read = git) {
  const plan = reviewedPartition(part, null, read);
  for (const pending of plan.selected) {
    const root = published(pending);
    const { meta } = JSON.parse(read(['show', `${sha}:${root}/skill-report.json`]));
    assert.equal(meta.slug, slug(pending));
    const skills = await readProvider('skills', ['slug', meta.slug], 'id,slug,status,distribution_state,plugin_path,marketplace_commit_sha,content_hash,tree_hash,current_artifact_version_id,artifact_revision');
    assert.equal(skills.length, 1);
    assert.ok(skills[0].status === 'approved' && skills[0].distribution_state === 'active', `Not an active approved Skill: ${meta.slug}`);
    const artifacts = await readProvider('skill_artifact_versions', ['id', skills[0].current_artifact_version_id], 'id,skill_id,source_path,marketplace_commit_sha,content_hash,tree_hash,artifact_revision,snapshot_status');
    checkProjection({ root, slug: meta.slug, marketplace_commit_sha: sha, content_hash: meta.content_hash, tree_hash: meta.tree_hash }, skills, artifacts);
  }
  console.log(JSON.stringify({ verifiedPart: part, approvedActive: plan.selected.length, exactArtifacts: plan.selected.length, sha }));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const part = process.env.REVIEWED_PART;
  const action = process.argv[2];
  if (action === 'verify-targets') {
    assert.deepEqual(process.env.CHANGED.trim().split(/\s+/).sort(), reviewedPartition(part).selected.map(root => root.slice(8)).sort(), 'Unexpected provider write set');
  } else if (action === 'callbacks') {
    const payload = partCallback(part, lines(readFileSync('synced-slugs.txt', 'utf8').trim()));
    writeFileSync('published-submissions.json', JSON.stringify(payload));
    appendFileSync(process.env.GITHUB_OUTPUT, `count=${payload.length}\n`);
  } else if (action === 'read-provider') {
    const { providerRead, verifyProviderProjection } = await import('./reconcile-submission-sync.mjs');
    if (part === '3') for (const prior of ['1', '2']) {
      const commits = lines(git(['log', '--first-parent', '--format=%H', '-2', `--grep=^AgentCrew-Publication: ${partIdentity(prior).correlation}$`, `${approval.merge}..${process.env.GITHUB_SHA}`]));
      assert.equal(commits.length, 1, 'Missing or ambiguous prior publication');
      verifyPartPush(prior, git(['rev-parse', `${commits[0]}^`]), commits[0]);
      await verifyProviderPart(prior, commits[0], providerRead, verifyProviderProjection);
    }
    await verifyProviderPart(part, process.env.GITHUB_SHA, providerRead, verifyProviderProjection);
  } else if (action === 'read-submission') {
    const { providerRead, verifyPublishedSubmission } = await import('./reconcile-submission-sync.mjs');
    verifyPublishedSubmission(reviewedPartition('3').roots.map(slug), await providerRead('submissions', ['id', approval.submission], 'status,published_at,published_skill_slugs'));
  } else verifyPartPush(action, process.env.PUSH_BEFORE, process.env.PUSH_SHA);
}
