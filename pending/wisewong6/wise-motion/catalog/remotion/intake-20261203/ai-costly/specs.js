// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 2026-12-03 收录批次《为什么你的 AI 又贵又难用》的片段规格。
// start/end/poster 为成片秒，播放秒与成片秒 1:1（rate 1）；view 为源画布 1080×1440 坐标系里的取景框。
// sourceTime 按「成片秒 → 镜头页内动画秒」的口径换算，与审核页 build_review.py 的 sceneTime 一致：
//   local = clamp(成片秒 − 镜头 t0, 0, (frames−1)/fps) × 1.2，再依次过 animation_anchors 与 previous_time_map。
import {SHOTS, FPS, SPEED} from './shots.js';

export const SPECS=Object.freeze([
 {id:'note-chip-arc-into-doc',name:'要点纸片飞入文档',scene:'E8',start:84.38,end:86.11,poster:85.05,view:[40,330,1000,930]},
 {id:'note-chip-arc-into-doc',variant:'handoff',label:'交接单飞递到新窗口',factory:'note-chip-arc-into-doc-handoff',name:'要点纸片飞入文档',scene:'E9',start:91.3,end:92.43,poster:91.65,view:[40,340,1000,800]},
 {id:'note-chip-arc-into-doc',variant:'rounds',label:'每轮副本飞入上下文',factory:'note-chip-arc-into-doc-rounds',name:'要点纸片飞入文档',scene:'F2',start:108.32,end:109.24,poster:108.6,view:[40,200,1000,900]},
 {id:'card-compress-merge',variant:'ai-costly-records',label:'对话记录折成摘要',factory:'ai-costly-records',name:'卡片压缩合并',scene:'E4',start:61.84,end:63.58,poster:62.51,view:[40,190,1000,920]},
 {id:'dwell-carousel',variant:'ai-costly-desk',label:'桌面卡片依次递补',factory:'ai-costly-desk',name:'停留轮播',scene:'B4',start:30.24,end:32.9,poster:31.46,view:[40,190,1040,970]},
 {id:'staged-build',variant:'ai-costly-fill',label:'水槽五层依次注满',factory:'ai-costly-fill',name:'内容逐层叠加',scene:'B2',start:19.36,end:23.33,poster:21.08,view:[40,170,960,900]},
 {id:'vertical-feed',variant:'ai-costly-overflow',label:'满槽上滚顶部渐隐',factory:'ai-costly-overflow',name:'连续向上滚动',scene:'B3',start:24.8,end:26.57,poster:25.34,view:[40,170,960,900]},
 {id:'focus-zoom',variant:'ai-costly-char-sea',label:'字海推近找重点',factory:'ai-costly-char-sea',name:'放大聚焦',scene:'C5',start:39.84,end:43.07,poster:40.6,view:[40,240,1000,860]},
 {id:'timeline-keyframe-playhead',variant:'ai-costly-scan',label:'扫描框逐格点亮',factory:'ai-costly-scan',name:'游标扫过节点',scene:'C1',start:33.34,end:35.2,poster:34.33,view:[40,170,1000,920]},
 {id:'scroll-unroll-feed',variant:'ai-costly-receipt',label:'账单展开报合计',factory:'ai-costly-receipt',name:'卷轴展开滚动',scene:'A3',start:4.57,end:7.63,poster:6.6,view:[40,350,980,880]},
 {id:'countdown-dial',variant:'ai-costly-clock',label:'时钟快转画弧',factory:'ai-costly-clock',name:'表盘倒计时',scene:'E6',start:69.57,end:73.71,poster:71.28,view:[30,180,1000,950]},
 {id:'send-press-ring',variant:'ai-costly-new-session',label:'光标点击开新窗口',factory:'ai-costly-new-session',name:'按钮按压扩圈',scene:'E1',start:48.55,end:50.5,poster:49.32,view:[40,190,1000,950]},
].map(s=>Object.freeze({rate:1,factory:s.factory||s.id,duration:s.end-s.start,preview:s.poster-s.start,...s})));

export function resolveSpec(id,variant){const s=SPECS.find(s=>s.id===id&&(!variant?s.variant===undefined:s.variant===variant));if(!s)throw Error('未找到收录动作：'+id+'/'+variant);return s;}

function remap(n,p){if(!p||!p.length)return n;if(n<=p[0][0])return p[0][1];for(let i=1;i<p.length;i++){if(n<=p[i][0]){const a=p[i-1],b=p[i];return a[1]+(b[1]-a[1])*(n-a[0])/(b[0]-a[0])}}return p[p.length-1][1]}

export function sourceTime(spec,seconds){
 if(!Number.isFinite(seconds))throw TypeError('播放时间必须是有限数字');
 const film=Math.max(spec.start,Math.min(spec.end,spec.start+seconds*spec.rate));
 const s=SHOTS[spec.scene];
 const local=Math.max(0,Math.min(film-s.t0,(s.frames-1)/FPS))*SPEED;
 return remap(remap(local,s.anchors),s.ptm);
}
