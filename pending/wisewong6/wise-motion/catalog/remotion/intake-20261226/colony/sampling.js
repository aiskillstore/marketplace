// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as S from './field.js';
import { TAU, seg, sez, lerp, clamp01 } from './math.js';

import { vortexBrush } from './vortex.js';
export function sampling(ctx, D, fan) {
    const drawAntLanguageVortex = vortexBrush(D);
    const ink='#17191c', coral='#d95d39', coralBright='#ef744b', soft='#5a5f64';
    const words=['我不知道','这条路','前方','也许','雨林','火星','拖鞋'];
    const base=[.44,.19,.14,.1,.07,.035,.025], logits=Float32Array.from(base.map(Math.log));
    const sample=T=>S.sampleNext(logits,{temperature:T,topP:.90},S.mulberry32(13));
    const draw=sample(1), result=draw.index, limit=draw.kept.length;
    const mass=draw.kept.reduce((s,i)=>s+draw.probs[i],0);
    const roll=S.mulberry32(13)();
    const cloud=words.map((_,i)=>{
      const rng=S.mulberry32(543+i);
      return Array.from({length:480},()=>[rng(),rng(),rng()*1.75+1.15]);
    });
    function type(str,x,y,sz,color,a=1,weight=700) {
      if(a<=.002)return;
      ctx.save();ctx.globalAlpha*=a;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font=weight+' '+sz+'px "WiseAntSans",sans-serif';
      ctx.fillStyle=color;ctx.fillText(str,x,y);ctx.restore();
    }
    function rule(x,y,X,Y,width,color,a=1){
      ctx.save();ctx.globalAlpha*=a;ctx.strokeStyle=color;ctx.lineWidth=width;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke();ctx.restore();
    }
    function percent(p) {return p<.001?'<0.1%':(100*p).toFixed(1)+'%';}
    const directions=[-.82,-.60,-.375,-.15,.08,.31,.55].map(n=>n*Math.PI);
    const rings=[[72,8,68],[114,12,74],[156,16,78],[198,20,82]];
    const ants=[];
    rings.forEach(([r,n,v],ri)=>{
      for(let j=0;j<n;j++)ants.push({r,v,th:j*TAU/n+ri*.42});
    });
    const mouth=directions[0]+.27;
    const departures=ants.map((a)=>{
      if(a.r!==198)return Infinity;
      return 3.070999999999998-.35+((a.th-(3.070999999999998-.35)*a.v/a.r-mouth+TAU*2)%TAU)*a.r/a.v;
    });
    const depart=Math.min(...departures), scout=departures.indexOf(depart);
    function branches(t){
      const fan=seg(t,.52,3.070999999999998+.62);
      const release=sez(t,depart,Math.min(5.5610829999999964,depart+1.63));
      const dark=1-sez(t,.34,.98);
      const vortex=1-sez(t,0,.96);
      const textAlpha=1-sez(t,.04,.68);
      const scale=1;
      if(fan>0){
        ctx.save();ctx.translate(540,655);
        for(let i=0;i<7;i++) {
          const angle=directions[i], reach=sez(fan,i*.10,i*.10+.39);
          if(!reach)continue;
          const cos=Math.cos(angle), sin=Math.sin(angle);
          type(words[i],cos*438,sin*438,34,i===0?coral:ink,reach);
          ctx.save();ctx.rotate(angle);ctx.fillStyle=i===0?coralBright:'#6d7379';
          ctx.beginPath();
          for(const [u,v,r] of cloud[i]){
            if(u>reach||v>base[i]+.10)continue;
            const x=218*scale+u*(366-218*scale),y=24*(v/(base[i]+.10)-.5);
            ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,TAU);
          }
          ctx.fill();ctx.restore();
        }
        ctx.restore();
      }
      let scoutPos=null;
      if(t>depart-.41){
        const {r,v,th}=ants[scout], a=th-t*v/r;
        let x=r*Math.cos(a), y=r*Math.sin(a), h=a-Math.PI/2;
        if(t>depart){
          const u=release, w=1-u;
          const x1=198*Math.cos(mouth),y1=198*Math.sin(mouth);
          const x2=x1+81*Math.sin(mouth),y2=y1-81*Math.cos(mouth);
          const x3=347*Math.cos(directions[0]),y3=347*Math.sin(directions[0]);
          x=x1*w*w+2*x2*u*w+x3*u*u;
          y=y1*w*w+2*y2*u*w+y3*u*u;
          h=Math.atan2(w*(y2-y1)+u*(y3-y2),w*(x2-x1)+u*(x3-x2));
        }
        scoutPos={x,y,h,amber:true};
      }
      drawAntLanguageVortex(ctx,{
        tau:t,
        antEnter:1,
        vortex,
        textProgress:1,
        textAlpha,
        dark,
        scoutIdx:scoutPos?scout:-1,
        scoutPos,
      });
    }
    const order=[1,0,3,2,4,6,5];
    const barX=(i,n)=>142+i*796/(n-1);
    const warm=10.406168000000008-.18, high=14.061208999999991-.25, peak=15.611209000000002-.08;
    const temperature=t=>.57+.91*sez(t,warm,high)+.86*sez(t,high,peak)-1.34*sez(t,16.50120899999999,19.406250999999997-.12);
    const random=S.mulberry32(6041);
    const draws=[lerp(warm,high,.423),lerp(warm,high,.717),lerp(high,peak,.35),lerp(high,peak,.88)]
      .map(at=>({at,index:S.sampleNext(logits,{temperature:temperature(at),topP:1},random).index}));

    function streams(t,slots,edge){
      const exits=sez(t,16.50120899999999-.11,16.50120899999999+.62);
      const stress=sez(t,high+.25,peak+.28);
      draws.forEach(({at,index},n)=>{
        if(t<at||exits===1)return;
        const time=t-at, {x,w}=slots[index];
        const X=[211,465,666,886][n], Y=[810,872,934,996][n];
        const inkColor=n<2?ink:coral;
        const em=n<2?60:84;
        const live=sez(time,0,.16)*(1-exits)*(n<2?1-.55*stress:1);
        const end=Y-em*.82;
        ctx.save();ctx.globalAlpha*=live;
        rule(x-w/2+2,edge-1,x+w/2-2,edge-1,6,inkColor);
        ctx.fillStyle=inkColor;
        ctx.beginPath();
        for(const [u,v,r] of cloud[index]){
          const a=sez(time,.12*u+.34*v,.12*u+.34*v+.29);
          if(a===0)continue;
          const f=a*v;
          const px=lerp(x,X,f*f*(3-2*f))+(u-.5)*lerp(.94*w,9,Math.sqrt(f));
          const py=lerp(edge,end,f);
          ctx.moveTo(px+r,py);ctx.arc(px,py,r,0,TAU);
        }
        ctx.fill();ctx.restore();
        const land=sez(time,.32,.70);
        type(words[index],X,Y-25*(1-land),em,inkColor,live*land);
      });
    }
    function distribution(t) {
      const T=temperature(t);
      const probs=sample(T).probs;
      const tempTitle=sez(t,8.251126-.18,8.251126+.32)*(1-sez(t,16.50120899999999-.12,16.50120899999999+.34));
      const topPTitle=sez(t,17.73120800000001-.25,17.73120800000001+.28);
      if(tempTitle>.005){
        type('Temperature',540,186+14*(1-tempTitle),58,ink,tempTitle,700);
      }
      if(topPTitle>.005){
        type('Top-p',540,186+14*(1-topPTitle),58,coral,topPTitle,700);
      }
      const ranking=seg(t,19.406250999999997-.3,19.406250999999997+1.29);
      const sweep=seg(t,19.406250999999997+1.05,22.241250000000008+.19);
      const remove=sez(t,22.241250000000008+.14,24.38125199999999-.83);
      const fill=sez(t,24.38125199999999-.85,24.38125199999999+.12);
      const select=seg(t,24.38125199999999,24.38125199999999+1.06);
      const hit=sez(t,24.38125199999999+.94,26.911293999999998);
      const fit=.78;
      const baseY=1045;
      const maxHeight=658;
      const unfold=seg(t,5.5610829999999964-.77,8.251126+.02);
      const pour=sez(t,warm-.18,warm+1.4)*(1-sez(t,16.50120899999999+.04,17.73120800000001+.69));
      // Persistent upper probability mass strip: evolves from Temperature strip -> sorted Top-p nucleus bar & sampling needle
      const stripIn=seg(t,8.251126,10.406168000000008+.01);
      const topMode=sez(t,17.73120800000001-.15,17.73120800000001+.45);
      const slots=[], stripY=379+97*pour-5*topMode, thickness=31+74*pour+21*topMode;
      if(stripIn>0){
        // 1. Unsorted layout (used during Temperature & before 19.406250999999997 sort)
        const uLeft=[], uW=[];
        let ux=84;
        for(let j=0;j<7;j++){
          const i=order.indexOf(j), w=912*probs[i];
          uLeft[i]=ux; uW[i]=w;
          slots[i]={x:ux+w/2,w};
          ux+=w;
        }
        // 2. Sorted & renormalized layout (used during Top-p sort -> filter -> nucleus fill)
        const sLeft=[], sW=[];
        let sx=84;
        for(let i=0;i<7;i++){
          const tail=i>=limit;
          const wRaw=912*probs[i];
          const wNorm=tail?0:912*(draw.probs[i]/mass);
          const w=lerp(wRaw*(tail?1-remove:1),wNorm,fill);
          sLeft[i]=sx; sW[i]=w;
          sx+=w;
        }
        // Subtle 100% container track behind the bar during Top-p
        if(topMode>.01){
          rule(84,stripY,996,stripY,thickness,'rgba(23,25,28,0.065)',topMode);
        }
        // Draw each token's probability block gliding smoothly from unsorted -> sorted -> renormalized
        for(let j=0;j<7;j++){
          const i=order.indexOf(j), tail=i>=limit;
          const sort=sez(ranking,Math.floor(i/2)*.19,.43+Math.floor(i/2)*.19);
          const lx=lerp(uLeft[i],sLeft[i],sort);
          const w=lerp(uW[i],sW[i],sort);
          const active=tail?1-remove:1;
          if(w<=2.5||active<=.004)continue;
          const revealA=clamp01((stripIn*912-(uLeft[i]-84))/Math.max(1,uW[i]));
          const included=tail?0:sez(sweep,i/limit,(i+1)/limit);
          const isHit=i===result&&select>.89;
          const baseCol=i===0?coralBright:(j%2?'#8c9197':'#b4b9bf');
          const keptCol=isHit?coralBright:(i===0?coralBright:(i%2?'#df6b48':'#e8886a'));
          const tailCol='#9aa0a6';
          const col=included>.02?keptCol:(tail&&sweep>.5?tailCol:baseCol);
          const segEnd=lx+Math.max(0.5,(w-3)*revealA);
          rule(lx,stripY,segEnd,stripY,thickness,col,(1-.52*pour)*active);
          if(topMode>.25&&w>=78&&pour<.05){
            const labelA=topMode*active*(1-sez(4*sort*(1-sort),.08,.35));
            const onWarm=i===0||included>.35||isHit;
            type(words[i],lx+(w-3)/2,stripY,25,onWarm?'#ffffff':'#17191c',labelA*.94,400);
          }
        }
        // 90% Top-p cutoff caliper line slicing off the low-probability tail
        const cutShow=sez(t,19.406250999999997+.72,19.406250999999997+1.18)*(1-sez(fill,.08,.68));
        if(cutShow>.005){
          const cutX=84+912*.90;
          rule(cutX,stripY-thickness/2-14,cutX,stripY+thickness/2+14,3.5,ink,cutShow);
          type('90% 截断线',cutX-8,stripY-thickness/2-34,27,ink,cutShow,400);
        }
        // Live random-sampling sweep & pointer needle right on the upper nucleus bar
        if(fill>.39){
          const band=sez(fill,.39,1);
          const cursor=84+912*roll*select;
          if(select>0){
            rule(84,stripY+thickness/2+10,cursor,stripY+thickness/2+10,5,coralBright,band*(1-sez(select,.88,1)));
            rule(cursor,stripY-thickness/2-14,cursor,stripY+thickness/2+16,4.5,ink,band);
          }
        }
      }
      const sum=draw.kept.reduce((s,i)=>s+probs[i]*sez(sweep,i/limit,(i+1)/limit),0);
      for(let i=0;i<7;i++){
        const tail=i>=limit;
        const shown=sez(unfold,.09*order[i],.09*order[i]+.46);
        if(!shown)continue;
        const sort=sez(ranking,Math.floor(i/2)*.19,.43+Math.floor(i/2)*.19);
        const x=lerp(barX(order[i],7),tail?barX(i,7):barX(i,7-fill*2),sort);
        const y=baseY;
        const height=maxHeight*probs[i]/fit*shown;
        const included=tail?0:sez(sweep,i/limit,(i+1)/limit);
        const active=tail?1-remove:1;
        if(!active)continue;
        const move=4*sort*(1-sort);
        const swap=Math.abs(order[i]-i)>0;
        const groupOpacity=active;
        const labels=shown*(swap?1-sez(move,.05,.32):1)*(1-sez(pour,0,.36));
        const width=lerp(80,114,fill);
        const lift=swap&&i<order[i]?move*(maxHeight*probs[order[i]]/fit+25):0;
        const drawColor=tail&&sweep>.7?'#8e9399':coral;
        ctx.save();ctx.globalAlpha*=groupOpacity;ctx.translate(0,-lift);
        ctx.fillStyle=drawColor;
        ctx.save();ctx.globalAlpha*=(.115+.25*included)*(1-pour);
        ctx.fillRect(x-width/2,y-height,width,height);ctx.restore();
        if(select>0&&!tail){
          const before=draw.kept.slice(0,i).reduce((acc,n)=>acc+draw.probs[n],0);
          const across=clamp01((roll*mass*select-before)/draw.probs[i]);
          ctx.save();ctx.globalAlpha*=.46*(1-sez(select,.94,1))+.25*(i===result?sez(select,.94,1):0);
          ctx.fillRect(x-width/2,y-height,width*across,height);ctx.restore();
        }
        ctx.beginPath();
        for(const [u,v,r] of cloud[i]) {
          let X=x+(u-.5)*width,Y=y-v*maxHeight;
          if(Y<y-height)continue;
          if(pour>0){
            const f=sez(pour,.29*(1-u),1-.29*u);
            X=lerp(X,slots[i].x+(u-.5)*(slots[i].w-4),f);
            Y=lerp(Y,stripY+(v*maxHeight/height-.5)*thickness,f);
          }
          ctx.moveTo(X+r,Y);ctx.arc(X,Y,r,0,TAU);
        }
        ctx.fill();
        rule(x-width/2,y-height,x+width/2,y-height,3,drawColor,1-pour);
        type(percent(probs[i]),x,y-height-34,28,drawColor,labels*(i===result?1-sez(hit,.03,.21):1));
        type(words[i],x,y+49,29,(result===i&&select>.90)||included>0?coral:ink,labels);
        if(included>0)rule(x-47,1135,x-47+94*included,1135,4,coralBright);
        ctx.restore();
      }
      if(pour>0)streams(t,slots,stripY+thickness/2);
      type('累计 '+Math.round(sum*100)+'%'+(sweep>.99?' ≥ 90%':''),540,1200,36,coral,sez(sweep,0,.06)*(1-sez(fill,0,.39)));
      if(hit>0) {
        {
          const X=barX(result,5),xAt=f=>X+197*f*f*f,yAt=f=>baseY-25-449*f+80*f*f;
          ctx.save();ctx.globalAlpha=sez(hit,0,.15);
          ctx.beginPath();ctx.fillStyle=coralBright;
          for(const [u,v,r] of cloud[result]){
            if(v>hit||v<.28)continue;
            ctx.moveTo(xAt(v)+(u-.5)*28+r,yAt(v));ctx.arc(xAt(v)+(u-.5)*28,yAt(v),r,0,TAU);
          }
          ctx.fill();
          D.drawHeroAnt(ctx,xAt(hit),yAt(hit),Math.atan2(-449+160*hit,591*hit*hit),45+39*hit,
            hit*56,{gaitSpeed:1});
          type(words[result],752,610,94,coral,sez(hit,.43,.82));
          ctx.restore();
        }
      }
    }

    return t => {
      if (fan) {
        const shade = 1 - sez(t, .34, .98);
        if (shade > 0) {
          ctx.save();
          ctx.globalAlpha = shade;
          D.drawDarkTerrain(ctx);
          ctx.restore();
        }
        branches(t);
      } else distribution(t);
    };
}
