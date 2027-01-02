import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..', '..');
const AUDIT_WORKFLOW = join(REPO_ROOT, '.github', 'workflows', 'audit-skills.yml');

test('audit workflow requires the canonical-hash CLI release', () => {
	const workflow = readFileSync(AUDIT_WORKFLOW, 'utf8');

	assert.match(workflow, /cli_version:[\s\S]*default: '2\.18\.6'/);
	assert.match(workflow, /CLI_VERSION: \$\{\{ inputs\.cli_version \|\| '2\.18\.6' \}\}/);
	assert.match(workflow, /version: \$\{\{ inputs\.cli_version \|\| '2\.18\.6' \}\}/);
	assert.match(workflow, /minimum-version: '2\.18\.6'/);
});

test('audit workflow wires risk-level filtering from dispatch input to CLI shards', () => {
	const workflow = readFileSync(AUDIT_WORKFLOW, 'utf8');

	assert.match(workflow, /risk_level:\n\s+description: 'Only audit skills whose existing report risk level matches this comma-separated list'/);
	assert.match(workflow, /RISK_LEVEL: \$\{\{ inputs\.risk_level \}\}/);
	assert.match(workflow, /const filter = \(process\.env\.RISK_LEVEL \|\| ''\)/);
	assert.match(workflow, /const risk = report\?\.security_audit\?\.risk_level \|\| report\?\.skill\?\.risk_level/);
	assert.match(workflow, /RISK_LEVEL_FLAG="--risk-level \$\{\{ inputs\.risk_level \}\}"/);
	assert.match(workflow, /\$RISK_LEVEL_FLAG \\\n\s+--offset \$\{\{ matrix\.offset \}\}/);
	assert.match(workflow, /\| Risk Filter \| \\\`\$\{RISK_LEVEL:-all\}\\\` \|/);
});

test('audit workflow skips PR creation when no skills were successfully updated', () => {
	const workflow = readFileSync(AUDIT_WORKFLOW, 'utf8');

	assert.match(workflow, /if \[ "\$TOTAL_UPDATED" -eq 0 \]; then/);
	assert.match(workflow, /No successfully updated skills; skipping audit PR to avoid timestamp-only failed-analysis churn/);
	assert.match(workflow, /echo "has_changes=false" >> \$GITHUB_OUTPUT/);
});

test('audit workflow treats needs-review reports as successful writes', () => {
	const workflow = readFileSync(AUDIT_WORKFLOW, 'utf8');

	assert.match(workflow, /UPDATED=\$\(grep -Ec "✅ updated\|⚠️  needs-review" audit-output-\$\{\{ matrix\.shard \}\}\.log/);
	assert.match(workflow, /COUNT=\$\(grep -Ec "✅ updated\|⚠️  needs-review" "\$log"/);
});

const scoreVersion = '2.18.7';
const scoreSha256 = 'eb6dec600fef2169d672f0e0b2d2de3cebc2922b5817687a19a8bd07c276ddcc';

function assertScoreDownload(job, version, sha256) {
	const downloads = job.steps.filter(step => step.uses === './.github/actions/download-skillstore-cli');
	assert.equal(downloads.length, 1);
	const inputs = downloads[0].with;
	assert.equal(inputs.version, version);
	assert.equal(inputs['minimum-version'], version);
	assert.equal(inputs['require-checksum'], 'true');
	assert.equal(inputs['expected-sha256'], sha256);
}

test('manual recalculation pins the scorer, including dispatch defaults and checksum', () => {
	const source = readFileSync(join(REPO_ROOT, '.github/workflows/recalculate-scores.yml'), 'utf8');
	const workflow = parse(source);
	assert.equal(workflow.on.workflow_dispatch.inputs.cli_version.default, scoreVersion);
	assert.equal(workflow.env.SCORE_CLI_VERSION, scoreVersion);
	assert.equal(workflow.env.SCORE_CLI_SHA256, scoreSha256);
	const job = workflow.jobs.recalculate;
	assertScoreDownload(job, '${{ env.SCORE_CLI_VERSION }}', '${{ env.SCORE_CLI_SHA256 }}');
	const fallbacks = job.steps.filter(step => step.env?.INPUT_CLI_VERSION).map(step => step.env.INPUT_CLI_VERSION);
	assert.deepEqual(fallbacks, Array(2).fill(`\${{ inputs.cli_version || '${scoreVersion}' }}`));
	assert.doesNotMatch(source, /2\.8\.1/);
});

test('incremental scoring independently pins the same CLI and checksum', () => {
	const workflow = parse(readFileSync(join(REPO_ROOT, '.github/workflows/sync-to-supabase.yml'), 'utf8'));
	assertScoreDownload(workflow.jobs['calculate-scores'], scoreVersion, scoreSha256);
});
