import { createHash } from 'node:crypto'
export const version = '3.0.0'
export const digest = data => createHash('sha256').update(data).digest('hex')
export const failure = (code, fields = {}) => Object.assign(new Error(code), { publicCode: code, ...fields })
export const safeCode = e => e?.publicCode ||
  (['AbortError','TimeoutError'].includes(e?.name) ? 'TIMEOUT' : 'UNAVAILABLE')
export function requireThat(condition, code) {
  if (!condition) throw failure(code)
}
export const text = (s, n=180) => typeof s === 'string'
  ? s.replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/gu,' ').trim().slice(0,n) : ''
// Heuristics are a backstop. The host must first select non-sensitive public inputs.
export function sensitive(v) {
  return /(?:账号|密码|密钥|凭据|手机号)|(?:^|[^a-z0-9])(?:gh[pousr]_|github_pat_|xox[baprs]-|sk-|AKIA[A-Z0-9]{8})|(?:^|[^a-z0-9])(?:(?:access|auth|refresh|session|bearer|id|api)[ _-]?token|(?:api|auth|private|secret|access|authorization)[ _-]?key|client[ _-]?secret|bearer|password|passwd|secret|token|authorization|cookie)(?:[^a-z0-9]|$)/i.test(String(v))
}
export const slug = s => typeof s === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && s.length<=64
export const repo = s => typeof s === 'string' && !sensitive(s) && /^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,100}$/i.test(s) && !/\/\.+$/.test(s)

export function retryHint(headers) {
  const after=headers.get('retry-after')
  const reset=headers.get('x-ratelimit-reset')
  const date=/^[a-z]{3}, \d{2} [a-z]{3} \d{4} \d\d:\d\d:\d\d GMT$/i.test(after??'')?Date.parse(after):NaN
  const delay=/^\d{1,7}$/.test(after??'')?Number(after):
    Number.isFinite(date)?Math.max(0,Math.ceil((date-Date.now())/1000)):null
  const until=headers.get('x-ratelimit-remaining')==='0' && /^\d{10}$/.test(reset??'')?
    Math.max(0,Number(reset)-Math.floor(Date.now()/1000)):null
  return delay==null && until==null ? {} : {retry_after_s:Math.max(delay??0,until??0)}
}

export async function readBytes(response, limit) {
  if (!response.ok || !response.body || Number(response.headers.get('content-length'))>limit) {
    await response.body?.cancel()
    const retry = response.headers.get('retry-after')
    const limited = response.status===429 || (response.status===403 &&
      (retry || response.headers.get('x-ratelimit-remaining')==='0'))
    if (limited) throw failure('RATE_LIMITED',retryHint(response.headers))
    if (response.status===404) throw failure('NOT_FOUND')
    if ([401,403].includes(response.status)) throw failure('ACCESS_REQUIRED')
    if (!response.ok) throw failure('UPSTREAM_HTTP_'+response.status,retryHint(response.headers))
    throw failure(response.body ? 'RESPONSE_TOO_LARGE' : 'EMPTY_RESPONSE')
  }
  const pieces = []
  let bytes = 0
  for await (const chunk of response.body) {
    bytes += chunk.byteLength
    requireThat(bytes<=limit,'RESPONSE_TOO_LARGE')
    pieces.push(chunk)
  }
  requireThat(bytes>0,'EMPTY_RESPONSE')
  return Buffer.concat(pieces,bytes)
}

export async function get(url, {fetcher=fetch,limit=1024*1024,signal,timeout=12000,format='json'}={}) {
  const deadline = AbortSignal.timeout(timeout)
  const response = await fetcher(String(url),{
    method:'GET', credentials:'omit', redirect:'error',
    signal: signal ? AbortSignal.any([signal,deadline]) : deadline,
    headers:{accept:format==='json'?'application/json':'*/*','user-agent':'OneBigSkill/'+version+' (+https://github.com/half-programmer/one-big-skill)'}
  })
  const data = await readBytes(response,limit)
  if (format==='bytes') return data
  try {
    const str = new TextDecoder('utf-8',{fatal:true}).decode(data)
    return format==='json' ? JSON.parse(str) : str
  } catch { throw failure('INVALID_RESPONSE') }
}
