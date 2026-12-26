import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {check} from './check.mjs';

test('local discovery rejects foreign origins, URL tricks, bad ports and credentials before sending',async()=>{
  let sent=0;
  const send=()=>{sent++;throw Error('unexpected send');};
  for(const localOrigin of ['https://spriteai.io','http://127.0.0.1:0','http://127.0.0.1:65536',
    'http://127.0.0.1:80/path','http://127.0.0.1:80@example.invalid','http://127.0.0.1:80?x',
    'http://localhost:4379','http://127.0.0.1:4379#','http://127.0.0.10:4000','']){
    await assert.rejects(check(send,null,{localOrigin}),/loopback/);
  }
  await assert.rejects(check(send,'fixture-key',{localOrigin:'http://127.0.0.1:4319'}),/credentials/);
  assert.equal(sent,0);
});
test('local CLI ignores environment credentials, rejects redirects and cannot reach a second endpoint',async t=>{
  const received=[];
  const server=createServer((req,res)=>{
    received.push([req.url,req.headers.authorization]);
    res.writeHead(302,{location:'/unexpected'});res.end();
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const localOrigin='http://127.0.0.1:'+server.address().port;
  const script=fileURLToPath(new URL('./check.mjs',import.meta.url));
  await assert.rejects(promisify(execFile)(process.execPath,[script,'--local',localOrigin],
    {env:{SPRITEAI_KEY:'fixture-never-forward'}}),error=>error.code===1&&!error.stderr.includes('fixture-never-forward'));
  assert.deepEqual(received,[['/api/mcp',undefined]]);
});
test('CLI errors never echo response fragments or environment credentials',async t=>{
  const server=createServer((req,res)=>{
    if(req.url==='/api/mcp'){
      res.writeHead(401,{'www-authenticate':'https://spriteai.io/.well-known/oauth-protected-resource/api/mcp'});
      return res.end();
    }
    res.end('private-fixture-response');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const script=fileURLToPath(new URL('./check.mjs',import.meta.url));
  const origin='http://127.0.0.1:'+server.address().port;
  await assert.rejects(promisify(execFile)(process.execPath,[script,'--local',origin],
    {env:{SPRITEAI_KEY:'fixture-never-forward'}}),error=>
      error.code===1&&error.stdout===''&&
      error.stderr.trim()==='SpriteAI.io check failed. Request failed or returned an invalid response.');
});

test('the production probe remains pinned to its canonical origin and rejects an invalid challenge',async()=>{
  const seen=[];
  await assert.rejects(check(async(url,init)=>{
    seen.push([url,init.redirect]);
    return new Response(null,{status:401,headers:{'www-authenticate':'Bearer'}});
  },null),/Missing resource challenge/);
  assert.deepEqual(seen,[['https://spriteai.io/api/mcp','error']]);
});

test('poll one order or stagger unique unfinished jobs, preserving wait and retry floors',async()=>{
  const {pollPlan}=await import('./recovery.mjs');
  const jobs=[{id:'first',poll_after_seconds:6},{id:'second'},{id:'first'},{id:'done',status:'succeeded'}];
  const base={jobs,poll_after_seconds:3,retry_after_seconds:4};
  assert.deepEqual(pollPlan({...base,order_id:'order'},()=>0),[{tool:'get_job',arguments:{job:'order'},afterMs:4000}]);
  assert.deepEqual(pollPlan(base,()=>0).map(x=>[x.arguments.job,x.afterMs]),[['first',6000],['second',4150]]);
  assert.deepEqual(pollPlan({...base,terminal:true}),[]);
  assert.deepEqual(pollPlan({...base,next:[{tool:'get_batch'}]}),[]);
  assert.deepEqual(pollPlan({...base,next:[{tool:'get_job',arguments:{job:'run'}}]},()=>0)[0].arguments,{job:'run'});
});
