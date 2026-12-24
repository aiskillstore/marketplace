// scripts/tests/recalculate-scores.test.mjs
//
// Node test runner coverage for scripts/recalculate-scores.sh.
//
// We exercise the wrapper with a fake `skillstore-cli` (scripts/tests/fake-cli.sh)
// to prove three acceptance criteria from the source-of-truth requirement:
//
//   AC1: a single slug failure (simulated TimeoutError) does not abort
//        the whole run; other slugs still get processed.
//   AC2: the run exits 0 when at least one slug succeeds, and exits 1
//        only if all slugs failed after retries.
//   AC3: per-slug retries happen with backoff; after the retry budget
//        is exhausted, the slug is counted in Errors.
//
// Run with: `node --test scripts/tests/recalculate-scores.test.mjs`
// (No external dependencies; uses node:test + node:child_process.)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..', '..');
const WRAPPER = join(REPO_ROOT, 'scripts', 'recalculate-scores.sh');
const FAKE_CLI = join(REPO_ROOT, 'scripts', 'tests', 'fake-cli.sh');
const RECALCULATE_WORKFLOW = join(REPO_ROOT, '.github', 'workflows', 'recalculate-scores.yml');
const SYNC_WORKFLOW = join(REPO_ROOT, '.github', 'workflows', 'sync-to-supabase.yml');
const SCRAPE_WORKFLOW = join(REPO_ROOT, '.github', 'workflows', 'scrape-skills-sh.yml');
const TEST_WORKFLOW = join(REPO_ROOT, '.github', 'workflows', 'test-recalculate-scores.yml');
const MONITOR_WORKFLOW = join(REPO_ROOT, '.github', 'workflows', 'monitor-skill-sources.yml');
const DOWNLOAD_CLI_ACTION = join(REPO_ROOT, '.github', 'actions', 'download-skillstore-cli', 'action.yml');
const WORKFLOWS_DIR = join(REPO_ROOT, '.github', 'workflows');

function runWrapper({
	mode,
	failSlug,
	timeoutSlug,
	recalcFail = false,
	slugs,
	slugsFile,
	maxAttempts = 3,
	retryBase = 0,
	concurrency = 5,
	dryRun = false,
	sleepSeconds,
	slowSlug,
	slowSeconds,
	timeoutSeconds = 0,
	resultFiles = false,
}) {
	const tmp = mkdtempSync(join(tmpdir(), 'recalc-test-'));
	const fakeCli = join(tmp, 'skillstore-cli');
	const log = join(tmp, 'fake-cli.log');
	const successSlugs = join(tmp, 'successful-slugs.txt');
	const failedSlugs = join(tmp, 'failed-slugs.txt');
	// Copy fake CLI to a stable path with the +x bit set.
	writeFileSync(fakeCli, readFileSync(FAKE_CLI), { mode: 0o755 });

	const env = {
		...process.env,
		FAKE_CLI_MODE: mode,
		FAKE_CLI_LOG: log,
	};
	if (failSlug) env.FAKE_CLI_FAIL_SLUG = failSlug;
	if (timeoutSlug) env.FAKE_CLI_TIMEOUT_SLUG = timeoutSlug;
	if (sleepSeconds) env.FAKE_CLI_SLEEP_SECONDS = String(sleepSeconds);
	if (slowSlug) env.FAKE_CLI_SLOW_SLUG = slowSlug;
	if (slowSeconds) env.FAKE_CLI_SLOW_SECONDS = String(slowSeconds);
	if (recalcFail) env.FAKE_CLI_MODE = 'recalc-fail';

	const args = [
		WRAPPER,
		'--cli', fakeCli,
		'--max-attempts', String(maxAttempts),
		'--retry-base-seconds', String(retryBase),
		'--concurrency', String(concurrency),
		'--timeout-seconds', String(timeoutSeconds),
	];
	if (slugsFile) {
		args.push('--slugs-file', slugsFile);
	} else if (slugs) {
		args.push('--slugs', slugs);
	} else if (recalcFail || mode === 'success') {
		args.push('--recalculate');
	} else {
		// default to a few slugs if nothing else specified
		args.push('--slugs', 'a,b,c,d,e');
	}
	if (dryRun) args.push('--dry-run');
	if (resultFiles) {
		args.push('--success-slugs-file', successSlugs, '--failed-slugs-file', failedSlugs);
	}

	const result = spawnSync('/bin/bash', args, {
		env,
		encoding: 'utf8',
		timeout: 30_000,
	});

	return { result, tmp, fakeCli, log, successSlugs, failedSlugs };
}

function lastSummary(stdout) {
	// The wrapper emits a final `=== summary ===` block with the
	// aggregate `Processed/Updated/Errors/Duration` lines. We pick
	// the LAST occurrence of each label so we don't get fooled by
	// the per-slug `Processed: 1` lines the fake CLI echoes.
	const lines = stdout.split('\n');
	const get = (label) => {
		const matches = lines.filter((l) => l.startsWith(label));
		if (matches.length === 0) return null;
		return matches[matches.length - 1].replace(label, '').trim();
	};
	return {
		processed: get('Processed:'),
		updated: get('Updated:'),
		errors: get('Errors:'),
		duration: get('Duration:'),
	};
}

// -------- AC1+AC2+AC3: single slug fails with simulated TimeoutError --------

test('single slug timeout does not abort the whole run; others succeed', () => {
	const { result, log } = runWrapper({
		mode: 'timeout',
		timeoutSlug: 'bad-slug',
		slugs: 'alpha,beta,bad-slug,gamma,delta',
		retryBase: 0, // no sleeping in tests
	});

	assert.equal(result.status, 0, `wrapper should exit 0 when not all slugs fail\nSTDOUT:\n${result.stdout}\nSTDERR:\n${result.stderr}`);
	const s = lastSummary(result.stdout);
	assert.ok(s, 'summary block must be present');
	assert.equal(s.processed, '5', 'all 5 slugs should be processed');
	// bad-slug ultimately succeeds after retry, so the final aggregate
	// should count it as a success, not a terminal error.
	assert.equal(s.updated, '5', 'all 5 slugs updated after transient timeout retry');
	assert.equal(s.errors, '0', 'transient timeout should not be counted as a terminal error');

	// Verify retry happened: bad-slug should be called multiple times
	// (1 fail + 1 success) per the fake CLI's mode=timeout contract.
	const logText = readFileSync(log, 'utf8');
	const badCalls = logText.split('\n').filter((l) => l.includes('slugs=bad-slug')).length;
	assert.ok(badCalls >= 2 && badCalls <= 4, `bad-slug should be retried (calls: ${badCalls})`);

	// The other slugs should each be called exactly once.
	for (const s of ['alpha', 'beta', 'gamma', 'delta']) {
		const n = logText.split('\n').filter((l) => l.includes(`slugs=${s}`)).length;
		assert.equal(n, 1, `${s} should be called exactly once`);
	}
});

test('a slug that fails repeatedly lets the run finish; partial success -> exit 0', () => {
	const { result } = runWrapper({
		mode: 'fail-slug-always',
		failSlug: 'doomed',
		slugs: 'a,doomed,b',
		maxAttempts: 3,
		retryBase: 0,
	});

	// Per the AC: a single failure must NOT take down the whole
	// workflow. Exit 0 when at least one slug succeeded.
	assert.equal(result.status, 0, 'wrapper should exit 0 when at least one slug succeeded');
	const sum = lastSummary(result.stdout);
	assert.equal(sum.processed, '3');
	assert.equal(sum.errors, '1');
	assert.match(result.stdout, /doomed/, 'failed slug name should be surfaced in summary');
	assert.match(result.stdout, /simulated persistent root cause/,
		'actionable CLI root errors must survive into recovery evidence');
});

test('writes exact disjoint success and terminal-failure slug artifacts', () => {
	const { result, successSlugs, failedSlugs } = runWrapper({
		mode: 'fail-slug-always',
		failSlug: 'doomed',
		slugs: 'beta,doomed,alpha',
		maxAttempts: 1,
		resultFiles: true,
	});
	assert.equal(result.status, 0);
	assert.equal(readFileSync(successSlugs, 'utf8'), 'alpha\nbeta\n');
	assert.equal(readFileSync(failedSlugs, 'utf8'), 'doomed\n');
});

test('all slugs fail -> exit 1 (no partial success)', () => {
	// Use a different env that fails every slug. Easiest: re-run the
	// fail-slug-always mode but with a slug set where the FAIL_SLUG
	// matches the first AND the second slug cannot succeed because
	// the fake CLI's case statement only matches one. We achieve
	// "every slug fails" by routing through a slug that always fails
	// and another that also always fails -- the test mode here is
	// 'fail-slug-always' and we set FAIL_SLUG to a regex that matches
	// any slug by using "*" (a literal "*" - our fake CLI checks for
	// exact equality, so we use the simpler approach: set FAIL_SLUG=a
	// but only pass slug "a").
	const { result } = runWrapper({
		mode: 'fail-slug-always',
		failSlug: 'onlyone',
		slugs: 'onlyone',
		maxAttempts: 2,
		retryBase: 0,
	});
	assert.equal(result.status, 1, 'exit 1 when every slug failed');
	const sum = lastSummary(result.stdout);
	assert.equal(sum.processed, '1');
	assert.equal(sum.errors, '1');
});

test('all slugs succeed -> exit 0, errors=0', () => {
	const { result } = runWrapper({
		mode: 'success',
		slugs: 'one,two,three',
		retryBase: 0,
	});

	assert.equal(result.status, 0);
	const sum = lastSummary(result.stdout);
	assert.equal(sum.processed, '3');
	assert.equal(sum.errors, '0');
	assert.equal(sum.updated, '3');
	assert.match(result.stdout, /Final errors:\s*0/, 'fixture must model the fixed CLI 2.8.x score summary contract');
});

test('CLI exit 0 without processing the target is a terminal failure', () => {
	const { result } = runWrapper({
		mode: 'no-skills',
		slugs: 'missing-slug',
		maxAttempts: 1,
	});
	assert.equal(result.status, 1);
	assert.match(result.stdout, /score ultimately failed for slug=missing-slug/);
	const summary = lastSummary(result.stdout);
	assert.equal(summary.processed, '1');
	assert.equal(summary.updated, '0');
	assert.equal(summary.errors, '1');
});

test('per-slug mode honors wrapper-level concurrency', () => {
	const started = Date.now();
	const { result } = runWrapper({
		mode: 'success',
		slugs: 'one,two,three,four,five,six',
		concurrency: 3,
		sleepSeconds: 1,
		retryBase: 0,
	});
	const elapsedMs = Date.now() - started;

	assert.equal(result.status, 0, `wrapper should succeed\nSTDOUT:\n${result.stdout}\nSTDERR:\n${result.stderr}`);
	const sum = lastSummary(result.stdout);
	assert.equal(sum.processed, '6');
	assert.equal(sum.updated, '6');
	assert.equal(sum.errors, '0');
	assert.ok(elapsedMs < 4500, `expected bounded parallelism to finish well below sequential runtime; elapsed=${elapsedMs}ms`);
});

test('per-slug mode does not let a slow oldest child block ready work', () => {
	const { result, log } = runWrapper({
		mode: 'success',
		slugs: 'slow,fast-a,fast-b,fast-c',
		concurrency: 2,
		slowSlug: 'slow',
		slowSeconds: 3,
		retryBase: 0,
	});

	assert.equal(result.status, 0, `wrapper should succeed\nSTDOUT:\n${result.stdout}\nSTDERR:\n${result.stderr}`);
	const logLines = readFileSync(log, 'utf8').trim().split('\n');
	const startedAt = (slug) => {
		const line = logLines.find((l) => l.includes(`slugs=${slug}`));
		assert.ok(line, `expected ${slug} to be launched`);
		return BigInt(line.split('|')[0]);
	};

	const slowStart = startedAt('slow');
	const fastCStart = startedAt('fast-c');
	const elapsedSeconds = Number(fastCStart - slowStart) / 1_000_000_000;
	assert.ok(
		elapsedSeconds < 2,
		`fast-c should launch before the slow first child finishes; elapsed=${elapsedSeconds}s`
	);
});

test('large no-limit all-skills run reads slugs from file instead of one oversized argv', () => {
	const tmp = mkdtempSync(join(tmpdir(), 'recalc-large-file-test-'));
	const slugCount = 300;
	const pad = 'x'.repeat(900);
	const slugs = Array.from({ length: slugCount }, (_, i) => `skill-${String(i).padStart(4, '0')}-${pad}`);
	const slugsFile = join(tmp, 'slugs.txt');
	writeFileSync(slugsFile, `${slugs.join('\n')}\n`);

	const { result, log } = runWrapper({
		mode: 'success',
		slugsFile,
		dryRun: true,
		retryBase: 0,
	});

	assert.equal(result.status, 0, `wrapper should process a no-limit slug file\nSTDOUT:\n${result.stdout}\nSTDERR:\n${result.stderr}`);
	const sum = lastSummary(result.stdout);
	assert.equal(sum.processed, String(slugCount));
	assert.equal(sum.errors, '0');

	const logLines = readFileSync(log, 'utf8').trim().split('\n');
	assert.equal(logLines.length, slugCount, 'wrapper should still process every slug without a limit');
	for (const line of logLines) {
		const match = /slugs=([^ ]+)/.exec(line);
		assert.ok(match, `fake CLI log line should include one slug: ${line}`);
		assert.doesNotMatch(match[1], /,/, 'each CLI invocation should receive one slug, never the whole CSV');
		assert.ok(match[1].length < 1024, 'single-slug argv stays far below ARG_MAX with margin');
	}
});

test('legacy --recalculate mode retries the whole CLI call on failure', () => {
	// In recalc-fail mode the fake CLI always returns non-zero.
	const { result } = runWrapper({
		mode: 'recalc-fail',
		recalcFail: true,
		maxAttempts: 2,
		retryBase: 0,
	});

	// Top-level retry: after MAX_ATTEMPTS, the wrapper still emits
	// a summary and exits 1 (no successes at all).
	assert.equal(result.status, 1, 'recalc-fail should ultimately exit 1');
	assert.match(result.stdout, /Errors:\s*1/, 'errors should be 1 after retries exhausted');
});

test('--recalculate success mode prints CLI summary directly and exits 0', () => {
	const { result } = runWrapper({
		mode: 'success',
		recalcFail: false, // not used in this branch; legacy mode
		slugs: undefined, // triggers --recalculate branch
		maxAttempts: 2,
		retryBase: 0,
	});

	assert.equal(result.status, 0);
	// The fake CLI prints its own summary lines in recalculate mode.
	assert.match(result.stdout, /Processed:\s*5/);
});

// -------- configuration error paths --------

test('wrapper rejects missing --cli with exit 2', () => {
	const result = spawnSync('/bin/bash', [WRAPPER, '--slugs', 'a'], { encoding: 'utf8' });
	assert.equal(result.status, 2);
	assert.match(result.stderr, /--cli is required/);
});

test('wrapper rejects nonexistent --cli with exit 2', () => {
	const result = spawnSync('/bin/bash', [WRAPPER, '--cli', '/no/such/path', '--slugs', 'a'], {
		encoding: 'utf8',
	});
	assert.equal(result.status, 2);
	assert.match(result.stderr, /CLI not found or not executable/);
});

test('wrapper rejects --recalculate + --slugs combination', () => {
	const tmp = mkdtempSync(join(tmpdir(), 'recalc-test-'));
	const fakeCli = join(tmp, 'skillstore-cli');
	writeFileSync(fakeCli, readFileSync(FAKE_CLI), { mode: 0o755 });
	const result = spawnSync('/bin/bash', [WRAPPER, '--cli', fakeCli, '--recalculate', '--slugs', 'a'], {
		encoding: 'utf8',
	});
	assert.equal(result.status, 2);
	assert.match(result.stderr, /mutually exclusive/);
});


// -------- workflow integration guards for Trent review blockers --------

test('recalculate-scores workflow checks out wrapper and skill paths', () => {
	const workflow = readFileSync(RECALCULATE_WORKFLOW, 'utf8');
	assert.match(workflow, /sparse-checkout:\s*\|[\s\S]*\.github\/actions/, 'download action path must be checked out');
	assert.match(workflow, /sparse-checkout:\s*\|[\s\S]*\n\s*scripts\n/, 'scripts directory containing the wrapper must be checked out');
	assert.match(workflow, /sparse-checkout:\s*\|[\s\S]*\n\s*skills\n/, 'skills tree must be checked out for all-skills enumeration');
});

test('recalculate-scores workflow is manual-only, bounded, and fails closed', () => {
	const workflow = readFileSync(RECALCULATE_WORKFLOW, 'utf8');
	assert.match(workflow, /^on:\n\s+workflow_dispatch:/m, 'manual dispatch must be the only trigger');
	assert.doesNotMatch(workflow, /^\s+schedule:/m, 'unattended score recalculation must be disabled');
	assert.match(workflow, /report\?\.meta\?\.slug/, 'workflow must enumerate canonical DB slugs from skill-report meta.slug');
	assert.doesNotMatch(workflow, /sed 's\|\^skills\/\|\|; s\|\/skill-report\.json\$\|\|'/, 'workflow must not derive DB slugs from owner-qualified paths');
	assert.match(workflow, /NODE_EXTRA_CA_CERTS=\/etc\/ssl\/certs\/ca-certificates\.crt/, 'workflow must configure the Node CA bundle before Supabase calls');
	assert.match(workflow, /--use-openssl-ca/, 'workflow must force Node to use the system OpenSSL CA store');
	assert.match(workflow, /Specify a canonical slug or a bounded limit \(1-25\)/, 'unbounded requests must be rejected before work starts');
	assert.match(workflow, /Specify exactly one of slug or limit, not both/, 'manual scope must be unambiguous');
	assert.match(workflow, /limit must be a positive integer no greater than 25/, 'limit must be capped at 25');
	assert.match(workflow, /timeout_seconds must be an integer between 30 and 300/, 'per-skill timeout must reject disabled and excessive values');
	assert.match(workflow, /SLUGS_FILE=/, 'bounded limit mode must materialize selected slugs into a file');
	assert.match(workflow, /WRAPPER_ARGS\+=\( --slugs-file "\$SLUGS_FILE" \)/, 'bounded limit mode must avoid a giant CSV argv');
	assert.match(workflow, /--timeout-seconds "\$INPUT_TIMEOUT_SECONDS"/, 'default full run must bound each per-skill CLI child');
	assert.match(workflow, /CACHE_INVALIDATE_SECRET= bash scripts\/recalculate-scores\.sh/, 'per-slug CLI children must not invalidate cache one-by-one');
	assert.match(workflow, /--success-slugs-file "\$SUCCESS_SLUGS_FILE"/, 'workflow must materialize exact successes');
	assert.match(workflow, /--failed-slugs-file "\$FAILED_SLUGS_FILE"/, 'workflow must materialize exact terminal failures');
	assert.match(workflow, /name: score-closure-\$\{\{ github\.run_id \}\}/, 'score closure must cross jobs as an artifact');
	assert.match(workflow, /cache-closure:[\s\S]*runs-on:\n      group: ci-marketplace-main$/m, 'cache closure must leave the scoring runner for the restricted main group');
	assert.match(workflow, /uses: \.\/\.github\/actions\/invalidate-cache/, 'isolated closure must reuse the bounded invalidation action');
	assert.match(workflow, /invalidate-artifacts: 'false'/, 'score recalculation must not invalidate unchanged skill artifacts');
	assert.match(workflow, /invalidate-dependent-packs: 'false'/, 'score-only closure must not traverse unchanged Pack artifacts');
	assert.doesNotMatch(workflow, /Batch cache invalidation failed; scores were already written/, 'cache failure must not be downgraded to a warning');
	assert.doesNotMatch(workflow, /WRAPPER_ARGS\+=\( --slugs "\$SLUGS_CSV" \)/, 'default full run must not put all slugs in one argv');
	assert.doesNotMatch(workflow, /SLUGS_CSV=/, 'workflow must not build an all-skills CSV that can exceed ARG_MAX');
	assert.match(workflow, /Downloaded CLI does not advertise --slugs support; refusing bounded production scoring/, 'unsupported CLI must fail closed');
	assert.doesNotMatch(workflow, /WRAPPER_ARGS\+=\( --recalculate \)/, 'workflow must not retain an unbounded legacy fallback');
	assert.match(workflow, /processed <= 25/, 'closure metadata must cap processed items');
	assert.match(workflow, /successfulCount <= 25/, 'closure metadata must cap successful items');
	assert.match(workflow, /batch-size: '1'/, 'score cache invalidation must run one item at a time');
	assert.match(workflow, /--concurrency 2/, 'score cache readback must use low concurrency');
});

test('production score writers serialize and avoid multiplicative retries', () => {
	const recalc = readFileSync(RECALCULATE_WORKFLOW, 'utf8');
	const sync = readFileSync(SYNC_WORKFLOW, 'utf8');
	for (const workflow of [recalc, sync]) {
		assert.match(workflow, /group:\s*production-skill-score-writes/,
			'production score jobs must share one cross-workflow concurrency group');
		assert.match(workflow, /--max-attempts 1/,
			'the workflow wrapper must not multiply the CLI request retry layer');
	}
	assert.match(recalc, /INPUT_CONCURRENCY:\s*'1'/, 'manual score concurrency must be hard-coded to one');
	assert.doesNotMatch(recalc, /inputs\.concurrency/, 'manual callers must not be able to raise production score concurrency');
	assert.match(sync, /--concurrency 1/, 'incremental sync scoring must remain single-writer');
	assert.match(sync, /Synced score plan exceeds the 64-Skill production limit/,
		'incremental sync scoring must independently reject an oversized artifact');
	assert.match(sync, /--slugs-file "\$SCORE_SLUGS_FILE"/,
		'incremental sync scoring must consume its bounded file without a large CSV argv');
});

test('every workflow that invokes the score wrapper is enumerated and holds the production writer mutex', () => {
	const writerWorkflows = readdirSync(WORKFLOWS_DIR)
		.filter((name) => name.endsWith('.yml'))
		.filter((name) => readFileSync(join(WORKFLOWS_DIR, name), 'utf8').includes('bash scripts/recalculate-scores.sh'))
		.sort();
	assert.deepEqual(writerWorkflows, [
		'govern-fresh-canonical-audits.yml',
		'recalculate-scores.yml',
		'recover-score-cache-closure.yml',
		'sync-to-supabase.yml',
	]);
	for (const name of writerWorkflows) {
		const workflow = readFileSync(join(WORKFLOWS_DIR, name), 'utf8');
		assert.match(workflow, /group:\s*production-skill-score-writes/,
			`${name} must serialize its production score write`);
	}

	const scrape = readFileSync(SCRAPE_WORKFLOW, 'utf8');
	assert.doesNotMatch(scrape, /recalculate-scores\.sh|rescore-metrics:|rescore_metrics:/,
		'skills.sh discovery and metric ingestion must never perform score writes');
	const scrapeRun = scrape.slice(
		scrape.indexOf('      - name: Run scrape-skills-sh'),
		scrape.indexOf('      - name: Summary'),
	);
	assert.match(scrapeRun, /INPUT_METRIC_VIEWS:\s*\$\{\{ inputs\.metric_views/,
		'free-form metric views input must enter shell only through the environment');
	assert.doesNotMatch(scrapeRun.slice(scrapeRun.indexOf('run: |')), /\$\{\{\s*inputs\./,
		'skills.sh shell must not directly interpolate workflow inputs');
	assert.match(scrapeRun, /--output json --summary/,
		'skills.sh output must omit successful rows while retaining bounded failures');
	assert.match(scrapeRun, /jq -c '\.failures' "\$OUTPUT_FILE"/,
		'failed runs must print a bounded exact failure identity list');
	assert.match(scrape, /CLI_VERSION:\s*'2\.16\.3'/,
		'skills.sh production writes must use an audited CLI version');
	assert.match(scrape, /CLI_SHA256:\s*'77f9bb79304e7dfea6c792b6278b255840ab9b5d889ea621c89480275943794e'/,
		'skills.sh production writes must bind the audited CLI binary digest');
	assert.match(scrape, /minimum-version:\s*\$\{\{ env\.CLI_VERSION \}\}/);
	assert.match(scrape, /require-checksum:\s*'true'/);
	assert.match(scrape, /expected-sha256:\s*\$\{\{ env\.CLI_SHA256 \}\}/);
});

test('malicious cli_version input cannot become shell syntax or select an unpinned binary', () => {
	const workflow = readFileSync(RECALCULATE_WORKFLOW, 'utf8');
	const inputUsages = workflow.split('\n').filter((line) => line.includes('inputs.cli_version'));
	assert.equal(inputUsages.length, 2);
	for (const line of inputUsages) {
		assert.match(line, /^\s+INPUT_CLI_VERSION:\s*\$\{\{ inputs\.cli_version/,
			'operator input may enter the workflow only as an environment value');
	}
	assert.match(workflow, /\[\[ "\$INPUT_CLI_VERSION" =~ \^\(cli-v\)\?\[0-9\]\+\\\.\[0-9\]\+\\\.\[0-9\]\+\$ \]\]/);
	assert.match(workflow, /version:\s*\$\{\{ env\.SCORE_CLI_VERSION \}\}/,
		'the downloaded binary must come from the fixed workflow environment');
	assert.doesNotMatch(workflow, /version:\s*\$\{\{ inputs\.cli_version/);
	assert.equal(/^(cli-v)?[0-9]+\.[0-9]+\.[0-9]+$/.test('2.8.0; echo "$SUPABASE_SERVICE_ROLE_KEY"'), false);
});

test('score and cache tests run when the skills.sh or warm-cache workflow changes', () => {
	const workflow = readFileSync(TEST_WORKFLOW, 'utf8') +
		readFileSync(join(REPO_ROOT, '.github', 'workflows', 'test-recalculate-scores-main.yml'), 'utf8');
	assert.equal(
		[...workflow.matchAll(/"\.github\/workflows\/scrape-skills-sh\.yml"/g)].length,
		2,
		'pull_request and push path filters must both cover skills.sh workflow behavior',
	);
	assert.equal(
		[...workflow.matchAll(/"\.github\/workflows\/warm-cache\.yml"/g)].length,
		2,
		'pull_request and push path filters must both cover warm-cache safety behavior',
	);
});

test('workflows fail no-success/global scoring failures instead of masking them', () => {
	const recalc = readFileSync(RECALCULATE_WORKFLOW, 'utf8');
	const sync = readFileSync(SYNC_WORKFLOW, 'utf8');
	assert.match(recalc, /SUCCESSFUL=\$\(\( \$\{PROCESSED:-0\} - \$\{ERRORS:-0\} \)\)/);
	assert.match(recalc, /Recalculation failed: no skills were scored successfully/);
	assert.match(recalc, /Score recalculation has \$\{ERRORS:-0\} terminal failure\(s\); recovery is required/);
	assert.match(sync, /tee score-output\.log/);
	assert.match(sync, /Quality scoring failed: no synced skills were scored successfully/);
	assert.match(sync, /exit "\$EXIT_CODE"/);
});

test('download action invalidates stale local CLI cache entries', () => {
	const action = readFileSync(DOWNLOAD_CLI_ACTION, 'utf8');
	assert.match(action, /\[\[ "\$CLI_VERSION" == cli-v\* \]\]/, 'download action must accept already-tagged cli-v versions');
	assert.match(action, /RELEASE_TAG="\$CLI_VERSION"/, 'already-tagged cli-v input must not be prefixed again');
	assert.match(action, /RELEASE_TAG="cli-v\$CLI_VERSION"/, 'plain semantic versions must still be converted to release tags');
	assert.match(action, /CACHED_VERSION=/, 'local cache hit must inspect the cached binary version');
	assert.match(action, /EXPECTED_VERSION=\$\{RELEASE_TAG#cli-v\}/, 'expected version must come from the resolved release tag');
	assert.match(action, /rm -f "\$CACHE_FILE" "\$GITHUB_WORKSPACE\/skillstore-cli"/, 'stale local cache must be removed so the Download CLI step runs');
	assert.match(action, /cache-hit=false/, 'stale local cache must flip cache-hit back to false');
});

test('source monitor pins its audited CLI contract and falls back when checkout-cache support is unavailable', () => {
	const workflow = readFileSync(MONITOR_WORKFLOW, 'utf8');
	assert.match(workflow, /version: 2\.18\.6/, 'source monitor must download the audited CLI contract version');
	assert.doesNotMatch(workflow, /cli_version:/, 'source monitor must not expose a fixed CLI version input');
	assert.doesNotMatch(workflow, /inputs\.cli_version/, 'source monitor must not consume a fixed CLI version input');
	assert.match(workflow, /MONITOR_HELP=/, 'workflow must feature-probe monitor-upstream once before building the command');
	assert.match(workflow, /grep -q -- '--checkoutCacheDir' <<<"\$MONITOR_HELP"/, 'workflow must check for checkout cache support');
	assert.match(workflow, /Downloaded Skillstore CLI does not support --checkoutCacheDir; continuing without checkout cache/, 'missing checkout cache support must be visible in workflow logs');
	assert.match(workflow, /This only affects runtime and network usage/, 'fallback warning must explain the tradeoff');
	assert.doesNotMatch(workflow, /Latest Skillstore CLI does not support --checkoutCacheDir/, 'workflow must not hard-fail when the latest release lags checkout-cache support');
	assert.match(workflow, /"\$\{CMD\[@\]\}" 2>&1 \| tee/, 'monitor evidence must capture stderr progress and failures, not upload an empty stdout-only artifact');
});
