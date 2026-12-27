import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { folder, createFile, localBytes } from './local.mjs'
import { sensitive, digest, get, readBytes, requireThat, text, safeCode } from './net.mjs'
import { publicRequest, publicUrl } from './reach.mjs'
import { keyword } from './catalog.mjs'

const taskId = v=>typeof v==='string' && !sensitive(v) && /^[a-z0-9][a-z0-9._:-]{0,127}$/i.test(v)
function output(parts) {
  return (Array.isArray(parts)?parts:[]).map(p=>p?.text).filter(t=>typeof t==='string').join('\n').trim()
}
function taskResponse(result,id) {
  const task=result?.task ?? result
  const base={task_completed:false,untrusted:true}
  if (!id && result?.message && output(result.message.parts)) {
    const message=output(result.message.parts)
    return {...base,status:'returned',content:message.slice(0,16000),truncated:message.length>16000}
  }
  requireThat(taskId(task?.id) && (!id || task.id===id),'TASK_MISMATCH')
  const state=task.status?.state
  const receipt={...base,id:task.id}
  if (state==='TASK_STATE_COMPLETED') {
    const content=(Array.isArray(task.artifacts)?task.artifacts:[]).map(a=>output(a?.parts)).filter(Boolean).join('\n')
    return content?{...receipt,status:'returned',content:content.slice(0,16000),truncated:content.length>16000}:
      {...receipt,status:'incomplete',error:'NO_ARTIFACT'}
  }
  if (['TASK_STATE_WORKING','TASK_STATE_SUBMITTED'].includes(state)) return {...receipt,status:'working'}
  if (['TASK_STATE_INPUT_REQUIRED','TASK_STATE_AUTH_REQUIRED'].includes(state)) {
    return {...receipt,status:'blocked',reason:state}
  }
  return {...receipt,status:'failed',error:'REMOTE_TASK_FAILED'}
}

const ledger='one-big-skill-delegations'
function remembered(dir,key) {
  const intent=JSON.parse(localBytes(dir,key+'.json',2048).toString('utf8'))
  requireThat(intent.key===key && taskId(intent.message_id),'INVALID_RECEIPT')
  const known=existsSync(join(dir,key+'.result.json'))?
    JSON.parse(localBytes(dir,key+'.result.json',2048).toString('utf8')):null
  if (known?.status==='returned' && !known.id && /^[a-f0-9]{64}$/.test(known.content_sha256)) {
    return {status:'returned',message_id:intent.message_id,content_sha256:known.content_sha256,
      truncated:known.truncated,receipt:ledger+'/'+key+'.json',task_completed:false,replayed:false,
      recovery:'The reply was received. Only its digest was saved. Consult the original response.'}
  }
  return {status:known?.id?'check_status':'unknown_outcome',id:known?.id,message_id:intent.message_id,
    receipt:ledger+'/'+key+'.json',task_completed:false,replayed:false,
    recovery:'Consult the original task or message. This request was not resent.'}
}

// Host configuration is separate from all discovered cards and task input.
export async function delegate(action,value,{endpoint,approved=false,transport,cwd=process.cwd()}={}) {
  requireThat(typeof endpoint==='string' && endpoint.length>0,'A2A_ENDPOINT_REQUIRED')
  requireThat(['card','send','status','receipt'].includes(action),'INVALID_AGENT_ACTION')
  if (action==='send') {requireThat(approved===true,'DELEGATION_NOT_APPROVED');keyword(value)}
  if (action==='status') requireThat(taskId(value),'INVALID_TASK_ID')
  if (action==='receipt') keyword(value)
  const local=/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}\/[\w/-]+$/.test(endpoint)
  if (!local) publicUrl(endpoint)
  const send=action==='send'
  const key=digest(JSON.stringify([endpoint,value]))
  const dir=send||action==='receipt'?folder(cwd,ledger,send):null
  if (dir && (action==='receipt' || existsSync(join(dir,key+'.json')))) return remembered(dir,key)
  const request=transport??(local?fetch:publicRequest)
  const signal=AbortSignal.timeout(18000)
  const card=await get(new URL('/.well-known/agent-card.json',endpoint),{fetcher:request,signal,limit:128*1024})
  requireThat(Array.isArray(card?.supportedInterfaces) && card.supportedInterfaces.some(r=>
    r?.url===endpoint && r.protocolVersion==='1.0' && r.protocolBinding==='JSONRPC'),'INTERFACE_MISMATCH')
  requireThat(Array.isArray(card.skills) && card.skills.length && text(card.name),'INVALID_AGENT_CARD')
  if(action==='card') return {status:'inspected',name:text(card.name),untrusted:true,task_completed:false,
    skills:card.skills.slice(0,30).map(s=>({name:text(s?.name),description:text(s?.description)}))}
  const id=randomUUID()
  const rpc=send?{method:'SendMessage',params:{message:{role:'ROLE_USER',messageId:randomUUID(),parts:[{text:value}]}}}:
    {method:'GetTask',params:{id:value}}
  const evidence=send?{message_id:rpc.params.message.messageId,receipt:ledger+'/'+key+'.json'}:{}
  if (send) {
    try {
      createFile(dir,key+'.json',JSON.stringify({key,...evidence,started:new Date().toISOString()}))
    } catch (e) {
      if(e.code==='EEXIST') return remembered(dir,key)
      throw e
    }
  }
  try {
    const response=await request(endpoint,{method:'POST',redirect:'error',credentials:'omit',signal,
      headers:{'content-type':'application/json','a2a-version':'1.0',accept:'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id,...rpc})})
    const json=JSON.parse((await readBytes(response,512*1024)).toString('utf8'))
    requireThat(json?.jsonrpc==='2.0' && json.id===id,'RESPONSE_MISMATCH')
    if (json.error) return {...evidence,status:'failed',error:'REMOTE_RPC_ERROR',task_completed:false}
    const receipt=taskResponse(json.result,send?undefined:value)
    if (receipt.content) receipt.content_sha256=digest(receipt.content)
    if (send) createFile(dir,key+'.result.json',JSON.stringify({id:receipt.id,status:receipt.status,
      content_sha256:receipt.content_sha256,truncated:receipt.truncated}))
    return {...receipt,...evidence}
  } catch(e) {
    if (!send) throw e
    return {status:'unknown_outcome',task_completed:false,error:safeCode(e),...evidence,
      recovery:'Check the original service with the message ID. Do not send again.'}
  }
}
