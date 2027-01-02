// Copyright (c) 2026 Wise Wong. SPDX-License-Identifier: Apache-2.0
import * as S from './field.js';
export function brushes(document) {
  const cache = new Map();

  function gridCanvas(field) {
    const key = field.gw + 'x' + field.gh;
    if (!cache.has(key)) {
      const c = document.createElement('canvas');
      c.width = field.gw;
      c.height = field.gh;
      const gctx = c.getContext('2d');
      cache.set(key, { c, ctx: gctx, img: gctx.createImageData(field.gw, field.gh) });
    }
    return cache.get(key);
  }

  // ── Cached Editorial Grounds (0.2ms/frame): v14 Warm Paper or v15 Boids Studio Gray (#F7F7F5->#DFDFDF) & Obsidian (#090909) ──
  let paperCache = null, terrainCache = null;
  let boidsStudioMode = false;
  function makeGrainTile(light) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const img = g.createImageData(256, 256);
    const d = img.data;
    let seed = light ? 918273 : 372819;
    for (let i = 0; i < d.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const n = (seed >>> 24) / 255;
      if (boidsStudioMode) {
        // Pure neutral monochromatic studio micro-grain (zero beige/yellow bias)
        if (light) {
          const v = Math.round(118 + n * 44);
          d[i] = v; d[i + 1] = v; d[i + 2] = v + 1;
          d[i + 3] = Math.round(3 + n * 5);
        } else {
          const v = Math.round(168 + n * 68);
          d[i] = v; d[i + 1] = v; d[i + 2] = v + 2;
          d[i + 3] = Math.round(2 + n * 4);
        }
      } else if (light) {
        const v = Math.round(112 + n * 48);
        d[i] = v + 6; d[i + 1] = v + 2; d[i + 2] = v - 6;
        d[i + 3] = Math.round(5 + n * 9);
      } else {
        const v = Math.round(170 + n * 75);
        d[i] = v; d[i + 1] = v - 4; d[i + 2] = v - 10;
        d[i + 3] = Math.round(2 + n * 5);
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  function drawWarmPaper(ctx) {
    if (!paperCache) {
      const c = document.createElement('canvas');
      c.width = 1080; c.height = 1440;
      const g = c.getContext('2d');
      if (boidsStudioMode) {
        // Exact Boids film-field.js studio() ground: cool-neutral porcelain gray (#F7F7F5 -> #DFDFDF) + pure white radial softbox
        const bg = g.createLinearGradient(0, 0, 0, 1440);
        bg.addColorStop(0, '#F7F7F5');
        bg.addColorStop(0.56, '#EAEAE8');
        bg.addColorStop(1, '#DFDFDF');
        g.fillStyle = bg;
        g.fillRect(0, 0, 1080, 1440);
        const light = g.createRadialGradient(442, 521, 80, 491, 583, 804);
        light.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
        light.addColorStop(0.64, 'rgba(255, 255, 255, 0.26)');
        light.addColorStop(1, 'rgba(255, 255, 255, 0)');
        g.fillStyle = light;
        g.fillRect(0, 0, 1080, 1440);
        const vig = g.createRadialGradient(540, 650, 410, 540, 710, 1040);
        vig.addColorStop(0, 'rgba(23, 25, 28, 0)');
        vig.addColorStop(1, 'rgba(23, 25, 28, 0.036)');
        g.fillStyle = vig;
        g.fillRect(0, 0, 1080, 1440);
      } else {
        const bg = g.createLinearGradient(0, 0, 260, 1440);
        bg.addColorStop(0, '#F8F7F3');
        bg.addColorStop(0.55, '#EFECE6');
        bg.addColorStop(1, '#DFDDD6');
        g.fillStyle = bg;
        g.fillRect(0, 0, 1080, 1440);
        const light = g.createRadialGradient(360, 410, 60, 470, 560, 920);
        light.addColorStop(0, 'rgba(255, 254, 250, 0.88)');
        light.addColorStop(0.62, 'rgba(255, 252, 245, 0.24)');
        light.addColorStop(1, 'rgba(255, 255, 255, 0)');
        g.fillStyle = light;
        g.fillRect(0, 0, 1080, 1440);
        const vig = g.createRadialGradient(540, 660, 380, 540, 720, 1020);
        vig.addColorStop(0, 'rgba(42, 34, 24, 0)');
        vig.addColorStop(1, 'rgba(42, 34, 24, 0.055)');
        g.fillStyle = vig;
        g.fillRect(0, 0, 1080, 1440);
      }
      const pat = g.createPattern(makeGrainTile(true), 'repeat');
      if (pat) {
        g.fillStyle = pat;
        g.fillRect(0, 0, 1080, 1440);
      }
      paperCache = c;
    }
    ctx.drawImage(paperCache, 0, 0);
  }

  function drawDarkTerrain(ctx) {
    if (!terrainCache) {
      const c = document.createElement('canvas');
      c.width = 1080; c.height = 1440;
      const g = c.getContext('2d');
      if (boidsStudioMode) {
        // Exact Boids #090909 obsidian ground with subtle cool-neutral studio air depth
        g.fillStyle = '#090909';
        g.fillRect(0, 0, 1080, 1440);
        const bg = g.createRadialGradient(465, 555, 40, 540, 640, 940);
        bg.addColorStop(0, '#151618');
        bg.addColorStop(0.55, '#0D0D0F');
        bg.addColorStop(1, '#090909');
        g.fillStyle = bg;
        g.fillRect(0, 0, 1080, 1440);
      } else {
        const bg = g.createRadialGradient(480, 540, 40, 540, 650, 1000);
        bg.addColorStop(0, '#141417');
        bg.addColorStop(0.52, '#0A0A0C');
        bg.addColorStop(1, '#040405');
        g.fillStyle = bg;
        g.fillRect(0, 0, 1080, 1440);
      }
      const pat = g.createPattern(makeGrainTile(false), 'repeat');
      if (pat) {
        g.fillStyle = pat;
        g.fillRect(0, 0, 1080, 1440);
      }
      terrainCache = c;
    }
    ctx.drawImage(terrainCache, 0, 0);
  }

  // Paint pheromone field as crisp deterministic STIPPLED CHEMICAL GRANULES (颗粒疏密)
  // over a whisper-faint base stain — driven 100% by real simulated field.a values.
  // opts.auto = k : normalise by the field's current max. opts.stipple = false : smooth-only fallback.
  function drawField(ctx, field, opts = {}) {
    const rgb = opts.rgb || (opts.dark ? [239, 116, 75] : [217, 93, 57]);
    let gain = opts.gain ?? 0.12;
    const gamma = opts.gamma ?? 0.72;
    const alpha = opts.alpha ?? 1;
    const glow = opts.glow ?? 0;
    const dark = !!opts.dark;
    const useStipple = opts.stipple !== false;
    if (alpha <= 0.005) return;
    if (opts.auto) {
      let mx = 1e-6;
      const a = field.a;
      for (let k = 0, n = a.length; k < n; k++) if (a[k] > mx) mx = a[k];
      gain = 1 / (mx * opts.auto);
    }

    const w = field.gw * field.cell;
    const h = field.gh * field.cell;

    // 1. Subtle base stain (kept very light when stipple is active; pass baseAlpha: 0 for pure crisp granules)
    const baseAlpha = opts.baseAlpha !== undefined
      ? opts.baseAlpha
      : (useStipple ? alpha * (dark ? 0.34 : 0.26) : alpha);
    if (baseAlpha > 0.005) {
      const g = gridCanvas(field);
      S.paintField(field, g.img, rgb, gain, gamma);
      g.ctx.putImageData(g.img, 0, 0);
      ctx.save();
      ctx.globalAlpha *= baseAlpha;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (glow > 0) {
        ctx.save();
        ctx.filter = `blur(${glow}px)`;
        ctx.globalCompositeOperation = dark ? 'lighter' : 'multiply';
        ctx.globalAlpha *= dark ? 0.55 : 0.30;
        ctx.drawImage(g.c, 0, 0, w, h);
        ctx.restore();
      }
      if (dark) ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(g.c, 0, 0, w, h);
      ctx.restore();
    }

    // 2. Deterministic stippled chemical granules (density, radius & opacity strictly driven by field.a)
    if (useStipple) {
      const a = field.a, gw = field.gw, gh = field.gh, cell = field.cell;
      const vw = opts.view || null;
      const i0 = vw ? Math.max(0, Math.floor(vw.x0 / cell) - 1) : 0;
      const i1 = vw ? Math.min(gw - 1, Math.ceil(vw.x1 / cell) + 1) : gw - 1;
      const j0 = vw ? Math.max(0, Math.floor(vw.y0 / cell) - 1) : 0;
      const j1 = vw ? Math.min(gh - 1, Math.ceil(vw.y1 / cell) + 1) : gh - 1;
      const maxDots = opts.dotsPerCell ?? 3;
      const dotR = (opts.dotScale ?? 1.0) * cell * 0.26;
      const pLow = new Path2D();
      const pMid = new Path2D();
      const pDeep = new Path2D();
      const pWarm = new Path2D();
      let anyLow = false, anyMid = false, anyDeep = false, anyWarm = false;

      for (let j = j0; j <= j1; j++) {
        const row = j * gw;
        const cy0 = j * cell;
        for (let i = i0; i <= i1; i++) {
          const raw = a[row + i] * gain;
          if (raw <= 0.015) continue;
          const v = raw >= 1 ? 1 : Math.pow(raw, gamma);
          if (v <= 0.03) continue;
          const cx0 = i * cell;
          for (let d = 0; d < maxDots; d++) {
            const thresh = (d + 0.12) / maxDots;
            if (v < thresh) break;
            // Deterministic spatial hash per (i, j, d) -> zero frame-to-frame flicker!
            let hh = (Math.imul(i + 17, 73856093) ^ Math.imul(j + 31, 19349663) ^ Math.imul(d + 5, 83492791)) >>> 0;
            hh = Math.imul(hh ^ (hh >>> 13), 1274126177) >>> 0;
            const jx = (hh & 255) / 255;
            const jy = ((hh >>> 8) & 255) / 255;
            const sz = ((hh >>> 16) & 255) / 255;
            const tone = (hh >>> 24) & 1;
            const strength = Math.min(1, (v - thresh) * 2.4 + 0.16);
            const r = dotR * (0.45 + 0.65 * sz) * (0.42 + 0.58 * strength);
            if (r < 0.32) continue;
            const px = cx0 + jx * cell;
            const py = cy0 + jy * cell;
            let P;
            if (v < 0.26 || strength < 0.34) {
              P = pLow; anyLow = true;
            } else if (v < 0.56 || strength < 0.66) {
              P = pMid; anyMid = true;
            } else if (tone) {
              P = pWarm; anyWarm = true;
            } else {
              P = pDeep; anyDeep = true;
            }
            P.moveTo(px + r, py);
            P.arc(px, py, r, 0, Math.PI * 2);
          }
        }
      }

      if (anyLow || anyMid || anyDeep || anyWarm) {
        ctx.save();
        const prevA = ctx.globalAlpha;
        const masterA = prevA * Math.min(1, alpha * (dark ? 1.05 : 1.45));
        // Keep true Boids signal-orange (#D95D39 / #EF744B / #DF8C67) — avoid additive 'lighter' clipping dense orange into yellow!
        if (anyLow) {
          ctx.globalAlpha = masterA * 0.36;
          ctx.fillStyle = opts.dotColor2 || (dark ? '#DF8C67' : '#DF8C67');
          ctx.fill(pLow);
        }
        if (anyMid) {
          ctx.globalAlpha = masterA * 0.72;
          ctx.fillStyle = opts.dotColor2 || (dark ? '#EF744B' : '#EF744B');
          ctx.fill(pMid);
        }
        if (anyDeep) {
          ctx.globalAlpha = masterA * 0.96;
          ctx.fillStyle = opts.dotColor1 || (dark ? '#D95D39' : '#D95D39');
          ctx.fill(pDeep);
        }
        if (anyWarm) {
          ctx.globalAlpha = masterA * 0.88;
          ctx.fillStyle = opts.dotColor3 || opts.dotColor2 || (dark ? '#F4A582' : '#EF744B');
          ctx.fill(pWarm);
        }
        ctx.restore();
      }
    }
  }

  const LEG_BASE = [0.88, 1.55, 2.22];           // front / mid / hind leg base angles (rad from +x)
  const LEG_ATTACH = [0.10, 0.03, -0.04];        // attach x on thorax (× L)
  function addEllipse(p, cx, cy, rx, ry, rot) {
    p.moveTo(cx + Math.cos(rot) * rx, cy + Math.sin(rot) * rx);
    p.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
  }
  function antBody(p, x, y, h, L, curl) {
    const c = Math.cos(h), s = Math.sin(h);
    const at = (lx, ly) => [x + c * lx - s * ly, y + s * lx + c * ly];
    let q;
    q = at(-0.31 * L, 0); addEllipse(p, q[0], q[1], 0.255 * L * (1 - curl * 0.2), 0.175 * L, h);
    q = at(-0.08 * L, 0); addEllipse(p, q[0], q[1], 0.062 * L, 0.048 * L, h);
    q = at(0.075 * L, 0); addEllipse(p, q[0], q[1], 0.155 * L, 0.082 * L, h);
    q = at(0.32 * L, 0);  addEllipse(p, q[0], q[1], 0.122 * L, 0.106 * L, h);
  }
  function antLegs(p, x, y, h, L, phase, detail, curl, legsOn) {
    const c = Math.cos(h), s = Math.sin(h);
    const at = (lx, ly) => [x + c * lx - s * ly, y + s * lx + c * ly];
    if (legsOn) {
      for (let k = 0; k < 3; k++) {
        for (let side = -1; side <= 1; side += 2) {
          // alternating tripod: front-L, mid-R, hind-L swing together
          const tri = ((k + (side > 0 ? 1 : 0)) % 2) ? 1 : -1;
          const swing = Math.sin(phase) * (detail ? 0.30 : 0.20) * tri * (1 - curl);
          const base = (LEG_BASE[k] + swing) * side;
          const ax = LEG_ATTACH[k] * L;
          const a0 = at(ax, 0);
          const r1 = (detail ? 0.23 : 0.21) * L * (1 - curl * 0.55);
          const kx = ax + Math.cos(base) * r1, ky = Math.sin(base) * r1;
          const k1 = at(kx, ky);
          p.moveTo(a0[0], a0[1]); p.lineTo(k1[0], k1[1]);
          if (detail) {
            // tibia bends back toward the tail
            const bend = base + side * (k === 0 ? 0.55 : -0.55) * (1 - curl) + side * curl * 1.6;
            const r2 = 0.24 * L * (1 - curl * 0.6);
            const f1 = at(kx + Math.cos(bend) * r2, ky + Math.sin(bend) * r2);
            p.lineTo(f1[0], f1[1]);
          }
        }
      }
    }
    // Delicate antennae: keeps ant silhouette unmistakable at all scales without spider clutter
    const w = Math.sin(phase * 0.7) * 0.04 * L * (1 - curl);
    for (let side = -1; side <= 1; side += 2) {
      const b = at(0.41 * L, side * 0.04 * L);
      const e = at(0.51 * L, side * (0.13 * L + w));
      const tp = at((detail ? 0.65 : 0.58) * L * (1 - curl * 0.3), side * (0.09 * L - w));
      p.moveTo(b[0], b[1]); p.lineTo(e[0], e[1]);
      if (detail) p.lineTo(tp[0], tp[1]);
    }
  }

  // ── Macro-photographic glossy chitin ant renderer (top-left studio key light + soft paper contact shadow) ──
  // Enabled on warm-paper light scenes via opts.macro = true; dark scenes keep crisp luminous silhouettes.
  const STUDIO_LIGHT_X = -0.68, STUDIO_LIGHT_Y = -0.73;
  let PAL_OBSIDIAN = {
    hi: '#64584e', mid: '#1d1916', dark: '#080707',
    rim: 'rgba(182, 160, 134, 0.19)', spec: 'rgba(255, 253, 247, 0.78)', specCore: 'rgba(255, 255, 255, 0.92)',
    femur: '#181411', tibia: '#241e1a',
  };
  let PAL_SLATE = {
    hi: '#74685e', mid: '#2d2824', dark: '#12100e',
    rim: 'rgba(190, 170, 146, 0.18)', spec: 'rgba(255, 252, 244, 0.66)', specCore: 'rgba(255, 254, 250, 0.82)',
    femur: '#27221e', tibia: '#332d28',
  };
  let PAL_AMBER = {
    hi: '#ffca7a', mid: '#dc591a', dark: '#7c2406',
    rim: 'rgba(255, 214, 148, 0.30)', spec: 'rgba(255, 250, 238, 0.84)', specCore: 'rgba(255, 255, 252, 0.95)',
    femur: '#9b350b', tibia: '#b84612',
  };
  let PAL_IVORY_DARK = {
    hi: '#ffffff', mid: '#e6e2da', dark: '#9e988e',
    rim: 'rgba(255, 255, 255, 0.34)', spec: 'rgba(255, 255, 255, 0.86)', specCore: 'rgba(255, 255, 255, 0.96)',
    femur: '#d8d3cb', tibia: '#bcb6ac',
  };
  let PAL_CORAL_DARK = {
    hi: '#ffd6a8', mid: '#ef744b', dark: '#9c3416',
    rim: 'rgba(255, 218, 174, 0.38)', spec: 'rgba(255, 252, 245, 0.88)', specCore: 'rgba(255, 255, 255, 0.96)',
    femur: '#df643c', tibia: '#c94f28',
  };

  function parseColorRGB(c) {
    if (!c || typeof c !== 'string') return null;
    const s = c.trim().toLowerCase();
    if (s[0] === '#') {
      if (s.length === 4) {
        return [parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16), parseInt(s[3] + s[3], 16)];
      }
      if (s.length >= 7) {
        return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
      }
    }
    const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/);
    if (m) return [+m[1], +m[2], +m[3]];
    return null;
  }
  function isWarmAccentColor(c) {
    const rgb = parseColorRGB(c);
    if (!rgb) return false;
    const [r, g, b] = rgb;
    return r >= 165 && (r - b) >= 62 && (r - g) >= 18;
  }
  function isLightColor(c) {
    const rgb = parseColorRGB(c);
    if (!rgb) return false;
    const [r, g, b] = rgb;
    return (r + g + b) / 3 >= 175 && Math.abs(r - b) <= 45;
  }

  function drawGlossySegment(ctx, cx, cy, rx, ry, lLx, lLy, pal, specStrength, fastGrad) {
    if (fastGrad) {
      ctx.fillStyle = pal.dark;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.mid;
      ctx.beginPath(); ctx.ellipse(cx + lLx * rx * 0.14, cy + lLy * ry * 0.14, rx * 0.80, ry * 0.78, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      const gx = cx + lLx * rx * 0.42, gy = cy + lLy * ry * 0.42;
      const grad = ctx.createRadialGradient(gx, gy, Math.min(rx, ry) * 0.08, cx, cy, Math.max(rx, ry) * 1.18);
      grad.addColorStop(0, pal.hi);
      grad.addColorStop(0.42, pal.mid);
      grad.addColorStop(1, pal.dark);
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = Math.max(0.55, ry * 0.11);
      ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.94, ry * 0.92, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (specStrength > 0) {
      const sx = cx + lLx * rx * 0.36, sy = cy + lLy * ry * 0.34;
      const specRot = Math.atan2(lLy, lLx) + Math.PI * 0.5;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(specRot * 0.25);
      ctx.fillStyle = pal.spec;
      ctx.globalAlpha *= specStrength;
      ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.34, ry * 0.21, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.specCore;
      ctx.beginPath(); ctx.ellipse(-rx * 0.04, -ry * 0.02, rx * 0.16, ry * 0.10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawMacroAntOne(ctx, x, y, h, L, phase, pal, opts = {}) {
    const stack = opts.stack || 0;
    const carry = !!opts.carry;
    const fastGrad = !!opts.fastGrad;
    const dark = !!opts.dark;
    const drawL = L * (1 + stack * 0.024);
    const c = Math.cos(h), s = Math.sin(h);
    const lLx = STUDIO_LIGHT_X * c + STUDIO_LIGHT_Y * s;
    const lLy = -STUDIO_LIGHT_X * s + STUDIO_LIGHT_Y * c;
    const shScale = 1 + stack * 0.24;
    const shX = 0.105 * drawL * shScale, shY = 0.135 * drawL * shScale;

    // Lively alternating-tripod 6-leg gait (visible femur + tibia stride & subtle lateral knee flex)
    const swing = Math.sin(phase);
    const lift = Math.cos(phase);
    const legs = [];
    for (let side = -1; side <= 1; side += 2) {
      const sgn = side > 0 ? 1 : -1;
      const g0 = swing * 0.135 * drawL * sgn;
      const k0 = lift * 0.032 * drawL * sgn;
      legs.push([
        0.165 * drawL, side * 0.042 * drawL,
        0.285 * drawL + g0 * 0.55, side * (0.175 * drawL + k0),
        0.415 * drawL + g0 * 1.05, side * (0.255 * drawL + k0 * 0.8),
        0.495 * drawL + g0 * 1.25, side * (0.240 * drawL + k0 * 0.5),
      ]);
      const g1 = -g0, k1 = -k0;
      legs.push([
        0.045 * drawL, side * 0.048 * drawL,
        0.015 * drawL + g1 * 0.55, side * (0.215 * drawL + k1),
        -0.065 * drawL + g1 * 1.05, side * (0.330 * drawL + k1 * 0.8),
        -0.125 * drawL + g1 * 1.25, side * (0.370 * drawL + k1 * 0.5),
      ]);
      const g2 = g0, k2 = k0;
      legs.push([
        -0.055 * drawL, side * 0.045 * drawL,
        -0.205 * drawL + g2 * 0.50, side * (0.205 * drawL + k2),
        -0.375 * drawL + g2 * 0.95, side * (0.300 * drawL + k2 * 0.7),
        -0.470 * drawL + g2 * 1.15, side * (0.305 * drawL + k2 * 0.5),
      ]);
    }
    const aw = Math.sin(phase * 0.65) * 0.046 * drawL;

    if (!fastGrad && !dark) {
      ctx.save();
      ctx.translate(x + shX * 0.62, y + shY * 0.62);
      ctx.rotate(h);
      ctx.strokeStyle = boidsStudioMode ? 'rgba(20, 24, 29, 0.12)' : 'rgba(48, 34, 20, 0.13)';
      ctx.lineWidth = Math.max(0.75, drawL * 0.025);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < legs.length; i++) {
        const lg = legs[i];
        ctx.moveTo(lg[0], lg[1]); ctx.lineTo(lg[2], lg[3]); ctx.lineTo(lg[4], lg[5]); ctx.lineTo(lg[6], lg[7]);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(x + shX, y + shY);
    ctx.rotate(h);
    ctx.fillStyle = dark
      ? 'rgba(0, 0, 0, 0.34)'
      : (boidsStudioMode
        ? (stack > 0 ? 'rgba(19, 23, 28, 0.15)' : 'rgba(20, 24, 29, 0.11)')
        : (stack > 0 ? 'rgba(44, 30, 16, 0.16)' : 'rgba(54, 38, 22, 0.11)'));
    ctx.beginPath();
    ctx.ellipse(-0.30 * drawL, 0, 0.255 * drawL, 0.175 * drawL, 0, 0, Math.PI * 2);
    ctx.ellipse(0.08 * drawL, 0, 0.175 * drawL, 0.095 * drawL, 0, 0, Math.PI * 2);
    ctx.ellipse(0.315 * drawL, 0, 0.128 * drawL, 0.112 * drawL, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!fastGrad) {
      ctx.fillStyle = boidsStudioMode ? 'rgba(17, 20, 25, 0.16)' : 'rgba(34, 23, 13, 0.17)';
      ctx.beginPath();
      ctx.ellipse(-0.30 * drawL, 0, 0.215 * drawL, 0.140 * drawL, 0, 0, Math.PI * 2);
      ctx.ellipse(0.08 * drawL, 0, 0.145 * drawL, 0.072 * drawL, 0, 0, Math.PI * 2);
      ctx.ellipse(0.315 * drawL, 0, 0.102 * drawL, 0.088 * drawL, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(h);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    ctx.strokeStyle = pal.femur;
    ctx.lineWidth = Math.max(1.0, drawL * 0.034);
    ctx.beginPath();
    for (let i = 0; i < legs.length; i++) {
      const lg = legs[i]; ctx.moveTo(lg[0], lg[1]); ctx.lineTo(lg[2], lg[3]);
    }
    ctx.stroke();

    ctx.strokeStyle = pal.tibia;
    ctx.lineWidth = Math.max(0.7, drawL * 0.021);
    ctx.beginPath();
    for (let i = 0; i < legs.length; i++) {
      const lg = legs[i]; ctx.moveTo(lg[2], lg[3]); ctx.lineTo(lg[4], lg[5]); ctx.lineTo(lg[6], lg[7]);
    }
    for (let side = -1; side <= 1; side += 2) {
      ctx.moveTo(0.385 * drawL, side * 0.042 * drawL);
      ctx.lineTo(0.495 * drawL, side * (0.148 * drawL + aw));
      ctx.lineTo(0.635 * drawL, side * (0.105 * drawL - aw * 0.5));
    }
    ctx.stroke();

    if (!fastGrad) {
      ctx.strokeStyle = pal.femur;
      ctx.lineWidth = Math.max(0.78, drawL * 0.024);
      ctx.beginPath();
      for (let side = -1; side <= 1; side += 2) {
        ctx.moveTo(0.405 * drawL, side * 0.052 * drawL);
        ctx.quadraticCurveTo(0.465 * drawL, side * 0.056 * drawL, 0.485 * drawL, side * 0.018 * drawL);
      }
      ctx.stroke();
    }

    drawGlossySegment(ctx, -0.305 * drawL, 0, 0.238 * drawL, 0.162 * drawL, lLx, lLy, pal, 0.95, fastGrad);
    drawGlossySegment(ctx, -0.075 * drawL, 0, 0.048 * drawL, 0.039 * drawL, lLx, lLy, pal, 0.55, fastGrad);
    drawGlossySegment(ctx, 0.025 * drawL, 0, 0.092 * drawL, 0.062 * drawL, lLx, lLy, pal, 0.65, fastGrad);
    drawGlossySegment(ctx, 0.138 * drawL, 0, 0.098 * drawL, 0.076 * drawL, lLx, lLy, pal, 0.80, fastGrad);
    drawGlossySegment(ctx, 0.315 * drawL, 0, 0.116 * drawL, 0.102 * drawL, lLx, lLy, pal, 0.90, fastGrad);

    if (carry) {
      const mx = 0.53 * drawL;
      if (fastGrad) {
        ctx.fillStyle = '#E4AE48';
      } else {
        const mg = ctx.createRadialGradient(mx + lLx * 0.06 * drawL, lLy * 0.06 * drawL, 0.02 * drawL, mx, 0, 0.21 * drawL);
        mg.addColorStop(0, '#FFF0B8');
        mg.addColorStop(0.45, '#E4AE48');
        mg.addColorStop(1, '#9A6218');
        ctx.fillStyle = mg;
      }
      ctx.strokeStyle = 'rgba(116, 72, 16, 0.72)';
      ctx.lineWidth = Math.max(0.8, drawL * 0.028);
      ctx.beginPath(); ctx.ellipse(mx, 0, 0.135 * drawL, 0.205 * drawL, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (opts.egg) {
      const eggA = typeof opts.eggAlpha === 'number' ? opts.eggAlpha : 1;
      if (eggA > 0.01) {
        const ex = 0.58 * drawL;
        ctx.save();
        ctx.globalAlpha *= eggA;
        if (!dark) {
          ctx.fillStyle = 'rgba(48, 34, 20, 0.16)';
          ctx.beginPath();
          ctx.ellipse(ex + 0.05 * drawL, 0.07 * drawL, 0.25 * drawL, 0.145 * drawL, 0.18, 0, Math.PI * 2);
          ctx.fill();
        }
        if (fastGrad) {
          ctx.fillStyle = '#FBF7EC';
        } else {
          const eg = ctx.createRadialGradient(ex + lLx * 0.09 * drawL, lLy * 0.06 * drawL, 0.02 * drawL, ex, 0, 0.27 * drawL);
          eg.addColorStop(0, '#FFFFFF');
          eg.addColorStop(0.55, '#F8F2E2');
          eg.addColorStop(1, '#D9CEB8');
          ctx.fillStyle = eg;
        }
        ctx.strokeStyle = dark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(92, 78, 60, 0.42)';
        ctx.lineWidth = Math.max(0.7, drawL * 0.024);
        ctx.beginPath();
        ctx.ellipse(ex, 0, 0.255 * drawL, 0.145 * drawL, 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawAnts(ctx, col, cam, t, opts = {}) {
    const a = col.ants;
    const scale = cam.scale || 1;
    const L = opts.antLen ?? 15;
    const screenL = L * scale;
    const dark = !!opts.dark;
    const alpha = opts.alpha ?? 1;
    const drawDead = !!opts.drawDead;
    const showEggs = !!opts.showEggs;
    const highlight = opts.highlight || null;
    if (alpha <= 0.005) return;
    const rel = col.cfg && col.cfg.release;
    const gait = opts.gaitSpeed ?? 13;
    const vw = opts.view || null;
    const pad = L * 1.4;
    const inView = vw
      ? (x, y) => x > vw.x0 - pad && x < vw.x1 + pad && y > vw.y0 - pad && y < vw.y1 + pad
      : () => true;

    // Unified macro-photographic glossy chitin style across BOTH light & dark scenes!
    const useMacro = opts.macro !== undefined ? !!opts.macro : (!opts.forceFast && screenL >= 14);
    if (useMacro) {
      const fastGrad = col.N > 140;
      const showCarry = !!opts.showCarry;
      const slateUnladen = !!opts.slateUnladen;
      const yFade = opts.yFade || null; // [yTop, yBot, feather]
      let maxStack = 0;
      if (a.stack) {
        for (let i = 0; i < col.N; i++) if (a.stack[i] > maxStack) maxStack = a.stack[i];
      }
      ctx.save();
      ctx.globalAlpha *= alpha;
      for (let layer = 0; layer <= maxStack; layer++) {
        for (let i = opts.startIndex ?? 0; i < col.N; i++) {
          if (!a.alive[i]) continue;
          if (rel && col.frame < rel(i)) continue;
          const st = a.stack ? a.stack[i] : 0;
          if (st !== layer) continue;
          const x = a.x[i], y = a.y[i], h = a.h[i];
          if (!inView(x, y)) continue;
          let fade = 1;
          if (yFade) {
            const [yt, yb, fe] = yFade;
            if (y < yt || y > yb) continue;
            fade = Math.min(1, (y - yt) / fe) * Math.min(1, (yb - y) / fe);
            if (fade <= 0.01) continue;
          }
          const depth = ((i * 53) % 31) / 30;
          const isCarry = !!(a.carry && a.carry[i] === 1);
          const Li = L * (isCarry && showCarry ? 1.06 : 0.96) * (0.92 + 0.16 * depth);
          const isAccent = i === opts.hero || (a.found && a.found[i] === 1);
          const pal = dark
            ? (isAccent ? PAL_CORAL_DARK : PAL_IVORY_DARK)
            : (isAccent ? PAL_AMBER : (slateUnladen && !isCarry) ? PAL_SLATE : PAL_OBSIDIAN);
          const phase = (a.trailX && a.dist ? a.dist[i] / 5.3 : t * gait) + i * 1.7;
          const hasEgg = showEggs && (i % 5 === 0);
          const eggAlpha = typeof opts.eggAlpha === 'number' ? opts.eggAlpha : 1;
          const drawOpts = { stack: st, carry: showCarry && isCarry, egg: hasEgg, eggAlpha, fastGrad, dark };
          if (fade < 0.995) {
            ctx.save(); ctx.globalAlpha *= fade;
            drawMacroAntOne(ctx, x, y, h, Li, phase, pal, drawOpts);
            ctx.restore();
          } else {
            drawMacroAntOne(ctx, x, y, h, Li, phase, pal, drawOpts);
          }
        }
      }
      if (highlight) highlight(ctx, col, cam, t);
      ctx.restore();
      return;
    }

    const detail = screenL >= 23 && !opts.forceFast;
    const legsOn = screenL >= 14 && !opts.forceFast;
    const legW = Math.max(0.85 / scale, L * (detail ? 0.036 : 0.040));
    const legAlpha = detail ? 0.92 : 0.52;

    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Dead ants: muted slate, legs curled under the body
    if (drawDead) {
      const deadCol = dark ? 'rgba(150, 150, 146, 0.36)' : 'rgba(140, 142, 146, 0.34)';
      const pb = new Path2D(), pl = new Path2D();
      for (let i = 0; i < col.N; i++) {
        if (a.alive[i]) continue;
        if (!inView(a.x[i], a.y[i])) continue;
        const depth = ((i * 53) % 31) / 30;
        const Li = L * (a.trailX ? 0.97 + 0.06 * depth : 0.88 + 0.24 * depth);
        antBody(pb, a.x[i], a.y[i], a.h[i], Li, 1);
        antLegs(pl, a.x[i], a.y[i], a.h[i], Li, 0, detail, 1, legsOn);
      }
      ctx.fillStyle = deadCol; ctx.fill(pb);
      ctx.save(); ctx.globalAlpha *= legAlpha; ctx.strokeStyle = deadCol; ctx.lineWidth = legW; ctx.stroke(pl); ctx.restore();
    }

    // 2. Live ants: 2-tier tonal depth (Boids crisp charcoal on studio gray, crisp off-white on obsidian black)
    const nearColor = opts.color || (dark ? '#EEEDEB' : '#17191C');
    const farColor = opts.color ? opts.color : (dark ? '#999995' : '#5A5F64');
    const recruitColor = dark ? '#EF744B' : '#D95D39';
    const pbN = new Path2D(), plN = new Path2D();
    const pbF = new Path2D(), plF = new Path2D();
    const rb = new Path2D(), rlp = new Path2D();
    let anyFar = false, anyRecruit = false;
    for (let i = opts.startIndex ?? 0; i < col.N; i++) {
      if (!a.alive[i]) continue;
      if (rel && col.frame < rel(i)) continue;
      const x = a.x[i], y = a.y[i], h = a.h[i];
      if (!inView(x, y)) continue;
      const depth = ((i * 53) % 31) / 30;
      const Li = L * (a.trailX ? 0.97 + 0.06 * depth : 0.88 + 0.24 * depth);
      const isR = i === opts.hero || (a.found && a.found[i] === 1);
      const isFar = !isR && !opts.color && depth < 0.34;
      const B = isR ? rb : (isFar ? pbF : pbN);
      const P = isR ? rlp : (isFar ? plF : plN);
      if (isR) anyRecruit = true;
      else if (isFar) anyFar = true;
      antBody(B, x, y, h, Li, 0);
      antLegs(P, x, y, h, Li, (a.trailX ? a.dist[i] / 5.3 : t * gait) + i * 1.7, detail, 0, legsOn);
    }
    if (anyFar) {
      ctx.fillStyle = farColor; ctx.fill(pbF);
      ctx.save(); ctx.globalAlpha *= legAlpha; ctx.strokeStyle = farColor; ctx.lineWidth = legW; ctx.stroke(plF); ctx.restore();
    }
    ctx.fillStyle = nearColor; ctx.fill(pbN);
    ctx.save(); ctx.globalAlpha *= legAlpha; ctx.strokeStyle = nearColor; ctx.lineWidth = legW; ctx.stroke(plN); ctx.restore();
    if (anyRecruit) {
      ctx.fillStyle = recruitColor; ctx.fill(rb);
      ctx.save(); ctx.globalAlpha *= legAlpha; ctx.strokeStyle = recruitColor; ctx.lineWidth = legW; ctx.stroke(rlp); ctx.restore();
    }

    // 3. Carried white larvae / eggs (deterministic ~1 in 5: i % 5 === 0), held in the mandibles
    if (showEggs) {
      const eggAlpha = typeof opts.eggAlpha === 'number' ? opts.eggAlpha : 1;
      ctx.save();
      ctx.globalAlpha *= eggAlpha;
      const pe = new Path2D();
      for (let i = 0; i < col.N; i += 5) {
        if (!a.alive[i]) continue;
        if (!inView(a.x[i], a.y[i])) continue;
        const depth = ((i * 53) % 31) / 30;
        const Li = L * (a.trailX ? 0.97 + 0.06 * depth : 0.88 + 0.24 * depth);
        const h = a.h[i];
        addEllipse(pe, a.x[i] + Math.cos(h) * Li * 0.62, a.y[i] + Math.sin(h) * Li * 0.62, Li * 0.29, Li * 0.165, h + 0.22);
      }
      ctx.fillStyle = '#FFFDF6'; ctx.fill(pe);
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.5)' : 'rgba(23, 25, 28, 0.55)';
      ctx.lineWidth = Math.max(0.6 / scale, L * 0.03);
      ctx.stroke(pe);
      ctx.restore();
    }

    if (highlight) highlight(ctx, col, cam, t);
    ctx.restore();
  }

  // Tapered paths are finite position histories, not fitted circles. The neutral
  // filaments show recent travel; the warm accent tracks one identifiable ant.
  function drawHeroAnt(ctx, x, y, h, L, t, opts = {}) {
    const useMacro = opts.macro !== undefined ? !!opts.macro : !opts.dead;
    if (useMacro && !opts.dead) {
      ctx.save();
      if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
      const isDark = !!opts.dark || isLightColor(opts.color);
      const isWarm = !!opts.amber || isWarmAccentColor(opts.color);
      const pal = isDark
        ? (isWarm ? PAL_CORAL_DARK : PAL_IVORY_DARK)
        : (isWarm ? PAL_AMBER : (opts.slate ? PAL_SLATE : PAL_OBSIDIAN));
      drawMacroAntOne(ctx, x, y, h, L, t * (opts.gaitSpeed ?? 13), pal, {
        carry: !!opts.carry,
        fastGrad: false,
        dark: isDark,
      });
      ctx.restore();
      return;
    }
    const pb = new Path2D(), pl = new Path2D();
    const curl = opts.dead ? 1 : 0;
    antBody(pb, x, y, h, L, curl);
    antLegs(pl, x, y, h, L, t * (opts.gaitSpeed ?? 13), true, curl, true);
    ctx.save();
    if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
    const col = opts.color || (opts.dark ? '#E6E5E1' : '#17191C');
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.fillStyle = col; ctx.fill(pb);
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.85, L * 0.036); ctx.stroke(pl);
    ctx.restore();
  }

  // Virtual camera interpolation (smoothstep per segment)
  function applyCamera(ctx, cam, screenCx = 540, screenCy = 630) {
    ctx.save();
    ctx.translate(screenCx, screenCy);
    ctx.scale(cam.scale, cam.scale);
    ctx.translate(-cam.x, -cam.y);
  }

  // World-space rectangle visible through the camera (for culling)
  function viewOf(cam, screenCx = 540, screenCy = 630) {
    const s = cam.scale;
    return {
      x0: cam.x - screenCx / s, x1: cam.x + (1080 - screenCx) / s,
      y0: cam.y - screenCy / s, y1: cam.y + (1440 - screenCy) / s,
    };
  }

  // Integrate a piecewise-linear speed curve (sim frames per second) -> sim frame at time t.
  // Smooth speed ramps instead of abrupt time-lapse jumps. knots: [[t, fps], ...] ascending.
  function sampleTrack(track, frame) {
    const f = Math.floor(frame), u = frame - f;
    const prev = track.stateAt(f);
    if (u < 1e-6) return prev;
    // stateAt reuses a mutable colony. Only the displayed pose may be blended.
    const pose = {};
    for (const k of ['x', 'y', 'h', 'dist']) pose[k] = prev.ants[k].slice();
    const col = track.stateAt(f + 1);
    for (let i = 0; i < col.N; i++) {
      pose.x[i] += u * (col.ants.x[i] - pose.x[i]);
      pose.y[i] += u * (col.ants.y[i] - pose.y[i]);
      pose.dist[i] += u * (col.ants.dist[i] - pose.dist[i]);
      const da = col.ants.h[i] - pose.h[i];
      pose.h[i] += u * Math.atan2(Math.sin(da), Math.cos(da));
    }
    return { ...col, ants: { ...col.ants, ...pose } };
  }

  const propCache = new Map();

  function hashVal(n) {
    let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function valueNoise2D(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const h = (ix, iy) => hashVal((Math.imul(ix + 1013, 374761393) ^ Math.imul(iy + 2027, 668265263) ^ Math.imul(seed + 17, 1442695041)) >>> 0);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }

  function barkFBM(x, y, seed) {
    // Domain-warped anisotropic ridged FBM mimicking real flaky, furrowed weathered cedar bark
    const warpX = (valueNoise2D(x * 0.65, y * 1.4, seed + 11) - 0.5) * 1.15;
    const warpY = (valueNoise2D(x * 0.9, y * 1.1, seed + 29) - 0.5) * 0.95;
    const wx = x + warpX, wy = y + warpY;
    // Deep longitudinal bark fissures (ridged abs noise)
    const r1 = 1 - Math.abs(valueNoise2D(wx * 0.52, wy * 3.1, seed + 1) * 2 - 1);
    const r2 = 1 - Math.abs(valueNoise2D(wx * 1.15, wy * 6.2, seed + 2) * 2 - 1);
    // Flaky plate terraces + transverse dry-wood breaks
    const plates = valueNoise2D(wx * 1.85, wy * 2.2, seed + 3);
    const cracks = 1 - Math.abs(valueNoise2D(wx * 4.2, wy * 1.35, seed + 4) * 2 - 1);
    // Fine fibrous splinter micro-grain
    const fiber = valueNoise2D(wx * 3.4, wy * 14.5, seed + 5);
    const micro = valueNoise2D(wx * 10.5, wy * 26.0, seed + 6);
    const ridge = Math.pow(r1, 1.55) * 0.44 + Math.pow(r2, 1.8) * 0.24;
    const flake = plates * 0.18 + Math.pow(cracks, 3.2) * 0.08;
    return ridge + flake + fiber * 0.14 + micro * 0.06;
  }

  function getBarkSprite(rx, ry, rot, seed) {
    const key = `bark_fbm_${Math.round(rx)}_${Math.round(ry)}_${Math.round(rot * 100)}_${seed}`;
    if (propCache.has(key)) return propCache.get(key);

    const pad = 54;
    const w = Math.ceil(rx * 2 + pad * 2);
    const h = Math.ceil(ry * 2 + pad * 2);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const ox = w * 0.5, oy = h * 0.5;

    // Transform world STUDIO_LIGHT into the bark's local rotated frame!
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const lLx = STUDIO_LIGHT_X * cr + STUDIO_LIGHT_Y * sr;
    const lLy = -STUDIO_LIGHT_X * sr + STUDIO_LIGHT_Y * cr;
    const lLz = 0.72;
    const lLen = Math.hypot(lLx, lLy, lLz);
    const lxN = lLx / lLen, lyN = lLy / lLen, lzN = lLz / lLen;

    // Organic jagged splintered bark contour strictly hugging the (rx, ry) SDF boundary
    const N = 128;
    const pts = [];
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2;
      const ca = Math.cos(th), sa = Math.sin(th);
      const tipAmt = Math.pow(Math.abs(ca), 3.2);
      const nLow = Math.sin(th * 3 + seed * 1.3) * 0.035 + Math.cos(th * 7 - seed * 2.1) * 0.024;
      const nJag = (valueNoise2D(ca * 3.8 + 5, sa * 3.8 + 5, seed + 77) - 0.5) * (0.07 + 0.13 * tipAmt);
      const nSplint = (hashVal(i * 23 + seed * 59) - 0.5) * (0.02 + 0.065 * tipAmt);
      const radScale = 0.96 + nLow + nJag + nSplint;
      const px = ox + ca * rx * radScale;
      const py = oy + sa * ry * (radScale * (1 - 0.09 * tipAmt));
      pts.push([px, py]);
    }

    const traceContour = (ctx2) => {
      ctx2.beginPath();
      for (let i = 0; i < N; i++) {
        const p0 = pts[i], p1 = pts[(i + 1) % N];
        const mx = (p0[0] + p1[0]) * 0.5, my = (p0[1] + p1[1]) * 0.5;
        if (i === 0) ctx2.moveTo(mx, my);
        else ctx2.quadraticCurveTo(p0[0], p0[1], mx, my);
      }
      ctx2.closePath();
    };

    // 1. Soft multi-pass natural studio cast shadow (zero rectangular crop artifacts!)
    const shDx = -lLx * 13, shDy = -lLy * 15;
    g.save();
    g.shadowColor = boidsStudioMode ? 'rgba(19, 24, 29, 0.20)' : 'rgba(44, 30, 18, 0.23)';
    g.shadowBlur = 22;
    g.shadowOffsetX = shDx;
    g.shadowOffsetY = shDy;
    traceContour(g);
    g.fillStyle = boidsStudioMode ? 'rgba(19, 24, 29, 0.22)' : 'rgba(44, 30, 18, 0.25)';
    g.fill();
    g.restore();

    g.save();
    g.shadowColor = boidsStudioMode ? 'rgba(17, 20, 25, 0.25)' : 'rgba(34, 22, 12, 0.28)';
    g.shadowBlur = 7;
    g.shadowOffsetX = shDx * 0.40;
    g.shadowOffsetY = shDy * 0.40;
    traceContour(g);
    g.fillStyle = boidsStudioMode ? 'rgba(17, 20, 25, 0.20)' : 'rgba(34, 22, 12, 0.22)';
    g.fill();
    g.restore();

    // 2. Render procedural normal-mapped FBM cedar-bark relief directly inside an offscreen clipped plate
    const texC = document.createElement('canvas');
    texC.width = w; texC.height = h;
    const tg = texC.getContext('2d');
    const img = tg.createImageData(w, h);
    const data = img.data;

    // Bounding box of the bark to avoid computing noise in empty margin pixels
    const x0 = Math.max(2, Math.floor(ox - rx * 1.15));
    const x1 = Math.min(w - 3, Math.ceil(ox + rx * 1.15));
    const y0 = Math.max(2, Math.floor(oy - ry * 1.18));
    const y1 = Math.min(h - 3, Math.ceil(oy + ry * 1.18));
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const hMap = new Float32Array(bw * bh);

    // Heightfield: arched physical bark thickness + anisotropic ridged-FBM crevices
    const scaleX = 0.022, scaleY = 0.022;
    for (let jj = 0; jj < bh; jj++) {
      const py = y0 + jj;
      const ny = (py - oy) / ry;
      const ny2 = ny * ny;
      for (let ii = 0; ii < bw; ii++) {
        const px = x0 + ii;
        const nx = (px - ox) / rx;
        const r2 = nx * nx + ny2;
        if (r2 > 1.38) continue;
        // Gently domed cross-section of a real curved bark chip
        const dome = Math.sqrt(Math.max(0, 1 - Math.min(0.98, r2 * 0.72))) * 0.65;
        const fbm = barkFBM((px - ox) * scaleX, (py - oy) * scaleY, seed);
        hMap[jj * bw + ii] = dome + fbm * 1.15;
      }
    }

    // Normal-mapped shading from exact STUDIO_LIGHT + deep crevice ambient occlusion + dry weathered cedar palette
    const relief = 6.2;
    for (let jj = 1; jj < bh - 1; jj++) {
      const py = y0 + jj;
      const row = jj * bw;
      for (let ii = 1; ii < bw - 1; ii++) {
        const px = x0 + ii;
        const hC = hMap[row + ii];
        if (hC <= 0.001) continue;
        const dhdx = (hMap[row + ii + 1] - hMap[row + ii - 1]) * relief;
        const dhdy = (hMap[row + ii + bw] - hMap[row + ii - bw]) * relief;
        const invN = 1 / Math.hypot(-dhdx, -dhdy, 1);
        const nx = -dhdx * invN, ny = -dhdy * invN, nz = invN;

        const ndl = Math.max(0, nx * lxN + ny * lyN + nz * lzN);
        // Ambient occlusion darkens deep bark fissures naturally
        const ao = Math.max(0.28, Math.min(1.08, (hC - 0.42) * 0.92 + 0.34));
        const light = (0.30 + 0.78 * ndl) * ao;

        // Subtle dry pale lichen/driftwood ridge highlights vs warm umber inner wood
        const ridgeDry = Math.max(0, Math.min(1, (hC - 1.12) * 2.2));
        const baseR = 178 + ridgeDry * 38;
        const baseG = 148 + ridgeDry * 40;
        const baseB = 114 + ridgeDry * 38;

        // Soft warm studio bounce on shadowed flank so crevices look rich umber, never muddy black
        const R = Math.min(248, Math.max(38, Math.round(baseR * light + 18 * (1 - ndl))));
        const G = Math.min(238, Math.max(28, Math.round(baseG * light + 12 * (1 - ndl))));
        const B = Math.min(222, Math.max(20, Math.round(baseB * light + 8 * (1 - ndl))));

        const o = (py * w + px) * 4;
        data[o] = R; data[o + 1] = G; data[o + 2] = B; data[o + 3] = 255;
      }
    }
    tg.putImageData(img, 0, 0);

    // Composite normal-mapped bark texture cleanly clipped to the organic splintered contour
    g.save();
    traceContour(g);
    g.clip();
    g.drawImage(texC, 0, 0);

    // Subtle sunlit upper-left bevel & shadowed lower-right thickness lip
    g.strokeStyle = 'rgba(250, 238, 218, 0.36)';
    g.lineWidth = 2.0;
    g.save(); g.translate(lLx * 1.2, lLy * 1.2); traceContour(g); g.stroke(); g.restore();
    g.strokeStyle = 'rgba(56, 36, 20, 0.44)';
    g.lineWidth = 2.4;
    g.save(); g.translate(-lLx * 1.4, -lLy * 1.4); traceContour(g); g.stroke(); g.restore();
    g.restore();

    const res = { c, w, h };
    propCache.set(key, res);
    return res;
  }

  function drawProceduralBark(ctx, barkSpec, opts = {}) {
    const alpha = opts.alpha ?? 1;
    if (alpha <= 0.005) return;
    const rx = barkSpec.rx, ry = barkSpec.ry, rot = barkSpec.rot ?? 0;
    const seed = opts.seed ?? Math.round((barkSpec.cx * 7 + barkSpec.cy * 13) % 997);
    const spr = getBarkSprite(rx, ry, rot, seed);
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(barkSpec.cx + (opts.dx ?? 0), barkSpec.cy + (opts.dy ?? 0));
    ctx.rotate(rot + (opts.dRot ?? 0));
    ctx.drawImage(spr.c, -spr.w * 0.5, -spr.h * 0.5);
    ctx.restore();
  }

  function getCrumbSprite(r, seed) {
    const key = `crumb_${Math.round(r)}_${seed}`;
    if (propCache.has(key)) return propCache.get(key);
    const dim = Math.ceil(r * 3.4 + 40);
    const c = document.createElement('canvas');
    c.width = c.height = dim;
    const g = c.getContext('2d');
    const cx = dim * 0.5, cy = dim * 0.5;

    const drawNugget = (nx, ny, nr, nSeed) => {
      const N = 22;
      const pts = [];
      for (let i = 0; i < N; i++) {
        const th = (i / N) * Math.PI * 2;
        const bump = 0.84 + 0.14 * Math.sin(th * 3 + nSeed) + 0.09 * Math.cos(th * 5 - nSeed * 1.4) + (hashVal(i * 17 + nSeed * 31) - 0.5) * 0.14;
        pts.push([nx + Math.cos(th) * nr * bump, ny + Math.sin(th) * nr * bump * 0.86]);
      }
      const trace = () => {
        g.beginPath();
        for (let i = 0; i < N; i++) {
          const p0 = pts[i], p1 = pts[(i + 1) % N];
          const mx = (p0[0] + p1[0]) * 0.5, my = (p0[1] + p1[1]) * 0.5;
          if (i === 0) g.moveTo(mx, my);
          else g.quadraticCurveTo(p0[0], p0[1], mx, my);
        }
        g.closePath();
      };

      // Cast shadow aligned to STUDIO_LIGHT
      g.save();
      g.shadowColor = 'rgba(68, 42, 14, 0.28)';
      g.shadowBlur = Math.max(6, nr * 0.36);
      g.shadowOffsetX = -STUDIO_LIGHT_X * nr * 0.22;
      g.shadowOffsetY = -STUDIO_LIGHT_Y * nr * 0.26;
      trace();
      g.fillStyle = 'rgba(68, 42, 14, 0.26)';
      g.fill();
      g.restore();

      // Golden honey-biscuit crumb shading
      g.save();
      trace();
      g.clip();
      const rg = g.createRadialGradient(
        nx + STUDIO_LIGHT_X * nr * 0.42, ny + STUDIO_LIGHT_Y * nr * 0.42, nr * 0.06,
        nx, ny, nr * 1.18
      );
      rg.addColorStop(0.00, '#FFF5CC');
      rg.addColorStop(0.32, '#F1BF5B');
      rg.addColorStop(0.74, '#C88027');
      rg.addColorStop(1.00, '#7D4411');
      g.fillStyle = rg;
      g.fillRect(nx - nr * 1.4, ny - nr * 1.4, nr * 2.8, nr * 2.8);

      // Organic porous crumb facets & sugar highlights
      const pores = Math.max(8, Math.round(nr * 0.8));
      for (let k = 0; k < pores; k++) {
        const a = hashVal(nSeed * 41 + k * 7) * Math.PI * 2;
        const rr = Math.sqrt(hashVal(nSeed * 43 + k * 11)) * nr * 0.72;
        const px = nx + Math.cos(a) * rr, py = ny + Math.sin(a) * rr * 0.85;
        const pr = 1.1 + hashVal(nSeed * 47 + k * 13) * Math.max(1.8, nr * 0.10);
        g.fillStyle = k % 3 === 0 ? 'rgba(255, 250, 224, 0.56)' : 'rgba(104, 54, 12, 0.34)';
        g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
      }
      g.restore();

      g.strokeStyle = 'rgba(116, 66, 16, 0.34)';
      g.lineWidth = 1.0;
      trace();
      g.stroke();
    };

    // Main golden morsel + secondary cluster + scattered micro-crumbs
    drawNugget(cx - r * 0.10, cy - r * 0.04, r * 0.82, seed);
    drawNugget(cx + r * 0.52, cy + r * 0.22, r * 0.42, seed + 17);
    drawNugget(cx - r * 0.62, cy + r * 0.34, r * 0.28, seed + 33);
    for (let m = 0; m < 8; m++) {
      const ang = hashVal(seed * 73 + m * 19) * Math.PI * 2;
      const dist = r * (0.88 + hashVal(seed * 79 + m * 23) * 0.55);
      const mr = r * (0.08 + hashVal(seed * 83 + m * 29) * 0.11);
      drawNugget(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.85, mr, seed + 50 + m * 7);
    }

    const res = { c, w: dim, h: dim };
    propCache.set(key, res);
    return res;
  }

  function drawProceduralCrumb(ctx, x, y, r = 38, opts = {}) {
    const alpha = opts.alpha ?? 1;
    if (alpha <= 0.005) return;
    const spr = getCrumbSprite(r, opts.seed ?? 71);
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.drawImage(spr.c, x - spr.w * 0.5, y - spr.h * 0.5);
    ctx.restore();
  }

  function drawProceduralNest(ctx, x, y, r = 42, opts = {}) {
    const alpha = opts.alpha ?? 1;
    if (alpha <= 0.005) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    // Soft raised fine-earth rim around sunken burrow opening
    const outer = ctx.createRadialGradient(x - r * 0.18, y - r * 0.18, r * 0.2, x, y, r * 1.35);
    outer.addColorStop(0, boidsStudioMode ? 'rgba(56, 60, 66, 0.24)' : 'rgba(92, 72, 52, 0.26)');
    outer.addColorStop(0.55, boidsStudioMode ? 'rgba(98, 103, 110, 0.13)' : 'rgba(138, 114, 88, 0.14)');
    outer.addColorStop(1, boidsStudioMode ? 'rgba(98, 103, 110, 0)' : 'rgba(138, 114, 88, 0)');
    ctx.fillStyle = outer;
    ctx.beginPath(); ctx.arc(x, y, r * 1.35, 0, Math.PI * 2); ctx.fill();

    // Recessed burrow mouth (lit rim bottom-right, deep shadow top-left since it's concave!)
    const hole = ctx.createRadialGradient(x + r * 0.16, y + r * 0.16, r * 0.06, x, y, r * 0.62);
    hole.addColorStop(0, boidsStudioMode ? 'rgba(23, 25, 28, 0.58)' : 'rgba(42, 32, 24, 0.56)');
    hole.addColorStop(0.65, boidsStudioMode ? 'rgba(54, 58, 63, 0.34)' : 'rgba(72, 56, 40, 0.34)');
    hole.addColorStop(1, boidsStudioMode ? 'rgba(90, 95, 100, 0.04)' : 'rgba(110, 88, 66, 0.04)');
    ctx.fillStyle = hole;
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.62, r * 0.50, -0.15, 0, Math.PI * 2); ctx.fill();

    // Subtle mineral sand-grain stipple ring
    ctx.fillStyle = boidsStudioMode ? 'rgba(74, 79, 85, 0.30)' : 'rgba(104, 82, 58, 0.32)';
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2 + hashVal(k * 13) * 0.18;
      const rr = r * (0.64 + hashVal(k * 29) * 0.44);
      const pr = 1.0 + hashVal(k * 37) * 1.7;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  function enableBoidsStudio() {
    boidsStudioMode = true;
    paperCache = null;
    terrainCache = null;
    propCache.clear();
    // Dielectric Fresnel chitin under pure studio softbox (#17191C Boids ink + #EF744B/#D95D39 signal orange)
    PAL_OBSIDIAN = {
      hi: '#787e86', mid: '#1b1e22', dark: '#0a0b0e',
      rim: 'rgba(212, 216, 222, 0.22)', spec: 'rgba(255, 255, 255, 0.80)', specCore: 'rgba(255, 255, 255, 0.94)',
      femur: '#17191c', tibia: '#26292e',
    };
    PAL_SLATE = {
      hi: '#8b9098', mid: '#33373d', dark: '#14171a',
      rim: 'rgba(212, 216, 222, 0.19)', spec: 'rgba(255, 255, 255, 0.68)', specCore: 'rgba(255, 255, 255, 0.86)',
      femur: '#292d33', tibia: '#383d44',
    };
    PAL_AMBER = {
      hi: '#ffc6aa', mid: '#e05b34', dark: '#84260b',
      rim: 'rgba(255, 208, 184, 0.32)', spec: 'rgba(255, 253, 250, 0.85)', specCore: 'rgba(255, 255, 255, 0.96)',
      femur: '#9f3414', tibia: '#be4622',
    };
    PAL_IVORY_DARK = {
      hi: '#ffffff', mid: '#e7e7e4', dark: '#989a98',
      rim: 'rgba(255, 255, 255, 0.36)', spec: 'rgba(255, 255, 255, 0.88)', specCore: 'rgba(255, 255, 255, 0.97)',
      femur: '#d7d7d4', tibia: '#b5b6b3',
    };
    PAL_CORAL_DARK = {
      hi: '#ffd1b6', mid: '#ef744b', dark: '#983114',
      rim: 'rgba(255, 214, 186, 0.40)', spec: 'rgba(255, 253, 250, 0.88)', specCore: 'rgba(255, 255, 255, 0.96)',
      femur: '#df653d', tibia: '#c64d27',
    };
  }

  enableBoidsStudio();
  return { drawWarmPaper, drawDarkTerrain, drawField, drawAnts, drawHeroAnt, applyCamera, viewOf,
    sampleTrack, drawProceduralBark, drawProceduralNest, drawProceduralCrumb };
}
