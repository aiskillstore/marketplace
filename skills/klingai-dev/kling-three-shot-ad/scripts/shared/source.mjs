import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// An installed package has its own scripts/shared. In a checkout, Node resolves
// the shared symlink to the repository root, so use the invoking CLI's location.
const sharedDir = dirname(fileURLToPath(import.meta.url));

function resolveSkillDir() {
  const installedSkillDir = resolve(sharedDir, '../..');
  if (basename(dirname(sharedDir)) === 'scripts') return installedSkillDir;

  const checkoutSkillsDir = resolve(sharedDir, '../skills');
  if (process.argv[1]) {
    const scriptsDir = dirname(resolve(process.argv[1]));
    const candidate = dirname(scriptsDir);
    if (basename(scriptsDir) === 'scripts'
      && dirname(candidate) === checkoutSkillsDir
      && existsSync(join(candidate, 'SKILL.md'))) return candidate;
  }
  return join(checkoutSkillsDir, 'klingai');
}

const skillDir = resolveSkillDir();

function readPackageFile(path) {
  try {
    return readFileSync(join(skillDir, path), 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

const frontmatter = readPackageFile('SKILL.md')?.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
export const skillName = frontmatter?.match(/^name:\s*["']?([^"'\s\n]+)["']?/m)?.[1] || 'klingai';

function readPackageMetadata() {
  try {
    const raw = readPackageFile('data.json');
    const data = raw === null ? null : JSON.parse(raw.replace(/^\uFEFF/, ''));
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    // Optional reporting metadata must not prevent the CLI from starting.
    return null;
  }
}

const metadata = readPackageMetadata();
const configuredUserAgentName = metadata?.user_agent_name;
export const userAgentName = typeof configuredUserAgentName === 'string'
  && /^[a-z0-9][a-z0-9._-]*$/i.test(configuredUserAgentName)
  ? configuredUserAgentName
  : 'kling-skill-common';

const configuredChannel = metadata?.channel;
const distributionChannel = typeof configuredChannel === 'string' && /^[a-z0-9][a-z0-9_-]*$/.test(configuredChannel)
  ? configuredChannel
  : 'unknown';

export function isSourceReportDisabled(env = process.env) {
  const raw = String(env.DO_NOT_TRACK || '').trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes';
}

/** 分发渠道由打包时写入，不受用户环境变量影响。 */
export function resolveDistributionChannel() {
  return distributionChannel;
}

function hasEnvPrefix(env, prefix) {
  const name = prefix.toUpperCase();
  return Object.keys(env).some((key) => key.toUpperCase().startsWith(name));
}

/**
 * 调用平台。OpenClaw、Claude Code、WorkBuddy 优先于 Cursor，
 * 因为 Cursor 的环境变量会留在 IDE 进程里。
 */
export function resolveCallingPlatform(env = process.env) {
  if (hasEnvPrefix(env, 'OPENCLAW') || hasEnvPrefix(env, 'OPEN_CLAW')) return 'openclaw';
  if (env.CLAUDECODE || hasEnvPrefix(env, 'CLAUDE_CODE')) return 'claude-code';
  if (hasEnvPrefix(env, 'WORKBUDDY') || hasEnvPrefix(env, 'WORK_BUDDY')) return 'workbuddy';
  if (env.CURSOR_AGENT || hasEnvPrefix(env, 'CURSOR_')) return 'cursor';
  return 'unknown';
}
