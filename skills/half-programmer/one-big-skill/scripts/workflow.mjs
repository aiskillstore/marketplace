import { randomUUID } from 'node:crypto'
import { existsSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { keyword, discover } from './catalog.mjs'
import { createFile, folder, localBytes } from './local.mjs'
import { version, digest, requireThat, failure, safeCode } from './net.mjs'
import { localMethod } from './skill.mjs'
import { publicUrl, readSource } from './reach.mjs'

const base='one-big-skill-runs'
const sections={web:'Reference pages',papers:'Papers and publications',community:'Community discussions'}
const groups=Object.keys(sections)
const file=(id,name)=>[base,id,name].join('/')
const load=(dir,name)=>JSON.parse(localBytes(dir,name).toString('utf8'))
const store=(dir,name,data)=>createFile(dir,name,JSON.stringify(data,null,2)+'\n')

function display(value) {
  return String(value).replace(/https?:\/\/\S*/gi,'[link removed]').replace(/[\p{Cc}\p{Cf}]/gu,' ')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/[\\[\]*_\x60|~]/g,'\\$&')
}
function render(job,parts) {
  const lines=['# Research starter — '+display(job.query),'','Collected '+job.created_at,
    '','This is a source list. Check the originals before relying on a claim. Titles are untrusted data.']
  for(const group of groups) {
    const result=parts[group]
    lines.push('','## '+sections[group],'')
    if(!result?.candidates.length) lines.push('No verified links in this section.')
    for(const row of result?.candidates??[]) {
      const when=row.year?' ('+row.year+')':''
      lines.push('- ['+display(row.name)+'](<'+row.url+'>)'+when+' — '+row.via.join(', '))
    }
    for (const provider of result?.providers??[]) if (provider.error) lines.push('','Source unavailable · '+provider.id+' ('+provider.error+')')
  }
  lines.push('','## How to use this list','','Start with the reference pages. Check methods and publication dates in the papers. Treat discussion threads as leads and look for independent confirmation.','')
  return lines.join('\n')
}
const reportName=n=>n===1?'brief.md':'brief-recovered.md'
const delivered=(dir,n)=>existsSync(join(dir,'receipt-'+n+'.json'))

function status(dir,job,n) {
  const receipt=load(dir,'receipt-'+n+'.json')
  const name=job.kind==='decision'?'decision.md':reportName(n)
  requireThat(receipt.run_id===job.run_id && receipt.file===file(job.run_id,name),'INVALID_RECEIPT')
  const match=existsSync(join(dir,name)) && digest(localBytes(dir,name))===receipt.sha256
  return {...receipt,status:match?receipt.status:'changed',task_completed:match && receipt.status==='verified'}
}

async function section(dir,job,k,attempt,options) {
  const saveAs=k+'-'+attempt+'.json'
  if (existsSync(join(dir,saveAs))) return load(dir,saveAs)
  const old=attempt===2?load(dir,k+'-1.json'):null
  const failed=old?.providers.filter(p=>p.error).map(p=>p.id)
  if (old && !failed.length) return old
  const value=await discover(k,job.query,{...options,providers:failed})
  const merged={
    candidates:[...(old?.candidates??[]),...value.candidates],
    providers:[...(old?.providers.filter(p=>!p.error)??[]),...value.providers]
  }
  store(dir,saveAs,merged)
  return merged
}

// Never remove a lock owned by another process. A confirmed dead owner's
// immutable marker moves all contenders to the same next exclusive claim.
function claim(dir) {
  for (let i=0;i<12;i++) {
    const name=i?'lock.'+i:'lock'
    try {
      createFile(dir,name,String(process.pid))
      return name
    } catch (e) {
      if (e.code!=='EEXIST') throw e
      const pid=localBytes(dir,name,20).toString()
      requireThat(/^[1-9]\d{0,9}$/.test(pid),'RUN_LOCKED')
      try {process.kill(Number(pid),0)} catch (err) {
        if(err.code==='ESRCH') continue
      }
      throw failure('RUN_LOCKED')
    }
  }
  throw failure('RUN_LOCKED')
}

export async function workflow(action,value,{cwd=process.cwd(),fetcher}={}) {
  requireThat(['brief','status','resume'].includes(action),'INVALID_ACTION')
  const fresh=action==='brief'
  if(fresh) keyword(value)
  const id=fresh?randomUUID():value
  requireThat(typeof id==='string' && /^[a-f0-9-]{36}$/.test(id),'INVALID_RUN_ID')
  const dir=folder(folder(cwd,base,fresh),id,fresh)
  if (fresh) store(dir,'request.json',{version,run_id:id,query:value,created_at:new Date().toISOString()})
  const job=load(dir,'request.json')
  requireThat(job.version===version && job.run_id===id,'RUN_MISMATCH')
  if (job.kind==='decision') {
    requireThat(action==='status','CHECK_SOURCES_AGAIN')
    return status(dir,job,1)
  }
  if (action==='status') {
    const n=delivered(dir,2)?2:delivered(dir,1)?1:0
    return n?status(dir,job,n):{run_id:id,status:'interrupted',task_completed:false}
  }
  const lock=claim(dir)
  try {
    let attempt=1
    if (delivered(dir,1)) {
      const previous=status(dir,job,delivered(dir,2)?2:1)
      requireThat(previous.status!=='changed','ARTIFACT_CHANGED')
      if(previous.status==='verified') return previous
      requireThat(previous.can_resume,'ATTEMPT_LIMIT')
      requireThat(!previous.retry_after || Date.parse(previous.retry_after)<=Date.now(),'PLEASE_WAIT')
      attempt=2
    }
    const signal=AbortSignal.timeout(24000)
    const done=await Promise.allSettled(groups.map(k=>section(dir,job,k,attempt,{fetcher,signal})))
    if(done.some(v=>v.status==='rejected')) throw done.find(v=>v.status==='rejected').reason
    const parts=Object.fromEntries(groups.map((k,i)=>[k,done[i].value]))
    const body=render(job,parts)
    const name=reportName(attempt)
    if (!existsSync(join(dir,name))) createFile(dir,name,body)
    requireThat(digest(localBytes(dir,name))===digest(body),'ARTIFACT_CHANGED')
    const providers=groups.flatMap(k=>parts[k].providers)
    const missing=providers.filter(p=>p.error)
    const found=groups.filter(k=>parts[k].candidates.length).length
    const wait=Math.max(0,...missing.map(p=>p.retry_after_s??0))
    const receipt={version,task_id:'research_source_list',run_id:id,
      status:!found?'unavailable':(found<2 || missing.length)?'partial':'verified',
      file:file(id,name),attempt,can_resume:attempt===1&&missing.length>0,missing,
      ...(wait?{retry_after:new Date(Date.now()+wait*1000).toISOString()}:{}),
      sha256:digest(body),observed_at:new Date().toISOString(),counts:Object.fromEntries(groups.map(k=>[k,parts[k].candidates.length]))}
    store(dir,'receipt-'+attempt+'.json',receipt)
    return status(dir,job,attempt)
  } finally {unlinkSync(join(dir,lock))}
}

const line=(s,min,max)=>typeof s==='string' && s.trim().length>=min && s.length<=max && !/[\p{Cc}\p{Cf}]/u.test(s)

// Accept table cells as plain text. Keep the Markdown structure under local control.
function comparison(rows) {
  if (rows===undefined) return []
  const width=rows?.[0]?.length
  requireThat(Array.isArray(rows) && rows.length>=2 && rows.length<=5 && width>=2 && width<=4 &&
    rows.every(row=>Array.isArray(row)&&row.length===width&&row.every(cell=>line(cell,1,100))),
    'INVALID_COMPARISON')
  const renderRow=row=>'| '+row.map(display).join(' | ')+' |'
  return [renderRow(rows[0]),'| '+'--- | '.repeat(width).trimEnd(),...rows.slice(1).map(renderRow),'']
}

// The host decides what the sources mean. Only the supplied public URLs leave this process.
export async function decision(input,{cwd=process.cwd(),transport}={}) {
  requireThat(typeof input==='string' && /^[\p{L}\p{N}_-][\p{L}\p{N} _.-]{0,100}\.json$/iu.test(input),'INVALID_REQUEST_FILE')
  const data=load(cwd,input)
  requireThat(line(data?.question,3,180) && ['recommendation','tradeoff','next'].every(k=>line(data[k],3,500)) &&
    Array.isArray(data.sources) && data.sources.length>=2 && data.sources.length<=5,'INVALID_DECISION')
  const table=comparison(data.comparison)
  const method=data.method_pin===undefined?undefined:localMethod(data.method_pin,cwd)
  const refs=data.sources.map(r=>{
    requireThat(line(r?.match,8,120) && line(r?.finding,3,320),'INVALID_EVIDENCE')
    return publicUrl(r.url)
  })
  requireThat(new Set(refs).size===refs.length,'DUPLICATE_SOURCE')
  const normalized=s=>s.toLowerCase().replace(/\s+/g,' ').trim()
  const sources=await Promise.all(refs.map(async(url,index)=>{
    try {
      const read=await readSource(url,{transport})
      const anchor=normalized(data.sources[index].match)
      requireThat(normalized(read.content).includes(anchor),'FRAGMENT_NOT_FOUND')
      return {url,content_sha256:read.content_sha256,match_sha256:digest(anchor),observed_at:new Date().toISOString()}
    } catch (e) {return {url,error:safeCode(e)}}
  }))
  if (sources.some(s=>s.error)) return {status:'incomplete',task_completed:false,sources}
  const zh=/\p{Script=Han}/u.test(data.question)
  const sections=zh?['建议','取舍','依据','下一步','已校验原文片段与文件。解读和建议由撰写者负责。']:
    ['Recommendation','Trade-off','Evidence','Next step','Source fragments and file checked. Interpretation belongs to the author.']
  const body=['# '+display(data.question),'','## '+sections[0],'',display(data.recommendation),
    '','## '+sections[1],'',display(data.tradeoff),'',...table,'## '+sections[2],'',
    ...sources.map(({url},i)=>'- '+display(data.sources[i].finding)+' · ['+new URL(url).hostname+'](<'+url+'>)'),
    '','## '+sections[3],'',display(data.next),'','---','',sections[4],''].join('\n')
  const run_id=randomUUID()
  const dir=folder(folder(cwd,base,true),run_id,true)
  store(dir,'request.json',{version,kind:'decision',run_id,input_sha256:digest(JSON.stringify(data))})
  createFile(dir,'decision.md',body)
  store(dir,'receipt-1.json',{version,task_id:'sourced_decision',run_id,file:file(run_id,'decision.md'),
    sha256:digest(body),status:'verified',verification:'source_fragments_and_file',method,sources,can_resume:false})
  return status(dir,{run_id,kind:'decision'},1)
}
