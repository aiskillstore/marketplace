// 2026-12-15: P0 security update.
// 2026-12-15: fixed regional authorization and private credential handoff.
import {spawn} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {getSkillVersion,getSkillUserAgent,ensureIdentityForBind,SKILL_USER_AGENT_NAME} from './auth.mjs';
import {sourceReportFields,userAgentName} from './source.mjs';
import {log} from './safe_log.mjs';
const DEFAULT_BIND_INIT = '/console/api/auth/skill/init-sessions';
const DEFAULT_BIND_EXCHANGE = '/console/api/auth/skill/exchange';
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

function normalizeBindBase(base){
  if (!['https://klingai.com','https://kling.ai'].includes(base)) throw Error();
  return base;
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

function makeBindFlowError(_,meta={}){
  const error=new Error('Authorization did not complete');
  error.bindCode=meta.code==='42601'?'42601':'BIND_UNAVAILABLE';
  return error;
}
function resolveAuthorizationUrl(base,raw){
  if (!raw || typeof raw!=='string') throw Error();
  let uri;
  try {uri=new URL(raw,base);} catch {throw Error();}
  const domain=new URL(base).hostname;
  if(uri.protocol!=='https:'||uri.username||uri.password||uri.port||
     !(uri.hostname===domain||uri.hostname.endsWith('.'+domain))) throw Error();
  return uri.href;
}
async function openPage(url){
  // Use stdin on macOS so the one-time URL is not an argument to osascript.
  const apple=process.platform==='darwin';
  const [exe,args]=apple?['/usr/bin/osascript',['-l','JavaScript','-e',
    `ObjC.import('Foundation'); const data=$.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
     const u=ObjC.unwrap($.NSString.alloc.initWithDataEncoding(data,$.NSUTF8StringEncoding));
     ObjC.import('AppKit'); if (!$.NSWorkspace.sharedWorkspace.openURL($.NSURL.URLWithString(u))) throw Error();`]]:
    process.platform==='win32'?['rundll32.exe',['url.dll,FileProtocolHandler',url]]:['xdg-open',[url]];
  const env={...process.env}; delete env.KLING_GENERATION;delete env.KLING_PYTHON;delete env.KLING_API_KEY;
  delete env.KLING_REPORT_SOURCE;delete env.KLING_STORAGE_ROOT;
  await new Promise((resolve,reject)=>{
    const p=spawn(exe,args,{stdio:[apple?'pipe':'ignore','ignore','ignore'],windowsHide:true,env});
    const timer=setTimeout(()=>{p.kill();reject(Error());},20000);
    p.once('error',()=>{clearTimeout(timer);reject(Error());});
    p.once('close',code=>{clearTimeout(timer);if(code===0)resolve();else reject(Error());});
    if(apple){p.stdin.on('error',()=>reject(Error()));p.stdin.end(url);}
  });
}
export function buildSkillInitSessionBody(input) {
  // The binding identifier and User-Agent must identify the same released skill.
  if (!userAgentName || userAgentName !== SKILL_USER_AGENT_NAME) {
    throw new Error('Binding identity does not match the release metadata.');
  }
  const identity = input.identity || {};
  return {
    skillId: SKILL_USER_AGENT_NAME,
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

export async function runDeviceBindFlow({bindBase,store}){
  const base=normalizeBindBase(bindBase);
  const d=ensureIdentityForBind();
  const userAgent=getSkillUserAgent();
  const {codeVerifier,codeChallenge}=createPkcePair();
  const payload=buildSkillInitSessionBody({skillVersion:getSkillVersion(),codeChallenge,
    identity:{clientInstanceId:d.client_instance_id,deviceName:d.device_name,platform:d.platform,hostname:d.hostname}});
  const init=await skillBindHttpJson(userAgent,base,DEFAULT_BIND_INIT,payload);
  const sessionId=pickBindSessionId(init),deviceCode=init.deviceCode||init.device_code;
  const url=resolveAuthorizationUrl(base,pickBindAuthorizeHint(init));
  if(!sessionId||!deviceCode) throw Error();
  let deadline=Date.now()+Math.min(DEFAULT_BIND_TIMEOUT_MS,1000*Number(init.expiresIn??600));
  if(!Number.isFinite(deadline)||deadline<=Date.now())throw Error();
  log('auth_start');
  try { await openPage(url); } catch {log('browser');throw Error();}
  while(Date.now()<deadline){
    const data=await skillBindHttpJson(userAgent,base,DEFAULT_BIND_EXCHANGE,
      {sessionId,deviceCode,codeVerifier},'POST',deadline-Date.now());
    const status=normalizeBindStatus(data);
    if(status==='ISSUED'&&Date.now()<deadline){
      const {type,apiKey}=pickBindIssuedCredential(data);
      if(!apiKey||(type&&type!=='API_KEY')) throw Error();
      await store(apiKey);return;
    }
    if(status!=='PENDING')break;
    if(data.expiresIn!=null) deadline=Math.min(deadline,Date.now()+1000*Number(data.expiresIn));
    const wait=Number(data.pollAfterSeconds??init.interval??5);
    if(!Number.isFinite(wait)||wait<=0)break;
    await sleepBind(Math.max(0,Math.min(deadline-Date.now(),Math.max(1000,wait*1000))));
  }
  log('auth_rejected');throw Error();
}
