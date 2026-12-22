function smooth(a,b,value){
  const f=clamp((value-a)/(b-a));
  return f*f*(3-2*f);
}
const FACE=.74,EDGE=.94,RAIL=.267,RISE=.094;
let band=[0,0,0,0],foldTravel=0,reach=0;
const reliefLine=new Float32Array(96);
let cachedRelief;
function profileRidge(){
  const start=offsetLens.x,length=rangeLens.x;
  if(cachedRelief?.start===start&&cachedRelief.length===length&&cachedRelief.private===state.private)return;
  cachedRelief={start,length,private:state.private};
  const samples=[];
  for(let j=-2;j<98;j++){
    const v=j/95;
    const t=start+length*clamp((v-roof(FACE))/.763);
    let volume=0;
    for(let k=-3;k<=3;k++){
      const hit=rowAt(t+length*k*.0018);
      if(hit)volume+=bodySize(hit.id);
    }
    const area=rowAt(t)?.row;
    const mass=volume/7;
    // Use local mail volume and activity as the fingerprint of this cut.
    const pressure=(area?.density??.7)-.7;
    const here=rowAt(t);
    let rate=0;
    if(here&&typeof times!=="undefined"){
      const before=times[Math.max(0,here.id-3)],after=times[Math.min(times.length-1,here.id+3)];
      if(Number.isFinite(after-before))rate=clamp(Math.log1p((after-before)/864e5)/5)-.53;
    }
    samples.push(.32*(mass-.54)+.064*pressure+.26*rate);
  }
  const mean=samples.reduce((sum,x)=>sum+x,0)/samples.length;
  const excursion=Math.max(.024,Math.sqrt(samples.reduce((sum,x)=>sum+(x-mean)**2,0)/samples.length));
  for(let j=0;j<96;j++){
    const a=(samples[j]+4*samples[j+1]+6*samples[j+2]+4*samples[j+3]+samples[j+4])/16;
    const localMean=(samples[Math.max(j-7,0)]+samples[Math.min(j+10,99)]+mean*2)/4;
    const delta=clamp(.114*(a-localMean)/excursion,-.086,.065)*smooth(roof(FACE),roof(FACE)+.068,j/95);
    const last=reliefLine[j-1]||0;
    reliefLine[j]=clamp(delta,last-.0098,last+.0098);
  }
  const ridge=reliefLine.slice();
  for(let j=2;j<94;j++){
    reliefLine[j]=(ridge[j-2]+4*ridge[j-1]+6*ridge[j]+4*ridge[j+1]+ridge[j+2])/16;
  }
}
function drift(v){
  const p=clamp(v)*95,i=Math.min(94,Math.floor(p));
  return mix(reliefLine[i],reliefLine[i+1],p-i);
}
function projectX(u,v,extension=0){
  const z=clamp((u-FACE-extension)/(EDGE-FACE));
  return u+drift(v+RISE*z)*clamp((u-RAIL)/(FACE-RAIL));
}
function unprojectX(x,v,extension=0){
  const d=drift(v),front=FACE+extension;
  if(x<=front+d)return x-d*clamp((x-RAIL)/(FACE+d-RAIL));
  const rear=drift(v+RISE);
  if(x>=EDGE+extension+rear)return x-rear;
  let u=x-mix(d,rear,(x-front-d)/(EDGE-FACE+rear-d));
  for(let j=0;j<7;j++)u=x-drift(v+RISE*clamp((u-front)/(EDGE-FACE)));
  return u;
}
function vertex(ctx,scene,u,v,extension=0){
  ctx.lineTo(projectX(u,v,extension)*scene.span,v*scene.room);
}
function edgeStroke(ctx,scene,u,top,bottom){
  const steps=Math.max(1,Math.ceil(Math.abs(top-bottom)*180));
  for(let i=0;i<=steps;i++)vertex(ctx,scene,u,mix(top,bottom,i/steps));
}
function shoulder(ctx,scene,t,extension,reverse=false){
  const v=traceY(t,FACE);
  const front=projectX(FACE,v)+extension;
  const at=z=>ctx.lineTo((front+z*(EDGE-FACE))*scene.span,(v-z*RISE)*scene.room);
  at(reverse?1:0);at(reverse?0:1);
}
function roof(u){
  const x=Math.min(FACE,u);
  return .138+.030*x+.013*Math.sin(8*x+.7)+.005*Math.sin(21*x)-RISE*clamp((u-FACE)/(EDGE-FACE));
}
function terrain(u,v){
  const x=Math.min(FACE,u);
  const s=(v-roof(u))/.763;
  const p=drift(.14+.763*s);
  const fold=(.021+.21*p)*Math.sin(9*x+2.2*s+.75)
    +(.012-.16*p)*Math.sin(17*x-3.8*s+.22)+.005*Math.sin(30*x+4*s);
  const taper=Math.sin(Math.PI*clamp(s));
  let q=s+taper*smooth(.09,.60,x)*fold;
  const [a,b,extra,center]=band;
  const d=(q-center)*11;
  q+=foldTravel*taper*smooth(.41,FACE,x)*Math.exp(-d*d);
  return q;
}
let localRange=[0,0],support=[0,0],inspectionSupport=[0,0],inspection=[0,0,0,0],retreat=[-2,-2,0];
function magnify(q,x,y,lo,hi,start,end){
  if(q<=start||q>=end)return q;
  if(q<x)return q+(lo-x)*smooth(start,x,q);
  if(q>y)return q+(hi-y)*(1-smooth(y,end,q));
  return mix(lo,hi,(q-x)/Math.max(.00000001,y-x));
}
function archiveDepth(q){
  const [a,b,extra]=band,[lo,hi]=localRange;
  if(extra)q=magnify(q,a,b,lo,hi,support[0],support[1]);
  const [x,y,u,v]=inspection;
  if(y>x)q=magnify(q,x,y,u,v,inspectionSupport[0],inspectionSupport[1]);
  return q;
}
function horizon(u,v){
  return offsetLens.x+rangeLens.x*archiveDepth(terrain(u,v));
}
let cutBounds=[-2,-2];
function sampleDepth(x,v){
  const u=unprojectX(x,v),back=horizon(u,v);
  if(u<FACE)return back;
  const test=(a,b,distance)=>{
    if(distance<=0||back<a)return null;
    const front=horizon(Math.max(FACE,unprojectX(x,v,distance)-distance),v);
    return front<=b?Math.max(front,a+(b-a)*.0001):null;
  };
  return test(...cutBounds,reach)??test(...retreat)??back;
}
function contour(ctx,scene,t,to=EDGE,reverse=false){
  const at=u=>vertex(ctx,scene,u,traceY(t,u));
  if(reverse){
    shoulder(ctx,scene,t,to-EDGE,true);
    for(let i=52;i>=0;i--)at(i*FACE/52);
  }else{
    for(let i=0;i<=52;i++)at(i*FACE/52);
    shoulder(ctx,scene,t,to-EDGE);
  }
}
