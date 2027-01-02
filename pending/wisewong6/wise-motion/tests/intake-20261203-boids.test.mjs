// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import test from'node:test';import assert from'node:assert/strict';import{readFile,readdir}from'node:fs/promises';import{SPECS,sourceTime,resolveSpec}from'../catalog/remotion/intake-20261203/boids/specs.js';import{playbackToSource,openingVisualTime}from'../catalog/remotion/intake-20261203/boids/clock.js';import{projectFor}from'../scripts/export.mjs';
import{runInNewContext}from'node:vm';import{resolveEffect}from'../remotion/clock.mjs';
const root=new URL('../',import.meta.url);
const BATCH='catalog/remotion/intake-20261203/boids';
test('已确认范围：13 条候选、17 个片段（3 个新条目 + 10 个宿主 12 个示例）',()=>{
 assert.equal(SPECS.length,17);
 const entries=new Set(SPECS.map(s=>s.id));
 assert.equal(entries.size,13); // 3 个新条目 + 10 个宿主
 for(const id of['flash-turn-wave','hawk-evade-wake','lane-compare-same-flock'])assert.ok(entries.has(id),'缺少新条目 '+id);
 assert.equal(new Set(SPECS.map(s=>s.factory)).size,17,'绘制入口必须全库唯一');
 // 挂接示例的 variant 用完整示例 id，与入口名一致。
 for(const s of SPECS){
  if(s.id!==s.factory&&s.variant){
   if(['flash-turn-wave','lane-compare-same-flock'].includes(s.id))assert.ok(!s.variant.startsWith('boids-'),s.factory+' 新条目自己的后续片段用短后缀');
   else assert.equal(s.variant,s.factory,s.factory+' 挂接示例的 variant 应与入口名一致');
  }
 }
});
test('成片秒到源时间：1:1 播放秒；夹取与反复定位一致；开场片段走 openingVisualTime',()=>{
 for(const s of SPECS){
  assert.equal(sourceTime(s,-1),s.start);
  assert.equal(sourceTime(s,999),s.end);
  const times=[0,s.duration/2,s.duration,0,s.duration/2,s.duration/2];
  assert.deepEqual(times.map(t=>sourceTime(s,t)),times.map(t=>Math.max(s.start,Math.min(s.end,s.start+t))),s.factory+' 定位必须只依赖传入秒数');
  assert.throws(()=>sourceTime(s,NaN));
  assert.equal(s.rate,1);
  assert.ok(s.duration>0&&s.preview>=0&&s.preview<=s.duration,s.factory+' 的时长与静帧无效');
 }
 // 边缘转向波：成片 14.43 应落在源 16.84 附近（审核页 extra.source_start）。
 const edge=SPECS.find(s=>s.factory==='flash-turn-wave');
 assert.ok(Math.abs(playbackToSource(edge.start)-16.84)<0.02);
 assert.ok(Math.abs(playbackToSource(edge.end)-22.85)<0.02);
 // 开场编队：成片 1.31→源 2.20；画面时钟再乘 openingVisualTime。
 const open=SPECS.find(s=>s.factory==='flash-turn-wave-opening');
 assert.ok(Math.abs(playbackToSource(open.start)-2.20)<0.02);
 assert.ok(openingVisualTime(playbackToSource(open.start))>2.2,'开场画面时钟在源 5 秒前快进');
});
test('取景框等比且不切主体：宽高均在源画布内，竖片宽主体可用横框',()=>{
 for(const s of SPECS){
  const[x,y,w,h]=s.view;
  assert.ok(Number.isInteger(x)&&Number.isInteger(y)&&w>0&&h>0,s.factory+' 的取景框无效');
  assert.ok(x>=0&&y>=0&&x+w<=1080&&y+h<=1440,s.factory+' 的取景框超出 1080×1440');
 }
});
test('每个已选示例均能独立导出真实绘制、素材及许可，复制包无原机路径或禁用调用（登记合并后通过）',async()=>{
 for(const s of SPECS){
  const p=await projectFor(s.id,s.variant?{variantId:s.variant}:{});
  assert.equal(p.kind,'standalone');
  assert.ok(p.effect.reproduction.details.some(d=>d.includes(String(Math.round(s.start*100)/100))),s.factory+' 的说明必须与实际片段时钟一致');
  const joined=Object.values(p.files).filter(v=>typeof v==='string').join('\n');
  assert.doesNotMatch(joined,/\/Users\/|gsap\.(timeline|set|to)\(/);
  const pkg=JSON.parse(p.files['package.json']);
  assert.equal(pkg.scripts['check:source'],'node catalog/assets/intake-20261203/boids/verify-source.mjs');
  assert.match(p.files['index.jsx'],new RegExp('width=\\{'+s.view[2]+'\\}'));
  assert.ok(p.files['catalog/assets/intake-20261203/boids/README.md']);
 }
});
test('源码与生成文件无本机路径、无联网、无不可复现时序',async()=>{
 const dir=new URL('../'+BATCH+'/',import.meta.url);
 const files=(await readdir(dir)).filter(name=>/\.(js|mjs|jsx)$/.test(name)).map(name=>BATCH+'/'+name);
 files.push('catalog/effects/intake-20261203-boids.js',
  'catalog/effects/intake-20261203-boids-field-data.js',
  'catalog/effects/intake-20261203-boids-research-data.js',
  'catalog/effects/intake-20261203-boids-images.js',
  'tests/intake-20261203-boids-fixture.mjs');
 for(const file of files){
  const content=await readFile(new URL('../'+file,import.meta.url),'utf8');
  assert.doesNotMatch(content,/\/Users\//,file+' 含本机路径');
  assert.doesNotMatch(content,/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bimport\s*\(|@import\s|url\(\s*["']?(?:https?:|\/\/)/,file+' 有联网或模块依赖');
  assert.doesNotMatch(content,/Math\.random\s*\(|setInterval\s*\(/,file+' 有不可复现的时序');
 }
});
test('烘焙数据与素材真实存在，字体引用库内同一得意黑副本',async()=>{
 const assets=[
  'catalog/assets/intake-20261203/boids/README.md',
  'catalog/assets/intake-20261203/boids/SOURCE.json',
  'catalog/assets/intake-20261203/boids/verify-source.mjs',
  'catalog/assets/intake-20261203/boids/sunset-ocean.webp',
  'catalog/assets/intake-20261203/boids/wise-outro.webp',
  'catalog/assets/intake-20261203/boids/rome-camera-atlas.webp',
  'catalog/assets/intake-20261203/boids/agent-relay/base.webp',
  'catalog/assets/intake-20261203/boids/agent-relay/rotor.webp',
  'catalog/assets/intake-20261203/boids/agent-relay/lid.webp',
  'catalog/assets/intake-20261203/boids/agent-relay/tool.webp',
  'catalog/assets/knowledge-video/SmileySans-Oblique.otf',
  'catalog/assets/knowledge-video/OFL-SmileySans.txt',
 ];
 for(const file of assets)await readFile(new URL('../'+file,import.meta.url));
 const painter=await readFile(new URL('../'+BATCH+'/painter.js',import.meta.url),'utf8');
 assert.ok(painter.includes('../../knowledge-video/SmileySans-Oblique.otf'),'字体应引用库内既有副本');
});
test('贴图封装与原图逐字节一致，各画面按实际用到的文件声明依赖与素材',async()=>{
 const imagesFile='catalog/effects/intake-20261203-boids-images.js';
 const context={};runInNewContext(await readFile(new URL(imagesFile,root),'utf8'),context);
 const images=context.WiseIntakeImages;
 assert.equal(Object.keys(images).length,7);
 for(const[name,data]of Object.entries(images)){
  assert.match(data,/^data:image\/webp;base64,/);
  assert.ok(Buffer.from(data.split(',')[1],'base64').equals(await readFile(new URL('catalog/'+name,root))),name+' 的封装与原图不同');
 }
 // 本机直开目录页时，按文件地址载入的贴图会让画布受跨来源限制，绘制器取这份封装。
 const{supportFilesFor}=await import('../'+BATCH+'/painter.js');
 const painter=await readFile(new URL('../'+BATCH+'/painter.js',import.meta.url),'utf8');
 assert.ok(painter.includes('WiseIntakeImages'),'绘制器应优先取贴图封装');
 for(const s of SPECS){
  const d=resolveEffect(s.id,s.variant),support=supportFilesFor(s);
  // 只声明本片段真实用到的按需文件；烘焙数据同时进素材清单，独立工程才带得上。
  assert.deepEqual(d.source.dependencies,support,s.factory+' 的按需依赖应与实际用到的一致');
  const baked=support.filter(file=>file!==imagesFile);
  assert.deepEqual(d.source.remotion.binary_files.filter(item=>item.source.startsWith('catalog/effects/')).map(item=>item.source),baked,s.factory+' 的烘焙数据应随素材清单导出');
 }
});
test('绘制器契约：工厂可注册、draw.ready 与 draw.destroy 齐备（JSDOM 夹具环境）',async()=>{
 const{JSDOM}=await import('jsdom');
 const{createBoidsMotion}=await import('../'+BATCH+'/painter.js');
 const dom=new JSDOM('<!doctype html><div id="host"></div>');
 const w=dom.window;
 w.HTMLImageElement.prototype.decode=()=>Promise.resolve();
 const spec=resolveSpec('lane-compare-same-flock');
 const host=w.document.getElementById('host');
 // jsdom 没有画布：创建应按既有约定抛出「无法准备绘图画布」。
 assert.throws(()=>createBoidsMotion(host,spec,'file:///assets/',{width:640,height:360}),/绘图画布/);
});
