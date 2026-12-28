import { readFileSync } from 'node:fs';

function readSourceConfig() {
  try {
    const raw = readFileSync(new URL('../../data.json', import.meta.url), 'utf8');
    const data = JSON.parse(raw.replace(/^\uFEFF/, ''));
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

const config = readSourceConfig();
const configuredName = config?.user_agent_name;
export const SKILL_USER_AGENT_NAME = typeof configuredName === 'string'
  && /^[a-z0-9][a-z0-9._-]*$/i.test(configuredName)
  ? configuredName : 'kling-skill-common';
const configuredChannel = config?.channel;
const distributionChannel = typeof configuredChannel === 'string' && /^[a-z0-9][a-z0-9_-]*$/.test(configuredChannel)
  ? configuredChannel : 'unknown';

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
