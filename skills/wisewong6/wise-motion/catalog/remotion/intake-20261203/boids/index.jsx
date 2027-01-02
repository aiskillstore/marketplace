// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import React,{useRef,useLayoutEffect}from'react';
import {AbsoluteFill,staticFile,useCurrentFrame,useVideoConfig,useDelayRender}from'remotion';
import {createBoidsMotion,supportFilesFor,DATA_FILES}from'./painter.js';
import {resolveSpec}from'./specs.js';
// 烘焙数据不内嵌进源码表：独立工程按素材清单把它们复制到 public/，渲染前载入本片段用到的几份；
// 目录页与 npm 工程由按需清单载入同一份文件。已经载入的不重复执行。
const DATA_GLOBALS={[DATA_FILES.field]:'WiseBoidsFieldData',[DATA_FILES.research]:'WiseBoidsResearchData'};
function loadDataScripts(spec){
 const missing=supportFilesFor(spec).filter(file=>DATA_GLOBALS[file]&&!globalThis[DATA_GLOBALS[file]]);
 return Promise.all(missing.map(file=>new Promise((done,fail)=>{
  const script=document.createElement('script');
  script.onload=()=>done();script.onerror=()=>fail(Error('烘焙数据载入失败：'+file));
  script.src=staticFile(file);document.head.append(script);})));
}
export function WiseBoidsMotion({effectId='flash-turn-wave',variantId,speed=1,assetBaseUrl}){
 const host=useRef(null),painter=useRef(null),latest=useRef(0),frame=useCurrentFrame(),{fps,width,height}=useVideoConfig();
 const {delayRender,continueRender,cancelRender}=useDelayRender(),spec=resolveSpec(effectId,variantId);
 latest.current=frame/fps*Math.max(.5,Math.min(2,Number(speed)||1));
 useLayoutEffect(()=>{
  let alive=true,released=false;const handle=delayRender('准备动效字体与素材');
  const release=()=>{if(!released){released=true;continueRender(handle);}};
  let draw;
  const mount=()=>{
   try{const base=new URL((assetBaseUrl||staticFile('catalog/assets/intake-20261203/boids'))+'/',document.baseURI).href;draw=createBoidsMotion(host.current,spec,base,{width,height});painter.current=draw;
   draw.ready.then(()=>{if(alive)draw(latest.current);release();},error=>{if(alive)cancelRender(error);release();});}catch(error){cancelRender(error);release();}
  };
  loadDataScripts(spec).then(()=>{if(alive)mount();},error=>{cancelRender(error);release();});
  return()=>{alive=false;draw?.destroy();if(painter.current===draw)painter.current=null;release();};
 },[spec,width,height,assetBaseUrl,delayRender,continueRender,cancelRender]);
 useLayoutEffect(()=>{painter.current?.(latest.current)},[frame,fps,speed]);
 return <AbsoluteFill style={{background:'#050505',overflow:'hidden'}}><div ref={host} style={{position:'absolute',inset:0}}/></AbsoluteFill>;
}
