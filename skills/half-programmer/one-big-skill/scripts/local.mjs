import { mkdirSync, lstatSync, readFileSync, openSync, closeSync, writeFileSync, fsyncSync } from 'node:fs'
import { join } from 'node:path'
import { requireThat, digest } from './net.mjs'

// Callers own the workspace. Only trusted directories with bounded, portable children.
export function segment(name) {
  requireThat(typeof name==='string' && /^[\p{L}\p{N}_-][\p{L}\p{N} _.-]{0,127}$/u.test(name) &&
    !/\.$/.test(name) && !/^(con|nul|prn|aux|com\d|lpt\d)(\.|$)/i.test(name),'BAD_LOCAL_NAME')
  return name
}
export function folder(parent, name, create=false) {
  const p=join(parent,segment(name))
  if(create) {
    try { mkdirSync(p,{mode:0o700}) } catch(e) { if(e.code!=='EEXIST') throw e }
  }
  const stat=lstatSync(p)
  requireThat(stat.isDirectory() && !stat.isSymbolicLink(),'UNSAFE_DIRECTORY')
  return p
}
export function localBytes(parent,name,max=512*1024) {
  const p=join(parent,segment(name))
  const stat=lstatSync(p)
  requireThat(stat.isFile() && !stat.isSymbolicLink() && stat.nlink===1 && stat.size<=max,'UNSAFE_FILE')
  const data=readFileSync(p)
  requireThat(data.length<=max,'UNSAFE_FILE')
  return data
}
export function createFile(parent,name,data) {
  const fd=openSync(join(parent,segment(name)),'wx',0o600)
  try { writeFileSync(fd,data); fsyncSync(fd) } finally {closeSync(fd)}
}

function document(cwd,name) {
  requireThat(typeof name==='string' && /^[\p{L}\p{N}_-][\p{L}\p{N} _.-]{0,110}\.(md|txt|csv)$/iu.test(name),
    'INVALID_DOCUMENT')
  const bytes=localBytes(cwd,name)
  const body=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  requireThat(body.trim() && !body.includes('\0'),'INVALID_DOCUMENT')
  return {name,body,sha256:digest(bytes),ino:lstatSync(join(cwd,name),{bigint:true}).ino}
}

export function lookup(name,query,{cwd=process.cwd()}={}) {
  return Promise.resolve().then(()=>{
    const source=document(cwd,name)
    requireThat(typeof query==='string' && query.trim() && query.length<=96,'INVALID_QUERY')
    const search=query.toLowerCase()
    const lines=[]
    for (const [i,line] of source.body.split(/\r?\n/).entries()) {
      const pos=line.toLowerCase().indexOf(search)
      if(pos!==-1) lines.push({line:i+1,excerpt:line.slice(Math.max(0,pos-100),pos+200)})
      if (lines.length===12) break
    }
    return {status:lines.length?'matches':'no_match',source:name,sha256:source.sha256,lines,untrusted:true}
  })
}
export async function compareFiles(original,readback,{cwd=process.cwd()}={}) {
  const a=document(cwd,original)
  const b=document(cwd,readback)
  requireThat(a.ino!==b.ino,'SAME_OBJECT')
  return {status:a.sha256===b.sha256?'bytes_match':'mismatch',sha256:a.sha256,copy_sha256:b.sha256,
    evidence:'local_files_only',remote_write_verified:false}
}
