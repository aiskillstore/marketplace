const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const mix=(a,b,t)=>a+(b-a)*t;
const reduce=matchMedia("(prefers-reduced-motion: reduce)");
class Spring {
  constructor(k,c,x=0){this.k=k;this.c=c;this.x=x;this.v=0;this.target=x}
  step(dt){
    if(reduce.matches || (Math.abs(this.target-this.x)<.0003&&Math.abs(this.v)<.003)){
      this.x=this.target;this.v=0;return;
    }
    this.v+=dt*(this.k*(this.target-this.x)-this.c*this.v);
    this.x+=this.v*dt;
  }
}
const lift=new Spring(150,24),hoverSpread=new Spring(150,24),pull=new Spring(142,24),withdraw=new Spring(230,30),panel=new Spring(355,37),
  orbit=new Spring(61,16),
  offsetLens=new Spring(138,24),rangeLens=new Spring(138,24,1),
  springs=[withdraw,lift,hoverSpread,pull,panel,orbit];
let zoomTransit=null;
let extraction=null;
function layerTravel(t){
  const samples=LAMINA.motion;
  const q=clamp(t)*(samples.length-1),i=Math.min(samples.length-2,Math.floor(q));
  return mix(samples[i],samples[i+1],q-i);
}
function advanceExtraction(dt){
  if(!extraction)return;
  if(reduce.matches||manualPull!=null||!state.cut){extraction=null;return}
  const k=clamp(extraction.elapsed+=dt/extraction.duration);
  pull.x=layerTravel(k);
  withdraw.x=outgoing?1-layerTravel(k*1.29):0;
  pull.v=withdraw.v=0;
  if(k===1)extraction=null;
}
function camera(dt){
  const dest=offsetLens.target,span=rangeLens.target;
  if(reduce.matches){
    offsetLens.x=dest;rangeLens.x=span;zoomTransit=null;
    return;
  }
  if(zoomTransit?.dest!==dest||zoomTransit?.span!==span){
    if(offsetLens.x===dest&&rangeLens.x===span){zoomTransit=null;return}
    const start=offsetLens.x,length=rangeLens.x,from=reliefLine.slice();
    const anchor=letterDepth.get(state.id)??dest+span*.5;
    offsetLens.x=dest;rangeLens.x=span;cachedRelief=null;
    profileRidge();
    const to=reliefLine.slice();
    offsetLens.x=start;rangeLens.x=length;
    zoomTransit={dest,span,start,length,anchor,from,to,elapsed:0,
      departure:clamp((anchor-start)/length),arrival:clamp((anchor-dest)/span),
      duration:clamp(.36+.044*Math.abs(Math.log(span/length)),.4,.65)};
  }
  const z=zoomTransit;
  z.elapsed+=dt;
  const f=clamp(z.elapsed/z.duration),k=f*f*f*(10+f*(6*f-15));
  const length=z.length*Math.pow(z.span/z.length,k);
  rangeLens.x=f===1?span:length;
  const startAnchor=z.start+z.departure*z.length,endAnchor=z.dest+z.arrival*z.span;
  offsetLens.x=f===1?dest:mix(startAnchor,endAnchor,k)-mix(z.departure,z.arrival,k)*length;
  for(let i=0;i<96;i++)reliefLine[i]=mix(z.from[i],z.to[i],k);
  z.progress=k;
  if(f===1)zoomTransit=null;
}
let frame=0,previous=0,accumulator=0,manualPull=null;
function aim(){
  lift.target=manualPull??(state.drawer?.mode==="letter"||state.drawer?.mode==="finding"?1:0);
  const inspect=hoverId!=null&&!state.drawer&&!state.multi&&!state.selection?.has(hoverId)?hoverId:null;
  if(!hoverSpread.x)inspectionId=inspect;
  hoverSpread.target=inspect!=null&&inspect===inspectionId?1:0;
  pull.target=state.cut?(manualPull==null?1:.52+.48*manualPull):0;
  orbit.target=state.cut&&pull.x>.25?1:0;
  panel.target=state.drawer&&state.drawer.mode!=="agent"?1:0;
  offsetLens.target=state.level&&layers.length?depthOf(layers.at(-1).top):0;
  rangeLens.target=state.level&&layers.length?Math.max(.000001,depthOf(layers[0].bottom)-offsetLens.target):1;
  camera(1/120);
}
function redraw(){
  if(!frame&&!document.hidden)frame=requestAnimationFrame(animate);
}
function animate(time){
  frame=0;
  const elapsed=previous?time-previous:16;
  previous=time;
  accumulator+=clamp(elapsed/1000,0,.085);
  while(accumulator>=1/120){
    aim();
    for(const s of springs)s.step(1/120);
    advanceExtraction(1/120);
    accumulator-=1/120;
  }
  paint();
  if(zoomTransit||springs.some(s=>s.x!==s.target||s.v)||(!reduce.matches&&!hoverSpread.x&&hoverId!=null&&!state.drawer&&!state.multi&&!state.selection?.has(hoverId)&&inspectionId!==hoverId))redraw();
  else previous=0;
}
function compose(){
  const w=stage.clientWidth,h=stage.clientHeight,small=innerWidth<=760;
  const slide=clamp(panel.x),width=w-(small?0:slide*(clamp(innerWidth*.32,392,480)+23));
  const reserved=small?mix(Math.max(Math.min(245,h*.43),(el("story").offsetHeight||el("rest").offsetHeight)+13),
    h-Math.max(68,innerHeight*.36-stage.getBoundingClientRect().y-4),slide):0;
  const room=Math.max(80,h-reserved);
  if(room!==scene?.room||small!==scene?.small)stage.style.setProperty("--room",room+"px");
  const span=width*(small?.735:mix(.432,.672,slide))*(1+.033*(1-rangeLens.x));
  setProfile(room);
  return {w,h,dpr:Math.min(2,Math.max(1,Math.min(Math.sqrt(4100000/(w*h)),Math.max(1.5,devicePixelRatio||1)))),
    small,width,span,room,strata:{section:true},active:letterDepth.get(state.id)??-1};
}
