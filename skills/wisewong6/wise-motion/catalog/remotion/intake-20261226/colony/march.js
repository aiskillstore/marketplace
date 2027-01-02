// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import { TAU, sez } from './math.js';
export function march(c, D) {
    const first=4.563708666666667;
    function dot(x,y,r,col) {
      c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=col;c.fill();
    }
    function intro(t) {
      const antVis=1-sez(t,first-.14,first+.26);
      if(antVis>.003){
        const head=512+134*t;
        for(let row=-3;row<=3;row++){
          const appear=(row===0?1:sez(t,.38*Math.abs(row)-.69,.38*Math.abs(row)+.35))*antVis;
          if(appear<=.003)continue;
          const lead=head-35*row*row+23*row;
          const route=x=>640+82*row+58*Math.sin(.0057*x+.22*row);
          c.save();c.globalAlpha*=appear;
          for(let j=0;j*4<Math.min(1080,lead-22);j++){
            const x=j*4, noise=Math.sin(j*13.765+row*3.17);
            dot(x,route(x)+noise*12,2.2+.82*noise,'rgba(239, 116, 75, 0.56)');
            dot(x+2,route(x)-Math.sin(j*7.05)*6,1.8,'rgba(217, 93, 57, 0.44)');
          }
          const pitch=1080/(Math.abs(row)===1?11:10);
          for(let j=0;lead-j*pitch>=-32;j++){
            const x=lead-j*pitch;
            if(x>1112)continue;
            const h=Math.atan(.3306*Math.cos(.0057*x+.22*row));
            D.drawHeroAnt(c,x,route(x),h,25.5*.91,(x/5.3+j)/13);
          }
          c.restore();
        }
      }
    }

    return intro;
}
