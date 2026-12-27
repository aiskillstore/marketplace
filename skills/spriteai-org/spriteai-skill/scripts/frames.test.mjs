import test from 'node:test';
import assert from 'node:assert/strict';
import {readFrames} from './frames.mjs';
const base='https://spriteai.io/api/mcp/files/01234567-89ab-4fff-9955-0123456789ab/frames/';
const clip={active:1,versions:[{frames:[{src:base+'99.png'}]},{frames:[0,3,0].map((n,i)=>({src:base+n+'.png',duration:100+i,flip:i===2}))}]};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const mock=fn=>({key:'fixture',pause:async()=>{},send:fn});
test('no terminal probe even if extra frames exist, repeats preserve timing and flip',async()=>{
  const urls=[];
  const opts=mock(async (url,o)=>{urls.push(url);assert.equal(o.redirect,'error');return new Response(png);});
  for(let i=0;i<2;i++){
    const frames=await readFrames(clip,opts);
    assert.deepEqual(frames.map(f=>f.duration),[100,101,102]);assert.equal(frames[2].flip,true);
  }
  assert.deepEqual(urls,['0','3','0','3'].map(n=>base+n+'.png'));
});
test('missing frame is an error, never an end marker',async()=>{
  let calls=0;
  await assert.rejects(readFrames(clip,mock(async()=>++calls===1?new Response(png):new Response(null,{status:404}))),/404/);
  assert.equal(calls,2);
});
test('only the interrupted frame retries, capped at three',async()=>{
  let calls=0;
  await readFrames(clip,mock(async()=>{calls++;if(calls===2)return new Response(null,{status:503});if(calls===3)return new Response(png.subarray(0,25));return new Response(png);}));
  assert.equal(calls,4);calls=0;
  await assert.rejects(readFrames(clip,mock(async()=>{calls++;throw Error();})),/three/);assert.equal(calls,3);
});
test('a hole or a foreign origin fails before transmitting credentials',async()=>{
  let calls=0;
  for(const src of [null,'https://other.invalid/file','https://spriteai.io/profile']){
    const c=structuredClone(clip);c.versions[1].frames[1].src=src;
    await assert.rejects(readFrames(c,mock(async()=>{calls++;})));
  }
  assert.equal(calls,0);
});
import {reserveBudget,retryDelay} from './recovery.mjs';
test('wait for server hint, keep completed frames and reauthorize once',async()=>{
  const waits=[],headers=[],cache=new Map();
  let step=0;
  const send=async (url,init)=>{
    headers.push(init.headers.Authorization);
    const status=[200,429,401,200][step++];
    return new Response(status===200?png:null,{status,headers:{'Retry-After':'18'}});
  };
  await assert.rejects(readFrames(clip,{key:'first',send,cache,maxWaitMs:500}),/paused/);
  assert.equal(cache.size,1);
  await readFrames(clip,{key:'first',send,cache,renew:async()=>'second'});
  assert.equal(headers.length,4);assert.equal(headers.at(-1),'Bearer second');
  for(const status of [429,503]){
    let n=0;
    await readFrames(clip,{key:'local',pause:async ms=>waits.push(ms),
      send:async()=>++n===1?new Response(null,{status,headers:{'Retry-After':'18'}}):new Response(png)});
  }
  assert.ok(waits.length===2&&waits.every(n=>n>=18000&&n<=18500));
  assert.equal(retryDelay({status:429},{retry_after_seconds:20},0,()=>0),20000);
});
test('a group budget includes missing directions but the purchase cap covers only this operation',()=>{
  const quote={executable:true,credits:5,goal:{credits:9}};
  assert.throws(()=>reserveBudget(10,2,quote),/approval/);
  assert.deepEqual(reserveBudget(11,2,quote),{max_credits:5,remaining:4});
  assert.throws(()=>reserveBudget(11,2,{...quote,executable:false}),/blockers/);
});

import {budgetForOperation,settleOperation} from './recovery.mjs';
test('ambiguous timeouts and repeated refunds count once per operation',()=>{
  const ledger=new Map(),a=crypto.randomUUID(),b=crypto.randomUUID();
  const quote={executable:true,credits:8};
  assert.equal(budgetForOperation(10,ledger,a,quote).remaining,2);
  assert.equal(budgetForOperation(10,ledger,a.toUpperCase(),quote).remaining,2);
  assert.throws(()=>budgetForOperation(10,ledger,b,quote),/budget/);
  settleOperation(ledger,a,2);settleOperation(ledger,a,2);
  assert.throws(()=>settleOperation(ledger,a,0),/receipt/);
  assert.equal(budgetForOperation(10,ledger,b,quote).remaining,0);
});

test('honor the longer JSON delay and reject CRC corruption even with a complete trailer',async()=>{
  const corrupt=Buffer.from(png);corrupt[42]^=1;
  const waits=[];let calls=0;
  const opts=mock(async()=>{
    calls++;
    if(calls===1)return Response.json({retry_after_seconds:12},{status:429,headers:{'Retry-After':'1'}});
    return new Response(calls===2?corrupt:png);
  });
  const data=await readFrames(clip,{...opts,pause:async ms=>waits.push(ms)});
  assert.equal(calls,4);
  assert.ok(waits[0]>=12000&&waits[0]<=12500);
  assert.deepEqual(Buffer.from(data[0].bytes),png);
  calls=0;
  await assert.rejects(readFrames(clip,mock(async()=>{calls++;return new Response(null,{status:410});})),/410/);
  assert.equal(calls,1);
});
