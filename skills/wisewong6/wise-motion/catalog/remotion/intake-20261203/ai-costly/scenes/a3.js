// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// 源工程镜头页 src/A3.html 的画面搬移：API 账单小票从横杆下方整张抽出展开（带高频微颤），
// 合计金额滚动、红色 traveling 下划线扫过（引擎的 SPEC count/mark 项接力）。
// #wm（≈五毛钱结论）被页面样式 display:none 隐藏，按原样保留；字幕 #sub 不搬。
// 原页对 focus 条的可见性修正随 focus.js 一起不搬（本批次不带旁白焦点条）。
export const page={
 id:'A3',t0:6.62,useLines:[3],
 css:`#wm{display:none!important}`,
 markup:`<div id="view"><div id="world" class="cam" style="width:1080px;height:1050px">
<div id="hi" class="m u abs" style="left:72px;top:60px;max-width:none">你好。</div>
<div id="slot" class="abs" style="left:260px;top:24px;width:720px;height:22px;background:var(--ink);border-radius:12px"></div><div id="rcc" class="clip" style="left:270px;top:34px;width:720px;height:790px"><div id="rc" class="hero abs" style="left:10px;top:0;width:680px;padding:44px 60px 40px;border-radius:0 0 12px 12px">
 <div class="cap">API 账单 · 示例</div><div class="h3" style="margin-top:6px">这一次请求</div>
 <div style="margin:26px 0 10px;border-top:2px dashed var(--line)"></div>
 <div class="ln b2" style="display:flex;justify-content:space-between"><span class="ink2">输入</span><span>33,000 tokens</span></div>
 <div class="ln b2" style="display:flex;justify-content:space-between"><span class="ink2">单价</span><span>$2 / 百万 tokens</span></div>
 <div class="ln b2" style="display:flex;justify-content:space-between"><span class="ink2">汇率</span><span>6.718</span></div>
 <div style="margin:22px 0 18px;border-top:2px dashed var(--line)"></div>
 <div style="display:flex;justify-content:space-between;align-items:flex-end"><span class="h3">合计</span><span id="tot" class="d1 red mk" style="font-size:120px;line-height:120px;background-size:0% 42%">¥0.44</span></div>
 <div class="cap" style="margin-top:18px">按 GPT-6.1 Sol API 标价估算 · 未计缓存优惠</div>
</div></div>
<div id="wm" class="abs" style="left:72px;top:850px;width:936px;display:flex;align-items:center;justify-content:center;gap:20px"><span class="h2">≈ 五毛钱</span><span class="cap">只为一句问候</span></div></div></div>`,
 spec:[['#hi',0,'up',{}],['#slot',0,'grow',{}],['#tot','L3:五毛-0.6','count',{}],['#tot','L3:五毛','mark',{}],['#wm','L3:五毛+0.2','fade',{}]],
 shotfn:({$,AT,U})=>{
  const rc=$('rc');
  return t=>{const H=rc.offsetHeight;const a=AT('L3:按')-0.3,b=AT('L3:五毛')-0.6;const p=U.C((t-a)/(b-a));
   const y=-H+(H)*(p<1?p:1);rc.style.transform='translateY('+y+'px) translateX('+(Math.sin(t*40)*(p>0&&p<1?0.6:0))+'px)'};
 },
};
