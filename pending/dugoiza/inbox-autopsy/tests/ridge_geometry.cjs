const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const engine = name => fs.readFileSync(path.join(__dirname,'..','templates','engine',name+'.js'),'utf8');
const geometry = new Function('state', 'offsetLens', 'rangeLens', 'innerWidth', `
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const mix=(a,b,t)=>a+(b-a)*t;
const years=[{top:2.38,bottom:-2.90,total:20000,ids:Array.from({length:20000},(_,i)=>i)}];
const archive={word_counts:years[0].ids.map(i=>Math.floor(8+350*(1+Math.cos(i*.287))))};
const pull={x:1};
`+engine('geometry')+'\n'+engine('section')+`
for(let i=0;i<20000;i++)letterDepth.set(i,1-(i+.5)/20000);
return {ledge:ledgeLength,words:archive.word_counts,point:projectX, undo:unprojectX, trace:traceY, map:horizon, profile:setProfile, depth:sampleDepth,
  reach:()=>reach, focus:i=>letterDepth.get(i), front:FACE, rear:EDGE, rise:RISE};
`);
const state={}, offset={x:0}, range={x:1};
const g=geometry(state,offset,range,1440);
g.words.fill(0,90,111);
const short=g.ledge(100);
g.words[100]=600;
const spike=g.ledge(100),adjacent=g.ledge(99),fringe=g.ledge(98);
g.words.fill(600,90,111);
const long=g.ledge(100);
assert.ok(short<fringe&&fringe<adjacent&&adjacent<spike&&spike<long);
assert.ok(spike-adjacent<(long-short)*.25);
console.log({short,fringe,adjacent,spike,long});
let comparisons=0, maxX=0, maxY=0, inverse=0, minX=1,maxContour=0;
for(const [start,length] of [[0,1],[.48,.06],[.49,.015]]){
  offset.x=start;range.x=length;
  const anchor=Math.floor((1-start-length*.5)*20000);
  for(const [size,curve] of [[1,0],[1,.52],[1,-.52],[71,0]]){
    state.selection=new Set(Array.from({length:size},(_,i)=>anchor+i));
    state.cut={first:anchor,last:anchor+size-1,curve,weight:.72,continuous:true};
    g.profile(760);
    for(let i=0;i<441;i++){
      const t=start+length*i/440;
      const va=g.trace(t,g.front), vb=g.trace(t,g.rear);
      const a=g.point(g.front,va), b=g.point(g.rear,vb);
      maxY=Math.max(maxY,Math.abs(va-vb-g.rise)*760);
      maxX=Math.max(maxX,Math.abs(b-a-(g.rear-g.front))*700);
      minX=Math.min(a,minX);maxContour=Math.max(a,maxContour);
      for(const ext of [0,g.reach()]){
        for(let j=0;j<=10;j++){
          const u=g.front+ext+j*(g.rear-g.front)/10;
          const v=va-j*g.rise/10;
          const x=g.point(u,v,ext);
          inverse=Math.max(inverse,Math.abs(u-g.undo(x,v,ext))*700);
          maxX=Math.max(maxX,Math.abs(x-(a+ext+j*(g.rear-g.front)/10))*700);
          comparisons++;
        }
      }
    }
    const t=g.focus(anchor);
    for(const u of [.31,.51,.74,.79,.85,.94]){
      const v=g.trace(t,u);
      const x=g.point(u+(u>=g.front?g.reach():0),v,u>=g.front?g.reach():0);
      assert.ok(Math.abs(g.depth(x,v)-t)<.5/20000,'wrong selected letter');
    }
  }
}
console.log(JSON.stringify({comparisons,maxX,maxY,inverse,contourRange:(maxContour-minX)*700}));
assert.ok(maxX<.025 && maxY<.025 && inverse<.15);
assert.ok(maxContour-minX>.035);
