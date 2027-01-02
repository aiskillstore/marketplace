// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 源工程镜头页 src/B3.html 的画面搬移：塞满的水槽整体上滚，顶层旧内容在开口处被渐变遮罩吞掉，读数顶满。
// 左侧三段说明文字（#big/#t1/#t2）随原 SPEC 的旁白锚点淡入；字幕 #sub 不搬。
export const page={
 id:'B3',t0:28.73,useLines:[9],centerLim:0,
 css:`.tank{position:absolute;background:white;border:4px solid var(--ink);border-top:none;border-radius:0 0 24px 24px;overflow:hidden}.lay{position:absolute;left:0;right:0;display:flex;align-items:center;justify-content:center;font-size:28px;line-height:40px;border-top:2px solid var(--wood);overflow:hidden;white-space:nowrap}#scrollArea{position:absolute;left:0;right:0;overflow:hidden}#history{position:absolute;left:0;right:0;top:0}`,
 markup:`<div id="view"><div id="world" class="cam" style="width:1080px;height:1050px"><div id="tk" data-static class="tank" style="left:600px;top:150px;width:360px;height:740px">
<div class="lay" id="l_sys" style="background:var(--ink);color:white;height:60px">系统提示词</div>
<div id="scrollArea"><div id="history">
<div class="lay" id="l0" style="background:var(--y)">较早的提问</div>
<div class="lay" id="l1" style="background:var(--wood);color:white">工具调用结果</div>
<div class="lay" id="l2" style="background:var(--wood);color:white">已读技能说明</div>
<div class="lay" id="l3" style="background:var(--y2)">之前的回答</div>
<div class="lay" id="l4" style="background:var(--tint)">新一轮提问</div>
<div class="lay" id="l5" style="background:var(--wood);color:white">最新工具结果</div>
<div class="lay" id="l6" style="background:var(--y2)">最新回答</div>
</div></div></div>
<div data-static class="abs" style="left:586px;top:150px;width:388px;height:4px;background:var(--ink)"></div>
<div id="hud" data-static class="abs" style="left:600px;top:40px;width:360px;display:flex;justify-content:space-between;align-items:baseline"><span class="cap">上下文窗口</span><span class="h3">已用 <span id="pc">86</span>%</span></div>
<div id="big" class="abs" style="left:72px;top:150px;width:380px"><div class="cap">窗口上限</div><div class="d1 red">100%</div></div>
<div id="t1" class="abs" style="left:72px;top:420px;width:380px"><div class="h3">早期内容</div><div class="b2 ink2" style="margin-top:12px">对话、工具结果</div></div>
<div id="t2" class="abs" style="left:72px;top:700px;width:380px"><div class="h2 red">看不见</div><div class="cap" style="margin-top:12px">已移出本次上下文</div></div></div></div>`,
 spec:[['#big','L9:超出-0.2','fade',{}],['#t1','L9:超出+0.3','fade',{}],['#t2','L9:看不见-0.2','fade',{}]],
 shotfn:({$,M})=>{
  return t=>{const fill=M.qio(M.p(t,0,.6)),scroll=280*M.qio(M.p(t,.65,2.15)),gap=106*(1-fill),sys=$('l_sys'),area=$('scrollArea');
   sys.style.top=gap+'px';sys.style.transform='none';sys.style.opacity=1;
   area.style.top=(60+gap)+'px';area.style.height=(676-gap)+'px';const fade=70*M.p(t,.65,.4);area.style.maskImage=area.style.webkitMaskImage=`linear-gradient(to bottom,transparent 0px,black ${fade}px)`;
   let y=0;const hs=[110,170,140,150,106*fill,Math.min(170,scroll),Math.max(0,scroll-170)];hs.forEach((h,i)=>{const e=$('l'+i);e.style.top=y+'px';e.style.height=h+'px';e.style.opacity=h>1?1:0;y+=h});
   $('history').style.transform=`translateY(${-scroll}px)`;$('pc').textContent=Math.round((736-gap)/736*100);};
 },
};
