#!/usr/bin/env node
// Zero-credit capability probe for the hosted SpriteAI.io server. Node 20+.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const base='https://spriteai.io';
// Only diagnostics constructed here may be printed. Transport and parser
// errors can include headers or fragments of private response bodies.
class ProbeError extends Error {}
// A local bridge may serve a copy of the public production contract. Issuer,
// challenge and resource URLs remain canonical. No key ever follows an override.
export async function check(send=fetch, key=process.env.SPRITEAI_KEY, {localOrigin}={}) {
  if(localOrigin!==undefined) {
    if(typeof localOrigin!=='string'||!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(localOrigin)||
       Number(localOrigin.split(':').at(-1))>65535)throw new ProbeError('Expected an IPv4 loopback HTTP origin with a port');
    if(key)throw new ProbeError('Local discovery cannot receive credentials');
  }
  const http=async(path,init={})=>send((localOrigin??base)+path,{signal:AbortSignal.timeout(25000),...init,redirect:'error'});
  async function json(path,init){
    const response=await http(path,init);
    if(!response.ok)throw new ProbeError(path+' HTTP '+response.status);
    return response.json();
  }
  const denial=await http('/api/mcp');
  assert.equal(denial.status,401);
  const metadata=base+'/.well-known/oauth-protected-resource/api/mcp';
  assert.ok(denial.headers.get('www-authenticate')?.includes(metadata),'Missing resource challenge');
  const resource=await json(new URL(metadata).pathname);
  assert.equal(resource.resource,base+'/api/mcp');
  assert.ok(resource.authorization_servers.includes(base));
  const issuer=await json('/.well-known/oauth-authorization-server');
  assert.equal(issuer.issuer,base);
  assert.ok(issuer.code_challenge_methods_supported.includes('S256'));
  const {tools}=await json('/api/v1/tools'),options=await json('/api/v1/options');
  const names=tools.map(t=>t.name).sort();
  assert.deepEqual(names,Object.keys(options.tools).sort());
  const fields=name=>tools.find(t=>t.name===name).inputSchema.properties;
  const paid=names.filter(name=>options.tools[name].cost==='quoted');
  for(const name of paid){
    assert.equal(fields(name).dry_run.type,'boolean');
    assert.equal(fields(name).max_credits?.type,'integer');
    assert.equal(fields(name).operation_id.format,'uuid');
  }
  assert.deepEqual(fields('create_character').pixel_size.enum,options.character.pixelGrid.choices);
  assert.equal(options.character.cameraAngle.default,'auto');
  const angles=options.character.cameraAngle.choices.map(a=>a.value);
  assert.deepEqual(angles,['auto','side','top','iso']);
  assert.deepEqual(fields('create_character').camera_angle.enum,angles);
  assert.deepEqual(fields('upload_character').camera_angle.enum,angles);
  assert.equal(fields('animate').source_image.type,'string');
  assert.equal(options.animation.asDrawn.sourceImageParameter,'source_image');
  assert.deepEqual(fields('create_items').pixel_size.enum,options.item.pixelGrid.choices);
  assert.deepEqual(fields('export_sheet').engine.enum,options.export.engines.map(e=>e.id));
  assert.deepEqual(fields('animate').quality.enum,options.animation.qualities.map(q=>q.id));
  assert.ok(fields('animate').facings.items.enum.includes('as')&&fields('approve_view').facing.enum.includes('as'));
  assert.ok(!names.includes('add_pose'));
  assert.equal(fields('create_character').style_file_id.type,'string');
  assert.equal(fields('create_character').reference_file_ids.maxItems,3);
  assert.equal(fields('create_motion').reference_files.maxItems,options.animation.frames.max);
  assert.equal(fields('create_motion').keyframes.maxItems,fields('animate').middle_poses.maxItems+2);
  assert.equal(fields('create_tileset').transparent_outer.type,'boolean');
  assert.deepEqual(options.animation.rpgWalk.mirrorDefault,{mz:true,vx:false,xp:true});
  assert.deepEqual(options.sound.qualities,options.animation.qualities.map(q=>q.id));
  const price=options.tools.create_background.billing;
  for(const tier of ['fast','pro'])for(const n of [3,4]){
    assert.equal(price.separateLayers[n][tier],n*price.byQuality[tier]);
  }
  assert.equal(options.tools.create_texture.billing.mapsExtraCredits,0);
  assert.equal(fields('animate').middle_poses.maxItems,4);
  assert.ok(!tools.find(t=>t.name==='animate').inputSchema.required.includes('facings'));
  for(const field of ['start_pose','end_pose'])assert.equal(fields('animate')[field].type,'string');
  const result={discovery:true,tools:names.length,quotedTools:paid.length,authenticated:false,creditsSpent:0};
  if(!key)return result;
  const headers={Authorization:'Bearer '+key,Accept:'application/json, text/event-stream','Content-Type':'application/json'};
  let id=0;
  async function rpc(method,params){
    const reply=await json('/api/mcp',{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:++id,method,params})});
    if(reply.error||reply.result?.isError)throw new ProbeError('MCP '+method+' failed');
    return reply.result;
  }
  const init=await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'spriteai-skill-check',version:'1.0.0'}});
  headers['MCP-Protocol-Version']=init.protocolVersion;
  const ready=await http('/api/mcp',{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})});
  assert.equal(ready.status,202);
  const published=(await rpc('tools/list',{})).tools;
  assert.deepEqual(published,tools.map(({rest,...tool})=>tool));
  const call=async(name,args)=>JSON.parse((await rpc('tools/call',{name,arguments:args})).content[0].text);
  assert.deepEqual(await call('list_options',{}),options);
  const moves=await call('list_motions',{});
  const restMoves=await json('/api/v1/motions',{headers});
  assert.deepEqual(moves.data.map(x=>x.id).sort(),restMoves.data.map(x=>x.id).sort());
  const presets=moves.data.filter(m=>!m.custom);
  assert.equal(new Set(presets.map(m=>m.id)).size,68);
  result.presetMotions=presets.length;
  const account=await call('get_account',{});
  const status=await json('/api/v1/account',{headers});
  for(const a of [account,status]){
    assert.equal(a.billing.plan,a.plan);
    assert.equal(a.billing.billing_url,base+'/account/billing');
    assert.equal(a.billing.available,a.credits.left);
    assert.ok(Number.isSafeInteger(a.billing.reserved)&&a.billing.reserved>=0);
    assert.ok(['month','year',null].includes(a.billing.period));
    assert.ok(a.billing.paid_until===null||Number.isFinite(Date.parse(a.billing.paid_until)));
    assert.ok(!a.billing.next_expiry||Number.isFinite(Date.parse(a.billing.next_expiry.at))&&a.billing.next_expiry.credits>0);
    assert.ok(['choose_plan','ends_at_term','manage','review_schedule','resolve_payment','continue_change'].includes(a.billing.next_action));
    assert.deepEqual(Object.keys(a.billing).sort(),['available','billing_url','next_action','next_expiry','paid_until','period','plan','reserved']);
  }
  for(const field of ['requests_per_minute','concurrent_jobs','in_use','queued','finishing','exports_left']){
    assert.ok(Number.isSafeInteger(account.limits[field])&&account.limits[field]>=0,'Invalid capacity field: '+field);
  }
  assert.ok(account.authorization.scopes.some(scope=>['sprite:read','sprite:generate'].includes(scope)));
  assert.ok(account.limits.spare_capacity_ceiling>=account.limits.concurrent_jobs);
  const args={name:'Moss',words:'Green forest courier',style:'pixel',pixel_size:32,camera_angle:'top',quality:'fast',dry_run:true};
  const viaRest=await json('/api/v1/characters',{method:'POST',headers,body:JSON.stringify(args)});
  const viaMcp=await call('create_character',args);
  assert.equal(viaRest.dry_run,true);assert.deepEqual(viaMcp,viaRest);
  assert.equal(viaMcp.estimate.credits,options.tools.create_character.billing.byQuality.fast);
  return {...result,authenticated:true,schemasMatch:true,quotesMatch:true};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [flag,address,...rest]=process.argv.slice(2);
  const probe=flag===undefined?check():
    flag==='--public'&&address===undefined?check(fetch,null):
    flag==='--local'&&address&&!rest.length?check(fetch,null,{localOrigin:address}):
    Promise.reject(new ProbeError('Usage: node scripts/check.mjs [--public | --local http://127.0.0.1:PORT]'));
  probe.then(result=>console.log(JSON.stringify(result))).catch(error=>{
    const message=error instanceof ProbeError?error.message:
      error?.name==='AssertionError'?'The live contract has changed.':'Request failed or returned an invalid response.';
    console.error('SpriteAI.io check failed. '+message);
    process.exitCode=1;
  });
}
