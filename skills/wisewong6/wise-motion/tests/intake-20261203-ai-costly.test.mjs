// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import test from'node:test';import assert from'node:assert/strict';import{readFile,readdir}from'node:fs/promises';import{SPECS,resolveSpec,sourceTime}from'../catalog/remotion/intake-20261203/ai-costly/specs.js';import{LINES}from'../catalog/remotion/intake-20261203/ai-costly/scenes/lines.js';import{PAGES}from'../catalog/remotion/intake-20261203/ai-costly/scenes/index.js';import{V16_CSS,createSceneRunner}from'../catalog/remotion/intake-20261203/ai-costly/engine.js';
import {JSDOM} from 'jsdom';
const root=new URL('../',import.meta.url);
const BATCH='catalog/remotion/intake-20261203/ai-costly';

const HOSTS=['card-compress-merge','dwell-carousel','staged-build','vertical-feed','focus-zoom','timeline-keyframe-playhead','scroll-unroll-feed','countdown-dial','send-press-ring'];
const HOST_VARIANTS=['ai-costly-records','ai-costly-desk','ai-costly-fill','ai-costly-overflow','ai-costly-char-sea','ai-costly-scan','ai-costly-receipt','ai-costly-clock','ai-costly-new-session'];
// 每个片段终点（成片秒）应得到的页内动画秒，取自画面对照所用的时间换算
const MSG_END={'E8':7.7049,'E9':2.2017,'F2':7.1943,'E4':5.5465,'B4':5.5012,'B2':4.4974,'B3':2.3007,'C5':3.9461,'C1':2.5478,'A3':3.3008,'E6':4.1076,'E1':5.6978};

test('已确认范围：新条目三片段、九个挂接示例，工厂名与示例 id 一致',()=>{
 assert.equal(SPECS.length,12);
 const factories=SPECS.map(s=>s.factory);
 assert.equal(new Set(factories).size,12);
 const entry=SPECS.filter(s=>s.id==='note-chip-arc-into-doc');
 assert.equal(entry.length,3);
 assert.deepEqual(entry.map(s=>s.variant),[undefined,'handoff','rounds']);
 assert.deepEqual(entry.map(s=>s.factory),['note-chip-arc-into-doc','note-chip-arc-into-doc-handoff','note-chip-arc-into-doc-rounds']);
 const hosts=SPECS.filter(s=>s.id!=='note-chip-arc-into-doc');
 assert.deepEqual(hosts.map(s=>s.id).sort(),[...HOSTS].sort());
 for(const s of hosts){assert.equal(s.variant,s.factory,s.factory+' 的示例 id、入口名应一致');assert.ok(HOST_VARIANTS.includes(s.variant));assert.ok(s.label);}
 assert.equal(new Set(SPECS.map(s=>s.scene)).size,12);
});

test('播放秒换算到页内动画秒：端点夹取、与对照换算一致、反复定位不依赖前序',()=>{
 const byId=Object.fromEntries(SPECS.map(s=>[s.factory,s]));
 for(const s of SPECS){
  const d=s.end-s.start;
  assert.ok(Math.abs(sourceTime(s,-1)-sourceTime(s,0))<1e-9,s.factory+' 起点前应夹到起点');
  assert.ok(Math.abs(sourceTime(s,d)-MSG_END[s.scene])<1e-3,s.factory+' 终点换算应等于 '+MSG_END[s.scene]);
  assert.ok(Math.abs(sourceTime(s,999)-sourceTime(s,d))<1e-9);
  assert.throws(()=>sourceTime(s,NaN),TypeError);
  // 乱序与重复定位
  const seq=[0,d/3,d*2/3,d,d/3,0,d/2];
  const out=seq.map(t=>sourceTime(s,t));
  assert.deepEqual(out.slice(0,3),[out[0],out[1],out[2]]);
  assert.ok(Math.abs(out[4]-out[1])<1e-12);assert.ok(Math.abs(out[6]-sourceTime(s,d/2))<1e-12);
 }
 const e8=byId['note-chip-arc-into-doc'];
 assert.ok(Math.abs(sourceTime(e8,0.67)-6.5014)<1e-3);
 const a3=byId['ai-costly-receipt'];
 assert.ok(Math.abs(sourceTime(a3,2.03)-2.4055)<1e-3);
});

test('JSDOM 里按原绘制求值：读数、跳字、副本轮次与场景状态只依赖传入秒',()=>{
 function mount(scene){
  const page=PAGES[scene];
  const dom=new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.getComputedStyle=dom.window.getComputedStyle;// 引擎在浏览器里用 window 的同名全局；JSDOM 测试按窗口接线
  const host=dom.window.document.createElement('div');
  dom.window.document.body.append(host);
  const shadow=host.attachShadow({mode:'open'});
  shadow.innerHTML=`<style>${V16_CSS}${page.css||''}</style><div class="viewport"><div id="stage" style="left:0;top:0;width:1080px;height:1440px">${page.markup}</div></div>`;
  if(page.init)page.init(shadow);
  const lines=Object.fromEntries(page.useLines.map(k=>[k,LINES[k]]));
  const render=createSceneRunner(shadow,{...page,lines,view:{x:40,y:190,scale:1}});
  return {shadow,draw:t=>render(t)};
 }
 // E4：压缩完成时读数 19%、摘要浮出、结尾气泡压为透明
 {
  const {shadow,draw}=mount('E4');
  draw(0.2);assert.equal(shadow.getElementById('pc').textContent,'98%');
  draw(MSG_END.E4);assert.equal(shadow.getElementById('pc').textContent,'19%');
  assert.ok(parseFloat(shadow.getElementById('summary').style.opacity)>0.99);
  assert.equal(shadow.getElementById('continue').style.opacity,'0');
  draw(0.2);assert.equal(shadow.getElementById('pc').textContent,'98%');
 }
 // B2：五层注满后 86%，层高按 H 表
 {
  const {shadow,draw}=mount('B2');
  draw(MSG_END.B2);
  assert.equal(shadow.getElementById('pc').textContent,'86');
  assert.deepEqual(['l_sys','l0','l1','l2','l3'].map(id=>shadow.getElementById(id).style.height),['60px','110px','170px','140px','150px']);
 }
 // B3：溢出滚动后读数顶满、顶部渐变遮罩在位；成片末尾滚动尚差最后一拍（273/280），如实保留
 {
  const {shadow,draw}=mount('B3');
  draw(MSG_END.B3);
  assert.equal(shadow.getElementById('pc').textContent,'100');
  assert.match(shadow.getElementById('scrollArea').style.maskImage,/linear-gradient/);
  const t=MSG_END.B3,p=Math.max(0,Math.min(1,(t-.65)/2.15)),qio=x=>x<.5?8*x**4:1-Math.pow(-2*x+2,4)/2;
  assert.equal(shadow.getElementById('history').style.transform,`translateY(${-280*qio(p)}px)`);
 }
 // E6：18:00 跳字、扇形从 13:00 撑到当前角（150° 扇区用小弧标志，与原式一致）
 {
  const {shadow,draw}=mount('E6');
  draw(MSG_END.E6);
  assert.equal(shadow.getElementById('tm').textContent,'18:00');
  assert.match(shadow.getElementById('arc').getAttribute('d'),/A190 190 0 0 1 220(\.\d+)? 410 Z/);
 }
 // F2：第三轮副本在飞，轮次读到 3
 {
  const {shadow,draw}=mount('F2');
  draw(MSG_END.F2);
  assert.equal(shadow.getElementById('rn').textContent,'3');
  const cp=shadow.getElementById('cp'),mc=shadow.getElementById('mc');
  assert.equal(parseFloat(cp.style.opacity),parseFloat(mc.style.opacity));
  assert.ok(parseFloat(cp.style.opacity)>0);
 }
 // E1：新页接管、旧标签置灰、输入框文案切换
 {
  const {shadow,draw}=mount('E1');
  draw(MSG_END.E1);
  assert.equal(shadow.getElementById('newPage').style.opacity,'1');
  assert.equal(shadow.getElementById('oldPage').style.opacity,'0');
  assert.equal(shadow.getElementById('oldTab').style.color,'var(--ink3)');
  assert.equal(shadow.getElementById('trainInput').textContent,'发送消息');
 }
 // A3：合计滚动到 0.44 并盖章
 {
  const {shadow,draw}=mount('A3');
  draw(MSG_END.A3);
  assert.equal(shadow.getElementById('tot').textContent,'¥0.44');
  assert.equal(shadow.getElementById('tot').style.backgroundSize,'100% 42%');
 }
 // C1：三轮扫描的读数与滚轮
 {
  const {shadow,draw}=mount('C1');
  draw(MSG_END.C1);
  const rc=[...shadow.querySelectorAll('.rc')].map(e=>e.textContent);
  assert.deepEqual(rc,['12','21','0']);// 第三轮扫描尚未开始（A2=2.54 起 +0.26 才开扫）
 }
});

test('批次源码无联网/随机/定时器/动态依赖，无本机路径与 GSAP',async()=>{
 const files=[];
 for(const dir of [BATCH,BATCH+'/scenes']){
  for(const name of await readdir(new URL(dir+'/','file:'+root.pathname)))if(/\.(js|mjs|jsx)$/.test(name))files.push(dir+'/'+name);
 }
 assert.equal(files.length,20);// 根目录 6（specs/engine/painter/catalog/shots/index.jsx）+ scenes 14
 for(const file of files){
  const content=await readFile(new URL(file,'file:'+root.pathname),'utf8');
  assert.ok(!/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bimport\s*\(|@import\s|url\(\s*["']?(?:https?:|\/\/)/.test(content),file+' 有联网或动态依赖');
  assert.ok(!/Math\.random\s*\(|setInterval\s*\(/.test(content),file+' 有不可复现时序');
  assert.ok(!/\/Users\/|gsap\.(timeline|set|to|from)\(/.test(content),file+' 有本机路径或 GSAP');
 }
 const assets=await readdir(new URL('catalog/assets/intake-20261203/ai-costly/','file:'+root.pathname));
 for(const name of assets)assert.ok(!/\.(png|jpg|webp|mp4|woff|otf|ttf)$/i.test(name),'assets 目录不应有二进制素材：'+name);
});

test('每个片段都能导出独立工程（登记合并后通过）',async()=>{
 const {projectFor}=await import('../scripts/export.mjs');
 for(const s of SPECS){
  const p=await projectFor(s.id,{variantId:s.variant});
  assert.equal(p.kind,'standalone');
  const joined=Object.values(p.files).filter(v=>typeof v==='string').join('\n');
  assert.doesNotMatch(joined,/\/Users\/|gsap\.(timeline|set|to)\(/);
  const pkg=JSON.parse(p.files['package.json']);
  assert.ok(pkg.scripts['check:source']);
 }
});
