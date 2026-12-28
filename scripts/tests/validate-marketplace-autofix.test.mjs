import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { calculateCanonicalTreeHash } from '../resolve-approved-submission.mjs';

const require = createRequire(import.meta.url);
const { validateSkillName } = require('../validate-marketplace-skill-name.cjs');

const workflow = readFileSync('.github/workflows/validate-marketplace.yml', 'utf8');

test('only PR updates supersede first-attempt read-only validation for that PR', () => {
  const { concurrency, jobs } = require('yaml').parse(workflow);
  assert.equal(concurrency.group,
    "validate-marketplace-${{ github.event_name == 'pull_request' && github.run_attempt == '1' && format('pr-{0}', github.event.pull_request.number) || format('run-{0}-{1}', github.run_id, github.run_attempt) }}");
  assert.equal(concurrency['cancel-in-progress'],
    "${{ github.event_name == 'pull_request' && github.event.action == 'synchronize' && github.run_attempt == '1' }}");
  assert.deepEqual(jobs['action-pin-policy'].permissions, { contents: 'read' });
  assert.deepEqual(jobs.validate.permissions, { contents: 'read', 'pull-requests': 'read' });
});

function runBlock(stepName) {
  const marker = `      - name: ${stepName}\n`;
  const start = workflow.indexOf(marker);
  assert.ok(start >= 0, `missing step ${stepName}`);
  const run = workflow.indexOf('        run: |\n', start);
  assert.ok(run >= 0, `missing run block for ${stepName}`);
  const end = workflow.indexOf('\n      - name:', run + 1);
  const lines = workflow.slice(run + '        run: |\n'.length, end < 0 ? undefined : end).split('\n');
  return lines.map((line) => line.startsWith('          ') ? line.slice(10) : line).join('\n');
}

const rebind = runBlock('Rebind reports to auto-fixed SKILL.md artifacts');
const rebindReport = runBlock('Rebind reports to auto-fixed skill-report artifacts');
const verifyReportHashContract = runBlock('Verify skill-report hash contract after auto-fix');
const verifyChangedReportHashContract = runBlock('Verify changed skill-report hash contracts');
const validateSkill = runBlock('Validate SKILL.md files have proper YAML frontmatter');
const revalidateSkill = runBlock('Re-validate SKILL.md after auto-fix');
const commitSkill = runBlock('Commit auto-fixed SKILL.md artifacts locally');
const commitReport = runBlock('Commit auto-fixed skill-report.json files locally');
const publish = runBlock('Publish validated auto-fixes');

test('SKILL.md validation uses the repository-bound alias validator before and after auto-fix', () => {
  for (const block of [validateSkill, revalidateSkill]) {
    assert.match(block, /require\('\.\/scripts\/validate-marketplace-skill-name\.cjs'\)/);
    assert.match(block, /validateSkillName\(\{ repoRoot: process\.cwd\(\), skillMdPath, name: data\.name \}\)/);
    assert.doesNotMatch(block, /NAME_PATTERN/);
  }
});

test('SKILL.md validation accepts the exact checked-in repository identities', () => {
  const result = spawnSync('bash', ['-c', validateSkill], {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: { ...process.env, CI: 'true' },
  });
  assert.equal(result.status, 0, result.stderr);
});

test('validation treats nested SKILL.md templates as package bytes, not independent entries', () => {
  const root = mkdtempSync(join(tmpdir(), 'validate-package-boundary-'));
  const valid = '---\nname: fixture\ndescription: fixture\n---\n';
  const template = '---\nname: {{project}}\ndescription: {{description}}\n---\n';
  try {
    mkdirSync(join(root, 'scripts'), { recursive: true });
    for (const file of ['validate-marketplace-skill-name.cjs', 'find-marketplace-skill-files.cjs']) {
      writeFileSync(join(root, 'scripts', file), readFileSync(join('scripts', file)));
    }
    const packages = ['skills/owner/package', 'pending/owner/package', 'skills/legacy'];
    for (const directory of packages) {
      mkdirSync(join(root, directory, 'templates/example'), { recursive: true });
      writeFileSync(join(root, directory, 'SKILL.md'), valid);
      writeFileSync(join(root, directory, 'skill-report.json'), '{}');
      writeFileSync(join(root, directory, 'templates/example/SKILL.md'), template);
    }
    function run(block) {
      return spawnSync('bash', ['-c', block], {
        cwd: root, encoding: 'utf8',
        env: { ...process.env, CI: 'true', NODE_PATH: join(process.cwd(), 'node_modules') },
      });
    }
    for (const block of [validateSkill, revalidateSkill]) {
      const result = run(block);
      assert.equal(result.status, 0, result.stderr);
      for (const directory of packages) {
        assert.equal(readFileSync(join(root, directory, 'templates/example/SKILL.md'), 'utf8'), template);
      }
      const entry = join(root, packages[1], 'SKILL.md');
      writeFileSync(entry, '\uFEFF' + valid);
      assert.equal(run(block).status, 0);
      assert.equal(readFileSync(entry, 'utf8'), '\uFEFF' + valid);
      for (const invalid of ['\uFEFF# missing', '\uFEFF\uFEFF' + valid, valid.replace('name: fixture', 'name: text_to_voice_note')]) {
        writeFileSync(entry, invalid);
        assert.equal(run(block).status, 1);
      }
      writeFileSync(entry, valid);
      // A real root must still fail; a sibling without a report must not escape validation either.
      writeFileSync(join(root, packages[0], 'SKILL.md'), template);
      assert.equal(run(block).status, 1);
      writeFileSync(join(root, packages[0], 'SKILL.md'), valid);
      mkdirSync(join(root, 'skills/other/broken'), { recursive: true });
      writeFileSync(join(root, 'skills/other/broken/SKILL.md'), template);
      assert.equal(run(block).status, 1);
      rmSync(join(root, 'skills/other'), { recursive: true });
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('SKILL.md validation accepts only an exact source-bound non-ASCII alias', () => {
  const root = mkdtempSync(join(tmpdir(), 'validate-skill-alias-'));
  const skillDirectory = join(root, 'pending', 'zx029w', 'zhuangxiu-shuidian-bikeng');
  const aliasesPath = join(root, 'aliases.json');
  const reportPath = join(skillDirectory, 'skill-report.json');
  try {
    mkdirSync(skillDirectory, { recursive: true });
    writeFileSync(join(skillDirectory, 'SKILL.md'), '---\nname: 装修水电避坑指南\ndescription: fixture\n---\n');
    writeFileSync(aliasesPath, `${JSON.stringify({
      schemaVersion: 1,
      aliases: [{
        repository: 'zx029w/zhuangxiu-skills',
        path: '装修水电避坑指南',
        expectedName: '装修水电避坑指南',
        baseSlug: 'zhuangxiu-shuidian-bikeng',
      }],
    })}\n`);
    const report = {
      meta: {
        slug: 'zx029w-zhuangxiu-shuidian-bikeng',
        source_url: `https://github.com/zx029w/zhuangxiu-skills/tree/${'a'.repeat(40)}/${encodeURIComponent('装修水电避坑指南')}`,
        source_ref: 'a'.repeat(40),
      },
      skill: { name: '装修水电避坑指南' },
    };
    writeFileSync(reportPath, `${JSON.stringify(report)}\n`);

    assert.equal(validateSkillName({
      repoRoot: root,
      skillMdPath: join(skillDirectory, 'SKILL.md'),
      name: '装修水电避坑指南',
      aliasesPath,
    }), null);

    report.meta.source_url = `https://github.com/attacker/source/tree/${'a'.repeat(40)}/${encodeURIComponent('装修水电避坑指南')}`;
    writeFileSync(reportPath, `${JSON.stringify(report)}\n`);
    assert.match(validateSkillName({
      repoRoot: root,
      skillMdPath: join(skillDirectory, 'SKILL.md'),
      name: '装修水电避坑指南',
      aliasesPath,
    }), /verified path alias/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('auto-fix binds final artifact hashes before creating local commits', () => {
  assert.match(rebind, /git diff --name-only -z --diff-filter=ACMRT HEAD/);
  assert.match(rebind, /scripts\/rebind-skill-report-hashes\.mjs/);
  assert.match(rebind, /--skill-paths-file/);
  assert.doesNotMatch(commitSkill, /git push|gh pr create/);
  assert.doesNotMatch(commitReport, /git push|git pull|git reset|git cherry-pick/);
});

test('report auto-fix rebinds every changed report and verifies its hash contract before commit', () => {
  assert.match(rebindReport, /git diff --no-renames --name-only -z --diff-filter=ACMRT HEAD/);
  assert.match(rebindReport, /skills\/\*\/skill-report\.json/);
  assert.match(rebindReport, /pending\/\*\/skill-report\.json/);
  assert.match(rebindReport, /scripts\/rebind-skill-report-hashes\.mjs/);
  assert.match(rebindReport, /--skill-paths-file/);
  assert.match(rebindReport, /--diff-filter=D/);
  assert.match(verifyReportHashContract, /content_hash does not match SKILL\.md raw bytes/);
  assert.match(verifyReportHashContract, /tree_hash does not match the canonical skill tree/);
  assert.ok(verifyReportHashContract.includes(String.raw`.split('\0')`));
  assert.ok(!verifyReportHashContract.includes(String.raw`.split('\\0')`));
  assert.match(
    workflow,
    /Commit auto-fixed skill-report\.json files locally\n        if: [^\n]*steps\.revalidate-report-hash-contract\.outcome == 'success'/,
  );
});

test('normal validation rejects changed reports that do not match packaged bytes', () => {
  assert.match(verifyChangedReportHashContract, /github event|comparison SHA|VALIDATION_BASE_SHA/);
  assert.ok(verifyChangedReportHashContract.includes('if [ "$GITHUB_EVENT_NAME" = "pull_request" ]; then'));
  assert.ok(verifyChangedReportHashContract.includes('git fetch --no-tags --depth=1 origin "$VALIDATION_BASE_SHA"'));
  assert.ok(verifyChangedReportHashContract.includes('git fetch --no-tags --depth=1 --filter=blob:none origin "$VALIDATION_BASE_SHA"'));
  assert.ok(runBlock('Setup isolated temporary workspace').includes('fetch --no-tags --depth 1 pull-head "$HEAD_SHA"'));
  assert.match(verifyChangedReportHashContract, /git diff --no-renames --name-only -z --diff-filter=ACMRT/);
  assert.match(verifyChangedReportHashContract, /skills\/\*\*\/SKILL\.md/);
  assert.match(verifyChangedReportHashContract, /pending\/\*\*\/SKILL\.md/);
  assert.match(verifyChangedReportHashContract, /resolveSkillReportPaths\(changedPaths\)/);
  assert.match(verifyChangedReportHashContract, /content_hash does not match packaged SKILL\.md bytes/);
  assert.match(verifyChangedReportHashContract, /tree_hash does not match the packaged skill tree/);
  assert.ok(verifyChangedReportHashContract.includes(String.raw`.split('\0')`));
});

test('changed template metadata verifies its owning package hashes, including tamper rejection', () => {
  const root = mkdtempSync(join(tmpdir(), 'validate-template-hashes-'));
  const directory = 'skills/example/fixture';
  const templatePath = `${directory}/templates/demo/SKILL.md`;
  const pathsFile = join(root, 'changed.bin');
  const script = verifyChangedReportHashContract.split("<<'NODE'\n")[1].split('\nNODE')[0];
  try {
    mkdirSync(join(root, 'scripts'), { recursive: true });
    for (const file of ['resolve-approved-submission.mjs', 'find-marketplace-skill-files.cjs']) {
      writeFileSync(join(root, 'scripts', file), readFileSync(join('scripts', file)));
    }
    mkdirSync(join(root, directory, 'templates/demo'), { recursive: true });
    writeFileSync(join(root, directory, 'SKILL.md'), '---\nname: fixture\ndescription: fixture\n---\n');
    writeFileSync(join(root, templatePath), '---\nname: {{placeholder}}\n---\n');
    const reportPath = join(root, directory, 'skill-report.json');
    writeFileSync(reportPath, JSON.stringify({ meta: {
      content_hash: createHash('sha256').update(readFileSync(join(root, directory, 'SKILL.md'))).digest('hex'),
      tree_hash: calculateCanonicalTreeHash(root, directory),
    } }));
    writeFileSync(pathsFile, `${templatePath}\0${directory}/skill-report.json\0`);
    const run = () => spawnSync(process.execPath, ['--input-type=module', '-', pathsFile], {
      cwd: root, input: script, encoding: 'utf8', env: { ...process.env, CI: 'true' },
    });
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /1 changed report/);
    writeFileSync(join(root, templatePath), 'tampered');
    const tampered = run();
    assert.equal(tampered.status, 1);
    assert.match(tampered.stderr, /tree_hash does not match/);
    // Only the changed pending root is gated. Old BOMs must not break
    // repository-wide validation of unrelated changes.
    const pending = 'pending/example/demo';
    mkdirSync(join(root,pending),{recursive:true});
    const content = '\uFEFF---\nname: demo\ndescription: demo\n---\n';
    writeFileSync(join(root,pending,'SKILL.md'),content);
    writeFileSync(join(root,pending,'skill-report.json'),JSON.stringify({meta:{
      content_hash:createHash('sha256').update(content).digest('hex'),
      tree_hash:calculateCanonicalTreeHash(root,pending),
    }}));
    writeFileSync(pathsFile,pending+'/skill-report.json\0');
    assert.match(run().stderr,/UTF-8 without BOM/);
    writeFileSync(pathsFile, 'skills/missing/SKILL.md\0');
    assert.equal(run().status, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('report auto-fix restores erased hashes without changing source lineage', () => {
  const root = mkdtempSync(join(tmpdir(), 'validate-autofix-report-rebind-'));
  const skillDirectory = 'pending/example/fixture';
  const absoluteDirectory = join(root, skillDirectory);
  const skillPath = join(absoluteDirectory, 'SKILL.md');
  const reportPath = join(absoluteDirectory, 'skill-report.json');
  const pathsFile = join(root, 'affected-skills.bin');
  try {
    mkdirSync(absoluteDirectory, { recursive: true });
    writeFileSync(skillPath, '---\nname: fixture\ndescription: Auto-fixed fixture\n---\n');
    writeFileSync(reportPath, `${JSON.stringify({
      meta: {
        slug: 'example-fixture',
        source_type: 'community',
        source_url: 'https://github.com/example/source/tree/main/fixture',
        source_ref: 'main',
        content_hash: 'a'.repeat(64),
        tree_hash: 'b'.repeat(64),
      },
      security_audit: { is_blocked: false, safe_to_publish: true },
    }, null, 2)}\n`);

    // Model the report-only AI repair dropping both identity hashes.
    const autoFixed = JSON.parse(readFileSync(reportPath, 'utf8'));
    delete autoFixed.meta.content_hash;
    delete autoFixed.meta.tree_hash;
    writeFileSync(reportPath, `${JSON.stringify(autoFixed, null, 2)}\n`);
    writeFileSync(pathsFile, Buffer.from(`${skillDirectory}/SKILL.md\0`));

    const result = spawnSync(process.execPath, [
      'scripts/rebind-skill-report-hashes.mjs',
      '--repo-root', root,
      '--skill-paths-file', pathsFile,
    ], { cwd: process.cwd(), encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);

    const rebound = JSON.parse(readFileSync(reportPath, 'utf8'));
    assert.equal(rebound.meta.source_url, 'https://github.com/example/source/tree/main/fixture');
    assert.equal(rebound.meta.source_ref, 'main');
    assert.equal(
      rebound.meta.content_hash,
      createHash('sha256').update(readFileSync(skillPath)).digest('hex'),
    );
    assert.equal(rebound.meta.tree_hash, calculateCanonicalTreeHash(root, skillDirectory));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('publishing updates only the original trusted PR head and fails closed on races', () => {
  assert.match(publish, /test "\$HEAD_REPOSITORY" = "\$REPOSITORY"/);
  assert.match(publish, /test "\$HEAD_REF" = "\$BRANCH"/);
  assert.match(publish, /git check-ref-format --branch "\$BRANCH"/);
  assert.match(publish, /test "\$REMOTE_SHA" = "\$AUTO_FIX_BASE_SHA"/);
  assert.match(publish, /git push origin "HEAD:refs\/heads\/\$BRANCH"/);
  assert.doesNotMatch(publish, /git pull|git rebase|git reset|git cherry-pick|\|\| true/);
  assert.match(publish, /if \[ "\$EVENT_NAME" = "pull_request" \]; then[\s\S]*else[\s\S]*gh pr create/);
});

function executePullRequestPublish({ headRepository = 'aiskillstore/marketplace', pushStatus = 0 } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'validate-autofix-publish-'));
  const log = join(root, 'commands.log');
  const script = `${publish.replace('FIX_BRANCH="fix/validated-marketplace-artifacts-${{ github.run_id }}"', 'FIX_BRANCH="fix/test"')}\n`;
  const harness = `
git() {
  printf 'git %s\\n' "$*" >> "$FAKE_LOG"
  if [ "$1" = rev-parse ] && [ "$2" = HEAD ]; then printf '%s\\n' final; return 0; fi
  if [ "$1" = ls-remote ]; then printf '%s\\trefs/heads/%s\\n' "$AUTO_FIX_BASE_SHA" "$BRANCH"; return 0; fi
  if [ "$1" = push ]; then return "$FAKE_PUSH_STATUS"; fi
  return 0
}
gh() { printf 'gh %s\\n' "$*" >> "$FAKE_LOG"; return 0; }
${script}`;
  writeFileSync(join(root, 'run.sh'), harness);
  const result = spawnSync('bash', [join(root, 'run.sh')], {
    encoding: 'utf8',
    env: {
      ...process.env,
      APP_TOKEN: 'fixture-token',
      AUTO_FIX_BASE_SHA: 'base',
      BRANCH: 'submission/fixture',
      EVENT_NAME: 'pull_request',
      FAKE_LOG: log,
      FAKE_PUSH_STATUS: String(pushStatus),
      GH_TOKEN: 'fixture-token',
      HEAD_REF: 'submission/fixture',
      HEAD_REPOSITORY: headRepository,
      REPOSITORY: 'aiskillstore/marketplace',
    },
  });
  const commands = readFileSync(log, 'utf8');
  rmSync(root, { recursive: true, force: true });
  return { result, commands };
}

test('same-repository PR publishes the final commit to its original head', () => {
  const { result, commands } = executePullRequestPublish();
  assert.equal(result.status, 0, result.stderr);
  assert.match(commands, /git push origin HEAD:refs\/heads\/submission\/fixture/);
  assert.doesNotMatch(commands, /gh pr create/);
});

test('fork PR and write-permission failure are terminal and never create a superset PR', () => {
  const fork = executePullRequestPublish({ headRepository: 'external/fork' });
  assert.notEqual(fork.result.status, 0);
  assert.doesNotMatch(fork.commands, /git push|gh pr create/);

  const denied = executePullRequestPublish({ pushStatus: 1 });
  assert.notEqual(denied.result.status, 0);
  assert.match(denied.commands, /git push origin HEAD:refs\/heads\/submission\/fixture/);
  assert.doesNotMatch(denied.commands, /gh pr create/);
});
