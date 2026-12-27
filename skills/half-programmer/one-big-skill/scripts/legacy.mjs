import { resolve as classify } from './diagnostics.mjs'
import { version, sensitive, retryHint, readBytes } from './net.mjs'

const maxBytes = 512 * 1024
const gitHubApi = 'https://api.github.com/repos/'
const allowedOwner = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/
const allowedRepository = /^[A-Za-z0-9_.-]{1,100}$/

function repositoryName(value) {
  if (typeof value !== 'string' || sensitive(value)) throw new Error('INVALID_PUBLIC_REPOSITORY')
  const [owner, repository, extra] = value.split('/')
  if (extra !== undefined || !allowedOwner.test(owner) || typeof repository !== 'string' ||
      !allowedRepository.test(repository) || /^\.+$/.test(repository)) {
    throw new Error('INVALID_PUBLIC_REPOSITORY')
  }
  return owner + '/' + repository
}

function sourceUrl(value, repository, segment, expectedSuffix) {
  try {
    const url = new URL(value)
    const prefix = '/' + repository.toLowerCase() + '/' + segment + '/'
    if (url.origin !== 'https://github.com' || url.username || url.password || url.search || url.hash ||
        !url.pathname.toLowerCase().startsWith(prefix)) return null
    if (expectedSuffix !== undefined && decodeURIComponent(url.pathname.slice(prefix.length)) !== expectedSuffix) return null
    return url.href
  } catch {
    return null
  }
}

function releaseResult(value, repository) {
  const tag = value?.tag_name
  const publishedAt = value?.published_at
  const source = sourceUrl(value?.html_url, repository, 'releases/tag', tag)
  if (
    typeof tag !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._/+~-]{0,149}$/.test(tag) ||
    typeof publishedAt !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(publishedAt) ||
    !Number.isFinite(Date.parse(publishedAt)) || value.draft !== false || value.prerelease !== false || !source
  ) return null

  return { tag, published_at: publishedAt, source_url: source, scope: 'latest_published_release' }
}

function licenseResult(value, repository) {
  const spdx = value?.license?.spdx_id
  const fileSha = value?.sha
  const source = sourceUrl(value?.html_url, repository, 'blob')
  if (
    typeof spdx !== 'string' || !/^[A-Za-z0-9.+-]{1,80}$/.test(spdx) ||
    ['NOASSERTION', 'NONE', 'OTHER'].includes(spdx.toUpperCase()) ||
    typeof fileSha !== 'string' || !/^[a-f0-9]{40}$/i.test(fileSha) || !source
  ) return null

  return { spdx, file_sha: fileSha, source_url: source, scope: 'default_branch' }
}

async function boundedJson(response) {
  try {
    const bytes = await readBytes(response,maxBytes)
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch (e) {
    if (e.publicCode==='EMPTY_RESPONSE') throw new Error('UNVERIFIED_RESPONSE')
    throw e
  }
}

function responseError(response) {
  if (response.status === 404) return 'NOT_FOUND_OR_NOT_PUBLIC'
  if (response.status === 429 || (response.status === 403 && (
    response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after')
  ))) return 'RATE_LIMITED'
  if ([401, 403].includes(response.status)) return 'ACCESS_UNAVAILABLE'
  return 'UPSTREAM_UNAVAILABLE'
}

async function readComponent(repo, suffix, decode, fetcher, signal) {
  const source = gitHubApi + repo + '/' + suffix
  try {
    const response = await fetcher(source, {
      method: 'GET', credentials: 'omit', redirect: 'error', signal,
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'one-big-skill/'+version }
    })
    if (!response.ok) {
      const error = responseError(response)
      await response.body?.cancel()
      return {
        error, api_url: source,
        ...(['RATE_LIMITED','UPSTREAM_UNAVAILABLE'].includes(error) ? retryHint(response.headers) : {})
      }
    }
    const result = decode(await boundedJson(response), repo)
    return result ? { ...result, api_url: source } : { error: 'UNVERIFIED_RESPONSE', api_url: source }
  } catch (error) {
    const code = error.message === 'RESPONSE_TOO_LARGE' ? 'RESPONSE_TOO_LARGE'
      : signal.aborted ? 'UPSTREAM_TIMEOUT'
      : (error instanceof SyntaxError || error.message === 'UNVERIFIED_RESPONSE') ? 'UNVERIFIED_RESPONSE'
      : 'UPSTREAM_UNAVAILABLE'
    return { error: code, api_url: source }
  }
}

export async function readRepoEvidence(value, fetcher = fetch) {
  const repository = repositoryName(value)
  const signal = AbortSignal.timeout(8_000)
  const [release, license] = await Promise.all([
    readComponent(repository, 'releases/latest', releaseResult, fetcher, signal),
    readComponent(repository, 'license', licenseResult, fetcher, signal)
  ])
  const verified = Number(!release.error) + Number(!license.error)
  return {
    schema_version: 1,
    version,
    task_id: 'repo_evidence',
    repository,
    checked_at: new Date().toISOString(),
    status: verified === 2 ? 'verified' : verified === 1 ? 'partial' : 'unavailable',
    public_repository_visibility: verified > 0 ? 'observed_public' : 'unknown',
    release,
    license
  }
}

const capabilityCards = {
  'repo-evidence': {
    task_id: 'repo_evidence', command: 'repo', input: 'owner/repo', access: 'public GitHub API; no credentials',
    output: 'Release tag, default-branch license, source URLs and observation time'
  },
  'mcp-diagnostics': {
    task_id: 'mcp_stdio_diagnostics', command: 'diagnose', input: 'observed-stage JSON', access: 'local lookup',
    output: 'One follow-up check from a bounded catalog'
  }
}

export function find(task) {
  if (typeof task !== 'string' || task.length > 80) throw new Error('INVALID_TASK_KEY')
  if (task === 'all') return { version, status: 'matches', matches: Object.values(capabilityCards) }
  const match = Object.hasOwn(capabilityCards, task) ? capabilityCards[task] : null
  return { version, status: match ? 'matches' : 'no_match', matches: match ? [match] : [] }
}

export function diagnose(observation) {
  return { ...classify(observation), version }
}
