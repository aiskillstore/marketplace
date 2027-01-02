// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import { TAU, seg, sez as s } from './math.js';
export function multiply(c, D) {
    const document = c.canvas.ownerDocument;
    const orange='#ef744b', warm='#df8c67', ivory='#eeedeb';
    const compare=19.898958666666662, proof=25.273999666666665;
    function label(txt,x,y,color=ivory,size=34){
      c.fillStyle=color;c.font='400 '+size+'px "WiseAntSans", sans-serif';
      c.textAlign='center';c.textBaseline='middle';c.fillText(txt,x,y);
    }
    function dot(x,y,r,color){
      c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
    }
    const antStamp=document.createElement('canvas');antStamp.width=156;antStamp.height=132;
    const stamp=antStamp.getContext('2d');stamp.scale(3,3);
    D.drawHeroAnt(stamp,25,22,0,31,0,{dark:true});
    const grid=Array.from({length:1000},(_,i)=>{
      const x=(i%40-19.5)*22, y=(Math.floor(i/40)-12)*16;
      return {x,y,r:Math.max(Math.abs(x+11)/440,Math.abs(y)/200)};
    }).sort((a,b)=>a.r-b.r||a.y-b.y||a.x-b.x);
    function count(t,fade){
      const one=seg(t,compare,23.323959666666667-.51);
      const many=s(t,23.323959666666667-.14,23.323959666666667+.34),amount=seg(t,23.323959666666667-.06,proof-.38);
      const headY=627-262*many;
      const sum=1+Math.floor(999*one**1.95);
      const span=23.323959666666667-.51-compare;
      c.save();c.translate(540,headY);
      for(let j=sum-1;j>=0;j--){
        const {x,y}=grid[j],at=compare+span*(j/999)**(1/1.95);
        const arrive=s(t,at,at+.10);
        if(j===0){
          c.globalAlpha=fade;D.drawHeroAnt(c,x,y,0,13+63*(1-s(t,compare+.08,21.16395966666667+.15)),t*12,{dark:true,amber:true,gaitSpeed:1});
        }else{
          c.globalAlpha=arrive*fade;
          c.drawImage(antStamp,x-10-10*(1-arrive),y-8,20,16);
        }
      }
      c.restore();
      c.save();c.globalAlpha=fade*s(t,21.16395966666667-.1,21.16395966666667+.22);
      label(sum+' 只 × 1 次',540,headY+267,ivory,42);
      c.restore();
      if(many<=0)return;
      c.save();c.globalAlpha=many;
      const n=Math.round(100*amount);
      c.beginPath();c.rect(0,0,1080,1140);c.clip();
      for(let i=0;i<10;i++){
        const y=921+(i-4.5)*39+168*(1-many);
        if(t<=proof)for(let j=0;j<n;j++)dot(109+8.1*j,y,2.15,warm);
        D.drawHeroAnt(c,142+810*amount,y,0,31,amount*127+i*1.7,{dark:true,amber:true,gaitSpeed:1,alpha:fade});
      }
      c.restore();c.save();c.globalAlpha=fade*s(many,.63,1);
      if(n>0)label('10 只 × '+n+' 次',540,1177,orange,42);
      c.restore();
    }


    return t => count(t, 1);
}
