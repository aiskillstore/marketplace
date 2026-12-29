import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import test from 'node:test';

const source = readFileSync('.github/workflows/on-pr-merge.yml', 'utf8');
const workflow = parse(source);

test('post-merge publication accepts the exact bot merger and binds dispatch correlation', () => {
  assert.match(source, /github-actions\\\[bot\\\]/);
  assert.match(source, /^run-name:.*Publication.*inputs\.correlation_id/m);
  assert.match(workflow['run-name'], /Publish merged PR #\{0\}.*\}\}$/);
  assert.match(source, /correlation_id:/);
  assert.match(source, /required: true/);
  assert.match(source, /EXPECTED_CORRELATION_ID="submission-pr-\$\{PR_NUMBER\}-\$\{HEAD_SHA\}-\$\{MERGE_COMMIT_SHA\}"/);
  assert.match(source, /\[ "\$CORRELATION_ID" = "\$EXPECTED_CORRELATION_ID" \]/);
});

test('publication receiver serializes one correlation and verifies the exact durable outbox attempt before writes', () => {
  assert.equal(workflow.concurrency.group, 'marketplace-publication-writer');
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  assert.equal(workflow.on.workflow_dispatch.inputs.outbox_attempt.required, true);
  const outboxGuard = source.indexOf('Verify durable publication dispatch outbox');
  const appToken = source.indexOf('Generate GitHub App Token');
  assert.ok(outboxGuard > 0 && outboxGuard < appToken);
  assert.match(source, /agentcrew-dispatch-outbox\/publication/);
  assert.match(source, /length > 0 and length <= 8/);
  assert.match(source, /object\.sha == \$merge_sha/);
  assert.match(source, /EXACT_OUTBOX_REF=.*OUTBOX_ATTEMPT/);
  assert.match(source, /ATTEMPT_CONTEXT="agentcrew\/publication-attempt\/\$DIGEST\/\$OUTBOX_ATTEMPT"/);
  assert.match(source, /Existing durable publication attempt status refuses duplicate execution/);
  assert.match(source, /case "\$CORRELATION_STATE" in/);
  assert.match(source, /Authoritative publication success refuses retry/);
  assert.match(source, /Existing in-flight publication refuses unknown-effect replay/);
  assert.match(source, /failure\|error\)/);
  assert.match(source, /10#\$OUTBOX_ATTEMPT_MS <= FAILURE_AT_MS/);
  assert.match(source, /Recovery outbox attempt must be created after the latest terminal failure/);
  assert.match(source, /Unknown durable publication state refuses recovery/);
  assert.match(source, /-f state=failure -f context="\$ATTEMPT_CONTEXT"/);
  assert.match(source, /-f state=success -f context="\$ATTEMPT_CONTEXT"/);
  assert.match(source, /steps\.publication_claim\.outputs\.owns_reservation == 'true'/);
  assert.match(source, /Idempotency-Key: publication-resolved-/);
});

test('publication receiver materializes report-only roots only after exact prior-content and provenance verification', () => {
  assert.match(source, /BASE_COMMIT_SHA=\$\(jq -er '\.base\.sha'/);
  const fetchCommits = source.indexOf('git fetch --no-tags --depth=1 origin "$BASE_COMMIT_SHA" "$MERGE_COMMIT_SHA"');
  const resolvePlan = source.indexOf('node scripts/resolve-approved-submission.mjs');
  assert.ok(fetchCommits > 0 && fetchCommits < resolvePlan);
  assert.match(source, /--report-only-base-commit "\$BASE_COMMIT_SHA"/);
  assert.match(source, /--report-only-merge-commit "\$MERGE_COMMIT_SHA"/);
  assert.match(source, /\$NF == "SKILL\.md" \|\| \$NF == "skill-report\.json"/);
  assert.match(source, /Merged PR contains no canonical pending publication identity file/);
  assert.match(source, /git diff --quiet "\$MERGE_COMMIT_SHA" HEAD -- "\$PENDING_DIR"/);
  assert.doesNotMatch(source, /find pending/);
});

test('dispatch outbox filter binds legacy and v2 attempts without confusing their targets', async () => {
  const { spawnSync } = await import('node:child_process');
  const filter = source.split('EXACT_TARGET=$(jq -er')[1].split("'")[1];
  const merge = 'a'.repeat(40), head = 'b'.repeat(40);
  const prefix = 'refs/tags/agentcrew-dispatch-outbox/publication/' + 'e'.repeat(64) + '/';
  const first = '1796530000000-1', second = '1796530000100-2';
  const old = { ref:prefix + first, object:{type:'commit',sha:merge} };
  const current = { ref:prefix + 'v2/' + merge + '/' + head + '/' + second, object:{type:'commit',sha:head} };
  const run = (refs, attempt) => spawnSync('jq', ['-er','--arg','prefix',prefix,'--arg','merge_sha',merge,
    '--arg','exact_ref',prefix + attempt,filter], { input:JSON.stringify(refs), encoding:'utf8' });
  for (const [attempt, expected] of [[first,merge],[second,head]]) {
    const result = run([old,current],attempt);
    assert.equal(result.status,0,result.stderr);
    assert.equal(result.stdout.trim(),expected);
  }
  for (const invalid of [
    { ...old, object:current.object }, { ...current, object:old.object },
    { ...current, ref:current.ref.replace(merge,head) }, { ...old, ref:prefix + second },
  ]) assert.notEqual(run([current,invalid],second).status,0);
  assert.notEqual(run([old],second).status,0);
});
