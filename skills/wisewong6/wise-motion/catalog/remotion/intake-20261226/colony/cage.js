// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as S from './field.js';
import { TAU, sez, lerp } from './math.js';

const s = sez, mix = lerp;
export function weaveLetters(c, D, scale) {
    const proof = 25.273999666666665, dur = 31.83333333333333;
    const document = c.canvas.ownerDocument;
    const circleRings=[[90,12,68],[134,18,76],[178,24,84]];
    const circleAnts=[];
    circleRings.forEach(([r,n,v],ri)=>{
      for(let j=0;j<n;j++) circleAnts.push({r,v,th:j*TAU/n+ri*.44});
    });
    const circleTrail=[];
    {
      const trng=S.mulberry32(9103);
      for(let i=0;i<1650;i++){
        const a=trng()*TAU;
        const band=circleRings[Math.floor(trng()*3)][0];
        const r=band+(trng()+trng()-1)*22;
        circleTrail.push([Math.cos(a)*r,Math.sin(a)*r,1.1+1.55*trng(),trng()]);
      }
    }
    function circleAntPos(i,t,cx=540,cy=644,scale=1.38){
      const a=circleAnts[i%circleAnts.length];
      const th=a.th-t*a.v/a.r;
      return [cx+a.r*scale*Math.cos(th), cy+a.r*scale*Math.sin(th)];
    }
    function drawCircleMill(out,t,cx,cy,scale,syScale,alpha,opts={}){
      const {trailAlpha=1,antAlpha=1,aliveMask=null}=opts;
      if(alpha<=.003)return;
      if(trailAlpha>.003){
        out.save();
        out.translate(cx,cy);
        out.scale(scale,scale*syScale);
        for(const [tx,ty,tr,heat] of circleTrail){
          out.fillStyle=heat>.62?'rgba(239,116,75,'+(alpha*trailAlpha*(.22+.36*heat)).toFixed(3)+')'
            :'rgba(205,126,90,'+(alpha*trailAlpha*(.14+.24*heat)).toFixed(3)+')';
          out.beginPath();out.arc(tx,ty,tr,0,TAU);out.fill();
        }
        out.restore();
      }
      if(antAlpha>.003){
        const antLen=22*scale;
        for(let i=0;i<circleAnts.length;i++){
          if(aliveMask && !aliveMask(i))continue;
          const a=circleAnts[i], th=a.th-t*a.v/a.r;
          const x=cx+a.r*scale*Math.cos(th);
          const y=cy+a.r*scale*syScale*Math.sin(th);
          const rawH=th-Math.PI/2;
          const h=Math.atan2(syScale*Math.sin(rawH),Math.cos(rawH));
          D.drawHeroAnt(out,x,y,h,antLen,(a.v*t+i*11)/4.5,{dark:true,gaitSpeed:1,alpha:alpha*antAlpha});
        }
      }
    }
    const antStamp=document.createElement('canvas');antStamp.width=156;antStamp.height=132;
    const stamp=antStamp.getContext('2d');stamp.scale(3,3);
    D.drawHeroAnt(stamp,25,22,0,31,0,{dark:true});
    const split=Math.max(27.124000666666674,27.263999666666663-.18), bind=Math.max(29.15866666666666,29.59404166666667-.56), sealed=30.79404266666667-.30;
    const liftView=dur+0.3783333333333445, openView=dur+2.8733753333333425-.44;
    // Boids dual palette: cool architectural silver-steel for cage bars, signal-orange & silver-white for words & trapped bird
    const wordPal=['#9a9c9e','#c5c6c4','#dededb','#eeedeb','#df8c67','#ef744b'];
    const cagePal=['#54575c','#7c8085','#a8aaac','#cfd0ce','#eeedeb','#df8c67'];
    const birdPal=['#141619','#c84b25','#ef744b','#df8c67','#dededb','#eeedeb','#97a2ad'];
    const glyphFont='"WiseAntSans", sans-serif';
    const ribCount=22;
    let flock;

    function sampleCharCloud(ch, cx, cy, fontSize, count, rng, tag=0){
      const S0=640, half=S0/2;
      const tile=document.createElement('canvas');
      tile.width=tile.height=S0;
      const g=tile.getContext('2d',{willReadFrequently:true});
      g.fillStyle='#fff';
      g.textAlign='center';
      g.textBaseline='middle';
      g.font='600 '+fontSize+'px '+glyphFont;
      g.fillText(ch,half,half);
      const data=g.getImageData(0,0,S0,S0).data;
      const alphaAt=(x,y)=>{
        if(x<0||x>=S0||y<0||y>=S0)return 0;
        return data[(y*S0+x)*4+3];
      };
      let minX=S0,maxX=0,minY=S0,maxY=0;
      const core=[], aura=[];
      for(let y=8;y<S0-8;y+=2){
        for(let x=8;x<S0-8;x+=2){
          const a=alphaAt(x,y);
          if(a>=145){
            if(x<minX)minX=x;if(x>maxX)maxX=x;
            if(y<minY)minY=y;if(y>maxY)maxY=y;
            core.push(x,y);
          }else if(a<36){
            const l=alphaAt(x-9,y), r=alphaAt(x+9,y), u=alphaAt(x,y-9), d=alphaAt(x,y+9);
            const near=(l>145?1:0)+(r>145?1:0)+(u>145?1:0)+(d>145?1:0);
            const trapped=(l>120&&r>120)||(u>120&&d>120);
            if(near===1&&!trapped)aura.push(x,y);
          }
        }
      }
      const ox=cx-(minX+maxX)/2, oy=cy-(minY+maxY)/2;
      const spanY=Math.max(1,maxY-minY), spanX=Math.max(1,maxX-minX);
      const nCore=Math.round(count*(aura.length?0.93:1));
      const pts=[];
      const nC=core.length>>1, nA=aura.length>>1;
      for(let i=0;i<count;i++){
        const isCore=i<nCore||!nA;
        if(isCore){
          const idx=Math.floor(rng()*nC)*2;
          const px=core[idx]+(rng()-.5)*1.6+ox;
          const py=core[idx+1]+(rng()-.5)*1.6+oy;
          const u=Math.max(0,Math.min(1,(py-(minY+oy))/spanY*.65+(px-(minX+ox))/spanX*.35));
          pts.push({x:px,y:py,u,halo:false,tag});
        }else{
          const idx=Math.floor(rng()*nA)*2;
          const ang=rng()*TAU, dist=1.8+9.5*rng()**1.35;
          const px=aura[idx]+Math.cos(ang)*dist+ox;
          const py=aura[idx+1]+Math.sin(ang)*dist+oy;
          const u=Math.max(0,Math.min(1,(py-(minY+oy))/spanY*.65+(px-(minX+ox))/spanX*.35));
          pts.push({x:px,y:py,u,halo:true,tag});
        }
      }
      return pts;
    }

    // Local axes: forward towards the beak, lateral towards the right wing,
    // y down. A moving shoulder rotates each feather fan in 3D.
    function createBirdParticles(rng){
      const cloud=[];
      function point(f,y,w,bCol,shine=1,wing=0){
        cloud.push({f,by:y,w,wing,bCol,shine});
      }
      function ellipsoid(n,origin,radii,color){
        for(let i=0;i<n;i++){
          const v=1-2*(i+.5)/n, r=Math.sqrt(1-v*v), a=i*2.39996323;
          const f=r*Math.cos(a), w=r*Math.sin(a);
          point(origin[0]+radii[0]*f,origin[1]+radii[1]*v,origin[2]+radii[2]*w,
            color(f,v,w),.84+.19*w-.12*v);
        }
      }
      // Breast, crown, tapering bill, near eye and catchlight.
      ellipsoid(930,[0,0,0],[87,47,42],(f,y,w)=>f>.12&&y>-.42?2:y<-.2?6:4);
      ellipsoid(455,[65,-41,0],[37,34,34],(f,y,w)=>y>.18?3:y<-.37?4:5);
      for(let i=0;i<87;i++){
        const u=rng();
        point(93+46*u,-40+(1-u)*19*(rng()-.5)-3*u,(1-u)*20*(rng()-.5),2,1.2);
      }
      ellipsoid(38,[77,-48,32],[6.5,6.5,4],()=>0);
      point(79,-50,36,5,1.3);
      for(let i=0;i<420;i++){
        const feather=i%7-3, u=rng();
        point(-53-u*(122+9*Math.abs(feather)),14+u*(45+9*feather)+(rng()-.5)*9,
              (3+6*u)*feather+(rng()-.5)*10,u>.87?3:4,.74+rng()*.25);
      }
      for(const side of [-1,1]){
        for(let i=0;i<1190;i++){
          const feather=i%13, t=feather/12;
          const reach=213-105*t+12*Math.sin(t*Math.PI);
          const u=rng(), span=reach*u;
          const root=44-72*t,tip=18-149*t+23*Math.sin(t*Math.PI);
          const chord=mix(root,tip,u)+23*Math.sin(Math.PI*u);
          const edge=15*(1-u**5)*(rng()-.5);
          point(chord+edge,-18-21*Math.sin(u*Math.PI)+7*(rng()-.5),
            side*(23+span),u>.88&&feather<6?3:side<0?6:(feather%3?5:4),
            (side<0?.70:1.03)*(.83+.17*rng()),side);
        }
      }
      return cloud;
    }
    function evalBird3D(p,t,flutter){
      const age=t-bind, phase=age*5.85;
      const yaw=.79+.13*Math.sin(age*1.6)*flutter;
      const cy=Math.cos(yaw),sy=Math.sin(yaw);
      const beat=.42+.45*Math.sin(phase-.004*Math.abs(p.w))*flutter;
      const reach=Math.abs(p.w)-23;
      const side=p.wing?p.wing*(23+reach*Math.cos(beat)):p.w;
      const y=p.by-(p.wing?reach*Math.sin(beat):0)-.17*p.f;
      return [15-p.f*cy+side*sy+8*Math.sin(age*2)*flutter,
              116+y+9*Math.sin(phase-.4)*flutter,
              p.f*sy+side*cy];
    }

    function formFlock(){
      const rng=S.mulberry32(3657), members=[];
      function place(r,y,theta,thickness,light,kind=0,accent=false){
        const fuzz=(rng()+rng()+rng()-1.5)*thickness;
        const a=theta+fuzz/Math.max(40,r);
        members.push({r:r+fuzz*.62,y:y+(rng()-.5)*thickness,a,light,kind,accent});
      }
      function rail(r,y,count,w,shine,accent=false){
        for(let i=0;i<count;i++)place(r,y,TAU*(i+.6*rng())/count,w,shine,0,accent&&i%7===0);
      }
      // Pear-shaped finial and suspension ring (subtle signal-orange structural accent)
      for(let i=0;i<152;i++){
        const a=i*TAU/152;
        place(42*Math.cos(a),-519+42*Math.sin(a),Math.PI/2,7,1.19,1,i%5===0);
      }
      for(let i=0;i<206;i++){
        const u=rng();
        place(11+24*u+13*Math.sin(2*Math.PI*u),-480+67*u,rng()*TAU,6,.98,0,u<.25);
      }
      rail(48,-416,111,6,1.16,true);
      const ribs=ribCount;
      for(let i=0;i<ribs;i++){
        const a=(i+.5)*TAU/ribs;
        for(let k=0;k<146;k++){
          const u=(k+.6*rng())/146;
          if(u<.54){
            const h=u/.54*Math.PI*.5;
            place(39+311*Math.sin(h),-163-245*Math.cos(h),a,6,.98);
          }else place(350,-163+514*(u-.54)/.46,a,5.7,.91);
        }
        for(let k=0;k<24;k++){
          const u=(k+rng())/24;
          place(352,-136+41*Math.sin(u*Math.PI),a+TAU*u/ribs,4,.94);
        }
        for(const y of [-160,-136,338])for(let j=0;j<6;j++)place(354,y,a,13,1.28,0,j===0);
      }
      rail(166,-387,205,4,.86);
      rail(351,-160,406,5,1.06);rail(354,-138,401,7,1.08);
      rail(352,334,391,5,.98);rail(363,353,532,10,1.16,true);
      rail(363,376,584,8,1.04);rail(344,391,420,5,.84);

      // Inner flock morphs from「正确」into the trapped 3D Boids starling behind the vertical bars.
      const birdPts=createBirdParticles(rng);
      for(const bp of birdPts){
        members.push({...bp, r:0, y:0, a:0, light:bp.shine, kind:2});
      }

      const total=members.length;
      const nXuan=Math.round(total*.49);
      const stage1=[
        ...sampleCharCloud('选',540,416,378,nXuan,rng,0),
        ...sampleCharCloud('择',540,848,378,total-nXuan,rng,1),
      ];
      const nZheng=Math.round(total*0.44), nQue=total-nZheng;
      const stage2=[
        ...sampleCharCloud('正', 540, 416, 378, nZheng, rng, 0),
        ...sampleCharCloud('确', 540, 848, 378, nQue, rng, 1),
      ];

      const sortKey=(pt)=>pt.y+0.18*pt.x;
      stage1.sort((a,b)=>sortKey(a)-sortKey(b));
      stage2.sort((a,b)=>sortKey(a)-sortKey(b));

      for(const p of members){
        if(p.kind===2){
          const [bx,by]=evalBird3D(p,bind,0);
          p.s3x=540+bx;
          p.s3y=644+(by-94)*2.2+(rng()-.5)*140;
        }else if(p.kind===1){
          p.s3x=540+p.r;
          p.s3y=644+p.y;
        }else{
          p.s3x=540+p.r*Math.sin(p.a);
          p.s3y=644+p.y*0.96+0.25*p.r*Math.cos(p.a);
        }
      }
      members.sort((a,b)=>(a.s3y+0.18*a.s3x)-(b.s3y+0.18*b.s3x));

      for(let i=0;i<total;i++){
        const p=members[i], g1=stage1[i], g2=stage2[i];
        p.d1x=g1.x; p.d1y=g1.y; p.d1h=g1.halo;
        p.d2x=g2.x; p.d2y=g2.y; p.d2h=g2.halo; p.group=g2.tag;
        p.u=.012+.976*(i/total);
        p.v2=g2.u;
        p.phi=TAU*rng();
        p.flare=rng();
        p.size=p.kind===2?(1.12+1.62*rng()):(1.02+1.98*rng());
        p.wave=Math.floor(16*rng());
        p.heat=rng();
        p.order=p.u+(rng()-.5)*.08;
      }

      members.sort((a,b)=>a.order-b.order);
      const cageIndices=[];
      for(let i=0;i<total;i++)if(members[i].kind!==2)cageIndices.push(i);
      for(let slot=0;slot<1000;slot++){
        const idx=cageIndices[Math.min(cageIndices.length-1,Math.floor((slot+0.5)*cageIndices.length/1000))];
        const p=members[idx];
        p.stamp=true; p.stampSlot=slot;
      }
      let grainAssigned=0;
      for(let i=0;i<total;i++){
        const p=members[i];
        const slot=p.stamp?p.stampSlot:Math.floor(i*1000/total);
        const j=Math.floor(slot/10), k=slot%10;
        const ant=!!p.stamp;
        const grain=!ant && grainAssigned<1000 && i>=Math.floor(grainAssigned*total/1000);
        if(grain)grainAssigned++;
        p.extra=!(grain||ant);
        p.upper=ant||(!grain&&i<total*0.5);
        p.fromX=p.upper?540+(j-49.5)*8.67:109+8.1*j;
        p.fromY=p.upper?365+((slot*7)%25-12)*16:921+(k-4.5)*39;
        if(ant){
          p.fromX=540+(Math.floor(slot/25)-19.5)*22;
          p.fromY=365+((slot*7)%25-12)*16;
        }
      }
      return members;
    }

    function weave(out,t){
      // The next scene calls weave during its initial mount, before fonts load.
      if(!flock){
        if(!document.fonts.check('600 378px '+glyphFont,'选择正确'))return;
        flock=formFlock();
      }
      const dt=t-proof, swing=t-bind;
      const up=s(t,liftView,openView-.08), away=s(up,.34,1);
      const tilt=mix(.255,Math.PI*.5,up),ca=Math.cos(tilt),sa=Math.sin(tilt);
      const spin=.078*Math.sin(1.28*swing)-.05;
      const close=s(t,bind+.24,sealed), drop=42*(1-close);
      const floor=s(t,bind+.46,sealed+.26);
      const tickFade=s(t,liftView-.14,liftView+.86);
      const flutter=s(t,bind+.26,sealed+.18)*(1-tickFade);
      const sweep=(dt*.94-.08)%1.32;
      const ink=s(dt,.18,.77);
      const birdBuf=[], front=[];
      out.save();
      function paint(x,y,r,h,a,palKind,color,ant,antScale=1){
        if(a<.012)return;
        out.globalAlpha=Math.min(1,a);
        if(ant){
          const k=antScale, q=scale;
          out.setTransform(q*k*Math.cos(h),q*k*Math.sin(h),-q*k*Math.sin(h),q*k*Math.cos(h),q*x,q*y);
          out.drawImage(antStamp,-10,-8,20,16);
          out.setTransform(q,0,0,q,0,0);
        }else{
          const pal=palKind===2?birdPal:(palKind===1?cagePal:wordPal);
          out.fillStyle=pal[color];
          out.beginPath();out.arc(x,y,r,0,TAU);out.fill();
        }
      }
      if(away<1)for(const p of flock){
        const {phi,flare,group}=p;
        const delay=.19*p.u+.11*flare;
        const arrive=s(dt,delay,delay+.66);
        const fan=s(t,split+.13*group+.10*p.v2,split+.59+.13*group+.10*p.v2);
        const start=bind+(p.kind===2?.13*p.v2+.11*flare:.26*p.u+.16*flare);
        const lock=s(t,start,start+(p.kind===2?.66:.82)+.12*flare);
        const gust=Math.sin(Math.PI*arrive), morphArc=Math.sin(Math.PI*fan), lockArc=Math.sin(Math.PI*lock);
        const ripple=dt*2.8+phi;

        // Preserve the upper/lower reading order through the change of words.
        const shimX=Math.cos(ripple)*1.1+Math.sin(dt*1.9+p.wave)*0.8;
        const shimY=Math.sin(ripple)*1.1+Math.cos(dt*2.1+p.wave)*0.8;
        let px=mix(p.d1x,p.d2x,fan)+shimX+morphArc*Math.sin(phi)*16;
        let py=mix(p.d1y,p.d2y,fan)+shimY+morphArc*(group?14:-14)*(.4+.6*flare);
        const breeze=Math.sin(p.wave*12.13+p.u*4.8);
        let x=mix(p.fromX,px,arrive);
        x+=gust*(breeze*96+Math.cos(phi)*18)*s(Math.min(x,1080-x),28,220);
        let y=mix(p.fromY,py,arrive)+gust*(p.upper?-1:1)*(56+44*breeze);

        const isHalo=fan<.5?p.d1h:p.d2h;
        const shine=Math.exp(-85*(p.u-sweep)**2);
        const inkLight=(.56+.38*p.heat+.26*shine)*(isHalo?.66:1);
        let light=inkLight, depth=-1, dir=Math.sin(phi)*.35;
        // Signal-orange reinforcement wave pulsing across crisp silver-white characters
        const isOrangeWave=shine>0.46||(p.heat>0.82&&!isHalo);
        let palKind=0;
        let colorIdx=isOrangeWave?(shine>0.68?5:4):(isHalo?0:Math.min(3,1+Math.floor(p.heat*3)));
        let radius=p.size*(isHalo?.74:1);

        if(lock>0){
          const a=p.a+(p.kind===1?0:spin), rad=p.r*(1+.2*up);
          const glint=Math.sin(ripple*1.7+p.y*.01);
          let X, Y, strength;
          if(p.kind===2){
            const [bx,by,bz]=evalBird3D(p,t,flutter);
            X=540+bx;
            Y=644+ca*by+sa*bz-drop;
            depth=ca*bz-sa*by;
            strength=p.light;
            radius=mix(radius,p.size*(1.06+.22*p.light),lock);
            if(lock>0.42){
              palKind=2;
              colorIdx=p.bCol;
            }
            if(tickFade>0){
              const j=Math.floor(flare*circleAnts.length);
              const [ax,ay]=circleAntPos(j,t,540,644+ca*334,mix(1.06,1.38,up));
              X=mix(X,ax,tickFade);
              Y=mix(Y,644+ca*334+sa*(ay-(644+ca*334)),tickFade);
              X+=Math.sin(phi)*44*Math.sin(Math.PI*tickFade);
            }
            strength*=1-tickFade;
          }else if(p.kind===1){
            X=540+p.r*Math.cos(spin);
            Y=644+ca*p.y+sa*p.r*Math.sin(spin)-drop;
            depth=.75;
            strength=p.light*(.68+.32*depth);
            dir=mix(dir,Math.PI/2,lock);
            if(lock>0.45){
              palKind=1;
              colorIdx=p.accent?5:4;
            }
          }else{
            X=540+rad*Math.sin(a);
            Y=644+ca*p.y+sa*rad*Math.cos(a)-drop;
            depth=Math.cos(a);
            strength=p.light*(.60+.40*depth);
            dir=mix(dir,p.y<-160?Math.PI/2-a*.27:Math.PI/2,lock);
            radius*=1+lock*(.08*glint+.14*depth);
            if(lock>0.45){
              palKind=1;
              colorIdx=p.accent?5:Math.max(0,Math.min(4,Math.floor(1.7+1.75*depth+1.15*p.heat+.35*glint)));
            }
          }
          const arc=lockArc*(p.kind===2?(.32+.42*flare):(.6+.8*flare));
          x=mix(x,X,lock)+arc*(p.kind===2?Math.cos(phi)*26:(breeze*72+(group-.5)*90));
          y=mix(y,Y,lock)+arc*(p.kind===2?Math.sin(phi)*22:(Math.cos(p.wave+p.u*4)*52-34));
          light=mix(inkLight,strength*(.82+.18*p.heat+.08*glint),lock);
        }
        const birth=p.extra?s(arrive,.04,.50):p.stamp?s(dt,0,.31):1;
        const alpha=birth*mix(1,light,ink)*(1-away);
        const ant=p.stamp;
        const antScale=1-.32*arrive-.10*fan+.14*lock-.28*close;
        const angle=mix(0,dir,arrive);
        if(lock>.05&&p.kind===2)birdBuf.push({depth,x,y,radius,angle,alpha,palKind,colorIdx});
        else if(floor>0&&depth>0)front.push(x,y,radius,angle,alpha,palKind,colorIdx,ant,antScale);
        else paint(x,y,radius,angle,alpha,palKind,colorIdx,ant,antScale);
      }
      out.restore();
      if(floor>0){
        const k=mix(1.06,1.38,up),cy=644+334*ca;
        drawCircleMill(out,t,540,cy,k,sa,floor,{trailAlpha:.52+.48*up,antAlpha:1});
      }
      // Recess the bird between the two halves of the cylinder.
      if(flutter>0.02 && away<0.95){
        const by0=644+ca*102-drop*.25;
        const bg=out.createRadialGradient(540,by0,12,540,by0,220);
        bg.addColorStop(0,`rgba(238,237,235,${(0.11*flutter*(1-away)).toFixed(3)})`);
        bg.addColorStop(0.55,`rgba(239,116,75,${(0.05*flutter*(1-away)).toFixed(3)})`);
        bg.addColorStop(1,'rgba(238,237,235,0)');
        out.save();
        out.globalCompositeOperation='lighter';
        out.fillStyle=bg;
        out.fillRect(320,by0-220,440,440);
        out.restore();
      }
      out.save();
      birdBuf.sort((a,b)=>a.depth-b.depth);
      for(const b of birdBuf)paint(b.x,b.y,b.radius,b.angle,b.alpha,b.palKind,b.colorIdx,false);
      out.restore();
      // A dark continuous edge beneath the near steel grains prevents the
      // bright bird from shining through the gaps in a particle-only bar.
      const rim=s(t,bind+.87,bind+1.34)*(1-away);
      if(rim>0){
        out.save();out.lineCap='round';
        for(let i=0;i<ribCount;i++){
          const a=(i+.5)*TAU/ribCount+spin, d=Math.cos(a);
          if(d<=0)continue;
          const r=350*(1+.2*up),x=540+r*Math.sin(a),y=644+sa*r*d-drop;
          out.beginPath();out.moveTo(x,y-160*ca);out.lineTo(x,y+334*ca);
          out.globalAlpha=rim*s(d,0,.23);
          out.strokeStyle='#0a0b0dfc';out.lineWidth=9.5;out.stroke();
          out.strokeStyle='#8b929a';out.lineWidth=2.5;out.stroke();
        }
        out.restore();
      }
      out.save();
      for(let j=0;j<front.length;j+=9)paint(front[j],front[j+1],front[j+2],front[j+3],front[j+4],front[j+5],front[j+6],front[j+7],front[j+8]);
      out.restore();
    }

    return t => weave(c,t);
}
