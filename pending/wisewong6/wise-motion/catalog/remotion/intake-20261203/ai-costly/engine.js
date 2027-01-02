// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
// v16 画面运行时的忠实移植（源工程 src/anim.js 与 src/lib16.js）：
// - 只做影子根作用域化与每帧求值；字幕（#sub 与 subs）、镜头组 CAMS、旁白焦点条（focus.js）、
//   音效记录与重叠检查（ov.js）不属画面，不搬。
// - 所有求值只依赖传入的页内秒 t，任意顺序、反复定位结果一致。
// - GRAM/CENTER 依赖 getBoundingClientRect，取景容器是固定的 1080×1440 画布，布局与原页一致。

// —— lib16.js 的 M（编舞助手，逐条照搬）——
export const M={
 C:(x)=>Math.max(0,Math.min(1,x)),
 p(t,a,d){return M.C((t-a)/d)},
 expo:x=>x>=1?1:1-Math.pow(2,-10*x), q4:x=>1-Math.pow(1-x,4), sio:x=>-(Math.cos(Math.PI*x)-1)/2,
 qio:x=>x<.5?8*x**4:1-Math.pow(-2*x+2,4)/2, p2i:x=>x*x, lin:x=>x,
 back:x=>{const c1=1.4,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2)},
 settle(t,a,amp=1,f=16,k=7){const u=t-a;return u<=0?0:amp*Math.exp(-k*u)*Math.sin(u*f)},
 lerp:(a,b,x)=>a+(b-a)*x,
 type(el,txt,t,a,b){const n=t<a?0:Math.min(txt.length,Math.round(txt.length*M.C((t-a)/(b-a))));if(el.__n!==n){el.textContent=txt.slice(0,n);el.__n=n}
  const c=el.nextElementSibling;if(c&&c.classList.contains('caret'))c.style.opacity=(t>=a&&t<b+0.2)?1:0},
 arc(el,t,a,d,dx,dy,h=0,s0=1,s1=1,ease){const e=(ease||M.qio)(M.p(t,a,d));const x=dx*e,y=dy*e-h*Math.sin(Math.PI*e),s=M.lerp(s0,s1,e);el.style.transform=`translate(${x}px,${y}px) scale(${s})`;return e},
 show(el,v){el.style.opacity=v},
};

// —— anim.js 的 U（缓动函数，逐条照搬）——
export const U=(()=>{const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
 const eO=x=>1-Math.pow(1-x,3), eIO=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
 const bO=x=>{const c1=1.1,c3=c1+1;return x<=0?0:1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2)};
 const L=(a,b,x)=>a+(b-a)*x;
 const expO=x=>x>=1?1:1-Math.pow(2,-10*x), q4O=x=>1-Math.pow(1-x,4), sIO=x=>-(Math.cos(Math.PI*x)-1)/2, p2I=x=>x*x, q2O=x=>1-(1-x)*(1-x);
 const bk=x=>{const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2)};
 return {C,eO,eIO,bO,L,expO,q4O,sIO,p2I,q2O,bk};})();

// —— anim.js 的 AT（旁白锚点；lines 为 scenes/lines.js 的子集，t0 为镜头页自身声明的起点）——
export function makeAT(lines,t0){
 return function AT(spec){
  spec=String(spec).trim();let off=0;let m;
  while((m=spec.match(/^(.+?)([+-]\d*\.?\d+)$/))&&!/^-?\d*\.?\d+$/.test(spec)){spec=m[1];off+=parseFloat(m[2])}
  if(/^-?\d*\.?\d+$/.test(spec))return parseFloat(spec)+off;
  const mm=spec.match(/^L(\d+)(?::(.+))?$/);if(!mm)throw new Error('bad AT '+spec);
  const ln=lines[mm[1]];if(!ln)throw new Error('AT line missing '+spec);
  const k=ln.n.indexOf(mm[2].toLowerCase());if(k<0)throw new Error('AT key not found '+spec);
  return ln.t[k]+off-t0};
}

// —— v16.css 中所选场景用到的规则（逐条照搬，去掉 @font-face 与字幕/页眉规则；字体经 FontFace 装载）——
export const V16_CSS=`
:host,:root{--bg:#FDF0E7;--ink:#1C1819;--ink2:#5B524C;--ink3:#A39890;--line:#E3D3C3;--tint:#F6E6D7;--y:#F2BB3C;--y2:#FBE1A1;--r:#E15151;--r2:#F6E6D7;--wood:#5B524C;--sh:none}
*{box-sizing:border-box;margin:0;padding:0;font-family:Smiley,sans-serif!important;font-weight:400!important;font-style:normal!important;font-synthesis:none!important;letter-spacing:0!important;box-shadow:none!important;text-shadow:none!important}
#stage{position:absolute;inset:0;overflow:hidden}
#view{position:absolute;left:0;top:150px;width:1080px;height:1050px;overflow:hidden}
.abs{position:absolute}
.hero{background:#FFFFFF;border:4px solid var(--ink);border-radius:24px}
.card{background:#FFFFFF;border:2px solid var(--ink);border-radius:24px}
.flat{background:var(--tint);border-radius:24px}
.yel{background:var(--y)}
.d1{font-size:120px;line-height:120px}
.h2{font-size:72px;line-height:84px}
.h3{font-size:48px;line-height:62px}
.b1{font-size:36px;line-height:50px}
.b2{font-size:36px;line-height:50px}
.cap{font-size:28px;line-height:40px;color:var(--ink3);white-space:nowrap}
.mono{}.bold{}.ink2{color:var(--ink2)}.ink3{color:var(--ink3)}.red{color:var(--r)}
.mk{background:linear-gradient(var(--y2),var(--y2)) no-repeat 0 90%/100% 40%;padding:0 4px}
.win{overflow:hidden;display:flex;flex-direction:column}
.win>.bar{height:64px;flex:none;display:flex;align-items:center;gap:12px;padding:0 24px;border-bottom:2px solid var(--ink);font-size:28px;line-height:40px;white-space:nowrap;background:#FFFFFF}
.win>.bar .t{margin-left:8px}.win>.bar .r{margin-left:auto;font-size:28px;color:var(--ink2)}
.m{max-width:80%;border-radius:24px;padding:12px 28px;font-size:36px;line-height:50px}
.m.u{align-self:flex-end;background:var(--y);border-bottom-right-radius:12px}
.meter{display:flex;align-items:center;gap:16px;font-size:28px;line-height:40px;white-space:nowrap}
.meter .tr{width:240px;height:12px;border-radius:999px;background:var(--line);overflow:hidden;flex:none}.meter .fl{height:100%;background:var(--ink);border-radius:999px}
.meter.red .fl{background:var(--r)}.meter.red b{color:var(--r)}
.chip{display:inline-flex;align-items:center;gap:8px;border-radius:999px;padding:4px 20px;font-size:28px;line-height:40px;white-space:nowrap}
.chip.k{background:var(--ink);color:#FFFFFF}
.clip{position:absolute;overflow:hidden}
.cam{position:absolute;left:0;top:0;transform-origin:0 0}
svg *:not([fill]){fill:#1C1819}
svg:not([fill]){fill:#1C1819}
`;

const DUR={rise:.55,wipe:.5,unfold:.6,tag:.4,pop:.34,up:.42,left:.42,right:.42,grow:.6,growy:.6,type:.8,count:.8,fade:.3,drop:.45,none:0,zoom:.55,mark:.45,from:.6};

// 组装一个镜头页的逐帧渲染器；page 由 scenes/ 里的模块提供（markup/css/spec/lines/t0/centerLim/shotfn）。
export function createSceneRunner(shadow,page){
 const $=id=>shadow.getElementById(id);
 const AT=makeAT(page.lines,page.t0);
 const items=[];const els=new Set();
 function GRAM(el,fx,it){const r=el.getBoundingClientRect();const cs=getComputedStyle(el);
  const boxed=el.matches('.hero,.card,.flat,.win,.tank,.clip,img,canvas,svg')||cs.backgroundColor!=='rgba(0, 0, 0, 0)'||parseFloat(cs.borderTopWidth)>0;
  const small=r.width<320&&r.height<120;
  if(small&&boxed)return 'tag';
  if(!boxed&&el.textContent.trim()&&!el.querySelector('img,canvas,svg,.hero,.card,.flat')){if(!it.dur)it.dur=Math.min(.9,.28+.035*el.textContent.trim().length);return 'wipe'}
  if(fx==='left'||fx==='right'){it.dx=fx==='left'?-48:48;return 'slide'}
  return 'unfold'}
 function mk(el,at,fx,ex,i){ex=ex||{};let a=at;if(Array.isArray(at))a=at[Math.min(i,at.length-1)];
  if(!el.__base){const cs=getComputedStyle(el);el.__base=cs.transform==='none'?'':cs.transform;el.__op0=parseFloat(cs.opacity);els.add(el)}
  if(fx==='dimonly'){el.__dim=AT(a);return}if(fx==='hideonly'){el.__hide=AT(a);return}
  el.__spec=true;
  const it={el,t:AT(a)+(ex.stagger?i*ex.stagger:0),fx:fx||'pop',dur:parseFloat(ex.dur||0)};
  if(['up','pop','zoom','left','right'].includes(it.fx))it.fx=GRAM(el,it.fx,it);
  if(it.t<=0.06)it.t-=0.2;
  if(ex.dim!==undefined)el.__dim=AT(ex.dim);if(ex.hide!==undefined)el.__hide=AT(ex.hide);
  if(it.fx==='type'){it.txt=el.textContent;}
  if(it.fx==='count'){it.to=parseFloat(el.textContent.replace(/[^\d.]/g,''));it.dec=(el.textContent.split('.')[1]||'').replace(/\D/g,'').length;it.pre=el.textContent.match(/^[^\d]*/)[0];it.suf=el.textContent.match(/[^\d]*$/)[0]}
  items.push(it)}
 // 动画引擎的居中偏移：一次镜头一次常量，永不参与动画。
 // 原页在 1080×1440 画布坐标里量 rect；影子树里量到的是页面坐标，先以画布容器（#stage）为基准
 // 换算回画布坐标（等比除 scale），这样与外部把取景视口放在页面何处无关。
 function CENTER(){const w=$('world');if(!w||w.hasAttribute('data-nocenter'))return;
  const vs=page.view||{scale:1};
  const stage=$('stage');const base=stage?stage.getBoundingClientRect().top:0;
  let y0=1e9,y1=-1e9;w.querySelectorAll('*').forEach(e=>{if(e.closest('.ptc,canvas,svg[data-bg]'))return;const r=e.getBoundingClientRect();if(r.width/vs.scale<4||r.height/vs.scale<4||r.width/vs.scale>1060)return;
   const cs=getComputedStyle(e);const vis=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||cs.backgroundColor!=='rgba(0, 0, 0, 0)'||parseFloat(cs.borderTopWidth)>0||e.tagName==='IMG'||(typeof SVGGraphicsElement!=='undefined'&&e instanceof SVGGraphicsElement);
   if(!vis)return;y0=Math.min(y0,(r.top-base)/vs.scale);y1=Math.max(y1,(r.bottom-base)/vs.scale)});
  if(y1<y0)return;const top=y0-150,bot=y1-150,H=1050,dy=Math.round((H-(bot-top))/2-top);const lim=page.centerLim??220;
  w.style.top=Math.max(-lim,Math.min(lim,dy))+'px'}
 function init(){
  (page.spec||[]).forEach(([sel,at,fx,ex])=>{const q=shadow.querySelectorAll(sel);if(!q.length)throw new Error('SPEC selector none: '+sel);q.forEach((el,i)=>mk(el,at,fx,ex,i))});
  let k=0;[...shadow.querySelectorAll('#world > *')].forEach(el=>{if(el.__spec||el.tagName==='SCRIPT'||el.hasAttribute('data-static'))return;
   if(el.querySelector('*')&&[...el.querySelectorAll('*')].some(c=>c.__spec))return;
   mk(el,(0.08*k++).toFixed(2),'up',{},0);items[items.length-1].auto=true});
  CENTER();
 }
 function apply(it,t){
  const el=it.el;let p=it.fx==='none'?1:M.C((t-it.t)/(it.dur||DUR[it.fx]||.3));let op=1,tr='';const pre=t<it.t;
  switch(it.fx){
   case 'mark':el.style.backgroundSize=`${pre?0:U.eO(p)*100}% 42%`;return;
   case 'count':{const v=pre?0:it.to*U.q2O(p);el.textContent=it.pre+v.toFixed(it.dec)+it.suf;return}
   case 'type':{const n=pre?0:Math.round(it.txt.length*p);if(el.__n!==n){el.textContent=it.txt.slice(0,n);el.__n=n}return}
  }
  if(pre){el.__o*=0;return}
  switch(it.fx){
   case 'rise':tr=`translateY(${(1-U.expO(p))*24}px)`;op=M.C(p*2.5);break;
   case 'wipe':el.style.clipPath=p>=1?'':`inset(-12% ${100-U.q4O(p)*100}% -12% -2%)`;tr=`translateX(${(1-U.q4O(p))*-12}px)`;break;
   case 'unfold':el.style.clipPath=p>=1?'':`inset(-2% -2% ${(1-U.expO(p))*100}% -2%)`;tr=`translateY(${(1-U.expO(p))*16}px)`;break;
   case 'tag':tr=`scale(${U.L(.82,1,U.bk(p))})`;op=M.C(p*3);break;
   case 'slide':tr=`translateX(${(1-U.expO(p))*it.dx}px)`;op=M.C(p*2);break;
   case 'pop':tr=`scale(${U.L(.7,1,U.bO(p))})`;op=M.C(p*3);break;
   case 'up':tr=`translateY(${(1-U.eO(p))*36}px)`;op=M.C(p*1.6);break;
   case 'left':tr=`translateX(${(1-U.eO(p))*-60}px)`;op=M.C(p*1.6);break;
   case 'right':tr=`translateX(${(1-U.eO(p))*60}px)`;op=M.C(p*1.6);break;
   case 'drop':tr=`translateY(${(1-U.bO(p))*-70}px)`;op=M.C(p*3);break;
   case 'grow':el.style.transformOrigin='left center';tr=`scaleX(${U.eO(p)})`;break;
   case 'growy':el.style.transformOrigin='center bottom';tr=`scaleY(${U.eO(p)})`;break;
   case 'zoom':tr=`scale(${U.L(1.08,1,U.eO(p))})`;op=M.C(p*2);break;
   case 'fade':op=p;break;
   case 'from':tr=`translate(${(1-U.eIO(p))*it.dx}px,${(1-U.eIO(p))*it.dy}px) scale(${U.L(it.s0,1,U.eIO(p))})`;break;
  }
  el.__o*=op;if(tr)el.__t+=' '+tr;
 }
 function flush(t){els.forEach(el=>{let o=el.__o*el.__op0;
  if(el.__dim!==undefined&&t>=el.__dim)o*=U.L(1,.28,U.sIO(M.C((t-el.__dim)/.5)));
  if(el.__hide!==undefined&&t>=el.__hide){const q=M.C((t-el.__hide)/.3);o*=1-U.p2I(q);el.__t+=` translateY(${-U.p2I(q)*16}px)`}
  el.style.opacity=o;el.style.transform=(el.__base+el.__t).trim()})}
 let inited=false;
 const shotfn=page.shotfn?page.shotfn({$,qa:sel=>[...shadow.querySelectorAll(sel)],AT,M,U}):null;
 return function render(t){
  if(!inited){init();inited=true}
  els.forEach(e=>{e.__o=1;e.__t=''});
  for(const it of items)apply(it,t);
  flush(t);
  if(shotfn)shotfn(t);
 };
}
