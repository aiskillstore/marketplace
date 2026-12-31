import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Each entry pins the complete immutable merge, its expected layout, and its prior destinations.
const approvals = [
  { number: 4737, base: '0375039bf5bbb297d5c52be9791b26424c026126', head: '04aa262404297e66ea23c5035c5389d7ae391bfc',
    merge: '0211b2140dbd58ff7b361fbd4b7b6ae228fec102', submission: '2b3cc072-87cb-497c-abc2-f58b94405df7',
    skills: 78, files: 156, updates: false, path: /^pending\/copymom\/[a-z0-9-]+\/(?:SKILL\.md|skill-report\.json)$/ },
  { number: 4514, base: '2b06e12cb1cfec97e240854fb1a9e6e65f097968', head: 'cc6b9d389b09682ad9a36385bd52a2d31df02be8',
    merge: '05177624aa338cce3cb1969bbec9bd7c7b524c67', submission: '5a83d7d8-c98f-4be9-9df3-0cde437b941e',
    skills: 144, files: 294, updates: false, path: /^pending\/requiredtruth\/igneos-[a-z0-9-]+\/(?:SKILL\.md|skill-report\.json|references\/products\.json)$/ },
  { number: 4272, base: 'a11b516e8e3c2850a01dc0ad32d856c9aecaa483', head: 'e2c5a6efacea8a1f41828e0514be9dd55e31dcbd',
    merge: '9b2369baee0c7d8b9619c1d8814548b1a8d9e50d', submission: '64d31d91-43c4-4c31-98a1-b9c94316a8c3',
    skills: 66, files: 198, updates: true, path: /^pending\/devinchen2014\/[a-z0-9-]+\/(?:SKILL\.md|skill-report\.json|agents\/openai\.yaml)$/ },
  { number: 4275, base: '9b2369baee0c7d8b9619c1d8814548b1a8d9e50d', head: '5ff04322e5d159a23dc352a23ac5c246f8e934b9',
    merge: '3b7e4e3e0b4759d7b2d2ae0a9a4d895ec4a1c8ac', submission: '840a1cc3-e933-49eb-9e84-d8defa5b1ce7',
    skills: 116, files: 541, updates: false, path: /^pending\/product-metrics\/[a-z0-9-]+\/(?:SKILL\.md|skill-report\.json|references\/[a-z0-9-]+\.md)$/ },
];
export const reviewedApproval = number => approvals.find(entry => String(entry.number) === String(number));
export const partLimit = 64;
export const partNumbers = approval => Array.from({ length: Math.ceil(approval.skills / partLimit) }, (_, i) => String(i + 1));
const repository = 'aiskillstore/marketplace';
const git = args => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }).trimEnd();
const lines = text => text ? text.split('\n') : [];
const published = path => path.replace(/^pending\//, 'skills/');
const slug = root => root.split('/').slice(1).join('-');

const submissionPattern = /\[submission: ([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})\]/g;
function headSubmission(message) {
  const matches = [...message.matchAll(submissionPattern)];
  assert.equal(matches.length, 1, 'Missing or ambiguous immutable submission ID');
  return matches[0][1];
}

// Only full, newly added pending trees can be partitioned. Re-audits and
// partial histories need a different proof; never infer a split from a title.
function inventoryRoots(paths) {
  const names = new Set(paths);
  assert.ok(names.size === paths.length && names.size <= 3000);
  const roots = paths.filter(p => p.endsWith('/skill-report.json')).map(p => p.slice(0, -18)).sort();
  assert.ok(roots.length > partLimit && new Set(roots.map(slug)).size === roots.length);
  for (const root of roots) {
    assert.match(root, /^pending\/[a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)?$/);
    assert.ok(names.has(root + '/SKILL.md'));
  }
  for (const path of paths) {
    assert.ok(!/[\x00-\x1f\x7f\\\ufffd]/.test(path) && path === path.trim()
      && path.split('/').every(s => s && s !== '.' && s !== '..' && s.toLowerCase() !== '.git'));
    const owners = roots.filter(root => path.startsWith(root + '/'));
    assert.equal(owners.length, 1, 'Orphan or overlapping pending file');
    if (/\/(SKILL\.md|skill-report\.json)$/.test(path)) assert.equal(path.slice(0, path.lastIndexOf('/')), owners[0]);
  }
  return roots;
}

// Called after publicationIdentity and scope validation by both consumers.
// Never fall back to automatic rules for an existing pinned PR.
export function splitApproval(pr, entries) {
  const pinned = reviewedApproval(pr.number);
  if (pinned) return pinned;
  const base = pr.base.sha, head = pr.head.sha, merge = pr.merge_commit_sha;
  for (const sha of [base, head, merge]) assert.match(sha, /^[a-f0-9]{40}$/);
  const ids = [...pr.body.matchAll(/Submission ID.*?`([0-9a-f-]{36})`/g)];
  assert.equal(ids.length, 1);
  const submission = ids[0][1];
  assert.ok(pr.head.ref.replace(/-review-\d+-\d+$/, '').endsWith('-' + submission));
  assert.equal(entries.length, pr.changed_files);
  assert.ok(entries.every(e => e.status === 'added' && /^[a-f0-9]{40}$/.test(e.sha)));
  const roots = inventoryRoots(entries.map(e => e.filename));
  return { number: pr.number, head, base, merge, submission, files: entries.length,
    skills: roots.length, roots, blobs: new Map(entries.map(e => [e.filename, e.sha])) };
}

export function verifySplitCommits(approval, read) {
  const merge = read('git/commits/' + approval.merge);
  assert.equal(merge.sha, approval.merge);
  assert.deepEqual(merge.parents.map(p => p.sha), [approval.base, approval.head]);
  const head = read('git/commits/' + approval.head);
  assert.equal(head.sha, approval.head);
  assert.equal(headSubmission(head.message), approval.submission);
}

// Parse raw NUL-delimited Git records, including non-ASCII support files.
// The receiver compares every blob to the API; sync derives the same inventory
// solely from the immutable merge named in the verified push.
function mergeFiles(base, merge, read) {
  const fields = read(['diff', '--raw', '--no-renames', '--no-abbrev', '-z', base, merge]).split('\0');
  assert.equal(fields.pop(), '');
  const entries = [];
  for (let i = 0; i < fields.length; i += 2) {
    const match = /^:000000 100(?:644|755) 0{40} ([a-f0-9]{40}) A$/.exec(fields[i]);
    assert.ok(match, 'Expected regular pending additions only');
    entries.push([fields[i + 1], match[1]]);
  }
  return entries;
}

export function pushApproval(number, sha, read = git) {
  const pinned = reviewedApproval(number);
  if (pinned) return pinned;
  assert.match(sha, /^[a-f0-9]{40}$/);
  const trailers = lines(read(['show', '-s', '--format=%B', sha])).filter(s => s.startsWith('AgentCrew-Publication:'));
  assert.equal(trailers.length, 1);
  const match = /^AgentCrew-Publication: submission-pr-([1-9]\d*)-([a-f0-9]{40})-([a-f0-9]{40})-part-[1-9]\d*$/.exec(trailers[0]);
  assert.ok(match && match[1] === String(number));
  const [, , head, merge] = match;
  read(['merge-base', '--is-ancestor', merge, sha]);
  const [base, submitted, extra] = read(['show', '-s', '--format=%P', merge]).split(' ');
  assert.ok(submitted === head && !extra);
  const submission = headSubmission(read(['show', '-s', '--format=%B', head]));
  const entries = mergeFiles(base, merge, read);
  const roots = inventoryRoots(entries.map(([path]) => path));
  return { number: Number(number), head, base, merge, submission, roots, files: entries.length, skills: roots.length };
}

export function partIdentity(approval, part) {
  assert.ok(partNumbers(approval).includes(part), 'Invalid part for the reviewed approval');
  const correlation = `submission-pr-${approval.number}-${approval.head}-${approval.merge}-part-${part}`;
  return { correlation, digest: createHash('sha256').update(correlation).digest('hex') };
}

export function reviewedPartition(approval, part, files, read = git) {
  partIdentity(approval, part);
  const parents = lines(read(['cat-file', '-p', approval.merge]).split('\n\n')[0]).filter(line => line.startsWith('parent '));
  assert.deepEqual(parents, [`parent ${approval.base}`, `parent ${approval.head}`]);
  let paths;
  if (approval.roots) {
    const entries = mergeFiles(approval.base, approval.merge, read);
    if (approval.blobs) assert.deepEqual(new Map(entries), approval.blobs, 'PR blobs differ from merge');
    paths = entries.map(([path]) => path);
    assert.deepEqual(inventoryRoots(paths), approval.roots);
    assert.equal(headSubmission(read(['show', '-s', '--format=%B', approval.head])), approval.submission);
  } else {
    const changes = lines(read(['diff', '--name-status', '--no-renames', approval.base, approval.merge]));
    paths = changes.map(change => {
      assert.ok(change.startsWith('A\t') && approval.path.test(change.slice(2)), 'Unexpected path in reviewed merge');
      return change.slice(2);
    });
  }
  assert.equal(paths.length, approval.files);
  if (files) assert.deepEqual([...files].sort(), [...paths].sort(), 'Complete PR inventory differs from its merge');
  const roots = paths.filter(path => path.endsWith('/skill-report.json')).map(path => path.slice(0, -18)).sort();
  assert.equal(new Set(roots).size, approval.skills);
  assert.ok(roots.every(root => paths.includes(`${root}/SKILL.md`)));
  const offset = (Number(part) - 1) * partLimit;
  const selected = roots.slice(offset, offset + partLimit);
  return { roots, selected, prior: roots.slice(0, offset), paths: paths.filter(path => selected.some(root => path.startsWith(root + '/'))) };
}

function trees(ref, paths, read) {
  return new Map(lines(read(['ls-tree', ref, '--', ...paths])).map(line => {
    const match = /^040000 tree ([a-f0-9]{40})\t(.+)$/.exec(line);
    assert.ok(match, `Not a directory in ${ref}`);
    return [match[2], match[1]];
  }));
}

export function verifyPartTrees(approval, plan, current, read = git) {
  const approved = trees(approval.merge, plan.roots, read);
  const submitted = trees(approval.head, plan.roots, read);
  assert.equal(approved.size, approval.skills);
  assert.deepEqual(approved, submitted, 'Submitted and merged trees differ');
  assert.equal(trees(approval.base, plan.roots, read).size, 0, 'Pending roots already present at base');
  const actual = trees(current, plan.roots.flatMap(root => [root, published(root)]), read);
  const originalTargets = (approval.roots || approval.updates) ? trees(approval.base, plan.roots.map(published), read) : new Map();
  if (!approval.roots) assert.equal(originalTargets.size, approval.updates ? approval.skills : 0, 'Incomplete original update targets');
  const expected = new Map(originalTargets);
  for (const [root, tree] of approved) expected.set(plan.prior.includes(root) ? published(root) : root, tree);
  assert.deepEqual(actual, expected, 'Reviewed pending or published tree drift');
}

export function verifyPartPush(approval, part, before, sha, read = git) {
  assert.match(before, /^[a-f0-9]{40}$/); assert.match(sha, /^[a-f0-9]{40}$/);
  assert.equal(read(['show', '-s', '--format=%P', sha]), before, 'Expected a single publication commit');
  const plan = reviewedPartition(approval, part, null, read);
  verifyPartTrees(approval, plan, before, read);
  if (approval.roots) {
    // Both complete tree snapshots are checked. Only paths inside the exact
    // selected moves may differ, even for a mixture of updates and new Skills.
    const changed = read(['diff', '--no-renames', '--name-only', '-z', before, sha]).split('\0');
    assert.equal(changed.pop(), '');
    const allowed = plan.selected.flatMap(root => [root, published(root)]);
    assert.ok(changed.every(path => allowed.some(root => path.startsWith(root + '/'))), 'Extra publication changes');
    for (const root of plan.selected) {
      assert.ok(changed.some(path => path.startsWith(published(root) + '/')), 'Missing target mutation');
    }
  } else {
    const changes = lines(read(['diff', '--name-status', '--no-renames', before, sha])).sort();
    const expected = plan.paths.map(path => `D\t${path}`);
    if (approval.updates) {
      // Both entire destination trees are pinned by verifyPartTrees. Derive all
      // file mutations (including deletions) from the approved old/new Git trees.
      for (const root of plan.selected) {
        const target = published(root);
        const delta = lines(read(['diff', '--name-status', '--no-renames', `${approval.base}:${target}`, `${approval.merge}:${root}`]));
        for (const change of delta) {
          const [status, name] = change.split('\t');
          assert.match(status, /^[AMD]$/);
          expected.push(`${status}\t${target}/${name}`);
        }
      }
    } else {
      expected.push(...plan.paths.map(path => `A\t${published(path)}`));
    }
    assert.deepEqual(changes, expected.sort(), 'Unexpected change in publication push');
  }
  verifyPartTrees(approval, { ...plan, prior: [...plan.prior, ...plan.selected] }, sha, read);
  const trailers = lines(read(['show', '-s', '--format=%B', sha])).filter(line => line.startsWith('AgentCrew-Publication:'));
  assert.deepEqual(trailers, [`AgentCrew-Publication: ${partIdentity(approval, part).correlation}`]);
  return plan;
}

// Keep the digest prefix and status suffix stable. A v1 tag points at
// the merge; v2 names that merge but points at the trusted main checkout.
// Historical anchors must not be compared with today's moving main.
export function reservationRef(digest, merge, anchor, attempt) {
  return `refs/tags/agentcrew-dispatch-outbox/publication/${digest}/v2/${merge}/${anchor}/${attempt}`;
}

export function readReservation(ref, digest, merge) {
  const prefix = `refs/tags/agentcrew-dispatch-outbox/publication/${digest}/`;
  const attempt = ref.ref.split('/').at(-1);
  const target = ref.object?.sha;
  assert.ok(/^\d{13}-[1-9]\d*$/.test(attempt) && ref.object?.type === 'commit'
    && /^[a-f0-9]{40}$/.test(target), 'Invalid publication outbox');
  if (ref.ref === prefix + attempt && target === merge) return { attempt };
  assert.equal(ref.ref, reservationRef(digest, merge, target, attempt), 'Invalid publication outbox binding');
  return { attempt, anchor: target };
}

export function completedPartReceipt(approval, part, refs, statuses, api) {
  const { digest } = partIdentity(approval, part);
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
  assert.equal(refs.length, 1, 'Missing exact part outbox');
  const claim = readReservation(refs[0], digest, approval.merge);
  assert.ok(claim.attempt === suffix && (!claim.anchor || claim.anchor === owner.head_sha), 'Missing exact part outbox');
  const match = /^Published part commit ([a-f0-9]{40})$/.exec(attempt.description); assert.ok(match, 'Missing published commit receipt');
  const sha = match[1];
  const inventory = api(`actions/workflows/sync-to-supabase.yml/runs?branch=main&event=push&head_sha=${sha}&per_page=2`);
  assert.equal(inventory.total_count, 1); assert.equal(inventory.workflow_runs.length, 1);
  const sync = inventory.workflow_runs[0];
  assert.ok(sync.head_sha === sha && sync.path === '.github/workflows/sync-to-supabase.yml' && sync.event === 'push'
    && sync.head_repository?.full_name === repository && sync.head_branch === 'main' && sync.status === 'completed' && sync.conclusion === 'success', 'Incomplete exact push sync');
  return { sha, sync, owner: receipt.target_url };
}

export function verifyCompletedPart(approval, part, statuses, api, readArtifact, read = git) {
  const refs = api(`git/matching-refs/tags/agentcrew-dispatch-outbox/publication/${partIdentity(approval, part).digest}/`);
  const { sha, sync, owner } = completedPartReceipt(approval, part, refs, statuses, api);
  read(['merge-base', '--is-ancestor', sha, 'HEAD']);
  const plan = verifyPartPush(approval, part, read(['rev-parse', `${sha}^`]), sha, read);
  assert.deepEqual(readArtifact(sync.id).sort(), plan.selected.map(slug).sort(), 'Synced Skills differ from the approved part');
  console.log(JSON.stringify({ confirmedPart: part, count: plan.selected.length, publication: owner, sync: sync.html_url, sha }));
}

export function partCallback(approval, part, synced, read = git) {
  const plan = reviewedPartition(approval, part, null, read);
  assert.deepEqual([...synced].sort(), plan.selected.map(slug).sort(), 'Provider part inventory mismatch');
  return part === partNumbers(approval).at(-1) ? [{ submission_id: approval.submission, skill_slugs: plan.roots.map(slug).sort() }] : [];
}

export async function verifyProviderPart(approval, part, sha, readProvider, checkProjection, read = git) {
  const plan = reviewedPartition(approval, part, null, read);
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
  const commitSha = process.env.SYNC_COMMIT_SHA || process.env.GITHUB_SHA;
  const approval = pushApproval(process.env.REVIEWED_PR, commitSha);
  assert.ok(approval, 'Unknown reviewed PR');
  const part = process.env.REVIEWED_PART;
  const action = process.argv[2];
  if (action === 'verify-targets') {
    assert.deepEqual(process.env.CHANGED.trim().split(/\s+/).sort(), reviewedPartition(approval, part).selected.map(root => root.slice(8)).sort(), 'Unexpected provider write set');
  } else if (action === 'callbacks') {
    const payload = partCallback(approval, part, lines(readFileSync('synced-slugs.txt', 'utf8').trim()));
    writeFileSync('published-submissions.json', JSON.stringify(payload));
    appendFileSync(process.env.GITHUB_OUTPUT, `count=${payload.length}\n`);
  } else if (action === 'read-provider') {
    const { providerRead, verifyProviderProjection } = await import('./reconcile-submission-sync.mjs');
    if (part === partNumbers(approval).at(-1)) for (const prior of partNumbers(approval).slice(0, -1)) {
      const commits = lines(git(['log', '--first-parent', '--format=%H', '-2', `--grep=^AgentCrew-Publication: ${partIdentity(approval, prior).correlation}$`, `${approval.merge}..${commitSha}`]));
      assert.equal(commits.length, 1, 'Missing or ambiguous prior publication');
      verifyPartPush(approval, prior, git(['rev-parse', `${commits[0]}^`]), commits[0]);
      await verifyProviderPart(approval, prior, commits[0], providerRead, verifyProviderProjection);
    }
    await verifyProviderPart(approval, part, commitSha, providerRead, verifyProviderProjection);
  } else if (action === 'read-submission') {
    const { providerRead, verifyPublishedSubmission } = await import('./reconcile-submission-sync.mjs');
    verifyPublishedSubmission(reviewedPartition(approval, partNumbers(approval).at(-1)).roots.map(slug), await providerRead('submissions', ['id', approval.submission], 'status,published_at,published_skill_slugs'));
  } else {
    verifyPartPush(approval, action, process.env.PUSH_BEFORE, process.env.PUSH_SHA);
    appendFileSync(process.env.GITHUB_OUTPUT, `reviewed_final=${action === partNumbers(approval).at(-1)}\n`);
  }
}
