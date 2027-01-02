// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 源工程镜头页 src/E9.html 的画面搬移：交接文档小卡从旧窗口抛到新窗口。
// 页面把 #cp（底部说明行）整行隐藏，保持原样。字幕 #sub 与页眉不搬。
export const page={
 id:'E9',t0:144.76,useLines:[33],
 css:`#dc{overflow:hidden}
#cp{display:none!important}`,
 markup:`<div id="view"><div id="world" class="cam" style="width:1080px;height:1050px"><div id="ow" data-ovok="#dc" class="card abs" style="left:72px;top:200px;width:400px;height:520px;padding:26px;background:var(--tint)"><div class="b2 bold">旧窗口</div><div style="margin-top:20px"><div class="meter red"><span>已用</span><span class="tr" style="width:150px"><span class="fl" style="display:block;width:92%"></span></span><b>92%</b></div></div><div style="height:12px;border-radius:12px;background:#E3D3C3;margin-top:22px;width:90%"></div><div style="height:12px;border-radius:12px;background:#E3D3C3;margin-top:22px;width:76%"></div><div style="height:12px;border-radius:12px;background:#E3D3C3;margin-top:22px;width:84%"></div><div style="height:12px;border-radius:12px;background:#E3D3C3;margin-top:22px;width:60%"></div><div style="height:12px;border-radius:12px;background:#E3D3C3;margin-top:22px;width:88%"></div><div style="height:12px;border-radius:12px;background:#E3D3C3;margin-top:22px;width:70%"></div><div style="height:12px;border-radius:12px;background:#E3D3C3;margin-top:22px;width:80%"></div></div>
<div id="nw" data-ovok="#dc" class="hero abs" style="left:608px;top:200px;width:400px;height:520px;padding:26px"><div class="b2 bold">新窗口</div><div style="margin-top:20px"><div class="meter"><span>已用</span><span class="tr" style="width:150px"><span class="fl" style="display:block;width:3%"></span></span><b>3%</b></div></div><div id="go" style="margin-top:40px;opacity:0"><div class="cap">接着干</div><div class="b2 bold">模板 70% <svg class="solidArrow" aria-hidden="true" width="1em" height="1em" viewBox="0 0 24 24" style="display:inline-block;vertical-align:-.12em;"><path d="M2 10 H14 V5 L23 12 L14 19 V14 H2 Z" fill="currentColor" stroke="none"/></svg> 补图表</div><div style="margin-top:14px;height:16px;border-radius:12px;background:var(--line);overflow:hidden"><div id="pb" style="height:100%;width:70%;background:var(--ink)"></div></div></div></div>
<div id="dc" data-ovskip class="abs" style="left:0;top:0;width:204px;height:180px;background:#FFFFFF;border:2px solid var(--ink);border-radius:12px;padding:14px"><div class="mono bold" style="font-size:28px;line-height:40px;white-space:nowrap">任务交接.md</div><div style="display:flex;gap:6px;align-items:center;margin-top:9px"><i style="display:block;width:12px;height:12px;border-radius:12px;background:var(--y)"></i><i style="display:block;height:6px;border-radius:12px;background:var(--line);width:80px"></i></div><div style="display:flex;gap:6px;align-items:center;margin-top:9px"><i style="display:block;width:12px;height:12px;border-radius:12px;background:var(--y)"></i><i style="display:block;height:6px;border-radius:12px;background:var(--line);width:64px"></i></div><div style="display:flex;gap:6px;align-items:center;margin-top:9px"><i style="display:block;width:12px;height:12px;border-radius:12px;background:var(--y)"></i><i style="display:block;height:6px;border-radius:12px;background:var(--line);width:90px"></i></div></div>
<div id="cp" class="abs" style="left:72px;top:800px"><span class="h3">新窗口只读这一份</span></div></div></div>`,
 spec:[['#ow',0,'up',{}],['#nw',0.1,'up',{}],['#cp','L33:继续-0.3','up',{}]],
 shotfn:({$,AT,U})=>{
  const d=$('dc'),g=$('go'),pb=$('pb');
  return t=>{
   const a=AT('L33:读取')-0.4;const p=U.eIO(U.C((t-a)/1.0));
   const x=170+(706-170)*p, y=420-Math.sin(p*Math.PI)*260+(p>=1?-0:0);d.style.opacity=p>=1?Math.max(0,1-(t-a-1)/0.3):1;d.style.transform='translate('+x+'px,'+(y-(p>=1?40:0)*U.C((t-a-1)/0.3))+'px) rotate('+(Math.sin(p*Math.PI)*-8)+'deg) scale('+(p>=1?1-0.3*U.C((t-a-1)/0.3):1)+')';
   const q=U.C((t-a-1.35)/0.3);g.style.opacity=q;pb.style.width=(70+25*U.C((t-a-1.4)/2.5))+'%'};
 },
};
