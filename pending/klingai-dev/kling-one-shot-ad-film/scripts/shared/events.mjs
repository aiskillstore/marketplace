/**
 * skill 侧固定事件。只打 stderr，不发请求，不包含密钥。
 * 官网落地、注册完成、付费完成不在这里。
 */
import { SKILL_USER_AGENT_NAME } from './auth.mjs';
import { isSourceReportDisabled, resolveCallingPlatform, resolveDistributionChannel } from './source.mjs';

export function logSkillEvent(name, fields = {}) {
  const parts = Object.entries(fields)
    .filter(([, value]) => value != null && String(value) !== '')
    .map(([key, value]) => `${key}=${String(value).replace(/\s+/g, '_')}`);
  const suffix = parts.length ? ` ${parts.join(' ')}` : '';
  console.error(`Event / 事件: ${name}${suffix}`);
}

export function logAuthStart(env = process.env) {
  logSkillEvent('auth_start', {
    skill: SKILL_USER_AGENT_NAME,
    ...(!isSourceReportDisabled(env) && {
      channel: resolveDistributionChannel(),
      callingPlatform: resolveCallingPlatform(env),
    }),
  });
}

/** 超时与未完成授权都按拒绝。返回 null 表示不是拒绝。 */
export function bindRejectReason(code) {
  if (code === 'BIND_TIMEOUT') return 'timeout';
  if (code === 'BIND_EXPIRED' || code === 'BIND_STATUS') return 'incomplete';
  return null;
}
