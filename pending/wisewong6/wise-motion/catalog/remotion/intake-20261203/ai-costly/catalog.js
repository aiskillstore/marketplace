// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import {SPECS}from'./specs.js';
import {createAiCostlyMotion}from'./painter.js';
// 素材根目录从脚本自身地址推出：构建产物在 catalog/effects/，源码在 catalog/remotion/intake-20261203/ai-costly/。
const scriptUrl=globalThis.document?.currentScript?.src;
const rel=scriptUrl&&/\/catalog\/remotion\//.test(scriptUrl)?'../../../assets/intake-20261203/ai-costly/':'../assets/intake-20261203/ai-costly/';
for(const spec of SPECS){
 const factory=(root,viewport)=>{
  const base=new URL(scriptUrl?rel:'assets/intake-20261203/ai-costly/',scriptUrl||root.ownerDocument.baseURI).href;
  const paint=createAiCostlyMotion(root,spec,base,viewport),draw=ms=>paint(ms/1000);
  draw.ready=paint.ready;draw.destroy=paint.destroy;return draw;
 };
 (globalThis.MotionFactories||={})[spec.factory]=factory;
}
