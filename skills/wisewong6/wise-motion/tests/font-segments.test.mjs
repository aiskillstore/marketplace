// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {FRAME_STYLES} from '../remotion/frame-document.mjs';

const root=new URL('../',import.meta.url);
const family='"Source Han Sans SC"';
const faces=css=>[...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(block=>Object.fromEntries(
  [...block[1].matchAll(/([a-z-]+)\s*:\s*([^;]+);/g)].map(item=>[item[1],item[2].trim()])));
const intervals=range=>range.split(',').map(part=>{const [from,to]=part.slice(2).split('-').map(hex=>parseInt(hex,16));return [from,to??from];}).sort((a,b)=>a[0]-b[0]);
const covered=(rule,char)=>intervals(rule['unicode-range']).some(([from,to])=>char.codePointAt(0)>=from&&char.codePointAt(0)<=to);
const overlaps=(a,b)=>{let i=0,j=0;while(i<a.length&&j<b.length){if(a[i][1]<b[j][0])i++;else if(b[j][1]<a[i][0])j++;else return true;}return false;};

test('思源黑体每个字重分完整字体与目录用字子集两段：同家族同字重，用字范围互不重叠',async()=>{
 const generated=faces(await readFile(new URL('catalog/source-han-sans.css',root),'utf8'));
 // 家族只在这一个文件里登记：frame.css 若再登记不限范围的完整字体，逐帧画面按文字选分片时又会把它整份载入。
 assert.equal(faces(await readFile(new URL('catalog/frame.css',root),'utf8')).some(rule=>rule['font-family']===family),false);
 assert.equal(generated.length,6);
 for(const [weight,name] of [[300,'Light'],[400,'Regular'],[700,'Bold']]){
  const pair=generated.filter(rule=>rule['font-weight']===String(weight));
  assert.equal(pair.length,2,'字重 '+weight);
  for(const rule of pair){
   assert.equal(rule['font-family'],family);
   assert.equal(rule['font-style'],'normal');
   assert.equal(rule['font-display'],'swap');
   assert.match(rule.src,/^url\("fonts\/[^"]+"\) format\("woff2"\)$/);
   await readFile(new URL('catalog/'+rule.src.match(/"([^"]+)"/)[1],root));
   assert.match(rule['unicode-range'],/^U\+[0-9A-F]+(-[0-9A-F]+)?(,U\+[0-9A-F]+(-[0-9A-F]+)?)*$/);
  }
  const complete=pair.find(rule=>rule.src.includes(`SourceHanSansSC-${name}.woff2`)),subset=pair.find(rule=>rule.src.includes(`WiseHanSC-${name}.catalog.woff2`));
  assert.ok(complete&&subset,'字重 '+weight+' 须各有完整字体与子集');
  assert.equal(overlaps(intervals(complete['unicode-range']),intervals(subset['unicode-range'])),false,'字重 '+weight+' 的两段范围重叠');
  for(const char of '目录动效闪光转向波')assert.ok(covered(subset,char)&&!covered(complete,char),'「'+char+'」应由子集承接');
 }
});

test('目录页与逐帧画面都在 frame.css 之后载入分段登记',async()=>{
 const page=await readFile(new URL('catalog/index.html',root),'utf8');
 const links=[...page.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(match=>'catalog/'+match[1]);
 for(const list of [FRAME_STYLES,links]){
  const frame=list.indexOf('catalog/frame.css');
  assert.ok(frame>=0&&list.indexOf('catalog/source-han-sans.css')===frame+1,list.join('、'));
 }
});
