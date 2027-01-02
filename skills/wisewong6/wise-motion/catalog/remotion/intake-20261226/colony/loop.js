// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as S from './field.js';
import * as SC from './routes.js';
import { TAU, seg, sez, lerp } from './math.js';

const s = sez, mix = lerp;
export function caught(c, D) {
    const cfg=SC.twigSpiralCapture({followers:6,trackSurface:true});
    const dur=31.83333333333333;
    const drop=2.4336666666666673-.12, lift=10.123792666666674+.28;
    const dive=15.593875666666662-.18, compare=20.018958666666663-.12;
    const orange='#ef744b', warm='#df8c67', ivory='#eeedeb';
    const track=S.createTrack(cfg,987,20);
    const knots=[
      [0,0],[drop,cfg.twigFrame],
      [7.613750666666668+.18,cfg.closeFrame],[lift,cfg.fadeBarksFrame],
      [dive,825],[compare,985],[dur,1420]
    ];
    function frame(t){
      let j=1;
      while(j<knots.length-1&&t>knots[j][0])j++;
      const [a,x]=knots[j-1], [b,y]=knots[j], u=seg(t,a,b);
      const rate=k=>(knots[k][1]-knots[k-1][1])/(knots[k][0]-knots[k-1][0]);
      const slope=k=>k<=0?rate(1):k>=knots.length-1?30:2/(1/rate(k)+1/rate(k+1));
      return mix(x,y,u*u*(3-2*u))+(b-a)*u*(1-u)*((1-u)*slope(j-1)-u*slope(j));
    }
    function dot(x,y,r,color){
      c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
    }
    const ring={x:531,y:690,scale:1.93};
    const surfacePixels=new Float32Array(track.col.field.a.length);
    function colony(t,col){
      const night=s(t,10.763792666666674-.63,10.763792666666674+.63), dark=night>.49;
      const released=s(t,lift-.18,10.763792666666674+1.23);
      const focus=s(t,dive-1.13,dive+1.14),u=seg(t,dive,compare);
      const sight=s(t,dive+.08,17.87891666666667+.61);
      const cam={
        x:mix(mix(565+28*(1-s(t,.74,drop)),ring.x,released),col.ants.x[0],focus),
        y:mix(mix(673,ring.y,released),col.ants.y[0],focus),
        scale:mix(mix(1.23,ring.scale,released),4.15,focus)
      };
      const view=D.viewOf(cam,540,644);
      if(night<1)D.drawWarmPaper(c);
      if(night>0){c.save();c.globalAlpha=night;D.drawDarkTerrain(c);c.restore();}
      D.applyCamera(c,cam,540,644);
      const weight=night*(1-focus);
      if(weight>0){
        const scent=col.field.a, residue=col.extra.residue;
        for(let k=0;k<scent.length;k++)
          surfacePixels[k]=mix(scent[k],(scent[k]+residue[k])*cfg.surfaceGain,weight);
      }
      const visible=weight>0?{...col.field,a:surfacePixels}:col.field;
      D.drawField(c,visible,{dark,baseAlpha:0,gain:mix(.3,.247,night),
        gamma:.85-.13*weight,alpha:.72+.01*night-.25*focus+.19*sight,
        dotsPerCell:3,dotScale:1.07-.18*focus,view});
      for(let bi=0;bi<cfg.barkSpecs.length;bi++){
        const bark=cfg.barkSpecs[bi],gone=s(t,lift-.56+.09*bi,lift+.09*bi);
        const land=bark.drops?s(t,drop-.47,drop):s(t,.47+.12*bi,1.08+.12*bi);
        if(land*(1-gone)>.001)D.drawProceduralBark(c,bark,{
          alpha:land*(1-gone),dy:-(1-land)*130-gone*116,
          dRot:(1-land)*-.43+gone*(bi%2?-.22:.19),seed:101+bi*37});
      }
      const {x,y,h,dist}=col.ants;
      if(focus>0){
        c.save();
        c.lineCap='round';
        for(let i=0;i<cfg.sensorAngles.length;i++){
          const a=h[0]+cfg.sensorAngles[i],dx=Math.cos(a),dy=Math.sin(a);
          const px=x[0]+dx*cfg.sensorDist,py=y[0]+dy*cfg.sensorDist;
          const raw=S.fieldAt(col.field,px,py),amt=raw/(raw+2.2);
          const shown=s(t,dive+.28+i*.045,dive+.63+i*.045);
          if(shown<=0)continue;
          const signal=s(amt,.17,.66);
          c.save();
          c.strokeStyle=amt>.38?orange:'#dededb';
          c.globalAlpha*=shown*(.24+.64*signal);
          c.lineWidth=.30+.24*signal;
          c.beginPath();c.moveTo(x[0]+dx*17,y[0]+dy*17);c.lineTo(px,py);c.stroke();
          c.restore();
          dot(px,py,(1.65+2.35*amt)*shown,'#090909e6');
          dot(px,py,(1.05+2.35*amt)*shown,amt>.38?orange:'#989a9d');
        }
        c.restore();
      }
      const length=mix(29,22,released);
      D.drawAnts(c,col,cam,t,{dark,startIndex:1,antLen:length,view,alpha:1-.69*focus});
      const spotlight=s(t,15.593875666666662,15.593875666666662+.44);
      const worker=[c,x[0],y[0],h[0],length*1.06,dist[0]/5.3];
      if(spotlight<1)D.drawHeroAnt(...worker,{dark,gaitSpeed:1});
      if(spotlight>0)D.drawHeroAnt(...worker,{dark,amber:true,gaitSpeed:1,alpha:spotlight});
      c.restore();

    }
    return t => colony(t, D.sampleTrack(track,frame(t)));
}
