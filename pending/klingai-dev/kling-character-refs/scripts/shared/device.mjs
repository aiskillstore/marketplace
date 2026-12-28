import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  getSkillVersion,
  getSkillUserAgent,
  ensureIdentityForBind,
  patchKlingIdentity,
  persistBoundApiKeys,
  hasStoredApiKey,
  getCredentialsFilePath,
  SKILL_USER_AGENT_NAME,
} from './auth.mjs';
import { isSourceReportEnabled, sourceReportFields } from './source.mjs';
import { bindRejectReason, logAuthStart, logSkillEvent } from './events.mjs';

const DEFAULT_BIND_INIT = '/console/api/auth/skill/init-sessions';
const DEFAULT_BIND_EXCHANGE = '/console/api/auth/skill/exchange';
import { userAgentName as declaredName } from './source.mjs';
const DEFAULT_BIND_SKILL_ID = declaredName || SKILL_USER_AGENT_NAME;
const DEFAULT_BIND_SCOPE = 'kling.openapi.invoke';
const DEFAULT_BIND_FETCH_TIMEOUT_MS = 30000;
const DEFAULT_BIND_TIMEOUT_MS = 600000;

function sleepBind(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function base64url(input) {
  return Buffer.from(input).toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function createPkcePair() {
  const codeVerifier = base64url(randomBytes(48));
  const codeChallenge = base64url(createHash('sha256').update(codeVerifier, "utf8").digest());
  return { codeVerifier, codeChallenge };
}

function normalizeBindBase(base) {
  const raw = String(base || '').trim();
  return raw.replace(/\/+$/, '');
}

async function skillBindHttpJson(userAgent, base, path, body, method = 'POST', timeoutMs = DEFAULT_BIND_FETCH_TIMEOUT_MS) {
  const b = String(base || '').replace(/\/$/, '');
  const p = path.startsWith('/') ? path : `/${path}`;
  const url = method === 'GET' && body && typeof body === 'object'
    ? `${b}${p}${p.includes('?') ? '&' : '?'}${new URLSearchParams(
        Object.entries(body).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]),
      ).toString()}`
    : `${b}${p}`;
  const headers = { 'User-Agent': userAgent };
  if (method !== 'GET') headers['Content-Type'] = 'application/json';
  const init = {
    redirect: 'error',
    method,
    headers,
    signal: AbortSignal.timeout(Math.max(1, Math.ceil(Math.min(DEFAULT_BIND_FETCH_TIMEOUT_MS, timeoutMs)))),
  };
  if (method !== 'GET' && body != null) init.body = JSON.stringify(body);
  let res;
  try {
    res = await fetch(url, init);
  } catch (cause) {
    const code = ['AbortError', 'TimeoutError'].includes(cause.name) ? 'BIND_TIMEOUT' : 'BIND_NETWORK';
    const err = makeBindFlowError('绑定服务连接失败', { code });
    err.bindStage = path.endsWith('/exchange') ? 'exchange' : 'init-sessions';
    throw err;
  }
  const text = await res.text().catch(() => '');
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    // Gateways can return HTML. Report only the HTTP status or a fixed diagnostic.
  }
  const apiCode = json?.code == null ? null : String(json.code);
  if (!res.ok || !json || (apiCode !== null && !['0', '200'].includes(apiCode))) {
    const code = /^\d{1,9}$/.test(apiCode || '') && !['0', '200'].includes(apiCode)
      ? apiCode : (res.ok ? 'INVALID_RESPONSE' : `HTTP_${res.status}`);
    const err = makeBindFlowError('绑定接口未成功', { code });
    err.bindStage = path.endsWith('/exchange') ? 'exchange' : 'init-sessions';
    throw err;
  }
  return json.data ?? json;
}

function pickBindSessionId(data) {
  if (!data || typeof data !== 'object') return null;
  return data.session_id || data.sessionId || data.bind_session_id || data.id || null;
}

function pickBindAuthorizeHint(data) {
  if (!data || typeof data !== 'object') return null;
  return (
    data.verificationUriComplete
    || data.verification_uri_complete
    || data.verificationUri
    || data.verification_uri
    || data.authorize_url
    || data.authorization_url
    || data.qr_url
    || null
  );
}

function pickBindIssuedCredential(data) {
  const src = data?.credential && typeof data.credential === 'object' ? data.credential : data;
  if (!src || typeof src !== 'object') {
    return {
      type: null, apiKey: null, credentialId: null, accountId: null,
    };
  }
  const type = src.type != null ? String(src.type).trim().toUpperCase() : null;
  const apiKey = src.apiKey || src.api_key || src.apikey;
  const credentialId = src.credentialId || src.credential_id || src.credentialID || src.credentialid;
  const accountId = src.accountId || src.account_id || src.accountID || src.accountid;
  return {
    type,
    apiKey: apiKey != null ? String(apiKey).trim() : null,
    credentialId: credentialId != null ? String(credentialId).trim() : null,
    accountId: accountId != null ? String(accountId).trim() : null,
  };
}

function normalizeBindStatus(data) {
  if (!data || typeof data !== 'object') return 'pending';
  const s = data.status || data.state || data.bind_status || data.phase;
  if (s == null) return 'pending';
  return String(s).toUpperCase();
}

function makeBindFlowError(message, meta = {}) {
  const err = new Error(message);
  err.name = 'BindFlowError';
  if (meta.code) err.bindCode = meta.code;
  if (meta.authorizeUrl) err.bindAuthorizeUrl = meta.authorizeUrl;
  if (meta.sessionId) err.bindSessionId = meta.sessionId;
  if (meta.status) err.bindStatus = meta.status;
  if (meta.responseData !== undefined) err.bindResponseData = meta.responseData;
  return err;
}

function resolveAuthorizationUrl(bindBase, authorizePathOrUrl) {
  if (!authorizePathOrUrl) return null;
  const url = new URL(authorizePathOrUrl, bindBase);
  const allowed = ['klingai.com', 'kling.ai'];
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !allowed.some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain))) {
    throw new Error('Invalid official authorization URL');
  }
  return url.href;
}

function openAuthorizationInBrowser(url) {
  if (String(process.env.KLING_BIND_BASE_TEST || '').trim()) return false;
  const target = String(url || '').trim();
  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  const child = process.platform === 'win32'
    ? spawn('rundll32', ['url.dll,FileProtocolHandler', target], { detached: true, stdio: 'ignore', windowsHide: true })
    : process.platform === 'darwin'
      ? spawn('open', [target], { detached: true, stdio: 'ignore' })
      : spawn('xdg-open', [target], { detached: true, stdio: 'ignore' });
  child.on('error', () => {
    console.error('Failed to open browser / 未能打开浏览器，请使用上方链接');
  });
  child.unref();
  return true;
}

function throwAuthorizationRejected(code, detail, meta = {}) {
  const reason = bindRejectReason(code) || 'incomplete';
  logSkillEvent('auth_rejected', { skill: SKILL_USER_AGENT_NAME, reason });
  const url = meta.authorizeUrl ? `\n  ${meta.authorizeUrl}` : '';
  throw makeBindFlowError(
    `Authorization rejected / 授权被拒绝: ${detail}. Run again to authorize / 请重新执行以完成授权${url}`,
    { ...meta, code },
  );
}

function defaultBindOnLog(ev) {
  if (ev.url) {
    console.error(`${ev.message}\n  ${ev.url}`);
  } else {
    console.error(ev.message);
  }
}

function maskApiKey(apiKey) {
  const s = String(apiKey || '');
  if (!s) return '';
  if (s.length <= 8) return `${s.slice(0, 2)}***`;
  return `${s.slice(0, 4)}***${s.slice(-3)}`;
}

/**
 * 执行用户同意的设备绑定并写入共享凭证。
 * @param {{ onLog?: function }} [options]
 */
export async function runDeviceBindFlow(options = {}) {
  const onLog = options.onLog || defaultBindOnLog;
  const identity = ensureIdentityForBind();
  const {
    client_instance_id, device_name, platform, hostname,
  } = identity;
  const userAgent = getSkillUserAgent();

  const result = await runAccountBindHttpSequence({
    bindBase: options.bindBase,
    userAgent,
    skillVersion: getSkillVersion(),
    identity: {
      clientInstanceId: client_instance_id,
      deviceName: device_name,
      platform,
      hostname,
    },
    onInitSession: (sessionId) => {
      patchKlingIdentity({ session_id: sessionId });
    },
    onLog,
  });
  if (!result.apiKey) {
    if (result.status === 'ALREADY_EXCHANGED' && hasStoredApiKey()) {
      return {
        sessionId: result.sessionId,
        authorizeUrl: result.authorizeHint || null,
        savePath: getCredentialsFilePath(),
        apiKeyMasked: '***',
        alreadyExchanged: true,
      };
    }
    const code = result.status === 'ALREADY_EXCHANGED' ? 'BIND_REBIND_REQUIRED' : 'MISSING_CREDENTIAL';
    const err = makeBindFlowError('本机尚未取得凭证', { code });
    err.bindStage = 'exchange';
    throw err;
  }
  const persisted = persistBoundApiKeys(
    result.apiKey,
    { session_id: result.sessionId },
    {
      credentialId: result.credentialId || null,
      accountId: result.accountId || null,
    },
  );
  return {
    sessionId: result.sessionId,
    authorizeUrl: result.authorizeHint || null,
    savePath: persisted.savePath,
    apiKeyMasked: maskApiKey(result.apiKey),
  };
}
export function buildSkillInitSessionBody(input) {
  const identity = input.identity || {};
  return {
    skillId: DEFAULT_BIND_SKILL_ID,
    skillVersion: input.skillVersion,
    clientInstanceId: identity.clientInstanceId,
    deviceName: String(identity.deviceName || '').trim() || 'unknown',
    platform: String(identity.platform || '').trim() || 'unknown',
    hostname: String(identity.hostname || '').trim() || 'unknown',
    requestedScopes: [DEFAULT_BIND_SCOPE],
    codeChallenge: input.codeChallenge,
    codeChallengeMethod: 'S256',
    ...sourceReportFields(input.env || process.env),
  };
}

/**
 * 账号绑定前半段：init → verify，拿到可给用户手动打开的授权 URL。
 * @returns {Promise<{sessionId: string, authorizeHint: string|null}>}
 */
export async function runAccountBindInitVerify(options) {
  const bindBase = normalizeBindBase(options.bindBase);
  const initPath = options.initPath || DEFAULT_BIND_INIT;
  const {
    clientInstanceId,
    deviceName,
    platform,
    hostname,
  } = options.identity || {};
  if (!clientInstanceId) {
    throw makeBindFlowError('identity.clientInstanceId is required / 缺少 identity.clientInstanceId', { code: 'MISSING_CLIENT_INSTANCE_ID' });
  }
  const userAgent = String(options.userAgent || `${SKILL_USER_AGENT_NAME}/unknown`);
  const skillVersion = String(options.skillVersion || getSkillVersion());
  const onLog = typeof options.onLog === 'function' ? options.onLog : () => {};
  const onInitSession = options.onInitSession;
  const { codeVerifier, codeChallenge } = createPkcePair();
  onLog({ step: 'base', message: 'Using bind base / 当前 bind 基址:', url: bindBase });
  logAuthStart(options.env || process.env);

  onLog({ step: 'init', message: 'Calling init-sessions / 调用 init-sessions …' });
  const reportEnv = options.env || process.env;
  if (isSourceReportEnabled(reportEnv)) {
    const fields = sourceReportFields(reportEnv);
    onLog({
      step: 'init',
      message: `Source report / 来源上报: channel=${fields.distributionChannel}, callingPlatform=${fields.callingPlatform}`,
    });
  }
  const initData = await skillBindHttpJson(userAgent, bindBase, initPath, buildSkillInitSessionBody({
    skillVersion,
    identity: { clientInstanceId, deviceName, platform, hostname },
    codeChallenge,
    env: reportEnv,
  }));
  const sessionId = pickBindSessionId(initData);
  if (!sessionId) {
    throw makeBindFlowError(
      'init-sessions response missing sessionId / init-sessions 响应缺少 sessionId',
      { code: 'MISSING_SESSION_ID' },
    );
  }
  if (onInitSession) await onInitSession(sessionId);
  const deviceCode = String(initData.deviceCode || initData.device_code || '').trim();
  if (!deviceCode) {
    throw makeBindFlowError(
      'init-sessions response missing deviceCode / init-sessions 响应缺少 deviceCode',
      { code: 'MISSING_DEVICE_CODE', sessionId },
    );
  }
  const authorizeHint = resolveAuthorizationUrl(bindBase, pickBindAuthorizeHint(initData));
  if (!authorizeHint) {
    throw makeBindFlowError(
      'init-sessions response missing authorize url / init-sessions 响应缺少授权链接',
      { code: 'MISSING_AUTHORIZE_URL', sessionId },
    );
  }

  onLog({ step: 'authorize', message: 'Open in browser / 请在浏览器完成授权:', url: authorizeHint });
  openAuthorizationInBrowser(authorizeHint);
  return {
    sessionId,
    deviceCode,
    codeVerifier,
    authorizeHint,
    interval: Number(initData.interval),
    expiresIn: initData.expiresIn,
  };
}

/**
 * 账号设备绑定：init → verify → 轮询 check。无 Bearer；凭证落盘由调用方配合 auth 负责。
 */
export async function runAccountBindHttpSequence(options) {
  const bindBase = normalizeBindBase(options.bindBase);
  const exchangePath = options.exchangePath || DEFAULT_BIND_EXCHANGE;
  const userAgent = String(options.userAgent || `${SKILL_USER_AGENT_NAME}/unknown`);
  const onLog = typeof options.onLog === 'function' ? options.onLog : () => {};
  const {
    sessionId,
    deviceCode,
    codeVerifier,
    authorizeHint,
    expiresIn, interval,
  } = await runAccountBindInitVerify({
    ...options,
    bindBase,
    userAgent,
    onLog,
  });

  const ttlMs = expiresIn != null && Number.isFinite(Number(expiresIn)) && Number(expiresIn) >= 0
    ? Number(expiresIn) * 1000 : DEFAULT_BIND_TIMEOUT_MS;
  let deadline = Date.now() + Math.min(ttlMs, options.timeoutMs ?? Infinity);

  while (Date.now() < deadline) {
    onLog({ step: 'exchange', message: 'Polling exchange / 轮询 exchange …' });
    const exchangeData = await skillBindHttpJson(userAgent, bindBase, exchangePath, {
      sessionId,
      deviceCode,
      codeVerifier,
    }, 'POST', deadline - Date.now());
    const status = normalizeBindStatus(exchangeData);
    if (status === 'ISSUED') {
      const {
        type, apiKey, credentialId, accountId,
      } = pickBindIssuedCredential(exchangeData);
      if (type && type !== 'API_KEY') {
        throw makeBindFlowError(
          `ISSUED credential.type=${type}; expected API_KEY / ISSUED 凭证类型须为 API_KEY`,
          {
            code: 'MISSING_CREDENTIAL',
            authorizeUrl: authorizeHint,
            sessionId,
            status,
            responseData: exchangeData,
          },
        );
      }
      if (!apiKey) {
        throw makeBindFlowError('ISSUED without credential.apiKey / ISSUED 但缺少 credential.apiKey', {
          code: 'MISSING_CREDENTIAL',
          authorizeUrl: authorizeHint,
          sessionId,
          status,
          responseData: exchangeData,
        });
      }
      return {
        sessionId,
        authorizeHint,
        apiKey,
        credentialId,
        accountId,
        status,
      };
    }
    if (status === 'ALREADY_EXCHANGED') {
      const {
        apiKey, credentialId, accountId,
      } = pickBindIssuedCredential(exchangeData);
      return {
        sessionId,
        authorizeHint,
        apiKey,
        credentialId,
        accountId,
        status,
      };
    }
    if (status !== 'PENDING') {
      throwAuthorizationRejected('BIND_STATUS', `not completed (${status}) / 未完成授权`, {
        authorizeUrl: authorizeHint,
        sessionId,
        status,
        responseData: exchangeData,
      });
    }
    const waitSec = Number(exchangeData?.pollAfterSeconds ?? (interval > 0 ? interval : 5));
    const nextTtl = exchangeData?.expiresIn;
    if (nextTtl != null && Number.isFinite(Number(nextTtl)) && Number(nextTtl) >= 0) {
      deadline = Math.min(deadline, Date.now() + Number(nextTtl) * 1000);
    }
    if (!Number.isFinite(waitSec) || waitSec <= 0) {
      throwAuthorizationRejected('BIND_TIMEOUT', 'timed out / 超时', {
        authorizeUrl: authorizeHint,
        sessionId,
        status,
      });
    }
    await sleepBind(Math.min(waitSec * 1000, Math.max(0, deadline - Date.now())));
  }

  throwAuthorizationRejected('BIND_TIMEOUT', '绑定会话等待时间已结束', {
    authorizeUrl: authorizeHint,
    sessionId,
    status: 'TIMEOUT',
  });
}
