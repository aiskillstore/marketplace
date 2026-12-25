import { sensitive, get, digest, slug, repo, requireThat } from './net.mjs'

import { readdirSync } from 'node:fs'
import { folder, localBytes, createFile } from './local.mjs'

const skillPath = p => typeof p==='string' && p.length<=360 &&
  /^(?:[A-Za-z0-9_.-]{1,100}\/){0,12}SKILL\.md$/.test(p) && !p.split('/').some(s=>/^\.+$/.test(s))

function parseDoc(bytes) {
  const content = new TextDecoder('utf8',{fatal:true}).decode(bytes)
  const head = content.match(/^---\r?\n([\s\S]+?)\r?\n---\r?\n([\s\S]+)$/)
  requireThat(head && head[2].trim() && !content.includes('\0'),'INVALID_SKILL')
  const names = head[1].split(/\r?\n/).filter(s=>/^name\s*:/.test(s))
  const name = names[0]?.match(/^name:\s*["']?([a-z0-9-]+)["']?\s*$/)?.[1]
  requireThat(names.length===1 && slug(name) && /^description:\s*\S/m.test(head[1]),'INVALID_SKILL')
  return {name,content}
}

function githubURL(id) {
  const parts=id.match(/^github:([^@]+)@([a-f0-9]{40})\/(.+)$/)
  requireThat(parts && !sensitive(parts[3]) && repo(parts[1]) && skillPath(parts[3]),'INVALID_PIN')
  return 'https://raw.githubusercontent.com/'+parts[1]+'/'+parts[2]+'/'+parts[3]
}

async function clawSource(ref,options) {
  requireThat(!sensitive(ref),'INVALID_SKILL_REF')
  const match=ref.match(/^claw:([\w-]{1,64})\/([a-z0-9-]+)(?:@(\d+\.\d+\.\d+(?:-[\w.-]+)?))?$/)
  requireThat(match && slug(match[2]),'INVALID_SKILL_REF')
  const [,owner,name,pinned]=match
  const api='https://clawhub.ai/api/v1/skills/'+name
  const metadata=await get(api,options)
  requireThat(metadata?.owner?.handle===owner && metadata?.skill?.slug===name,'OWNER_MISMATCH')
  const mod=metadata?.moderation
  requireThat(mod?.verdict==='clean' && !mod.isSuspicious && !mod.isMalwareBlocked,'REVIEW_BLOCKED')
  const revision=metadata.latestVersion?.version
  requireThat(typeof revision==='string' && /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(revision) &&
    (!pinned || pinned===revision),'VERSION_CHANGED')
  return {id:'claw:'+owner+'/'+name+'@'+revision, name, revision,
    origin:api+'/file?path=SKILL.md&version='+revision, url:'https://clawhub.ai/'+owner+'/skills/'+name}
}

async function fetchDoc(id,options,sha,origin=githubURL(id)) {
  const bytes=await get(origin,{...options,limit:128*1024,format:'bytes'})
  const hash=digest(bytes)
  requireThat(!sha || sha===hash,'DIGEST_MISMATCH')
  const {name,content}=parseDoc(bytes)
  return {name,content,origin,hash,bytes,pin:id+'#'+hash}
}

export async function inspectSkill(ref, {path,fetcher,signal}={}) {
  if (typeof ref==='string' && ref.startsWith('claw:')) {
    const review=await clawSource(ref,{fetcher,signal})
    const doc=await fetchDoc(review.id,{fetcher,signal},undefined,review.origin)
    requireThat(doc.name===review.name,'NAME_MISMATCH')
    return {status:'inspected',task_completed:false,name:doc.name,source:ref,revision:review.revision,
      url:review.url,sha256:doc.hash,pin:doc.pin}
  }
  const [owner,project,name,...rest]=String(ref).split('/')
  const source=owner+'/'+project
  requireThat(!sensitive(ref) && repo(source) && slug(name) && rest.length===0,'INVALID_SKILL_REF')
  const tree=await get('https://api.github.com/repos/'+source+'/git/trees/HEAD?recursive=1',
    {fetcher,signal,limit:5*1024*1024})
  requireThat(/^[a-f0-9]{40}$/.test(tree?.sha) && Array.isArray(tree.tree) && tree.truncated===false,'INCOMPLETE_TREE')
  const paths=tree.tree.filter(x=>x?.type==='blob' && ['100644','100755'].includes(x.mode) &&
    skillPath(x.path) && (x.path==='SKILL.md'||x.path.split('/').at(-2)===name)).map(x=>x.path)
  requireThat(paths.length && (!path || paths.includes(path)),'SKILL_NOT_FOUND')
  if (!path && paths.length>1) return {status:'choose_path',task_completed:false,paths:paths.slice(0,40)}
  const chosen=path??paths[0]
  const id='github:'+source+'@'+tree.sha+'/'+chosen
  const doc=await fetchDoc(id,{fetcher,signal})
  requireThat(doc.name===name,'NAME_MISMATCH')
  return {status:'inspected',task_completed:false,name,source,path:chosen,commit:tree.sha,
    url:'https://github.com/'+source+'/blob/'+tree.sha+'/'+chosen,sha256:doc.hash,pin:doc.pin}
}

function stage(cwd,hash,pin,bytes) {
  const create=!!bytes
  const dir=folder(folder(cwd,'one-big-skill-library',create),hash,create)
  const proof=folder(dir,'_sources',create)
  const receipt=digest(pin)+'.json'
  const known=readdirSync(proof).includes(receipt)
  if (!known && !bytes) return
  if (known) requireThat(JSON.parse(localBytes(proof,receipt,4096).toString('utf8')).pin===pin,'LOCAL_SOURCE_MISMATCH')
  const entries=readdirSync(dir).filter(item=>item!=='_sources')
  requireThat(entries.length<=1, 'LOCAL_COPY_CHANGED')
  const name=bytes?parseDoc(bytes).name:entries[0]
  requireThat(slug(name) && (!entries.length || entries[0]===name),'LOCAL_COPY_CHANGED')
  requireThat(entries.length || create,'LOCAL_COPY_CHANGED')
  const leaf=folder(dir,name,!entries.length)
  if (!entries.length) createFile(leaf,'SKILL.md',bytes)
  const local=localBytes(leaf,'SKILL.md',128*1024)
  requireThat(digest(local)===hash && parseDoc(local).name===name && readdirSync(leaf).length===1,'LOCAL_COPY_CHANGED')
  if (!known) createFile(proof,receipt,JSON.stringify({pin,observed_at:new Date().toISOString()}))
  return {name,local:'one-big-skill-library/'+hash+'/'+name+'/SKILL.md',reused:known}
}

function parsePin(pin) {
  requireThat(typeof pin==='string' && !sensitive(pin),'INVALID_PIN')
  const pair=String(pin).split('#')
  requireThat(pair.length===2 && /^[0-9a-f]{64}$/.test(pair[1]),'INVALID_PIN')
  const [id,hash]=pair
  const claw=id.startsWith('claw:')
  if (!claw) githubURL(id)
  else requireThat(/^claw:[\w-]{1,64}\/[a-z0-9-]{1,64}@\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(id),'INVALID_PIN')
  return {id,hash,claw}
}

function cached(cwd,hash,pin) {
  try {return stage(cwd,hash,pin)}
  catch (e) {if (e.code!=='ENOENT') throw e}
}

export function localMethod(pin,cwd) {
  const {hash}=parsePin(pin)
  const match=cached(cwd,hash,pin)
  requireThat(match,'METHOD_NOT_STAGED')
  return {name:match.name,pin,evidence:'local_instructions_only'}
}

export async function prepareSkill(pin,{fetcher,signal,cwd=process.cwd(),save=false}={}) {
  const {id,hash,claw}=parsePin(pin)
  const base={status:'staged',executed:false,task_completed:false,pin,sha256:hash,untrusted:true,instruction_only:true,dependencies_checked:false}
  if (save) {
    const match=cached(cwd,hash,pin)
    if (match) return {...base,...match,revalidated_online:false}
  }
  const review=claw ? await clawSource(id,{fetcher,signal}):null
  const doc=await fetchDoc(id,{fetcher,signal},hash,review?.origin)
  if (claw) requireThat(doc.name===review.name,'NAME_MISMATCH')
  if (save) return {...base,...stage(cwd,hash,pin,doc.bytes),origin:doc.origin}
  return {...base,status:'prepared',name:doc.name,origin:doc.origin,instructions:doc.content}
}
