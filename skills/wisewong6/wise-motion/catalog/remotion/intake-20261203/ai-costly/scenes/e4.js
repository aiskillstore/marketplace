// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 源工程镜头页 src/E4.html 的画面搬移：五行对话记录叠压成黄色摘要卡，右上角窗口用量同源下降。
// #compactLabel 被页面样式隐藏、结尾新对话气泡由 SHOTFN 压为透明，均按原样保留；字幕 #sub 不搬。
export const page={
 id:'E4',t0:110.73,useLines:[25],centerLim:0,
 css:`.chatBubble{padding:16px 24px;border-radius:18px;font-size:36px;line-height:50px;max-width:92%;width:fit-content}.chatBubble.user{background:var(--y2);margin-left:auto}.chatBubble.assistant{background:var(--tint)}
#compactLabel{display:none!important}`,
 markup:`<div id="view"><div id="world" class="cam" style="width:1080px;height:1050px"><div data-static class="abs" style="left:72px;top:50px;width:936px;display:flex;justify-content:space-between;align-items:center"><div class="h2">压缩上下文</div><div style="text-align:right"><div class="cap">窗口已用</div><div class="h2" id="pc">98%</div></div></div><div data-static id="context" class="hero abs" style="left:120px;top:230px;width:840px;height:700px;overflow:hidden"><div style="padding:18px 28px;border-bottom:2px solid var(--line);font-size:28px;color:var(--ink2)">当前上下文</div><div id="records" style="position:absolute;left:28px;right:28px;top:96px;height:540px"><div class="record" id="record0" style="position:absolute;left:0px;top:0px;width:620px;height:82px;padding:16px 24px;background:var(--tint);border-radius:16px;font-size:36px;line-height:50px">周报要哪几块？</div><div class="record" id="record1" style="position:absolute;left:150px;top:102px;width:620px;height:82px;padding:16px 24px;background:var(--y2);border-radius:16px;font-size:36px;line-height:50px">背景、数据、计划……</div><div class="record" id="record2" style="position:absolute;left:0px;top:204px;width:620px;height:82px;padding:16px 24px;background:var(--tint);border-radius:16px;font-size:36px;line-height:50px">比较一下 A / B / C</div><div class="record" id="record3" style="position:absolute;left:150px;top:306px;width:620px;height:82px;padding:16px 24px;background:var(--y2);border-radius:16px;font-size:36px;line-height:50px">A 成本低，B 上线慢……</div><div class="record" id="record4" style="position:absolute;left:0px;top:408px;width:620px;height:82px;padding:16px 24px;background:var(--tint);border-radius:16px;font-size:36px;line-height:50px">那就选 A 吧</div></div><div id="summary" style="position:absolute;left:28px;right:28px;top:96px;padding:22px 28px;background:var(--y2);border-radius:16px;height:150px"><div class="cap ink2">对话摘要</div><div class="h3" style="margin-top:8px">周报三块 · 决定选 A</div></div><div id="continue" style="position:absolute;left:28px;right:28px;top:300px"><div class="chatBubble user">继续完善下一步计划</div><div class="chatBubble assistant" style="margin-top:26px">好，接着往下做。</div></div></div><div data-static id="compactLabel" class="abs h3" style="left:72px;top:970px;width:936px;text-align:center">把之前的对话，收成一份摘要</div></div></div>`,
 spec:[],
 shotfn:({$,qa,AT,M})=>{
  return t=>{
   const a=AT('L25:总结')-.35,b=AT('L25:摘要')+.3,p=M.qio(M.p(t,a,b-a));
   qa('.record').forEach((e,i)=>{e.style.transform=`translateY(${-i*102*p}px) scale(${1-.08*p})`;e.style.opacity=1-M.p(p,.65,.35);e.style.transformOrigin='top center'});
   $('summary').style.opacity=M.p(p,.68,.32);$('pc').textContent=Math.round(98-79*p)+'%';
   const c=M.p(t,AT('L25:继续')-.15,.4);$('continue').style.opacity=c;$('continue').style.transform=`translateY(${20*(1-c)}px)`;
   $('compactLabel').textContent=t>=AT('L25:腾出')?'腾出空间，继续对话':'把之前的对话，收成一份摘要';$('compactLabel').style.opacity=M.p(t,AT('L25:压缩')-.2,.3);
  };
 },
};
