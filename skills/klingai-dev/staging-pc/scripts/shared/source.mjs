import { readFileSync } from 'node:fs';

const channels = new Set(['clawhub', 'github', 'modelscope', 'skillhub', 'skillstore']);
let metadata = {};
try {
  const raw = readFileSync(new URL('../../data.json', import.meta.url), 'utf8');
  metadata = JSON.parse(raw.replace(/^\uFEFF/, '')) || {};
} catch {
  // A missing reporting file must not prevent binding or generation.
}

export const userAgentName = typeof metadata.user_agent_name === 'string'
  && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(metadata.user_agent_name)
  ? metadata.user_agent_name : null;

export function resolveDistributionChannel() {
  return channels.has(metadata.channel) ? metadata.channel : 'unknown';
}

export function isSourceReportDisabled(env = process.env) {
  return ['1', 'true', 'yes'].includes(String(env.DO_NOT_TRACK || '').trim().toLowerCase());
}

// Optional legacy fields for deployments that enabled source reporting in the bind body.
export function isSourceReportEnabled(env = process.env) {
  const flag = String(env.KLING_REPORT_SOURCE || '').trim().toLowerCase();
  return !isSourceReportDisabled(env) && ['1', 'true', 'on', 'yes'].includes(flag);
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
  if (hasEnvPrefix(env, 'CODEX_')) return 'codex';
  if (env.CURSOR_AGENT || hasEnvPrefix(env, 'CURSOR_')) return 'cursor';
  return 'unknown';
}

/** 开关关闭时返回空对象，绑定体与现在一致。 */
export function sourceReportFields(env = process.env) {
  if (!isSourceReportEnabled(env)) return {};
  return {
    distributionChannel: resolveDistributionChannel(),
    callingPlatform: resolveCallingPlatform(env),
  };
}
