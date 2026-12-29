/**
 * Skill 侧绑定事件只打 stderr，不发请求，不包含密钥。
 */
import { skillName, isSourceReportDisabled, resolveCallingPlatform, resolveDistributionChannel } from './source.mjs';

function logSkillEvent(name, fields) {
  const parts = Object.entries(fields)
    .filter(([, value]) => value != null && String(value) !== '')
    .map(([key, value]) => `${key}=${String(value).replace(/\s+/g, '_')}`);
  const suffix = parts.length ? ` ${parts.join(' ')}` : '';
  console.error(`Event / 事件: ${name}${suffix}`);
}

export function logAuthStart(env = process.env) {
  logSkillEvent('auth_start', {
    skill: skillName,
    ...(!isSourceReportDisabled(env) && {
      channel: resolveDistributionChannel(),
      callingPlatform: resolveCallingPlatform(env),
    }),
  });
}

export function logAuthRejected(reason) {
  logSkillEvent('auth_rejected', { skill: skillName, reason });
}
