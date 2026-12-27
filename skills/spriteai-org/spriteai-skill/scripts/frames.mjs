import {retryDelay} from './recovery.mjs';
// Use with a parsed get_animation clip. No URL guessing, cross-host redirects or disk writes.
import {setTimeout as wait} from 'node:timers/promises';
const png=[137,80,78,71,13,10,26,10];
// A truncated download can still have a valid signature or a copied trailer.
// Validate chunk framing, CRCs and a nonempty image stream without rendering it.
const crcTable=Uint32Array.from({length:256},(_,x)=>{
  for(let i=0;i<8;i++)x=(x&1)?0xedb88320^(x>>>1):x>>>1;
  return x>>>0;
});
function validFrame(bytes){
  if(!png.every((b,i)=>bytes[i]===b))return false;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  let image=false;
  for(let offset=8;offset+12<=bytes.length;){
    const length=view.getUint32(offset),end=offset+8+length;
    if(end+4>bytes.length)return false;
    const type=String.fromCharCode(...bytes.subarray(offset+4,offset+8));
    if(offset===8&&(type!=='IHDR'||length!==13||!view.getUint32(16)||!view.getUint32(20)))return false;
    if(offset!==8&&type==='IHDR')return false;
    let crc=0xffffffff;
    for(let i=offset+4;i<end;i++)crc=(crc>>>8)^crcTable[(crc^bytes[i])&255];
    if(((crc^0xffffffff)>>>0)!==view.getUint32(end))return false;
    if(type==='IDAT'&&length)image=true;
    if(type==='IEND')return image&&length===0&&end+4===bytes.length;
    offset=end+4;
  }
  return false;
}
function listed(src){
  if(typeof src!=='string')throw Error('Missing frame URL. Refresh get_animation.');
  const url=new URL(src);
  if(url.origin!=='https://spriteai.io'||url.username||url.password||url.search||url.hash||
     !/^\/api\/(?:mcp|v1)\/files\/[a-f0-9-]{36}(?:\/(?:frames|crop)\/[\d/-]+\.png)?$/i.test(url.pathname))
    throw Error('Unexpected frame URL.');
  return url.href;
}
async function load(src,session){
  let delay=0;
  for(let n=0;n<3;n++){
    if(n){
      if(delay>session.left)throw Error('Download paused. Resume this frame later without regenerating.');
      session.left-=delay;
      await session.pause(delay);
    }
    let response,bytes;
    delay=retryDelay({status:503},{},n);
    try{
      response=await session.send(src,{headers:{Authorization:'Bearer '+session.key},redirect:'error',signal:AbortSignal.timeout(25000)});
      if(response.ok)bytes=new Uint8Array(await response.arrayBuffer());
    }catch{continue;}
    if(!response.ok){
      if(response.status===401){
        if(!session.renew)throw Error('Reauthorize the same account and resume this download (HTTP 401).');
        const renew=session.renew;session.renew=null;
        session.key=await renew();
        if(!session.key)throw Error('Authorization required.');
        delay=0;continue;
      }
      if(response.status===429||response.status>=500){
        const detail=await response.json().catch(()=>null);
        delay=retryDelay(response,detail?.error?.retry_after_seconds!=null?detail.error:detail??{},n);
        continue;
      }
      if(response.status===410)throw Error('Action retired (HTTP 410). Refresh the tool list and inspect the saved animation.');
      throw Error('Listed frame unavailable (HTTP '+response.status+'). Check access and the saved animation ID.');
    }
    if(validFrame(bytes))return bytes;
  }
  throw Error('Could not retrieve a complete frame after three attempts.');
}
export async function readFrames(clip,{key=process.env.SPRITEAI_KEY,send=fetch,pause=wait,renew,cache=new Map(),maxWaitMs=120000}={}){
  if(!key)throw Error('Use the authorization for this server.');
  const frames=clip?.versions?.[clip.active]?.frames;
  if(!Array.isArray(frames)||!frames.length)throw Error('No delivered frame list.');
  const urls=Array.from(frames,frame=>listed(frame?.src));
  if(!Number.isSafeInteger(maxWaitMs)||maxWaitMs<0)throw Error('Invalid retry budget.');
  const session={key,send,pause,renew,left:maxWaitMs};
  // Keep this map private to one authorized clip. No disk cache or global credentials.
  const data=cache;
  for(const url of urls)if(!data.has(url))data.set(url,await load(url,session));
  return frames.map((frame,i)=>({...frame,bytes:data.get(urls[i])}));
}
