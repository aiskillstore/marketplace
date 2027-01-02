// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as S from './field.js';
import * as SC from './routes.js';
import { TAU, seg, sez, lerp } from './math.js';

export function sense(c, D, forked) {
    const first=4.563708666666667, deposit=7.603749666666669, decay=11.863792666666669, choice=14.968833666666665, run=18.42887466666667, paths=25.22895766666667;
    const sandbox=SC.ruleSandbox({lead:52,steadyWalk:true}), lab=S.createTrack(sandbox,460,15);
    const sans='"WiseAntSans", sans-serif';
    const mono='Menlo, Monaco, monospace';
    // Boids studio palette: charcoal ink + signal orange + architectural slate
    const accent='#d95d39', accentBright='#ef744b', ink='#17191c', slate='#5a5f64';
    function label(text,x,y,size=32,color=ink,align='center',family=sans) {
      c.font='700 '+size+'px '+family;
      c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.fillText(text,x,y);
    }
    function dot(x,y,r,col) {
      c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=col;c.fill();
    }
    const excerpts=["S.deposit(field, x, y, amount);", "S.evaporate(field, rho, f < 180 ? 0.010 : 0.018);", "if (scores[i] > scores[best]) best = i;"];
    const names=['留下信息素','随时间衰减','优先朝信息素浓处前进'];
    function type(i,elapsed,duration,y,size,x){
      if(elapsed<0)return;
      const code=excerpts[i];
      c.save();c.font='600 '+size+'px '+mono;
      c.textAlign='left';c.textBaseline='middle';
      let left=x??(540-c.measureText(code).width/2);
      const n=Math.min(code.length,Math.floor(code.length*elapsed/duration));
      for(const token of code.slice(0,n).split(/(\d+(?:\.\d+)?)/)){
        c.fillStyle=/^\d/.test(token)?accent:ink;
        c.fillText(token,left,y);
        left+=c.measureText(token).width;
      }
      if(n<code.length||(elapsed<duration+1.25&&Math.floor((elapsed-duration)*3)%2===0)){
        c.fillStyle=accentBright;c.fillRect(left+4,y-size*.5,12,size);
      }
      c.restore();
    }
    function heading(t){
      const i=t<decay?0:t<choice?1:2;
      const start=[deposit,decay,choice][i], stop=[decay,choice,run][i];
      c.save();c.globalAlpha*=sez(t,start-.02,start+.12)*(1-sez(t,stop-.13,stop));
      label('0'+(i+1)+'   '+names[i],540,122,35,accent);
      type(i,t-start,[.82,.93,.88][i],193,29);
      c.restore();
    }
    function forkField(col,cam) {
      D.drawField(c,col.field,{baseAlpha:0,gain:.43,gamma:.73,alpha:.91,
        dotsPerCell:4,dotScale:1.52,view:D.viewOf(cam,540,640)});
    }
    const ruleFps=130/Math.max(.5,decay-(deposit-.17));
    const decayEndFrame=Math.min(299,180+(choice-decay)*ruleFps);
    function decayChart(t,frame) {
      const a=sez(t,decay,decay+.28)*(1-sez(t,choice-.34,choice-.16));
      if(a<.001)return;
      const spanF=Math.max(1,decayEndFrame-180);
      const u=seg(frame,180,decayEndFrame), mass=p=>(1-sandbox.decayRate)**(spanF*p);
      const x=p=>120+840*p,y=p=>1142-270*mass(p);
      c.save();c.globalAlpha*=a;
      label(Math.round(100*mass(u))+'%',963,775,68,accent,'right',mono);

      // Boids-style clean scientific plot: slate baseline ticks, light vertical mass columns, crisp ink curve & signal-orange head
      for(let j=0;j<=40;j++){
        const p=j/40;
        dot(x(p),1142,2.45,'rgba(23, 25, 28, 0.26)');
        if(p>u-.014){
          if(p>u+.018)dot(x(p),y(p),3.2,'rgba(90, 95, 100, 0.28)');
          continue;
        }
        for(let h=1126;h>y(p)+10;h-=16)dot(x(p),h,3.4,'rgba(23, 25, 28, 0.13)');
        dot(x(p),y(p),5.5,ink);
      }
      dot(x(u),y(u),15,'rgba(239, 116, 75, 0.24)');
      dot(x(u),y(u),10.5,accentBright);
      c.restore();
    }
    const walk=Array.from({length:lab.totalFrames+1},(_,f)=>{
      const a=lab.stateAt(f).ants;
      return {x:a.x[0],y:a.y[0],h:a.h[0],d:a.dist[0]};
    });
    const forkStart=301;
    const column=[{id:4,walk:0,fork:0,side:0,sway:0}];
    for(const [j,id] of [0,1,2,3,5,6,7,8].entries()){
      const cadence=Math.round(2*Math.sin(j*1.9)),prev=column[j];
      column.push({id,walk:prev.walk+12+cadence,fork:prev.fork+21+cadence,
        side:(j%2?1:-1)*(7+j*29%9),sway:j*1.9});
    }
    const vector=()=>new Float32Array(column.length);
    const group={N:column.length,ants:{x:vector(),y:vector(),h:vector(),
      dist:vector(),trailX:vector(),alive:new Uint8Array(column.length).fill(1)}};
    function poseAt(f,atFork){
      if(atFork&&f<forkStart){
        const p=walk[forkStart],d=(f-forkStart)*sandbox.FORK_STEP;
        return {x:p.x+Math.cos(p.h)*d,y:p.y+Math.sin(p.h)*d,h:p.h,d:p.d+d};
      }
      if(f<0){
        const e=sandbox.entry,i=(sandbox.lead+f)*3;
        return {x:e[i],y:e[i+1],h:e[i+2],d:f*walk[1].d};
      }
      return walk[f];
    }
    function procession(t,frame,cam,probes,zoom=1){
      const atFork=!!probes;
      const a=group.ants;
      for(const ant of column){
        const i=ant.id,f=frame-(atFork?ant.fork:ant.walk);
        const k=Math.floor(f),u=f-k,p=poseAt(k,atFork),q=poseAt(k+1,atFork);
        const h=p.h+u*Math.atan2(Math.sin(q.h-p.h),Math.cos(q.h-p.h));
        const side=ant.side*(.6+.4*Math.sin(frame*.045+ant.sway));
        a.x[i]=lerp(p.x,q.x,u)-Math.sin(h)*side;
        a.y[i]=lerp(p.y,q.y,u)+Math.cos(h)*side;
        a.h[i]=h;
        a.dist[i]=lerp(p.d,q.d,u)*cam.scale;
      }
      if(atFork)scan(t,a,probes);
      D.drawAnts(c,group,cam,t,{antLen:30/(cam.scale*zoom),macro:true,
        view:zoom===1?D.viewOf(cam,540,640):null});
    }
    function trail(t) {
      const frame=t<decay?50+130*seg(t,deposit-.17,decay):Math.min(299,180+(t-decay)*ruleFps);
      const col=D.sampleTrack(lab,frame);
      const cam={x:518,y:576,scale:1.32};
      const lift=sez(t,decay,decay+.64),zoom=1-.35*lift;
      D.applyCamera(c,cam,540,640);
      if(lift){
        const tip=walk[180];
        c.translate(tip.x,tip.y);
        c.rotate(.38*lift);
        c.scale(zoom,zoom);
        c.translate(-tip.x,-tip.y);
      }
      D.drawField(c,col.field,{baseAlpha:0,gain:.56,gamma:.64,alpha:.93,
        dotsPerCell:4,dotScale:1.85,view:lift?null:D.viewOf(cam,540,640)});
      procession(t,frame,cam,null,zoom);
      c.restore();
      decayChart(t,frame);
    }
    // Boids-style olfactory receptor fan: visualizes Michaelis-Menten / Weber receptor saturation S = c / (c + 1.2)
    function scan(t,a,field){
      const visible=sez(t,choice,choice+.42)*(1-sez(t,run-.54,run-.12));
      if(!visible)return;
      const angles=sandbox.sensorAngles,dist=sandbox.sensorDist;
      const limit=angles[angles.length-1],r=36,inner=13;
      function sector(start,end,alpha){
        c.globalAlpha=alpha;
        c.beginPath();c.arc(0,0,r,start,end);c.arc(0,0,inner,end,start,true);
        c.closePath();c.fill();
      }
      const i=column[0].id;
      const x=a.x[i],y=a.y[i],h=a.h[i];
      const near=1-sez(Math.hypot(x-540,y-690),88,224);
      if(near<=0)return;
      const sweep=limit*Math.sin((t-choice)*5+i*2.4);
      const alpha=c.globalAlpha*near*visible;
      c.save();
      c.translate(x,y);c.rotate(h);
      c.fillStyle=ink;
      sector(-limit,limit,alpha*.055);
      c.strokeStyle=slate;
      c.globalAlpha=alpha*.36;
      c.beginPath();c.arc(0,0,r,-limit,limit);c.lineWidth=1.0;c.stroke();
      c.fillStyle=accentBright;
      sector(Math.max(-limit,sweep-.21),Math.min(limit,sweep+.21),alpha*.13);
      c.strokeStyle=accent;
      c.globalAlpha=alpha*.82;
      c.beginPath();c.moveTo(inner*Math.cos(sweep),inner*Math.sin(sweep));
      c.lineTo(r*Math.cos(sweep),r*Math.sin(sweep));c.lineWidth=1.4;c.stroke();
      for(const angle of angles){
        const v=S.fieldAt(field,x+dist*Math.cos(h+angle),y+dist*Math.sin(h+angle));
        const signal=v/(v+1.2),pulse=Math.exp(-10*(angle-sweep)**2);
        c.globalAlpha=alpha*(.56+.44*pulse);
        dot(Math.cos(angle)*r,Math.sin(angle)*r,1.35+.85*pulse+1.65*signal,signal>.36?accent:ink);
      }
      c.restore();
    }
    function fork(t) {
      const frame=301+156*seg(t,choice,run);
      const col=D.sampleTrack(lab,frame);
      const cam={x:540,y:568,scale:1.36};
      D.applyCamera(c,cam,540,640);
      forkField(col,cam);
      procession(t,frame,cam,col.field);
      c.restore();
    }

    const shot = forked ? fork : trail;
    return t => { shot(t); heading(t); };
}
