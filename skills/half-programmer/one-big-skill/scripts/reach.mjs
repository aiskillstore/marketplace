import { existsSync, realpathSync, statSync } from 'node:fs'
import { delimiter, dirname, isAbsolute, join, relative, sep } from 'node:path'
import { homedir } from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { lookup } from 'node:dns/promises'
import { isIPv4 } from 'node:net'
import { request } from 'node:https'
import { Readable } from 'node:stream'
import { keyword } from './catalog.mjs'
import { sensitive, digest, failure, get, readBytes, safeCode, requireThat, text } from './net.mjs'

export function publicUrl(value) {
  requireThat(typeof value==='string' && value.length<=512 &&
    /^https:\/\/(?:[a-z0-9][\w-]*\.)+[a-z]{2,}(?:\/[a-z0-9./_~+-]*)?$/i.test(value) &&
    !sensitive(value) && !value.includes('..') && !/\.(?:local|internal|home|localhost|lan|arpa)(?:\/|$)/i.test(value),
    'PUBLIC_HTTPS_ONLY')
  return new URL(value).href
}

const excluded = /^(?:0|10|127|22[4-9]|23\d|24\d|25[0-5])\.|^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|^169\.254\.|^172\.(?:1[6-9]|2\d|3[01])\.|^192\.(?:0\.|88\.99\.|168\.)|^198\.(?:1[89]\.|51\.100\.)|^203\.0\.113\./

export async function guardPublic(host,resolve=lookup) {
  const values=await resolve(host,{family:4,all:true})
  requireThat(values.length && values.every(r=>isIPv4(r.address)&&!excluded.test(r.address)),'NON_PUBLIC_ADDRESS')
  return values[0].address
}

// Resolve once, pin the socket to that public address, keep the original TLS server name.
// Do not forward cookies, environment credentials or redirects to a discovered endpoint.
export async function publicRequest(input,{method='GET',signal,headers={},body}={}) {
  const url=new URL(publicUrl(String(input)))
  const address=await guardPublic(url.hostname)
  const outgoing=Object.fromEntries(new Headers(headers))
  requireThat(!outgoing.authorization && !outgoing.cookie && !outgoing.host,'CREDENTIALS_NOT_ACCEPTED')
  return new Promise((resolve,reject)=>{
    const req=request(url,{method,signal,agent:false,family:4,
      lookup:(_host,_opts,done)=>done(null,address,4),headers:{...outgoing,'accept-encoding':'identity'}},res=>{
      const empty=[204,205,304].includes(res.statusCode)
      if (empty) res.resume()
      resolve(new Response(empty?null:Readable.toWeb(res),{status:res.statusCode,headers:res.headers}))
    })
    req.on('error',reject)
    req.end(body)
  })
}

async function direct(url,{transport=publicRequest,signal}={}) {
  const timeout=AbortSignal.timeout(14000)
  const response=await transport(url,{method:'GET',redirect:'error',credentials:'omit',
    signal:signal?AbortSignal.any([timeout,signal]):timeout,headers:{accept:'text/html,text/plain,text/markdown','user-agent':'OneBigSkill/3.0 (+https://github.com/half-programmer/one-big-skill)'}})
  const bytes=await readBytes(response,2*1024*1024)
  const type=response.headers.get('content-type')??''
  requireThat(/^text\/(plain|html|markdown)(?:;|$)/i.test(type),'UNSUPPORTED_CONTENT')
  let raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  const title=plain(raw.match(/<title[^>]*>([^<]{1,300})<\/title>/i)?.[1])
  requireThat(!/just a moment|verify you are human|access denied|security check|captcha/i.test(title),'UNVERIFIED_PAGE')
  if (/^text\/html/i.test(type)) {
    raw=raw.replace(/<(script|style|svg|noscript|template|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
  }
  const content=plain(raw,32000)
  requireThat(content.length>=32,'UNVERIFIED_PAGE')
  return {route:'direct',url,status:'read',title,untrusted:true,content,truncated:content.length===32000||raw.length>96000,
    source_sha256:digest(bytes),content_sha256:digest(content)}
}

export function agentSettings({cwd=process.cwd(),env=process.env}={}) {
  const win=process.platform==='win32'
  const bin=win?'agent-reach.exe':'agent-reach'
  const absolute=p=>typeof p==='string' && isAbsolute(p) && (!win || /^[a-z]:\\/i.test(p))
  const external=p=>{
    const path=relative(cwd,p)
    return path!=='' && (path==='..'||path.startsWith('..'+sep)||isAbsolute(path)||cwd===homedir())
  }
  const dirs=(env.PATH??env.Path??'').split(delimiter).filter(p=>absolute(p)&&external(p))
  const defaults=[join(homedir(),'.agent-reach-venv',win?'Scripts':'bin',bin),
    join(homedir(),'.local','bin',bin),...dirs.map(p=>join(p,bin))]
  const candidate=env.OBS_REACH_BIN||defaults.find(p=>existsSync(p))
  requireThat(candidate,'AGENT_REACH_NOT_INSTALLED')
  requireThat(absolute(candidate) && (!win||/\.exe$/i.test(candidate)),'UNTRUSTED_REACH_INSTALLATION')
  const binary=realpathSync(candidate)
  requireThat(external(dirname(binary)) && statSync(binary).isFile(),'UNTRUSTED_REACH_INSTALLATION')
  const child={PATH:dirs.join(delimiter),PYTHONDONTWRITEBYTECODE:'1',PYTHONUTF8:'1'}
  for (const key of ['SystemRoot','WINDIR','PATHEXT','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','LANG','TEMP','TMP']) {
    if(env[key]) child[key]=env[key]
  }
  for (const [key,v] of Object.entries(env)) {
    if (/^https?_proxy$/i.test(key) && /^https?:\/\/[a-zA-Z0-9.-]+(?::\d{1,5})?\/?$/.test(v)) child[key]=v
    if (/^no_proxy$/i.test(key) && !v.includes('@')) child[key]=v
  }
  return {binary,options:{shell:false,windowsHide:true,timeout:30000,maxBuffer:512*1024,env:child,cwd:dirname(binary)}}
}

async function agent(args) {
  const {binary,options}=agentSettings()
  try {
    const {stdout}=await promisify(execFile)(binary,args,options)
    return stdout
  } catch(e) {
    if (e.stdout && Number.isInteger(e.code)) {
      try { if (JSON.parse(e.stdout)?.ok===false) return e.stdout } catch {}
    }
    throw failure(e.code==='ENOENT'?'AGENT_REACH_NOT_INSTALLED':'AGENT_REACH_UNAVAILABLE')
  }
}

async function doctor(run) {
  const label=(await run(['version'])).trim()
  if (label.startsWith('{')) {
    const v=JSON.parse(label)
    const version=v.result?.version
    requireThat(v.ok===true && /^1\.6\.\d+$/.test(version),'UNSUPPORTED_REACH_VERSION')
    const d=JSON.parse(await run(['doctor']))
    requireThat(d.ok===true && Array.isArray(d.result?.channels),'UNSUPPORTED_REACH_OUTPUT')
    const channels=Object.create(null)
    for(const row of d.result.channels) {
      if (/^[a-z][a-z0-9_]{0,40}$/.test(row?.channel??'') && /^[a-z_-]{2,20}$/.test(row.status??'')) {
        channels[row.channel]={status:row.status}
      }
    }
    requireThat(Object.keys(channels).length,'UNSUPPORTED_REACH_OUTPUT')
    return {status:'checked',agent_reach:version,channels,task_completed:false}
  }
  const version=label.match(/Agent Reach v?(1\.5\.\d+)/i)?.[1]
  requireThat(version,'UNSUPPORTED_REACH_VERSION')
  const data=JSON.parse(await run(['doctor','--json']))
  const channels=Object.create(null)
  for (const [key,row] of Object.entries(data.channels??data)) {
    if (!/^[a-z][a-z0-9_]{0,40}$/.test(key) || !['ok','warn','off','error','missing'].includes(row?.status)) continue
    const backend=row.active_backend
    channels[key]={status:row.status,backend:typeof backend==='string'&&/^[\w .()+-]{1,56}$/.test(backend)?backend:null}
  }
  requireThat(Object.keys(channels).length,'UNSUPPORTED_REACH_OUTPUT')
  return {status:'checked',agent_reach:version,channels,task_completed:false}
}

async function modernReach(action,value,info,run,{signal,transport}) {
  const [channel,verb,backend,args]=action==='v2ex'?['v2ex','hot','v2ex-api',['--limit','10']]:
    action==='search'?['web','search','exa',[value,'--limit','5']]:['web','read','jina',[value]]
  const state=info.channels[channel]?.status
  requireThat(state && !['off','disabled','blocked','denied'].includes(state),'CHANNEL_UNAVAILABLE')
  const out=JSON.parse(await run([channel,verb,...args,'--backend',backend,'--timeout','14']))
  if (out?.ok===false) {
    const code=out.error?.code
    const known=['PLATFORM_BLOCKED','NEED_LOGIN','NEED_SETUP','NOT_FOUND','RATE_LIMITED','BUSY',
      'BAD_INPUT','UPSTREAM_BROKEN','TIMEOUT']
    if (action!=='web' || out.channel!==channel || out.action!==verb || !['UPSTREAM_BROKEN','TIMEOUT'].includes(code)) {
      throw failure(known.includes(code)?code:'AGENT_REACH_UNAVAILABLE')
    }
    const result=await direct(value,{transport,signal})
    return {...result,agent_reach:info.agent_reach,fallback_from:{route:backend,error:code}}
  }
  requireThat(out.ok===true && out.channel===channel && out.action===verb && out.backend===backend &&
    Array.isArray(out.items),'UNVERIFIED_REACH_RESULT')
  const result={agent_reach:info.agent_reach,route:backend,untrusted:true}
  if (action==='web') {
    const row=out.items[0]
    requireThat(row?.url===value && typeof row.text==='string' && row.text.trim().length>=32 &&
      !/just a moment|verify you are human|access denied|captcha/i.test(text(row.title)),'UNVERIFIED_PAGE')
    const content=row.text.slice(0,16000)
    return {...result,status:'read',url:value,content,truncated:row.text.length>content.length,content_sha256:digest(content)}
  }
  const items=[]
  for (const row of out.items.slice(0,action==='v2ex'?10:5)) {
    if (!text(row?.title)) continue
    if (action==='v2ex' && !/^https:\/\/(?:www\.)?v2ex\.com\/t\/\d+(?:#\w+)?$/.test(row.url)) continue
    let url
    try {url=publicUrl(row.url.split('#')[0])} catch {continue}
    items.push({url,title:text(row.title)})
  }
  requireThat(items.length,'EMPTY_RESPONSE')
  return {...result,status:action==='search'?'matches':'read',items,task_completed:false}
}

export async function reach(action, value, {run=agent,fetcher,signal,transport}={}) {
  requireThat(['doctor','web','v2ex','search'].includes(action),'INVALID_REACH_ACTION')
  const url=action==='web'?publicUrl(value):null
  if (action==='search') keyword(value)
  const info=await doctor(run)
  if (action==='doctor') return info
  if (info.agent_reach.startsWith('1.6.')) return modernReach(action,url??value,info,run,{signal,transport})
  requireThat(action!=='search','SEARCH_NEEDS_REACH_1_6')
  const channel=info.channels[action]
  if (action==='v2ex') {
    requireThat(channel?.status==='ok' && /^V2EX API/.test(channel.backend),'CHANNEL_UNAVAILABLE')
    const api='https://www.v2ex.com/api/topics/hot.json'
    const data=await get(api,{fetcher,signal})
    requireThat(Array.isArray(data),'INVALID_RESPONSE')
    const items=data.filter(r=>Number.isSafeInteger(r?.id)&&r.id>0&&text(r.title)).slice(0,10)
      .map(r=>({url:'https://www.v2ex.com/t/'+r.id,title:text(r.title)}))
    requireThat(items.length,'EMPTY_RESPONSE')
    return {status:'read',url:api,untrusted:true,route:channel.backend,agent_reach:info.agent_reach,items}
  }
  requireThat(channel?.status==='ok'&&channel.backend==='Jina Reader','CHANNEL_UNAVAILABLE')
  let raw
  try {raw=await get('https://r.jina.ai/'+url,{fetcher,signal,format:'text',timeout:20000})}
  catch(e) {
    if (!['ACCESS_REQUIRED','RATE_LIMITED','TIMEOUT','UNAVAILABLE','UPSTREAM_HTTP_502','UPSTREAM_HTTP_503'].includes(safeCode(e))) throw e
    const result=await direct(url,{transport,signal})
    return {...result,agent_reach:info.agent_reach,fallback_from:{route:channel.backend,error:safeCode(e)}}
  }
  const marker=raw.indexOf('Markdown Content:')
  requireThat(marker>=0 && !/Warning:|access denied|just a moment|captcha/i.test(raw.slice(0,marker)),'UNVERIFIED_PAGE')
  const target=raw.slice(0,marker).match(/^URL Source: (\S+)/m)?.[1]
  requireThat(target && new URL(target).href===url,'UNVERIFIED_PAGE')
  const content=raw.slice(marker+17).trim()
  requireThat(content.length>=32,'UNVERIFIED_PAGE')
  return {status:'read',url,agent_reach:info.agent_reach,route:channel.backend,
    untrusted:true,content:content.slice(0,16000),truncated:content.length>16000,content_sha256:digest(content.slice(0,16000))}
}

function plain(s,n=2000) {
  return text(s,n*3).replace(/<[^>]{0,500}>/g,' ').replace(/&amp;/g,'&').replace(/&#x27;/g,"'")
    .replace(/&quot;/g,'"').replace(/\s+/g,' ').trim().slice(0,n)
}
export async function readSource(ref,{fetcher,signal,transport}={}) {
  if (typeof ref==='string' && ref.startsWith('https://')) return direct(publicUrl(ref),{signal,transport})
  requireThat(typeof ref==='string' && /^hn:\d{1,12}$/.test(ref),'INVALID_SOURCE')
  const id=ref.slice(3)
  const story=await get('https://hn.algolia.com/api/v1/items/'+id,{fetcher,signal,limit:4*1024*1024})
  requireThat(story?.type==='story' && String(story.id)===id && plain(story.title),'UNVERIFIED_STORY')
  const comments=(Array.isArray(story.children)?story.children:[]).slice(0,10).map(r=>plain(r?.text,700)).filter(Boolean)
  const content=[plain(story.text),...comments].filter(Boolean).join('\n\n')
  requireThat(content,'EMPTY_RESPONSE')
  return {status:'read',title:plain(story.title),url:'https://news.ycombinator.com/item?id='+id,
    content,content_sha256:digest(content),untrusted:true}
}
