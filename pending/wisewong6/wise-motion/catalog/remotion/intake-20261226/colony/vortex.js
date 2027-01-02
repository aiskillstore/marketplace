// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import { lerp, sez, TAU } from './math.js';
export function vortexBrush(D) {
    const VORTEX_RINGS = [[72,8,68,340],[114,12,74,220],[156,16,78,105],[198,20,82,0]];
    const VORTEX_CHARS = Array.from('我不知道。');
    function drawAntLanguageVortex(ctx, opts) {
      const {
        tau,           // t - s4.dur in s4-llm; t in s5-topp (tau === 0 at cut!)
        antEnter = 1,  // 0..1 ring entrance in s4-llm
        vortex = 0,    // 0 = flat 2D ground plane, 1 = deep 3D funnel vortex
        textProgress = 1, // 0..1 progressive spiral reveal
        textAlpha = 1, // overall text opacity
        dark = 1,      // 1 = dark terrain ants, 0 = light paper ants
        scoutIdx = -1, // optional scout override in s5-topp
        scoutPos = null,
      } = opts;


      const cx = 540, cy = 655;
      const fov = 720, tiltY = lerp(1.0, 0.62, vortex);

      if (vortex > 0.005 && dark > 0.01) {
        const sink = ctx.createRadialGradient(cx, cy + 32 * vortex, 6, cx, cy + 32 * vortex, 310);
        sink.addColorStop(0, `rgba(0,0,0,${(0.76 * vortex * dark).toFixed(3)})`);
        sink.addColorStop(0.46, `rgba(239,116,75,${(0.07 * vortex * dark).toFixed(3)})`);
        sink.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sink;
        ctx.fillRect(cx - 320, cy - 320, 640, 640);
      }

      const items = [];
      let id = 0;
      for (let ri = 0; ri < VORTEX_RINGS.length; ri++) {
        const [r0, n, v, zDepth] = VORTEX_RINGS[ri];
        const ringIn = antEnter >= 1 ? 1 : sez(antEnter, 0.10 * ri, 0.34 + 0.10 * ri);
        if (ringIn <= 0.004) { id += n; continue; }
        const R = r0 * lerp(1.18, 1.0, ringIn);
        for (let j = 0; j < n; j++) {
          if (id === scoutIdx && scoutPos) {
            items.push({
              kind: 'ant', z: -10, sx: cx + scoutPos.x, sy: cy + scoutPos.y,
              h: scoutPos.h, len: 30, phase: (v * tau + id * 11) / 4.5,
              a: 1, amber: scoutPos.amber,
            });
            id++;
            continue;
          }
          const th = j * TAU / n + ri * 0.42 - (v / r0) * tau;
          const wx = R * Math.cos(th), wy = R * Math.sin(th);
          const z = (zDepth - wy * 0.38) * vortex;
          const ySink = zDepth * 0.27 * vortex;
          const persp = fov / (fov + z);
          const sx = cx + wx * persp;
          const sy = cy + (wy * tiltY + ySink) * persp;
          const rawH = th - Math.PI / 2;
          const h = Math.atan2(tiltY * Math.sin(rawH), Math.cos(rawH));
          const fog = lerp(1, Math.max(0.20, Math.min(1, 1.08 - z / 680)), vortex);
          items.push({
            kind: 'ant', z, sx, sy, h,
            len: 30 * persp,
            phase: (v * tau + id * 11) / 4.5,
            a: ringIn * fog,
            amber: id === scoutIdx && scoutPos?.amber,
          });
          id++;
        }
      }

      if (textAlpha > 0.004 && textProgress > 0.004) {
        const turn = tau * 0.62;
        const white = '#eeedeb', orange = '#ef744b';
        for (let i = 0; i < 210; i++) {
          const u = i / 209; // 0 = near outer rim, 1 = deep inner funnel
          const appear = sez(textProgress, u * 0.62, u * 0.62 + 0.28);
          if (appear <= 0.004) continue;
          const th = turn + Math.PI * 0.79 + u * TAU * 4.20;
          const rFlat = lerp(452, 248, u);
          const rFunnel = lerp(482, 58, Math.pow(u, 0.86));
          const r = lerp(rFlat, rFunnel, vortex);
          const wx = Math.cos(th) * r, wy = Math.sin(th) * r;
          const zDepth = lerp(-135, 430, Math.pow(u, 1.05));
          const z = (zDepth - wy * 0.35) * vortex;
          const ySink = zDepth * 0.25 * vortex;
          const persp = fov / (fov + z);
          const sx = cx + wx * persp;
          const sy = cy + (wy * tiltY + ySink) * persp;
          const fog = lerp(1, Math.max(0.12, Math.min(1, 1.12 - z / 660)), vortex);
          const a = appear * textAlpha * fog;
          if (a < 0.005) continue;
          items.push({
            kind: 'ch', z, sx, sy,
            rot: Math.atan2(tiltY * Math.cos(th), -Math.sin(th)),
            ch: VORTEX_CHARS[i % 5],
            sz: Math.max(11, 27 * persp),
            col: i % 10 < 5 ? white : orange,
            a,
          });
        }
      }

      items.sort((a, b) => b.z - a.z);
      for (const it of items) {
        if (it.kind === 'ant') {
          D.drawHeroAnt(ctx, it.sx, it.sy, it.h, it.len, it.phase, {
            dark: dark > 0.5, gaitSpeed: 1, alpha: it.a, amber: !!it.amber,
          });
        } else {
          ctx.save();
          ctx.globalAlpha *= it.a;
          ctx.translate(it.sx, it.sy);
          ctx.rotate(it.rot);
          ctx.fillStyle = it.col;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = '400 ' + it.sz.toFixed(1) + 'px "WiseAntSans", sans-serif';
          ctx.fillText(it.ch, 0, 0);
          ctx.restore();
        }
      }
    };

  return drawAntLanguageVortex;
}
