// Shared device identity and credential format from kling-effects-video 2.0.1.
import { randomUUID } from 'node:crypto';
import {
  readFileSync, writeFileSync, mkdirSync, renameSync, rmSync,
} from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import os from 'node:os';
import { isSourceReportDisabled, resolveDistributionChannel, userAgentName } from './source.mjs';
import { fileURLToPath } from 'node:url';


const IDENTITY_FILENAME = 'identity.json';
const CREDENTIALS_FILENAME = '.credentials';
const STORAGE_ROOT_ENV = 'KLING_STORAGE_ROOT';
export function getKlingConfigDir() {
  const explicitRoot = (process.env[STORAGE_ROOT_ENV] || '').trim();
  if (explicitRoot) return resolve(explicitRoot);
  const home = process.env.HOME || process.env.USERPROFILE;
  if (home) return join(home, '.config', 'kling');
  return join(os.homedir(), '.config', 'kling');
}
export function getIdentityFilePath() {
  return join(getKlingConfigDir(), IDENTITY_FILENAME);
}

/** 凭证 INI 路径：<storageRoot>/.credentials */
export function getCredentialsFilePath() {
  return join(getKlingConfigDir(), CREDENTIALS_FILENAME);
}

export function getActiveProfile() {
  return 'default';
}
function parseCredentialsIni(content) {
  const profiles = {};
  let current = null;
  for (const line of content.split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#') || t.startsWith(';')) continue;
    const m = t.match(/^\[([^\]]+)\]\s*$/);
    if (m) {
      current = m[1].trim();
      if (!profiles[current]) profiles[current] = {};
      continue;
    }
    const eqIdx = t.indexOf('=');
    if (eqIdx <= 0 || !current) continue;
    const k = t.slice(0, eqIdx).trim();
    let v = t.slice(eqIdx + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    profiles[current][k] = v;
  }
  return profiles;
}

const LEGACY_CREDENTIAL_KEYS = ['access_key_id', 'secret_access_key', 'access_key', 'secret_key'];

function stripLegacyCredentialKeys(obj = {}) {
  const next = { ...obj };
  for (const k of LEGACY_CREDENTIAL_KEYS) delete next[k];
  return next;
}

/** @returns {{ api_key: string, access_key_id: string, secret_access_key: string }} */
export function readCredentialsProfile(profile) {
  try {
    const raw = readFileSync(getCredentialsFilePath(), 'utf-8');
    const all = parseCredentialsIni(raw);
    const p = all[profile] || {};
    const apiKey = String(p.api_key || p.apikey || p.apiKey || '').trim();
    const ak = String(p.access_key_id || p.access_key || '').trim();
    const sk = String(p.secret_access_key || p.secret_key || '').trim();
    return { api_key: apiKey, access_key_id: ak, secret_access_key: sk };
  } catch {
    return { api_key: '', access_key_id: '', secret_access_key: '' };
  }
}

export function hasStoredApiKey() {
  const { api_key } = readCredentialsProfile(getActiveProfile());
  return Boolean(api_key);
}

/**
 * 写入 [profile] 下 api_key，并清除历史 AK/SK 键；Unix 上 chmod 600
 * @param {string} profile
 * @param {string} apiKey
 * @param {Record<string,string>} [extra]  如 credentialId / accountId
 */
function writePrivateFile(path, data) {
  const temp = path + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(temp, data, { flag: 'wx', mode: 0o600 });
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}

export function writeCredentialsProfile(profile, apiKey, extra = {}) {
  const path = getCredentialsFilePath();
  mkdirSync(dirname(path), { recursive: true });
  let all = {};
  try {
    all = parseCredentialsIni(readFileSync(path, 'utf-8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const cleanedExtra = {};
  for (const [k, v] of Object.entries(extra || {})) {
    if (v == null || String(v) === '') continue;
    cleanedExtra[k] = String(v);
  }
  all[profile] = {
    ...stripLegacyCredentialKeys(all[profile]),
    api_key: String(apiKey || '').trim(),
    ...cleanedExtra,
  };
  const lines = [];
  for (const prof of Object.keys(all)) {
    lines.push(`[${prof}]`);
    const o = all[prof];
    for (const [k, v] of Object.entries(o)) {
      if (v == null || String(v) === '') continue;
      lines.push(`${k} = ${String(v)}`);
    }
    lines.push('');
  }
  writePrivateFile(path, lines.join('\n').trimEnd() + '\n');
  return path;
}
const frontmatter = readFileSync(new URL('../../SKILL.md', import.meta.url), 'utf8').split(/^---\s*$/m)[1];
function releaseField(name) {
  const match = frontmatter.match(new RegExp('^ *' + name + ': +([^\\s]+)$', 'm'));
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
  if (String(env.CODEX_CI || env.CODEX_THREAD_ID || '').trim()) return 'codex';
  if (
    Object.entries(env).some(([k, v]) => /^(WORKBUDDY_|WORK_BUDDY_)/.test(k) && v)
    || String(env.CODEBUDDY_CONFIG_DIR || '').toLowerCase().includes('workbuddy')
  ) {
    return 'workbuddy';
  }
  if (env.CODEX_HOME) return 'codex';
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

export function readIdentity() {
  try {
    const raw = readFileSync(getIdentityFilePath(), 'utf-8');
    const o = JSON.parse(raw);
    return o && typeof o === 'object' ? o : null;
  } catch {
    return null;
  }
}

function writeIdentity(obj) {
  const dir = getKlingConfigDir();
  mkdirSync(dir, { recursive: true });
  writePrivateFile(getIdentityFilePath(), `${JSON.stringify(obj, null, 2)}\n`);
}

export function ensureIdentityForBind() {
  const existing = readIdentity() || {};
  const id = { ...existing };
  let dirty = Object.keys(existing).length === 0;
  if (!id.client_instance_id) {
    id.client_instance_id = randomUUID();
    dirty = true;
  }
  const localHostname = (() => {
    try {
      const h = String(os.hostname() || '').trim();
      return h || 'unknown';
    } catch {
      return 'unknown';
    }
  })();
  if (!id.hostname) {
    id.hostname = localHostname;
    dirty = true;
  }
  if (!id.device_name) {
    const n = String(process.env.COMPUTERNAME || process.env.HOSTNAME || id.hostname || '').trim();
    id.device_name = n || 'unknown';
    dirty = true;
  }
  if (!id.platform) {
    if (process.platform === 'darwin') id.platform = 'macOS';
    else if (process.platform === 'win32') id.platform = 'Windows';
    else if (process.platform === 'linux') id.platform = 'Linux';
    else id.platform = 'unknown';
    dirty = true;
  }
  id.version = id.version ?? 1;
  if (id.session_id === undefined) id.session_id = null;
  id.updated_at = Date.now();
  if (dirty) writeIdentity(id);
  return id;
}

export function patchKlingIdentity(patch) {
  const cur = readIdentity() || {};
  const next = { ...cur, ...patch, updated_at: Date.now() };
  writeIdentity(next);
  return next;
}

/** 绑定 / configure 成功后写入 credentials；identity 中不保留明文 API Key / AK/SK */
export function persistBoundApiKeys(apiKey, extraIdentity = {}, extraCredentials = {}) {
  const key = String(apiKey || '').trim();
  if (!key) throw new Error('Missing api_key / 缺少 api_key');
  const profile = getActiveProfile();
  const savePath = writeCredentialsProfile(profile, key, extraCredentials);
  const cur = readIdentity() || {};
  const next = { ...cur, ...extraIdentity, bound_at: Date.now(), updated_at: Date.now() };
  for (const k of LEGACY_CREDENTIAL_KEYS) delete next[k];
  delete next.api_key;
  delete next.apiKey;
  delete next.credential_id;
  delete next.account_id;
  delete next.credentialId;
  delete next.accountId;
  writeIdentity(next);
  return { savePath, token: key };
}
