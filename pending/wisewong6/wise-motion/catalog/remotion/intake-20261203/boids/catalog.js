// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 工厂登记入口：每个片段一个绘制入口；素材根目录由脚本自身地址推出。
// 大体积烘焙数据在 catalog/effects/intake-20261203-boids-*-data.js，由登记的依赖先行载入。
import {SPECS}from'./specs.js';
import {createBoidsMotion}from'./painter.js';
const scriptUrl=globalThis.document?.currentScript?.src;
for(const spec of SPECS){
 const factory=(root,viewport)=>{
 const base=new URL(scriptUrl?'../assets/intake-20261203/boids/':'assets/intake-20261203/boids/',scriptUrl||root.ownerDocument.baseURI).href;
 const paint=createBoidsMotion(root,spec,base,viewport),draw=ms=>paint(ms/1000);
 draw.ready=paint.ready;draw.destroy=paint.destroy;return draw;
 };
 (globalThis.MotionFactories||={})[spec.factory]=factory;
}
