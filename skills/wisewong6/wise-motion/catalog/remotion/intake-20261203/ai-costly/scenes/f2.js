// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 源工程镜头页 src/F2.html 的画面搬移：规则/记忆副本每轮对话沿弧线飞进上下文窗口。
// SHOTFN 里写字幕（#sub）的段落不搬；其余逐行照搬。CENTERLIM=0、NOFOCUS 保持原页设置。
export const page={
 id:'F2',t0:157.91,useLines:[],centerLim:0,
 css:'',
 markup:`<div id="view"><div id="world" class="cam" style="width:1080px;height:1050px">
<div id="rf" data-static class="hero abs" style="left:72px;top:260px;width:420px;height:200px;padding:18px 32px">
 <div class="cap">规则文件</div><div class="h3" style="margin-top:4px">AGENTS.md</div>
 <div class="rb r0" style="height:8px;border-radius:999px;background:var(--line);margin-top:8px;width:88%"></div><div class="rb r1" style="height:8px;border-radius:999px;background:var(--line);margin-top:8px;width:64%"></div><div class="rb r2" style="height:8px;border-radius:999px;background:var(--line);margin-top:8px;width:76%"></div></div>
<div id="lib" data-static class="card abs" style="left:72px;top:480px;width:420px;height:440px;padding:24px 28px 28px"><div class="cap" style="margin-bottom:16px">明细 · 聊天记录</div><div class="st s0" style="height:44px;margin-top:0px;border-radius:12px;background:var(--tint);display:flex;align-items:center;padding:0 16px"><span class="cap" style="color:var(--ink2)">10/21 周报模板分三块</span></div><div class="st s1" style="height:44px;margin-top:12px;border-radius:12px;background:var(--tint);display:flex;align-items:center;padding:0 16px"><span class="cap" style="color:var(--ink2)">10/24 预算上限 3 万</span></div><div class="st s2" style="height:44px;margin-top:12px;border-radius:12px;background:var(--tint);display:flex;align-items:center;padding:0 16px"><span class="cap" style="color:var(--ink2)">10/26 B 上线要 6 周</span></div><div class="st s3" style="height:44px;margin-top:12px;border-radius:12px;background:var(--tint);display:flex;align-items:center;padding:0 16px"><span class="cap" style="color:var(--ink2)">10/28 选 A：成本低、改动小</span></div><div class="st s4" style="height:44px;margin-top:12px;border-radius:12px;background:var(--tint);display:flex;align-items:center;padding:0 16px"><span class="cap" style="color:var(--ink2)">11/02 下周三前上线</span></div><div class="st s5" style="height:44px;margin-top:12px;border-radius:12px;background:var(--tint);display:flex;align-items:center;padding:0 16px"><span class="cap" style="color:var(--ink2)">11/03 老板要一页纸</span></div>
 <div id="scan" class="abs" style="left:16px;top:0;width:388px;height:52px;border:4px solid var(--y);border-radius:12px;opacity:0"></div></div>
<div id="cx" data-static class="hero abs" data-ovok=".cp,#hit" style="left:588px;top:80px;width:420px;height:840px;overflow:hidden">
 <div style="height:64px;border-bottom:2px solid var(--ink);display:flex;align-items:center;padding:0 24px;gap:12px"><span class="cap" style="color:var(--ink)">上下文</span><span class="cap" style="margin-left:auto">第 <span id="rn">1</span> 次对话</span></div>
 <div id="q" class="abs" style="left:24px;top:340px;width:372px;padding:12px 24px;border-radius:24px 24px 12px 24px;background:var(--y);opacity:0"><span class="b2">上次为什么选 A？</span></div></div>
<div id="cp" data-static class="cp abs" style="left:0;top:0;width:372px;height:88px;border-radius:12px;background:var(--y2);display:flex;align-items:center;padding:0 24px;opacity:0"><span class="b2">AGENTS.md</span></div>
<div id="hit" data-static class="abs" style="left:0;top:0;width:372px;height:52px;border-radius:12px;background:var(--y2);display:flex;align-items:center;padding:0 16px;opacity:0"><span class="cap" style="color:var(--ink)">10/28 选 A：成本低、改动小</span></div>
<svg id="beam" data-static class="abs" data-bg style="left:0;top:0" width="1080" height="1050"><path id="bp" d="M588 490 C 540 490, 540 600, 492 600" stroke="#1C1819" stroke-width="2" stroke-dasharray="8 8" fill="none" opacity="0"/></svg><div id="mem" data-static class="card abs" style="left:72px;top:80px;width:420px;height:160px;padding:24px 32px;background:var(--y2)"><div class="cap">记忆</div><div class="b2" style="margin-top:12px">回答简短 · 不用紫色</div></div><div id="mc" data-static class="abs" style="left:0;top:0;width:372px;height:78px;border-radius:12px;background:var(--tint);padding:18px 24px;opacity:0"><span class="b2">记忆 · 回答简短</span></div></div></div>`,
 spec:[],
 shotfn:({$,qa,M})=>{
  const R=qa('.rb'),S=qa('.st');
  const rf=$('rf'),lib=$('lib'),cx=$('cx'),mem=$('mem'),cp=$('cp'),mc=$('mc'),rn=$('rn'),question=$('q'),scan=$('scan'),beam=$('bp'),hit=$('hit');
  function reveal(e,t,a){const p=M.p(t,a,.4);e.style.opacity=p;e.style.transform=`translateY(${24*(1-M.qio(p))}px)`}
  return t=>{
   // Grow the centered stack upward as each next card enters; only then move the whole stack left.
   const second=M.qio(M.p(t,1.3,.6)),third=M.qio(M.p(t,2.65,.7)),left=M.qio(M.p(t,3.85,.7));
   const x=258*(1-left),memoryY=420-110*second-230*third;
   mem.style.opacity=M.p(t,.1,.4);mem.style.transform=`translate(${x}px,${memoryY-80}px)`;
   rf.style.opacity=M.p(t,1.3,.4);rf.style.transform=`translate(${x}px,${memoryY+180+40*(1-second)-260}px)`;
   lib.style.opacity=M.p(t,2.65,.45);lib.style.transform=`translate(${x}px,${memoryY+400+50*(1-third)-480}px)`;
   reveal(cx,t,4.6);
   R.forEach((e,i)=>{e.style.transformOrigin='left';e.style.transform=`scaleX(${M.q4(M.p(t,1.5+i*.2,.4))})`});
   S.forEach((e,i)=>{e.style.opacity=M.p(t,2.75+i*.07,.25);e.style.transform='none';e.style.background='var(--tint)';e.querySelector('span').style.opacity=1});
   // Three fresh rounds: one rule copy and one memory copy per round. The third remains.
   const start=5.85,period=.62,round=Math.max(0,Math.min(2,Math.floor((t-start)/period))),a=start+round*period;
   rn.textContent=String(round+1);
   const fly=M.qio(M.p(t,a,.38)),visible=t<start?0:Math.min(M.p(t,a,.12),round<2?1-M.p(t,a+.46,.16):1);
   cp.style.opacity=visible;mc.style.opacity=visible;
   cp.style.transform=`translate(${M.lerp(100,612,fly)}px,${M.lerp(330,172,fly)-35*Math.sin(Math.PI*fly)}px)`;
   mc.style.transform=`translate(${M.lerp(100,612,fly)}px,${M.lerp(150,278,fly)-35*Math.sin(Math.PI*fly)}px)`;
   // Query once, scan once, then move the same #hit into the context and leave it there.
   reveal(question,t,7.75);
   const scanning=t>=8.05&&t<9.05,scanProgress=M.sio(M.p(t,8.05,.65));
   scan.style.opacity=scanning?1:0;scan.style.transform=`translateY(${76+3*56*scanProgress}px)`;
   beam.setAttribute('opacity',scanning?'1':'0');beam.setAttribute('d','M588 460 C540 460 540 746 492 746');beam.style.strokeDashoffset=String(-t*60);
   const transfer=9.05,progress=M.qio(M.p(t,transfer,.65));
   hit.style.opacity=t>=transfer?1:0;hit.style.transform=`translate(${M.lerp(102,612,progress)}px,${M.lerp(728,540,progress)-45*Math.sin(Math.PI*progress)}px)`;
   S[3].style.background=t>=8.7?'var(--y2)':'var(--tint)';
   // Keep the archive row, but suppress its text while the single result copy travels.
   S[3].querySelector('span').style.opacity=t<transfer?1:t<transfer+.65?0:.35;
  };
 },
};
