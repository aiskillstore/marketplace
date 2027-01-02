// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import {PAGES} from './scenes/index.js';
import {LINES} from './scenes/lines.js';
import {V16_CSS, createSceneRunner} from './engine.js';
import {sourceTime} from './specs.js';

const fonts=new WeakMap();
// 得意黑按 OFL 提供；库里已有同校验值的副本，直接引用 catalog/assets/knowledge-video/ 下的那一份。
function fontURL(assetBase){return new URL('../../knowledge-video/SmileySans-Oblique.otf',assetBase).href}
function prepareFont(document,assetBase){
 let entry=fonts.get(document);
 if(!entry){
  if(typeof FontFace!=='function'){entry={count:0,face:null,promise:Promise.resolve()};}
  else{const face=new FontFace('Smiley',`url(${JSON.stringify(fontURL(assetBase))})`,{weight:'400',style:'normal'});
   entry={count:0,face,promise:face.load().then(f=>{document.fonts.add(f);return f})};}
  fonts.set(document,entry);
 }
 if(!entry.face)return{ready:entry.promise,release(){}};
 entry.count++;
 return{ready:entry.promise,release(){if(--entry.count===0){fonts.delete(document);entry.promise.then(f=>{if(!entry.count)document.fonts.delete(f)},()=>{});}}};
}

// 与上批收录同一契约：draw(seconds) 只依赖传入秒数；draw.ready 等字体就绪后先画第 0 秒；
// draw.destroy(preserve) 释放或把当前帧固化成无脚本的静态页面。
export function createAiCostlyMotion(host,spec,assetBase,{width=640,height=360}={}){
 const doc=host.ownerDocument,page=PAGES[spec.scene];
 if(!page)throw Error('未找到镜头页：'+spec.scene);
 const mount=doc.createElement('div');host.append(mount);
 const shadow=mount.attachShadow({mode:'open'});
 const [x,y,w,h]=spec.view,scale=Math.min(width/w,height/h);
 const lines=Object.fromEntries(page.useLines.map(k=>[k,LINES[k]]));
 // 画布按原逻辑尺寸 1080×1440 绘制，取景框等比缩放居中，不乘设备像素比。
 shadow.innerHTML=`<style>*{box-sizing:border-box;margin:0;padding:0}${V16_CSS}${page.css||''}.viewport{position:absolute;left:${(width-w*scale)/2}px;top:${(height-h*scale)/2}px;width:${w}px;height:${h}px;overflow:hidden;transform:scale(${scale});transform-origin:0 0;background:var(--bg);color:var(--ink);-webkit-font-smoothing:antialiased}</style><div class="viewport"><div id="stage" style="left:${-x}px;top:${-y}px;width:1080px;height:1440px">${page.markup}</div></div>`;
 if(page.init)page.init(shadow);
 const render=createSceneRunner(shadow,{...page,lines,view:{x,y,scale}});
 let destroyed=false;const font=prepareFont(doc,assetBase);
 const draw=seconds=>{if(!destroyed){const t=sourceTime(spec,seconds);mount.dataset.sourceTime=String(t);render(t);}};
 draw.ready=Promise.all([font.ready]).then(()=>{if(!destroyed)draw(0)});
 draw.destroy=(preserve=false)=>{
  if(destroyed)return;destroyed=true;
  if(preserve){
   // 目录静态缩略图不能序列化影子节点；把本帧固化为无脚本的独立页面（逐帧样式已内联在节点上）。
   const frame=doc.createElement('iframe');frame.title='动效静态画面';frame.setAttribute('aria-hidden','true');frame.style.cssText=`position:absolute;inset:0;width:${width}px;height:${height}px;border:0;pointer-events:none`;
   frame.srcdoc=`<!doctype html><style>html,body{margin:0;background:#FDF0E7;overflow:hidden}@font-face{font-family:Smiley;src:url(${JSON.stringify(fontURL(assetBase))});font-weight:400;font-style:normal}</style><style>${V16_CSS}${page.css||''}.viewport{position:absolute;width:${w}px;height:${h}px;overflow:hidden;transform:scale(${scale});transform-origin:0 0;background:var(--bg)}</style><div class="viewport"><div id="stage" style="position:absolute;left:${-x}px;top:${-y}px;width:1080px;height:1440px;overflow:hidden">${shadow.getElementById('stage').innerHTML}</div></div>`;
   mount.replaceChildren(frame);
   const frozen=doc.createElement('div');frozen.append(frame);mount.replaceWith(frozen);
  }else mount.remove();
  font.release();
 };
 draw.shadow=shadow;return draw;
}
