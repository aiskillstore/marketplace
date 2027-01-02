// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as S from './field.js';
import { TAU, seg, sez, lerp } from './math.js';

export function reinforce(ctx, D) {
  const start=34.05603966666666, name=36.376043666666675;
  const steps=600, arc=steps/6;
  const random=S.mulberry32(72041);
  const ants=Array.from({length:44},(_,i)=>({
    s:(i+.24*(random()-.5))/44, phase:random()*TAU,
    size:22+random()*3.8, drift:random()*2-1,
  }));

  function trail(t){
    const settle=sez(t,start-.28,name+.12), turn=seg(t,start-.25,name+.08);
    const radius=lerp(146,140,settle), loop=lerp(1.02,1.22,settle);
    const p=[];
    for(let j=0;j<=steps;j++){
      const a=j/steps*TAU;
      const x=540+radius*(loop*Math.sin(a)+2*Math.sin(2*a));
      const y=640+radius*(loop*Math.cos(a)-2*Math.cos(2*a)+.46);
      const prev=p[j-1];
      p.push({x,y,s:j?prev.s+Math.hypot(x-prev.x,y-prev.y):0});
    }
    // Use projected distance both for line weight and for walking. A turn
    // never scales an ant or changes the spacing between neighbours.
    const length=p[steps].s;
    const origin=p[230].s/length;
    for(let j=0;j<=steps;j++){
      const q=p[j], prev=p[(j+steps-1)%steps], next=p[(j+1)%steps];
      const dx=next.x-prev.x,dy=next.y-prev.y, k=1/Math.hypot(dx,dy);
      q.nx=-dy*k;q.ny=dx*k;q.s/=length;
      const u=(q.s-origin+1)%1;
      const ink=sez(1.11*turn-u,0,.11);
      const join=sez(u+Math.max(0,1.11*turn-1),0,.06);
      q.w=1.15+(9.2+3.6*settle)*Math.min(ink,join);
    }
    return p;
  }
  function locate(p,s){
    let a=0,b=steps;
    while(b-a>1){
      const j=(a+b)>>1;
      if(p[j].s<s)a=j;else b=j;
    }
    const u=p[a],v=p[b], f=seg(s,u.s,v.s);
    const mix=key=>lerp(u[key],v[key],f);
    return {x:mix('x'),y:mix('y'),nx:mix('nx'),ny:mix('ny'),w:mix('w'),j:a};
  }
  function ribbon(c,p,a,b,extra=0){
    for(const sign of [-1,1]){
      for(let j=0;j<=b-a;j++){
        const q=p[sign<0?a+j:b-j], d=sign*(q.w+extra);
        const x=q.x+q.nx*d,y=q.y+q.ny*d;
        if(sign<0 && j===0)c.moveTo(x,y);
        else c.lineTo(x,y);
      }
    }
    c.closePath();
  }
  function draw(c,t){
    const p=trail(t), walkers=[[],[]];
    const distance=(t-start)*.059;
    for(const ant of ants){
      const q=locate(p,(ant.s+distance+1)%1);
      const front=Math.floor(q.j/arc)%2===0;
      const phase=distance*3430/5.3+ant.phase;
      const d=ant.drift*2.5+1.3*Math.sin(phase*.16);
      walkers[+front].push({x:q.x+q.nx*d,y:q.y+q.ny*d,h:Math.atan2(-q.nx,q.ny),
        size:ant.size,phase:phase/13});
    }
    c.save();
    // Paint the back of the loop first. The narrow paper gap marks which
    // strand crosses over, including when an ant passes underneath.
    for(let front=0;front<2;front++){
      if(front){
        // The crossings stay between 20% and 26% of each front arc.
        // Reveal the actual paper here so no white outline follows the loop.
        c.save();c.beginPath();
        for(let a=0;a<steps;a+=2*arc)ribbon(c,p,a+10,a+38,5.5);
        c.clip();D.drawWarmPaper(c);c.restore();
      }
      c.beginPath();
      for(let a=front?0:arc;a<steps;a+=2*arc)ribbon(c,p,a,a+arc);
      c.fillStyle='#ec693c';c.fill();
      for(const ant of walkers[front]){
        D.drawHeroAnt(c,ant.x,ant.y,ant.h,ant.size,ant.phase);
      }
    }
    c.restore();
  }
  return t => draw(ctx,t);
}
