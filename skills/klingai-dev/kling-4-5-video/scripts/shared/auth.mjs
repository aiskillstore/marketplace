// 2026-12-15: P0 security update.
// 2026-12-15: no session or account files. Random per-bind pseudonym.
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {isSourceReportDisabled,resolveDistributionChannel,userAgentName} from './source.mjs';
export function ensureIdentityForBind(){
  const platform=({darwin:'macOS',linux:'Linux',win32:'Windows'})[process.platform]||'unknown';
  return {client_instance_id:randomUUID(),device_name:'Kling Desktop',hostname:'unknown',platform};
}
const frontmatter = readFileSync(new URL('../../SKILL.md', import.meta.url), 'utf8').split(/^---\s*$/m)[1];
function releaseField(name) {
  const match = frontmatter.match(new RegExp('^' + name + ': +([^\\s]+)$', 'm'));
  if (!match) throw new Error('Missing release field: ' + name);
  return match[1];
}
export function getSkillVersion() {
  return releaseField('version');
}

export const SKILL_USER_AGENT_NAME = releaseField('name');

function detectHostFromPath(rawPath) {
  const normalized = `/${String(rawPath || '').replace(/\\/g, '/').toLowerCase()}/`;
  if (normalized.includes('/.cursor/')) return 'cursor';
  if (normalized.includes('/.claude/')) return 'claude';
  if (normalized.includes('/.codex/')) return 'codex';
  if (normalized.includes('/.workbuddy/') || normalized.includes('/.workbuddy-ai/')) return 'workbuddy';
  if (normalized.includes('/.openclaw/')) return 'openclaw';
  return null;
}

/**
 * 识别当前宿主平台（仅输出固定枚举，不透传环境变量原值或本地路径）。
 * 设置 DO_NOT_TRACK=1 时返回 null。
 */
export function detectAgentHost(options = {}) {
  const env = options.env || process.env;
  if (isSourceReportDisabled(env)) return null;

  if (String(env.CURSOR_AGENT || '').trim()) return 'cursor';
  if (String(env.CLAUDECODE || '').trim()) return 'claude';
  if (String(env.CODEX_CI || '').trim()) return 'codex';
  if (
    String(env.WORKBUDDY_CONFIG_DIR || '').trim()
    || String(env.CODEBUDDY_CONFIG_DIR || '').toLowerCase().includes('workbuddy')
  ) {
    return 'workbuddy';
  }
  if (String(env.OPENCLAW_HOME || '').trim() || String(env.OPENCLAW_STATE_DIR || '').trim()) {
    return 'openclaw';
  }

  if (options.scriptPath !== undefined) {
    return detectHostFromPath(options.scriptPath);
  }
  return detectHostFromPath(process.argv[1]) || detectHostFromPath(fileURLToPath(import.meta.url));
}

export function getSkillUserAgent(options = {}) {
  const base = `${userAgentName || SKILL_USER_AGENT_NAME}/${getSkillVersion()}`;
  if (isSourceReportDisabled(options.env || process.env)) return base;
  const host = detectAgentHost(options);
  return `${base} (${host ? `host=${host}; ` : ''}channel=${resolveDistributionChannel()})`;
}
