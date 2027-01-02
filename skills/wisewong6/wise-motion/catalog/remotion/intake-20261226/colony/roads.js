// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as S from './field.js';
import * as SC from './routes.js';
import { seg, sez } from './math.js';

export function haul(c, D, detour) {
    const road = detour ? null : SC.emergentHighway();
    const highway = road && S.createTrack(road,366,15);
    const bark = detour ? SC.forageAroundBark() : null;
    const run = 18.42887466666667, paths = 25.22895766666667;
    const scoutStart = paths - 3;
    const stepAt = t => Math.max(0, Math.round((t-scoutStart)*bark.fps));
    const bridge = bark && S.createTrack(bark,stepAt(34.05603966666666),15);
    function endpoints(cfg) {
      D.drawProceduralCrumb(c,cfg.prey.x,cfg.prey.y,44,{seed:71});
      D.drawProceduralNest(c,cfg.nest.x,cfg.nest.y,56);
    }
    const wide={x:540,y:667,scale:.935};
    function carry(t) {
      const f=356*seg(t,run,paths+.26), col=D.sampleTrack(highway,f);
      const cam={...wide,x:540+239*sez(t,paths-2.04,paths-.24)};
      D.applyCamera(c,cam,540,640);
      endpoints(road);
      D.drawField(c,col.field,{baseAlpha:.033,gain:.27,gamma:.9,alpha:.34,dotsPerCell:2,dotScale:.91});
      D.drawAnts(c,col,cam,t,{antLen:36,showCarry:true,macro:true});
      c.restore();
    }
    function shortcut(t) {
      const col=bridge.stateAt(stepAt(t)),a=col.ants;
      D.applyCamera(c,wide,540,640);
      endpoints(bark);
      D.drawProceduralBark(c,bark.barks[0],{seed:41,alpha:1-sez(t,37.2-.2,37.2+.33)});
      D.drawField(c,col.field,{baseAlpha:0,gain:.69,gamma:.91,alpha:.79,dotsPerCell:2,dotScale:1.36});
      for(let i=0;i<col.N;i++){
        if(!a.alive[i])continue;
        const end=a.carry[i]?bark.nest:bark.prey;
        const remaining=Math.hypot(a.x[i]-end.x,a.y[i]-end.y)-end.r;
        D.drawHeroAnt(c,a.x[i],a.y[i],a.h[i],32,(a.dist[i]/5.3+i*1.7)/13,
          {carry:!!a.carry[i],alpha:sez(Math.min(a.dist[i],remaining),0,20)});
      }
      c.restore();
    }

    return detour ? shortcut : carry;
}
