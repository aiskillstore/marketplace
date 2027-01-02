// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as S from './field.js';
import * as SC from './routes.js';
import { TAU, seg, sez, lerp } from './math.js';
import { vortexBrush } from './vortex.js';
export function words(ctx, D, intoRings) {
    const drawAntLanguageVortex = vortexBrush(D);
    const dur = 32.63333333333334;
      const white='#eeedeb', orange='#ef744b', muted='#999995';
      const sans='"WiseAntSans",sans-serif';
      function type(str,x,y,sz,color,a=1,weight=700,font=sans,align='center'){
        if(a<=.002)return;
        ctx.save();ctx.globalAlpha*=a;
        ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';
        ctx.font=weight+' '+sz+'px '+font;ctx.fillText(str,x,y);ctx.restore();
      }
      function stroke(x,y,X,Y,w,color,a=1){
        if(a<=.002)return;
        ctx.save();ctx.globalAlpha*=a;ctx.strokeStyle=color;ctx.lineWidth=w;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke();ctx.restore();
      }
      const lm=S.createLM(SC.VOCAB,SC.bigram,1);
      const trace=lm.decode(12,{temperature:0},1);
      const emitted=[18.108583333333343+.23,22.37858333333334-.58,23.868583333333333+.04,26.113625333333346-.32];
      for(let i=1;i<=5;i++)emitted.push(lerp(26.113625333333346,28.418626333333336-.46,i/5));
      const finish=emitted.map((start,i)=>start+Math.min(.78,((emitted[i+1]??28.418626333333336)-start)*.74));
      const angles=[0,-1,1,-2,2,-3,3].map(i=>i*.37-Math.PI/2);
      const ranked=trace.map(s=>Array.from(s.probs.keys()).sort((a,b)=>s.probs[b]-s.probs[a]).slice(0,7));
      function slot(i) {return [220+(i%3)*320,908+Math.floor(i/3)*93];}
      function feedback(t,count){
        if(!count)return;
        const i=count-1,entry=finish[i];
        const u=seg(t,entry,emitted[count]??28.418626333333336);
        const v=seg(u,0,.88), k=sez(t,22.37858333333334-.87,22.37858333333334+.1);
        if(k<=0)return;
        ctx.save();
        for(let j=0;j<count;j++){
          const [sx,sy]=slot(j);
          const end=j<3?[540,730]:[sx,sy-57];
          const start=[sx,sy-36], curl=j<3?123:8;
          const pos=r=>{
            const q=1-r;
            return [q*q*(1+2*r)*sx+r*r*(1+2*q)*end[0],
              q*q*q*start[1]+3*q*q*r*(start[1]-curl)+3*q*r*r*(end[1]+36)+r*r*r*end[1]];
          };
          const reach=j===i?v:1;
          ctx.globalAlpha=k*(j===i?.86:.35);
          const n=j>=3?2:(j===1?8:18);
          ctx.fillStyle=white;
          for(let d=1;d<=n*reach;d++){
            ctx.beginPath();ctx.arc(...pos(d/(n+1)),3.3,0,TAU);ctx.fill();
          }
          if(j===i&&j<3){
            const [X,Y]=pos(v);
            ctx.fillStyle=white;ctx.beginPath();ctx.arc(X,Y,13,0,TAU);ctx.fill();
          }
        }
        if(u>.67&&t<22.37858333333334){
          const a=sez(u,.67,1);
          stroke(540,712,540,712-(32+338*trace[count].probs[ranked[count][0]])*a,8,white,k);
        }
        ctx.restore();
      }
      function predict(t){
        const count=finish.filter(f=>f<=t).length;
        const step=trace[count], prev=trace[Math.max(0,count-1)];
        const reset=count?seg(t,finish[count-1],emitted[count]??28.418626333333336):1;
        const fan=seg(t,18.108583333333343+.32,22.37858333333334-.40);
        const focus=sez(t,22.37858333333334-.14,23.868583333333333+.7);
        const R=460;
        for(let i=6;i>=0;i--){
          const angle=angles[i], X=Math.cos(angle),Y=Math.sin(angle);
          const reach=i===0?.32+.68*sez(t,18.108583333333343-.21,18.108583333333343+.71):sez(fan,(i-1)*.14,.30+(i-1)*.14);
          if(reach<=0)continue;
          const idx=ranked[count][i], p=lerp(prev.probs[ranked[Math.max(0,count-1)][i]],step.probs[idx],reset);
          const base=45, tip=base+p*338, k=i===0?1:1-sez(focus,0,.46);
          const aim=sez(focus,.28,1);
          const x=540+X*R,y=717+Y*R+(i===0?169*aim:0);
          const hot=i===0;
          stroke(540+X*base,717+Y*base,540+X*(base+reach*345),717+Y*(base+reach*345),2,white,.22*k*reach*(1-aim));
          stroke(540+X*base,717+Y*base,540+X*lerp(base,tip,reach),717+Y*lerp(base,tip,reach),hot?22:13,hot?orange:white,k*(1-aim));
          const word=SC.VOCAB[idx];
          type(/[，。]/.test(word)?'「'+word+'」':word,x,y,hot?52+86*aim:31,white,k*reach);
          const pct=p<.001?'<0.1%':p>.999?'>99.9%':(p*100).toFixed(1)+'%';
          type(pct,x,y-(hot?65+88*aim:43),hot?48+36*aim:28,orange,k*reach);
          if(hot&&aim>0){
            const fraction=reset;
            const bar=804*p;
            stroke(138,564,942,564,22,white,.17*aim);
            stroke(138,564,138+bar,564,22,orange,aim);
            ctx.save();ctx.globalAlpha=aim;ctx.fillStyle=white;ctx.beginPath();
            ctx.arc(540,718-124*fraction,7,0,TAU);ctx.fill();ctx.restore();
            stroke(138,564,138+bar*fraction,564,10,white,.80*aim);
          }
        }
        feedback(t,count);
        ctx.fillStyle=orange;ctx.beginPath();ctx.arc(540,717,16,0,TAU);ctx.fill();
        for(let i=0;i<emitted.length;i++) {
          if(t<emitted[i])break;
          const [x,y]=slot(i), u=sez(t,emitted[i],finish[i]);
          const gliding=u<1;
          if(gliding){
            const word=trace[i].word;
            for(let j=0;j<word.length;j++){
              const q=sez(u,j*.16,.52+j*.16);
              type(word[j],x+(j-(word.length-1)/2)*46,y+23*(1-q),46,orange,q);
            }
          } else {
            type(trace[i].word,x,y,46,i===count-1?orange:white,1,700);
          }
        }
      }
      function converge(t){
        const antIn=sez(t,28.418626333333336,28.418626333333336+1.05);
        for(let j=0;j<9;j++){
          const [x,y]=slot(j);
          type(trace[j].word,x,y,46,j===8?orange:white,1-sez(antIn,j*.035,.32+j*.035));
        }
        // 28.418626333333336「于是，蚂蚁困在了地上」: flat 2D circular rings on the ground (vortex = 0)
        // 30.438626333333346「大模型困在了语言的漩涡里」: smoothly morphs into 3D perspective funnel vortex (vortex -> 1)
        const vortex=sez(t,30.438626333333346-.06,30.438626333333346+1.18);
        const textProg=seg(t,30.438626333333346-.12,dur-.18);
        drawAntLanguageVortex(ctx,{
          tau:t-dur,
          antEnter:antIn,
          vortex,
          textProgress:textProg,
          textAlpha:1,
          dark:1,
        });
      }

    return t => {
      if (intoRings) return converge(t);
      predict(t);
      const out = sez(t, 28.418626333333336 - .34, 28.418626333333336);
      if (out > 0) {
        ctx.save();
        ctx.globalAlpha = out;
        D.drawDarkTerrain(ctx);
        ctx.restore();
        for (let j = 0; j < 9; j++) type(trace[j].word, ...slot(j), 46, j === 8 ? orange : white, out, 700);
      }
    };
}
