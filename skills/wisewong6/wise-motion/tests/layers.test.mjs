// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveEffect} from '../remotion/clock.mjs';
import {createFrameDocument} from '../remotion/frame-document.mjs';
import {layerStatus} from '../scripts/layer-status.mjs';
import {layerFingerprint,verifiedLayerFingerprints} from '../scripts/layer-status.mjs';
import {auditedLayerStatus,LAYER_AUDIT_VERSION,layerKey} from '../remotion/layer-policy.mjs';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {build as bundle} from 'esbuild';
test('透明开关默认页面不变；仅清理外壳且不重写主题色位',()=>{
 const opts={assetBaseUrl:'file:///assets/'};
 assert.equal(createFrameDocument(opts),createFrameDocument({...opts,transparent:false}));
 const html=createFrameDocument({...opts,transparent:true});assert.match(html,/color-scheme:normal/);assert.match(html,/\.motion-stage::before,\.motion-stage::after/);assert.doesNotMatch(html,/--stage:transparent/);
 assert.throws(()=>createFrameDocument({...opts,transparent:'true'}),/布尔/);
 assert.equal(layerStatus(resolveEffect('word-focus')),'overlay-ok');
 for(const id of ['type-reveal','count-up'])assert.equal(layerStatus(resolveEffect(id)),'own-background',id+' 新默认动作须另行取证');
 assert.equal(layerStatus(resolveEffect('particle-word')),'own-background');
});
// 合成审计记录只验证检查分支，不作为画面取证，也不写回权威记录。
// 条目有示例时审计记录认的是示例标识（原有画面为 original），不是空值。
function auditFixture(){
 const results=['word-focus'].map(id=>({id,variant:resolveEffect(id).variant_id||null,status:'overlay-ok',fingerprint:layerFingerprint(resolveEffect(id))}));
 return {version:LAYER_AUDIT_VERSION,results};
}
async function componentWithAudit(report,fingerprints){
 const result=await bundle({entryPoints:[new URL('../remotion/index.jsx',import.meta.url).pathname],bundle:true,write:false,format:'cjs',platform:'node',external:['react','remotion'],logLevel:'silent',plugins:[{name:'audit-fixture',setup(build){
  build.onLoad({filter:/\/catalog\/layer-(audit|fingerprints)\.json$/},({path:file})=>({contents:JSON.stringify(file.endsWith('layer-audit.json')?report:fingerprints),loader:'json'}));
 }}]});
 const remotion={useCurrentFrame:()=>0,useVideoConfig:()=>({fps:30}),useDelayRender:()=>({}),useRemotionEnvironment:()=>({isRendering:false}),useBufferState:()=>({}),staticFile:file=>'/'+file};
 const exports={},context={exports,module:{exports},require(name){if(name==='react')return React;if(name==='remotion')return remotion;throw Error('意外依赖：'+name);}};
 vm.runInNewContext(result.outputFiles[0].text,context);
 return props=>renderToStaticMarkup(React.createElement(context.module.exports.WiseMotionEffect,{transparent:true,...props}));
}

test('组件拒绝过期记录、未获准条目和改写后的绘制定义',async()=>{
 const report=auditFixture(),fingerprints=verifiedLayerFingerprints({report});
 const render=await componentWithAudit(report,fingerprints),definition=resolveEffect('word-focus');
 assert.match(render({effectId:definition.id,content:{words:['新的','文字','内容']}}),/<iframe/);
 // 条目有示例时，组件会按示例清单把被改写的字段还原；这里核对的是「交进来的定义原样绘制」，
 // 所以改写用的定义去掉示例清单，让被改的字段就是实际绘制的字段。
 const standalone=({variants,variant_id,variant_name,...rest})=>rest;
 for(const changed of [
  {...standalone(resolveEffect('particle-word')),layer:'overlay-ok'},
  {...standalone(definition),source:{...definition.source,path:'catalog/effects/word-slam.js'}},
  {...standalone(definition),duration_ms:100},
  {...standalone(definition),content:{unsupported:'不能跳过内容检查'}},
 ]){
  assert.equal(auditedLayerStatus(changed,fingerprints.fingerprints[layerKey(changed)],report),'own-background');
  assert.throws(()=>render({definition:changed}));
 }
 for(const change of [
  r=>{r.version=1;},
  r=>{r.results[0].fingerprint='outdated';},
  r=>{r.results[0].status='own-background';},
  r=>{r.results=[];},
 ]){
  const stale=structuredClone(report);change(stale);
  assert.equal(auditedLayerStatus(definition,fingerprints.fingerprints[layerKey(definition)],stale),'own-background');
  assert.throws(()=>verifiedLayerFingerprints({report:stale}),/透明审计过期或未通过/);
  const rejected=await componentWithAudit(stale,fingerprints);
  assert.throws(()=>rejected({effectId:definition.id}),/透明叠层审计/);
 }
 const missing=await componentWithAudit(report,{version:LAYER_AUDIT_VERSION,fingerprints:{}});
 assert.throws(()=>missing({effectId:definition.id}),/透明叠层审计/);
 assert.doesNotThrow(()=>missing({effectId:definition.id,transparent:false}),'普通单镜不需要透明审批');
});

test('目录按钮与无关绘制器清单不影响审计，绘制、字体和适配器变化仍使记录失效',()=>{
 const definition=resolveEffect('word-focus'),before=layerFingerprint(definition),read=file=>readFileSync(new URL('../'+file,import.meta.url));
 const changed=target=>layerFingerprint(definition,file=>file===target?Buffer.concat([read(file),Buffer.from('\n/* changed */')]):read(file));
 for(const file of ['catalog/app.css','remotion/frame-scripts.mjs'])assert.equal(changed(file),before,file);
 for(const file of ['catalog/frame.css','catalog/source-han-sans.css','catalog/scenes.css','catalog/effects/attention.js','catalog/fonts/Oswald-Bold.woff2','catalog/fonts/WiseHanSC-Regular.catalog.woff2','remotion/frame-document.mjs','remotion/index.jsx','remotion/clock.mjs','remotion/layer-policy.mjs'])assert.notEqual(changed(file),before,file);
});

test('提示词说明不影响已取证的透明资格，绘制参数和样式仍须重新验证',()=>{
 const report=JSON.parse(readFileSync(new URL('../catalog/layer-audit.json',import.meta.url)));
 for(const id of ['word-focus']){
  const definition=resolveEffect(id),before=layerFingerprint(definition);
  const audit=report.results.find(row=>row.id===id);
  assert.equal(before,audit.fingerprint,id+' 应保留原已验证记录');
  for(const reproduction of [undefined,{objects:'新的描述',presentation:'只修改提示词',phases:['说明更新']}]){
   const changed={...definition,reproduction};
   assert.equal(layerFingerprint(changed),before,id+' 提示词不参与实际绘制');
  }
  assert.notEqual(layerFingerprint({...definition,duration_ms:definition.duration_ms+1}),before);
  assert.notEqual(layerFingerprint({...definition,source:{...definition.source,path:'catalog/effects/word-slam.js'}}),before);
 }
});
