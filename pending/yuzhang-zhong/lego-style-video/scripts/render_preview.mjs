#!/usr/bin/env node
/**
 * render_preview.mjs
 * Studio-Grade LEGO-Style Brickfilm 3D Renderer & Stop-Motion Engine (Zero External Dependencies).
 *
 * Rendering & Material Upgrades (v1.1.0):
 * - Glossy Injection-Molded ABS PBR Shader with analytical studio softbox reflections & clearcoat
 * - Colored Baseplate Bounce GI + 4-Tap Crease Ambient Occlusion + 5-Step Penumbra Soft Shadows
 * - ACES Filmic Tone Mapping + Subtle Studio Vignette + 50mm f/2.8 Macro Tabletop Depth-of-Field Bokeh
 * - Edge-Aware Adaptive 2x2 Supersampling Anti-Aliasing (SSAA) + Smooth Anti-Aliased 2D Pad Prints
 * - Zero Foot-Stud Clipping via exact sole contact (y = -0.860) and oriented foot-zone occlusion
 * - Authentic AFOL / Brickfilm Community Showcases: Stepping on a 2x4 Brick, Brick Separator Rescue,
 *   Stop-Motion Brick Ramen ASMR, Leftover Piece Panic, Classic Space Mission, Castle Dragon Siege,
 *   and Missing Last Piece A/B Acting Study.
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import os from "node:os";
import crypto from "node:crypto";
import { ANGLES, describeCamera, ease, hash01, isCinematicCamera, projectPoint, solveCinematicCamera } from "./cinema_rig.mjs";
import {
  buildAssSubtitles,
  buildEditTimeline,
  buildSoundtrack,
  createFrameSource,
  encodeDepth,
  encodeEpisode,
  finishStill,
  hasFfmpeg,
  makePreviewGif,
  planShotDurations,
  prepareFinish,
  resolveEpisodeStyle,
  resolveFinish,
  resolveQualityProfile,
  stripEmphasis
} from "./edit_pipeline.mjs";
import { resolveStopMotion } from "./film_finish.mjs";
import { perform, speakingWindows } from "./acting.mjs";
import { BOUNCE_CHANNELS, buildBounceTrack } from "./spring_motion.mjs";
import { evalInstance, isAssetPlacement, normalizePalette, placeInstance } from "./scene_kit.mjs";
import { colorway, describeLook, episodeLookSeed, isAutoTheme, resolveCastLooks, shadeRGB as lookShade, splitVariant } from "./look_kit.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// Math.hypot is several times slower than a square root in V8 and runs in every SDF sample.
const fastHypot = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function v3(x = 0, y = 0, z = 0) {
  return { x, y, z };
}
const add3 = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const sub3 = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const mul3 = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const dot3 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len3 = (a) => fastHypot(a.x, a.y, a.z);
const norm3 = (a) => {
  const l = len3(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
const cross3 = (a, b) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x
});
const mixColor = (c1, c2, t) => {
  const k = clamp(t, 0, 1);
  return [c1[0] + (c2[0] - c1[0]) * k, c1[1] + (c2[1] - c1[1]) * k, c1[2] + (c2[2] - c1[2]) * k];
};

function rotY(p, ang) {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return { x: c * p.x + s * p.z, y: p.y, z: -s * p.x + c * p.z };
}
function rotX(p, ang) {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return { x: p.x, y: c * p.y - s * p.z, z: s * p.y + c * p.z };
}
function rotZ(p, ang) {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return { x: c * p.x - s * p.y, y: s * p.x + c * p.y, z: p.z };
}

function sdRoundBox(p, b, r) {
  const qx = Math.abs(p.x) - b.x + r;
  const qy = Math.abs(p.y) - b.y + r;
  const qz = Math.abs(p.z) - b.z + r;
  return fastHypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}

function sdRoundedCylinder(p, ra, rb, h) {
  const dx = fastHypot(p.x, p.z) - ra + rb;
  const dy = Math.abs(p.y) - h + rb;
  return Math.min(Math.max(dx, dy), 0) + fastHypot(Math.max(dx, 0), Math.max(dy, 0)) - rb;
}

function sdSphere(p, r) {
  return len3(p) - r;
}

function sdTaperedCapsule(p, a, b, r1, r2) {
  const pa = sub3(p, a);
  const ba = sub3(b, a);
  const baba = dot3(ba, ba) || 1e-6;
  const h = clamp(dot3(pa, ba) / baba, 0, 1);
  const r = r1 + (r2 - r1) * h;
  return len3(sub3(pa, mul3(ba, h))) - r;
}

function sdTrapezoidTorso(p, botW, topW, h, d, r) {
  const r1 = botW - r;
  const r2 = topW - r;
  const he = h - r;
  const hz = d - r;
  const ax = Math.abs(p.x);
  const py = p.y;
  const k2x = r2 - r1;
  const k2y = 2.0 * he;
  const qx = ax - Math.min(ax, py < 0 ? r1 : r2);
  const qy = Math.abs(py) - he;
  const t = clamp(((r2 - ax) * k2x + (he - py) * k2y) / (k2x * k2x + k2y * k2y), 0, 1);
  const bx = ax - r2 + k2x * t;
  const by = py - he + k2y * t;
  const s = bx < 0 && qy < 0 ? -1 : 1;
  const d2 = s * Math.sqrt(Math.min(qx * qx + qy * qy, bx * bx + by * by));
  const dz = Math.abs(p.z) - hz;
  return fastHypot(Math.max(d2, 0), Math.max(dz, 0)) + Math.min(Math.max(d2, dz), 0) - r;
}

function sdMinifigCClaw(p, side = 1, wristRoll = 0) {
  let q = rotY(p, side * -0.44 + wristRoll);
  q = rotZ(q, side * 0.22);
  const dOuter = sdRoundedCylinder(q, 0.095, 0.015, 0.046);
  const dInner = sdRoundedCylinder(q, 0.052, 0.008, 0.088);
  const dMouth = sdRoundBox(sub3(q, v3(0, 0, 0.084)), v3(0.044, 0.088, 0.078), 0.008);
  return Math.max(dOuter, -Math.min(dInner, dMouth));
}

class SceneHit {
  constructor() {
    this.d = 1e9;
    this.color = [128, 128, 128];
    this.roughness = 0.16;
    this.id = 0;
  }
  add(d, color, roughness = 0.16, id = 1) {
    if (d < this.d) {
      this.d = d;
      this.color = color;
      this.roughness = roughness;
      this.id = id;
    }
    return this;
  }
  merge(other) {
    if (other && other.d < this.d) {
      this.d = other.d;
      this.color = other.color;
      this.roughness = other.roughness;
      this.id = other.id;
    }
    return this;
  }
}

// ---------- 3D Raised Studded LEGO Baseplate Helper (Zero Foot-Stud Clipping!) ----------
export const STUD_PITCH = 0.32;

function isStudOccludedByFoot(studX, studZ, footZones) {
  if (!footZones || footZones.length === 0) return false;
  for (let i = 0; i < footZones.length; i++) {
    const fz = footZones[i];
    const dx = studX - fz.x;
    const dz = studZ - fz.z;
    const c = Math.cos(-(fz.yaw || 0));
    const s = Math.sin(-(fz.yaw || 0));
    const lx = c * dx + s * dz;
    const lz = -s * dx + c * dz;
    const hw = fz.hw ?? 0.33;
    const hdBack = fz.hdBack ?? 0.21;
    const hdFront = fz.hdFront ?? 0.24;
    if (Math.abs(lx) < hw && lz > -hdBack && lz < hdFront) return true;
  }
  return false;
}

function addBaseplateStuds(hit, p, floorY, studCol, opts = {}) {
  if (floorY === null || floorY === undefined) return;
  if (p.y - (floorY + 0.088) > hit.d) return;
  if (Math.abs(p.x) > 2.65 || Math.abs(p.z) > 2.65) return;

  const style = opts.floorStyle || "studded_baseplate";
  if (style === "roblox_smooth_grid" || style === "smooth_tile_floor") return;
  if (style === "wood_tile_bricks" && Math.abs(p.x) < 1.32 && Math.abs(p.z) < 0.85) return;
  if (style === "checker_tile_bricks" && Math.abs(p.x) < 1.25 && p.z > -0.70 && p.z < 0.85) return;
  if (style === "workbench_plate" && p.z > -0.30 && p.z < 0.70 && Math.abs(p.x) < 0.95) return;

  const gx = Math.floor(p.x / STUD_PITCH);
  const gz = Math.floor((p.z + STUD_PITCH * 0.5) / STUD_PITCH);
  const studX = (gx + 0.5) * STUD_PITCH;
  const studZ = gz * STUD_PITCH;

  // Suppress studs underneath standing/rotated minifigure feet or props so studs NEVER poke through plastic toes!
  if (isStudOccludedByFoot(studX, studZ, opts.footZones)) return;

  const lx = p.x - studX;
  const lz = p.z - studZ;
  const ly = p.y - (floorY + 0.028);

  const dStud = sdRoundedCylinder(v3(lx, ly, lz), 0.094, 0.010, 0.032);
  if (dStud < hit.d) {
    let col = studCol;
    let rough = 0.14;
    if (style === "lava_studs") {
      const w = Math.sin(gx * 1.3 + (opts.phase || 0) * 6.28) + Math.cos(gz * 1.1 - (opts.phase || 0) * 6.28);
      col = w > 0.55 ? [254, 240, 138] : w > -0.25 ? [249, 115, 22] : [220, 38, 38];
      rough = w > 0.25 ? 0.04 : 0.12;
    } else if (style === "space_crater_plate" && ((gx * 7 + gz * 13) & 7) === 0) {
      col = [148, 163, 184];
    }
    hit.add(dStud, col, rough, 14);
  }
}

function addStuddedBrick(hit, p, center, halfSize, color, rough = 0.15, id = 20, studTop = true) {
  const q = sub3(p, center);
  const boundR = fastHypot(halfSize.x, halfSize.y, halfSize.z) + 0.12;
  if (len3(q) - boundR > hit.d) return;

  const dBox = sdRoundBox(q, halfSize, Math.min(0.014, halfSize.y * 0.42));
  if (dBox < hit.d) {
    let col = color;
    if (Math.abs(q.y) < halfSize.y - 0.012 && halfSize.y > 0.085) {
      const seamY = Math.abs(((q.y + 4) / 0.115) % 1 - 0.5);
      if (seamY > 0.472) col = [col[0] * 0.78, col[1] * 0.78, col[2] * 0.78];
    }
    hit.add(dBox, col, rough, id);
  }

  // Studs are evaluated at any height above the top (nearest stud cell, clamped to the brick):
  // skipping them above a thin band let rays from above step straight into a stud.
  if (studTop && q.y > halfSize.y - 0.03 && q.y - (halfSize.y + 0.064) < hit.d) {
    const nx = Math.max(1, Math.round((halfSize.x * 2) / STUD_PITCH));
    const nz = Math.max(1, Math.round((halfSize.z * 2) / STUD_PITCH));
    const sx = clamp(Math.floor((q.x + (nx * STUD_PITCH) / 2) / STUD_PITCH), 0, nx - 1);
    const sz = clamp(Math.floor((q.z + (nz * STUD_PITCH) / 2) / STUD_PITCH), 0, nz - 1);
    const cx = (sx + 0.5 - nx / 2) * STUD_PITCH;
    const cz = (sz + 0.5 - nz / 2) * STUD_PITCH;
    const dS = sdRoundedCylinder(v3(q.x - cx, q.y - (halfSize.y + 0.026), q.z - cz), 0.090, 0.009, 0.028);
    hit.add(dS, color, rough * 0.85, id);
  }
}

// ---------- Smooth Anti-Aliased 2D Pad-Printed Minifigure Face Evaluator ----------
/**
 * Face print plus the look's face features (faceMod.features): blush, freckles, a beard and a
 * mustache print under the expression; glasses and sunglasses over it.
 */
function evalFaceDecal(u, v, expression = "smile", faceMod = {}, baseSkin = [254, 205, 22]) {
  const feats = faceMod.features;
  if (!feats || !feats.length) return evalFaceDecalBase(u, v, expression, faceMod, baseSkin);
  if (Math.abs(u) > 0.48 || Math.abs(v) > 0.48) return baseSkin;
  const ink = [15, 18, 26];
  // Facial hair is a shade lighter than very dark hair so the mouth print still reads on it.
  const furBase = faceMod.featureColor || [74, 44, 24];
  const fur = furBase[0] + furBase[1] + furBase[2] < 150 ? mixColor(furBase, [96, 74, 60], 0.45) : furBase;
  const soft = (sd, w = 0.008) => clamp(0.5 - sd / w, 0, 1);
  let base = baseSkin;
  if (feats.includes("blush")) {
    for (const s of [-1, 1]) {
      const a = soft(fastHypot((u - s * 0.215) / 0.06, (v + 0.035) / 0.032) - 1, 0.3) * 0.55;
      if (a > 0) base = mixColor(base, [244, 128, 140], a);
    }
  }
  if (feats.includes("freckles")) {
    for (const s of [-1, 1]) {
      for (const [fx, fy] of [[0.17, -0.005], [0.21, 0.015], [0.2, -0.03], [0.245, -0.01]]) {
        const a = soft(fastHypot(u - s * fx, v - fy) - 0.009, 0.004);
        if (a > 0) base = mixColor(base, [168, 98, 40], a * 0.85);
      }
    }
  }
  if (feats.includes("beard")) {
    const edge = -0.06 - 0.16 * (1 - Math.min(1, (u / 0.34) * (u / 0.34)));
    const a = soft(v - edge, 0.012) * soft(Math.abs(u) - 0.34, 0.012);
    if (a > 0) base = mixColor(base, fur, a);
  }
  if (feats.includes("mustache")) {
    for (const s of [-1, 1]) {
      const a = soft(fastHypot((u - s * 0.06) / 0.07, (v + 0.085 - Math.abs(u) * 0.2) / 0.026) - 1, 0.25);
      if (a > 0) base = mixColor(base, fur, a);
    }
  }
  let col = evalFaceDecalBase(u, v, expression, faceMod, base);
  const sun = feats.includes("sunglasses");
  if (sun || feats.includes("glasses")) {
    for (const s of [-1, 1]) {
      const qx = Math.abs(u - s * 0.13) - 0.075;
      const qy = Math.abs(v - 0.07) - 0.05;
      const dBox = Math.min(Math.max(qx, qy), 0) + fastHypot(Math.max(qx, 0), Math.max(qy, 0)) - 0.014;
      if (sun && dBox < 0) col = mixColor([22, 26, 34], [110, 124, 144], clamp((v - 0.07 + (u - s * 0.13) * 0.6) * 5 + 0.15, 0, 0.35));
      const ring = soft(Math.abs(dBox) - 0.009, 0.005);
      if (ring > 0) col = mixColor(col, ink, ring);
    }
    if (Math.abs(u) < 0.045 && Math.abs(v - 0.085) < 0.008) col = ink;
  }
  return col;
}

function evalFaceDecalBase(u, v, expression = "smile", faceMod = {}, baseSkin = [254, 205, 22]) {
  if (Math.abs(u) > 0.44 || Math.abs(v) > 0.44) return baseSkin;

  const ink = [15, 18, 26];
  const white = [255, 255, 255];
  const mouthIn = [98, 20, 28];
  const tongue = [244, 102, 112];
  const tear = [56, 189, 248];
  const aa = 0.009;
  let col = baseSkin;

  const gx = clamp(Number(faceMod.gazeX) || 0, -1, 1);
  const gy = clamp(Number(faceMod.gazeY) || 0, -1, 1);
  const browMode = String(faceMod.brows || "").toLowerCase();
  // Blinks and talking mouths are replacement prints, the way brickfilmers swap faces.
  const blinkNow = Number(faceMod.blink) > 0.5 && !["deadpan", "sleepy", "dizzy"].includes(expression);
  const talk = clamp(Number(faceMod.mouth) || 0, 0, 1);

  const eyeSign = u >= 0 ? 1 : -1;
  const eyeCx = eyeSign * 0.128;
  const lx = u - eyeCx;
  const ex = Math.abs(u) - 0.128;
  const ey = v - 0.075;

  // 1. Waterfall Tears (under eyes)
  if (expression === "tears") {
    const tMask = smoothstep(0.038 + aa, 0.038 - aa, Math.abs(ex)) * smoothstep(0.03, 0.01, v) * smoothstep(-0.35, -0.32, v);
    if (tMask > 0) col = mixColor(col, tear, tMask * 0.92);
  }

  // 2. Smooth Anti-Aliased Expressive & Asymmetrical Eyebrows
  const drawBrow = (dy, halfW = 0.074, halfH = 0.016) => {
    const m = smoothstep(halfW + aa, halfW - aa, Math.abs(lx)) * smoothstep(halfH + aa, halfH - aa, Math.abs(dy));
    if (m > 0) col = mixColor(col, ink, m);
  };
  if (browMode && browMode !== "none") {
    if (browMode === "left-up-right-down" || browMode === "asymmetrical") {
      drawBrow(ey - (u < 0 ? 0.122 - lx * 0.18 : 0.090 + lx * 0.24));
    } else if (browMode === "right-up-left-down") {
      drawBrow(ey - (u < 0 ? 0.090 - lx * 0.24 : 0.122 + lx * 0.18));
    } else if (browMode === "furrowed") {
      drawBrow(ey - (0.098 - (0.14 - Math.abs(u)) * 0.36));
    } else if (browMode === "worried") {
      drawBrow(ey - (0.108 + (0.14 - Math.abs(u)) * 0.28));
    } else if (browMode === "raised") {
      drawBrow(ey - (0.122 - lx * lx * 1.4));
    } else if (browMode === "flat") {
      drawBrow(ey - 0.102);
    }
  } else if (expression === "slam" || expression === "angry") {
    drawBrow(ey - (0.098 - (0.14 - Math.abs(u)) * 0.38));
  } else if (expression === "shocked" || expression === "tears") {
    drawBrow(ey - (0.112 + (0.14 - Math.abs(u)) * 0.26));
  } else if (expression === "smirk") {
    const slope = u > 0 ? 0.26 : -0.10;
    drawBrow(ey - (0.102 + ex * slope));
  }

  // 3. Anti-Aliased Pad-Printed Eyes with Directional Pupil Tracking
  if (blinkNow) {
    const lidM = smoothstep(0.058 + aa, 0.058 - aa, Math.abs(lx)) * smoothstep(0.013 + aa, 0.013 - aa, Math.abs(ey + 0.004 + lx * lx * 2.2));
    if (lidM > 0) col = mixColor(col, ink, lidM);
  } else if (expression === "deadpan") {
    const slx = lx - gx * 0.024;
    const sey = ey - gy * 0.012;
    const barM = smoothstep(0.068 + aa, 0.068 - aa, Math.abs(slx)) * smoothstep(0.017 + aa, 0.017 - aa, Math.abs(sey));
    if (barM > 0) col = mixColor(col, ink, barM);
    if (fastHypot(gx, gy) > 0.18 && ey < sey) {
      const px = lx - gx * 0.036;
      const py = ey - gy * 0.014 + 0.022;
      const pM = smoothstep(1.0 + 0.25, 1.0 - 0.25, fastHypot(px / 0.026, py / 0.026));
      if (pM > 0) col = mixColor(col, ink, pM);
    }
  } else if (expression === "sleepy") {
    const slx = lx - gx * 0.020;
    const barM = smoothstep(0.070 + aa, 0.070 - aa, Math.abs(slx)) * smoothstep(0.016 + aa, 0.016 - aa, Math.abs(ey + 0.008));
    if (barM > 0) col = mixColor(col, ink, barM);
    const lidR = fastHypot(slx / 0.058, (ey + 0.008) / 0.038);
    if (ey < -0.008) {
      const arcM = smoothstep(1.08, 0.92, lidR) * smoothstep(0.62, 0.74, lidR);
      if (arcM > 0) col = mixColor(col, ink, arcM);
    }
  } else if (expression === "dizzy") {
    const boxM = smoothstep(0.064 + aa, 0.064 - aa, Math.max(Math.abs(ex), Math.abs(ey)));
    const xM = Math.max(smoothstep(0.021 + aa, 0.021 - aa, Math.abs(ex - ey)), smoothstep(0.021 + aa, 0.021 - aa, Math.abs(ex + ey)));
    if (boxM * xM > 0) col = mixColor(col, ink, boxM * xM);
  } else if (expression === "shocked") {
    const rOut = fastHypot((lx - gx * 0.006) / 0.074, (ey - gy * 0.005) / 0.082);
    const outM = smoothstep(1.08, 0.92, rOut);
    if (outM > 0) {
      const ringM = smoothstep(0.74, 0.84, rOut);
      let eCol = mixColor(white, ink, ringM);
      const px = lx - gx * 0.030;
      const py = ey - gy * 0.028;
      const pupM = smoothstep(1.15, 0.85, fastHypot(px / 0.031, py / 0.035));
      eCol = mixColor(eCol, ink, pupM);
      col = mixColor(col, eCol, outM);
    }
  } else if (expression === "suspicious") {
    const elx = lx - gx * 0.036;
    const eey = ey - gy * 0.010;
    const rEye = fastHypot(elx / 0.046, eey / 0.044);
    const eyeM = smoothstep(1.12, 0.88, rEye) * smoothstep(0.026, 0.008, ey);
    if (eyeM > 0) {
      const hlM = smoothstep(1.15, 0.80, fastHypot((elx + 0.014) / 0.015, (eey - 0.006) / 0.015));
      col = mixColor(col, mixColor(ink, white, hlM), eyeM);
    }
    const lidM = smoothstep(0.068 + aa, 0.068 - aa, Math.abs(lx)) * smoothstep(0.014 + aa, 0.014 - aa, Math.abs(ey - 0.020));
    if (lidM > 0) col = mixColor(col, ink, lidM);
  } else {
    const elx = lx - gx * 0.028;
    const eey = ey - gy * 0.018;
    const rEye = fastHypot(elx / 0.049, eey / 0.063);
    const eyeM = smoothstep(1.10, 0.90, rEye);
    if (eyeM > 0) {
      const rHl = fastHypot((elx - gx * 0.005 + 0.016) / 0.019, (eey - gy * 0.005 - 0.021) / 0.019);
      const hlM = smoothstep(1.15, 0.80, rHl);
      col = mixColor(col, mixColor(ink, white, hlM), eyeM);
    }
  }

  // 4. Anti-Aliased Pad-Printed Mouth
  const my = v + 0.125;
  if (talk > 0.2 && expression !== "shocked") {
    // Open-mouth replacement print: half open or fully open on the dialogue blips.
    const rxT = 0.062 + 0.03 * talk;
    const ryT = 0.024 + 0.05 * talk;
    const rM = fastHypot(u / rxT, (my + 0.004) / ryT);
    const mMask = smoothstep(1.08, 0.92, rM);
    if (mMask > 0) {
      let mCol = mouthIn;
      if (talk > 0.7 && my + 0.004 < -ryT * 0.35) mCol = mixColor(mCol, tongue, 0.85);
      mCol = mixColor(mCol, ink, smoothstep(0.7, 0.84, rM));
      col = mixColor(col, mCol, mMask);
    }
  } else if (expression === "shocked") {
    const rM = fastHypot(u / 0.080, my / 0.088);
    const mMask = smoothstep(1.08, 0.92, rM);
    if (mMask > 0) {
      let mCol = mouthIn;
      if (my > 0.025) mCol = mixColor(mCol, white, smoothstep(0.020, 0.032, my));
      if (my < -0.022) mCol = mixColor(mCol, tongue, smoothstep(-0.018, -0.032, my));
      mCol = mixColor(mCol, ink, smoothstep(0.72, 0.84, rM));
      col = mixColor(col, mCol, mMask);
    }
  } else if (expression === "tears" || expression === "grin") {
    const rx = 0.134;
    const ry = 0.088;
    const rArc = fastHypot(u / rx, (my - 0.035) / (ry + 0.035));
    const topClip = smoothstep(0.042, 0.028, my);
    const arcMask = smoothstep(1.06, 0.94, rArc) * topClip;
    if (arcMask > 0) {
      let mCol = mouthIn;
      mCol = mixColor(mCol, white, smoothstep(-0.016, -0.004, my));
      if (Math.abs(u) < rx * 0.58) mCol = mixColor(mCol, tongue, smoothstep(-0.038, -0.052, my));
      const border = Math.max(smoothstep(0.78, 0.88, rArc), smoothstep(0.012, 0.024, my));
      mCol = mixColor(mCol, ink, border);
      col = mixColor(col, mCol, arcMask);
    }
  } else if (expression === "sleepy") {
    const rY = fastHypot(u / 0.044, my / 0.050);
    const mMask = smoothstep(1.12, 0.88, rY);
    if (mMask > 0) col = mixColor(col, mixColor(mouthIn, ink, smoothstep(0.66, 0.80, rY)), mMask);
  } else if (expression === "deadpan" || expression === "dizzy" || expression === "suspicious") {
    const mMask = smoothstep(0.078 + aa, 0.078 - aa, Math.abs(u)) * smoothstep(0.016 + aa, 0.016 - aa, Math.abs(my));
    if (mMask > 0) col = mixColor(col, ink, mMask);
  } else if (expression === "slam" || expression === "smirk") {
    const sy = my - u * 0.20 - u * u * 0.45;
    const mMask = smoothstep(-0.11, -0.09, u) * smoothstep(0.14, 0.12, u) * smoothstep(0.018 + aa, 0.018 - aa, Math.abs(sy));
    if (mMask > 0) col = mixColor(col, ink, mMask);
  } else {
    const curve = u * u * 1.55;
    const mMask = smoothstep(0.152 + aa, 0.144 - aa, Math.abs(u)) * smoothstep(0.018 + aa, 0.018 - aa, Math.abs(my - curve + 0.026));
    if (mMask > 0) col = mixColor(col, ink, mMask);
  }

  return col;
}

// ---------- Authentic Minifigure Cast Presets (Unbranded Original Prints) ----------
export function getMinifigPreset(theme = "builder") {
  const YELLOW = [254, 205, 22];
  if (theme === "smiley" || theme === "classic-smiley") {
    return { skin: YELLOW, top: [220, 38, 38], sleeve: [220, 38, 38], hip: [29, 78, 216], pants: [29, 78, 216], accent: [255, 255, 255], hairStyle: "bald", hairColor: null, hat: null, details: [] };
  }
  if (theme === "spaceman" || theme === "retro-spaceman") {
    return { skin: YELLOW, top: [244, 246, 250], sleeve: [244, 246, 250], hip: [244, 246, 250], pants: [244, 246, 250], accent: [250, 204, 21], hairStyle: "bald", hairColor: null, hat: "space_helmet", details: ["space_orbit"], defaultBackProp: "air_tanks" };
  }
  if (theme === "spaceman_blue") {
    return { skin: YELLOW, top: [29, 78, 216], sleeve: [29, 78, 216], hip: [29, 78, 216], pants: [29, 78, 216], accent: [250, 204, 21], hairStyle: "bald", hairColor: null, hat: "space_helmet_blue", details: ["space_orbit"], defaultBackProp: "air_tanks_blue" };
  }
  if (theme === "builder" || theme === "classic-builder") {
    return { skin: YELLOW, top: [249, 115, 22], sleeve: [29, 78, 216], hip: [30, 58, 138], pants: [30, 58, 138], accent: [250, 204, 21], hairStyle: "bald", hairColor: null, hat: "hardhat_yellow", details: ["hivis_stripes", "belt"] };
  }
  if (theme === "chef" || theme === "brick-chef") {
    return { skin: YELLOW, top: [252, 250, 245], sleeve: [252, 250, 245], hip: [30, 41, 59], pants: [51, 65, 85], accent: [220, 38, 38], hairStyle: "bald", hairColor: null, hat: "toque_white", details: ["chef_buttons", "neckerchief"] };
  }
  if (theme === "officer" || theme === "city-officer" || theme === "police") {
    return { skin: YELLOW, top: [30, 58, 138], sleeve: [30, 58, 138], hip: [15, 23, 42], pants: [23, 37, 84], accent: [250, 204, 21], hairStyle: "bald", hairColor: null, hat: "cap_navy", details: ["police_badge", "belt"] };
  }
  if (theme === "robber" || theme === "skater" || theme === "street-skater") {
    return { skin: YELLOW, top: [30, 41, 59], sleeve: [30, 41, 59], hip: [15, 23, 42], pants: [15, 23, 42], accent: [248, 250, 252], hairStyle: "bald", hairColor: null, hat: "beanie_black", details: ["stripes_horiz", "belt"] };
  }
  if (theme === "knight" || theme === "castle-knight") {
    return { skin: YELLOW, top: [100, 116, 139], sleeve: [71, 85, 105], hip: [51, 65, 85], pants: [71, 85, 105], accent: [220, 38, 38], hairStyle: "bald", hairColor: null, hat: "knight_helmet", details: ["knight_crest", "belt"] };
  }
  if (theme === "firefighter" || theme === "fire-rescue") {
    return { skin: YELLOW, top: [24, 28, 38], sleeve: [24, 28, 38], hip: [24, 28, 38], pants: [24, 28, 38], accent: [234, 179, 8], hairStyle: "bald", hairColor: null, hat: "fire_helmet", details: ["hivis_stripes", "belt"] };
  }
  if (theme === "zombie" || theme === "brick-zombie") {
    return { skin: [134, 172, 116], top: [120, 74, 44], sleeve: [120, 74, 44], hip: [51, 65, 85], pants: [51, 65, 85], accent: [163, 230, 53], hairStyle: "bald", hairColor: null, hat: null, details: ["collar_v"] };
  }
  if (theme === "pajama" || theme === "sleepy-afol") {
    return { skin: YELLOW, top: [96, 165, 250], sleeve: [96, 165, 250], hip: [30, 64, 175], pants: [59, 130, 246], accent: [253, 224, 71], hairStyle: "messy", hairColor: [115, 58, 24], hat: null, details: ["pajama_buttons", "moon_badge"] };
  }
  if (theme === "teal" || theme === "cat-owner") {
    return { skin: YELLOW, top: [14, 152, 186], sleeve: [14, 152, 186], hip: [58, 70, 88], pants: [66, 78, 96], accent: [255, 255, 255], hairStyle: "messy", hairColor: [84, 46, 22], hat: null, details: ["hoodie_neat"] };
  }
  if (theme === "red-hoodie" || theme === "rain-stranger") {
    return { skin: YELLOW, top: [204, 38, 44], sleeve: [204, 38, 44], hip: [44, 52, 70], pants: [52, 62, 82], accent: [250, 204, 21], hairStyle: "bob", hairColor: [74, 40, 20], hat: null, details: ["hoodie_neat"] };
  }
  if (theme === "commuter" || theme === "city-commuter") {
    return { skin: YELLOW, top: [244, 114, 182], sleeve: [244, 114, 182], hip: [241, 245, 249], pants: [241, 245, 249], accent: [56, 189, 248], hairStyle: "bob", hairColor: [92, 48, 28], hat: null, details: ["hoodie_neat"] };
  }
  return { skin: YELLOW, top: [37, 99, 235], sleeve: [37, 99, 235], hip: [30, 41, 59], pants: [51, 65, 85], accent: [250, 204, 21], hairStyle: "messy", hairColor: [110, 54, 22], hat: null, details: ["hoodie_neat", "moon_badge"] };
}

// ---------- Free looks (look_kit) as hairpieces and prints ----------
const LOOK_HAIR = new Set(["buzz", "short", "spiky", "curly", "long", "ponytail", "pigtails", "bun", "side_part"]);

/** Hairpiece for a look hairstyle; covered = under a hat (only what hangs below it). */
function legoLookHairSDF(p, style, covered) {
  let d = 1e9;
  const tc = (a, b, r1, r2) => {
    d = Math.min(d, sdTaperedCapsule(p, a, b, r1, r2));
  };
  if (!covered) {
    const q = { x: p.x / 0.246, y: (p.y - 0.165) / (style === "buzz" ? 0.12 : 0.145), z: (p.z + 0.015) / 0.25 };
    d = Math.max((len3(q) - 1.0) * 0.15, -(p.y - 0.095 - p.z * 0.16));
    if (style !== "buzz" && style !== "curly") tc(v3(-0.17, 0.2, 0.15), v3(0.17, 0.2, 0.15), 0.05, 0.05);
    if (style === "short" || style === "spiky" || style === "bun" || style === "side_part") {
      tc(v3(-0.222, 0.13, -0.01), v3(-0.228, 0.03, -0.01), 0.045, 0.034);
      tc(v3(0.222, 0.13, -0.01), v3(0.228, 0.03, -0.01), 0.045, 0.034);
      d = Math.min(d, sdRoundBox(sub3(p, v3(0, 0.07, -0.19)), v3(0.2, 0.12, 0.06), 0.04));
    }
    if (style === "spiky") {
      for (const [x, z, tx, tz] of [[-0.13, 0.08, -0.2, 0.16], [0, 0.11, 0, 0.22], [0.13, 0.08, 0.2, 0.16], [-0.09, -0.08, -0.16, -0.16], [0.09, -0.08, 0.16, -0.16], [0, -0.02, 0, -0.04]]) {
        tc(v3(x, 0.24, z), v3(tx, 0.37, tz), 0.065, 0.012);
      }
    }
    if (style === "curly") {
      for (const [x, y, z, r] of [[-0.15, 0.25, 0.1, 0.09], [0, 0.29, 0.06, 0.1], [0.15, 0.25, 0.1, 0.09], [-0.17, 0.24, -0.1, 0.1], [0.17, 0.24, -0.1, 0.1], [0, 0.27, -0.16, 0.1], [-0.24, 0.1, -0.04, 0.08], [0.24, 0.1, -0.04, 0.08], [-0.19, 0.05, -0.17, 0.085], [0.19, 0.05, -0.17, 0.085], [-0.08, 0.21, 0.17, 0.06], [0.08, 0.21, 0.17, 0.06]]) {
        d = Math.min(d, sdSphere(sub3(p, v3(x, y, z)), r));
      }
    }
    if (style === "bun") d = Math.min(d, sdSphere(sub3(p, v3(0, 0.33, -0.08)), 0.1));
    if (style === "side_part") tc(v3(-0.19, 0.225, 0.12), v3(0.2, 0.26, 0.1), 0.055, 0.075);
  }
  if (style === "long") {
    d = Math.min(d, sdRoundBox(sub3(p, v3(0, -0.08, -0.2)), v3(0.225, 0.27, 0.07), 0.05));
    tc(v3(-0.235, 0.14, -0.01), v3(-0.25, -0.3, 0.0), 0.062, 0.05);
    tc(v3(0.235, 0.14, -0.01), v3(0.25, -0.3, 0.0), 0.062, 0.05);
  }
  if (style === "ponytail") {
    if (!covered) d = Math.min(d, sdRoundBox(sub3(p, v3(0, 0.06, -0.19)), v3(0.2, 0.13, 0.06), 0.04));
    tc(v3(0, 0.13, -0.27), v3(0, -0.22, -0.33), 0.07, 0.042);
  }
  if (style === "pigtails") {
    if (!covered) d = Math.min(d, sdRoundBox(sub3(p, v3(0, 0.06, -0.19)), v3(0.2, 0.13, 0.06), 0.04));
    tc(v3(-0.265, 0.05, -0.04), v3(-0.33, -0.22, -0.04), 0.065, 0.04);
    tc(v3(0.265, 0.05, -0.04), v3(0.33, -0.22, -0.04), 0.065, 0.04);
  }
  return d;
}

const LEGO_TOPS = {
  hoodie: ["hoodie_neat"], tee: [], shirt: ["buttons", "collar"], jacket: ["jacket_open"], sweater: [], tank: ["tank_neck"],
  dress: ["dress_waist"], suit: ["suit"], coat: ["buttons", "belt"], jersey: ["collar_v"], tunic: ["belt"]
};
const LEGO_HATS = { cap: "cap", beanie: "beanie", crown: "crown", hardhat: "hardhat_yellow", tophat: "tophat", headphones: "headphones", chef: "toque_white", bow: "bow" };
const LEGO_PATTERNS = { stripes: "stripes_horiz", plaid: "plaid", star: "print_star", heart: "print_heart" };
const LEGO_HAIR_ALIASES = { messy: "messy", bob: "bob" };

/** A resolved look (look_kit) as a minifig palette override on top of the theme's preset. */
function lookToMinifigPalette(entry, theme) {
  if (!entry) return null;
  const base = getMinifigPreset(theme);
  const out = {};
  if (entry.variant) for (const k of ["top", "sleeve", "hip", "pants", "accent", "hairColor"]) if (Array.isArray(base[k])) out[k] = colorway(base[k], entry.variant);
  const L = entry.look;
  if (!L) return out;
  const full = entry.mode === "auto";
  const has = (k) => full || (L.given || []).includes(k);
  if (has("top") && L.top) {
    out.top = L.top;
    out.sleeve = L.top;
  }
  if (has("accent") && L.accent) out.accent = out.stripe = L.accent;
  if (has("pants") && L.pants) out.pants = out.hip = L.pants;
  if ((L.given || []).includes("shoes") && L.shoes) out.shoes = L.shoes;
  if (has("skin") && L.skin) out.skin = L.skin;
  if (has("hair") && L.hair) out.hairColor = L.hair;
  if (has("hairStyle") && L.hairStyle) {
    out.hairStyle = LEGO_HAIR_ALIASES[L.hairStyle] || L.hairStyle;
    if (L.hairStyle === "bald") out.hairColor = null;
    else if (!out.hairColor && !base.hairColor) out.hairColor = [74, 44, 24];
  } else if (out.hairColor && (!base.hairStyle || base.hairStyle === "bald")) out.hairStyle = "short";
  let details = null;
  if (has("topStyle") && LEGO_TOPS[L.topStyle]) {
    details = LEGO_TOPS[L.topStyle].slice();
    if (L.topStyle === "tank") out.sleeve = L.skin && has("skin") ? L.skin : base.skin;
  }
  if (has("pattern") && L.pattern) {
    details = details || (base.details || []).filter((d) => !Object.values(LEGO_PATTERNS).includes(d));
    if (LEGO_PATTERNS[L.pattern]) details.push(LEGO_PATTERNS[L.pattern]);
  }
  if (has("pantsStyle") && L.pantsStyle === "overalls") details = [...(details || base.details || []), "overalls"];
  if (details) out.details = details;
  if (has("pantsStyle") && (L.pantsStyle === "shorts" || L.pantsStyle === "skirt")) out.legStyle = L.pantsStyle;
  // A suit is one colour top to bottom unless the trousers are named.
  if (has("topStyle") && L.topStyle === "suit" && !(L.given || []).includes("pants") && out.top) out.pants = out.hip = out.top;
  if (has("topStyle") && L.topStyle === "dress") {
    out.legStyle = "skirt";
    out.pants = out.hip = out.top || base.top;
  }
  if (has("hat")) {
    out.hat = L.hat ? LEGO_HATS[L.hat] || null : null;
    out.hatColor = L.hatColor || null;
    if (out.hat) out.defaultBackProp = null;
  }
  // A named hairstyle shows: the preset's work hat comes off unless the look keeps a hat.
  else if (has("hairStyle") && L.hairStyle && L.hairStyle !== "bald" && base.hat) out.hat = null;
  if (has("features")) out.features = (L.features || []).slice();
  return out;
}

function minifigThemeOf(c = {}) {
  const vis = c.visualDNA && typeof c.visualDNA === "object" ? c.visualDNA : {};
  const explicit = splitVariant(vis.theme3d || c.theme3d || "").theme;
  const arch = vis.archetype || c.archetype;
  if (isAutoTheme(explicit) || (!explicit && isAutoTheme(arch))) return "teal";
  return mapArchetypeTo3DTheme(arch, explicit);
}

/** Looks of an episode's cast, exactly as the renderer dresses them (null for a plain preset). */
export function resolveEpisodeLooks(specData = {}) {
  const castList = Array.isArray(specData.cast) ? specData.cast : [];
  return resolveCastLooks(castList, { platform: "lego", seed: episodeLookSeed(specData), topOf: (i) => getMinifigPreset(minifigThemeOf(castList[i])).top });
}

/** One line per dressed cast member, for shot lists and prompts. */
export function describeEpisodeLooks(specData = {}, lang = "zh") {
  const castList = Array.isArray(specData.cast) ? specData.cast : [];
  return resolveEpisodeLooks(specData)
    .map((e, i) => {
      if (!e) return null;
      const c = castList[i] || {};
      const who = c.name || c.id || `#${i + 1}`;
      if (e.look) return `${who}: ${describeLook(e.look, lang)}`;
      return lang === "zh" ? `${who}: 配色变体 ${e.variant}` : `${who}: colourway ${e.variant}`;
    })
    .filter(Boolean);
}

// ---------- Molded Glossy ABS Hairpieces & Headgear (Complete Stud Coverage!) ----------
function evalMinifigHeadgearSDF(hit, pHead, pal, driftMode) {
  if (driftMode !== "none") return;

  // A hat (not headphones / a bow / a crown) hides the crown of the hairpiece: only what hangs
  // below it (long hair, a bob, tails) stays.
  const covered = Boolean(pal.hat) && !["headphones", "bow", "crown"].includes(pal.hat);
  if (pal.hairColor && pal.hairStyle && pal.hairStyle !== "bald" && LOOK_HAIR.has(pal.hairStyle)) {
    hit.add(legoLookHairSDF(pHead, pal.hairStyle, covered), pal.hairColor, 0.15, 5);
    if ((pal.hairStyle === "ponytail" || pal.hairStyle === "pigtails") && !covered) {
      const ties = pal.hairStyle === "ponytail" ? [v3(0, 0.14, -0.262)] : [v3(-0.262, 0.05, -0.04), v3(0.262, 0.05, -0.04)];
      for (const t of ties) hit.add(sdSphere(sub3(pHead, t), 0.04), pal.accent || [236, 72, 153], 0.12, 5);
    }
  } else if (pal.hairColor && pal.hairStyle && pal.hairStyle !== "bald" && !covered) {
    // High-crowned sculpted dome that completely encloses the hollow top stud (y up to 0.285!)
    const qCap = { x: pHead.x / 0.246, y: (pHead.y - 0.165) / 0.145, z: (pHead.z + 0.015) / 0.250 };
    let dHair = (len3(qCap) - 1.0) * 0.15;
    dHair = Math.max(dHair, -(pHead.y - 0.095 - pHead.z * 0.16));
    if (pal.hairStyle === "messy") {
      dHair = Math.min(dHair, sdTaperedCapsule(pHead, v3(-0.19, 0.20, 0.08), v3(0.15, 0.275, 0.16), 0.068, 0.048));
      dHair = Math.min(dHair, sdTaperedCapsule(pHead, v3(-0.10, 0.24, 0.12), v3(0.19, 0.21, 0.14), 0.056, 0.042));
      dHair = Math.min(dHair, sdTaperedCapsule(pHead, v3(-0.215, 0.12, -0.02), v3(-0.225, -0.04, -0.02), 0.048, 0.032));
      dHair = Math.min(dHair, sdTaperedCapsule(pHead, v3(0.215, 0.12, -0.02), v3(0.225, -0.04, -0.02), 0.048, 0.032));
      dHair = Math.min(dHair, sdRoundBox(sub3(pHead, v3(0, 0.03, -0.195)), v3(0.205, 0.145, 0.068), 0.040));
    } else if (pal.hairStyle === "bob") {
      dHair = Math.min(dHair, sdTaperedCapsule(pHead, v3(-0.18, 0.205, 0.14), v3(0.18, 0.205, 0.14), 0.054, 0.054));
      dHair = Math.min(dHair, sdTaperedCapsule(pHead, v3(-0.225, 0.14, -0.01), v3(-0.245, -0.13, 0.02), 0.062, 0.050));
      dHair = Math.min(dHair, sdTaperedCapsule(pHead, v3(0.225, 0.14, -0.01), v3(0.245, -0.13, 0.02), 0.062, 0.050));
      dHair = Math.min(dHair, sdRoundBox(sub3(pHead, v3(0, -0.02, -0.195)), v3(0.22, 0.18, 0.072), 0.044));
    }
    hit.add(dHair, pal.hairColor, 0.15, 5);
  }

  const hat = pal.hat;
  if (!hat) return;
  const hc = pal.hatColor;
  if (hat === "cap") {
    const c = hc || [220, 38, 38];
    hit.add(sdRoundedCylinder(sub3(pHead, v3(0, 0.17, 0)), 0.244, 0.072, 0.108), c, 0.14, 5);
    hit.add(sdRoundBox(rotX(sub3(pHead, v3(0, 0.095, 0.195)), 0.14), v3(0.182, 0.020, 0.125), 0.012), mixColor(c, [0, 0, 0], 0.22), 0.14, 5);
    return;
  }
  if (hat === "beanie") {
    const c = hc || [24, 28, 38];
    hit.add(sdRoundedCylinder(sub3(pHead, v3(0, 0.18, 0)), 0.240, 0.078, 0.112), c, 0.18, 5);
    hit.add(sdRoundedCylinder(sub3(pHead, v3(0, 0.108, 0)), 0.250, 0.022, 0.032), mixColor(c, [0, 0, 0], 0.2), 0.18, 5);
    hit.add(sdSphere(sub3(pHead, v3(0, 0.32, 0)), 0.06), mixColor(c, [255, 255, 255], 0.55), 0.3, 5);
    return;
  }
  if (hat === "tophat") {
    const c = hc || [30, 32, 38];
    hit.add(Math.min(sdRoundedCylinder(sub3(pHead, v3(0, 0.135, 0)), 0.3, 0.01, 0.014), sdRoundedCylinder(sub3(pHead, v3(0, 0.3, 0)), 0.2, 0.014, 0.16)), c, 0.12, 5);
    hit.add(sdRoundedCylinder(sub3(pHead, v3(0, 0.18, 0)), 0.204, 0.006, 0.03), [196, 40, 50], 0.14, 5);
    return;
  }
  if (hat === "crown") {
    const c = hc || [250, 204, 21];
    let d = Math.max(sdRoundedCylinder(sub3(pHead, v3(0, 0.25, 0)), 0.17, 0.01, 0.035), -sdRoundedCylinder(sub3(pHead, v3(0, 0.26, 0)), 0.135, 0.006, 0.06));
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5 + Math.PI / 2;
      d = Math.min(d, sdTaperedCapsule(pHead, v3(Math.cos(a) * 0.152, 0.27, Math.sin(a) * 0.152), v3(Math.cos(a) * 0.16, 0.35, Math.sin(a) * 0.16), 0.03, 0.008));
    }
    hit.add(d, c, 0.08, 5);
    return;
  }
  if (hat === "headphones") {
    const c = hc || [244, 246, 250];
    const dBand = Math.max(Math.abs(fastHypot(pHead.x, pHead.y - 0.02) - 0.27) - 0.02, Math.abs(pHead.z) - 0.04, -pHead.y + 0.02);
    hit.add(dBand, c, 0.12, 5);
    hit.add(Math.min(sdRoundedCylinder(rotZ(sub3(pHead, v3(-0.245, 0.0, 0)), Math.PI / 2), 0.085, 0.02, 0.035), sdRoundedCylinder(rotZ(sub3(pHead, v3(0.245, 0.0, 0)), Math.PI / 2), 0.085, 0.02, 0.035)), mixColor(c, [0, 0, 0], 0.15), 0.12, 5);
    return;
  }
  if (hat === "bow") {
    const c = hc || [236, 72, 153];
    const q = sub3(pHead, v3(0.13, 0.28, 0.06));
    hit.add(Math.min(sdRoundBox(rotZ(sub3(q, v3(-0.065, 0, 0)), 0.35), v3(0.06, 0.04, 0.03), 0.02), sdRoundBox(rotZ(sub3(q, v3(0.065, 0, 0)), -0.35), v3(0.06, 0.04, 0.03), 0.02), sdSphere(q, 0.035)), c, 0.12, 5);
    return;
  }
  if (hat === "hardhat_yellow") {
    const dDome = sdRoundedCylinder(sub3(pHead, v3(0, 0.17, 0)), 0.246, 0.082, 0.112);
    const dRidge = sdRoundBox(sub3(pHead, v3(0, 0.268, 0)), v3(0.038, 0.030, 0.215), 0.012);
    const dBrim = sdRoundedCylinder(sub3(pHead, v3(0, 0.095, 0.035)), 0.280, 0.015, 0.018);
    hit.add(Math.min(dDome, dRidge, dBrim), [250, 204, 21], 0.12, 5);
  } else if (hat === "space_helmet" || hat === "space_helmet_blue") {
    const hCol = hat === "space_helmet_blue" ? [29, 78, 216] : [244, 246, 250];
    const dOuter = sdSphere(sub3(pHead, v3(0, 0.03, -0.01)), 0.282);
    const dFaceCut = sdRoundBox(sub3(pHead, v3(0, 0.015, 0.21)), v3(0.175, 0.135, 0.16), 0.045);
    const dBotCut = -(pHead.y + 0.185);
    const dShell = Math.max(dOuter, -dFaceCut, dBotCut);
    const dChin = sdRoundBox(sub3(pHead, v3(0, -0.148, 0.205)), v3(0.19, 0.028, 0.055), 0.014);
    const dCrest = sdRoundBox(sub3(pHead, v3(0, 0.26, -0.03)), v3(0.032, 0.04, 0.18), 0.012);
    hit.add(Math.min(dShell, dChin, dCrest), hCol, 0.12, 5);
  } else if (hat === "cap_navy" || hat === "cap_red") {
    const capCol = hat === "cap_red" ? [220, 38, 38] : [30, 58, 138];
    const brimCol = hat === "cap_red" ? [220, 38, 38] : [15, 23, 42];
    hit.add(sdRoundedCylinder(sub3(pHead, v3(0, 0.17, 0)), 0.244, 0.072, 0.108), capCol, 0.14, 5);
    hit.add(sdRoundBox(rotX(sub3(pHead, v3(0, 0.095, 0.195)), 0.14), v3(0.182, 0.020, 0.125), 0.012), brimCol, 0.14, 5);
    if (hat === "cap_navy") hit.add(sdSphere(sub3(pHead, v3(0, 0.178, 0.232)), 0.034), [250, 204, 21], 0.10, 5);
  } else if (hat === "beanie_black") {
    const dDome = sdRoundedCylinder(sub3(pHead, v3(0, 0.18, 0)), 0.240, 0.078, 0.112);
    const dCuff = sdRoundedCylinder(sub3(pHead, v3(0, 0.108, 0)), 0.250, 0.022, 0.032);
    hit.add(Math.min(dDome, dCuff), [24, 28, 38], 0.18, 5);
  } else if (hat === "toque_white") {
    const dBand = sdRoundedCylinder(sub3(pHead, v3(0, 0.188, 0)), 0.224, 0.020, 0.058);
    const dPuff = sdRoundedCylinder(sub3(pHead, v3(0, 0.312, 0)), 0.270, 0.088, 0.118);
    hit.add(Math.min(dBand, dPuff), [252, 250, 245], 0.15, 5);
  } else if (hat === "knight_helmet") {
    const dOuter = sdRoundedCylinder(sub3(pHead, v3(0, 0.06, -0.01)), 0.258, 0.075, 0.238);
    const dFaceCut = sdRoundBox(sub3(pHead, v3(0, -0.01, 0.21)), v3(0.17, 0.135, 0.15), 0.03);
    const dVisorTop = sdRoundBox(rotX(sub3(pHead, v3(0, 0.155, 0.22)), -0.35), v3(0.22, 0.05, 0.06), 0.012);
    const dPinL = sdRoundedCylinder(rotZ(sub3(pHead, v3(-0.258, 0.04, 0.02)), Math.PI / 2), 0.036, 0.008, 0.022);
    const dPinR = sdRoundedCylinder(rotZ(sub3(pHead, v3(0.258, 0.04, 0.02)), Math.PI / 2), 0.036, 0.008, 0.022);
    hit.add(Math.min(Math.max(dOuter, -dFaceCut), dVisorTop, dPinL, dPinR), [100, 116, 139], 0.15, 5);
    const dPlume = Math.min(
      sdTaperedCapsule(pHead, v3(0, 0.29, 0.06), v3(0, 0.44, -0.06), 0.056, 0.044),
      sdTaperedCapsule(pHead, v3(0, 0.44, -0.06), v3(0, 0.36, -0.28), 0.044, 0.018)
    );
    hit.add(dPlume, [220, 38, 38], 0.14, 5);
  } else if (hat === "fire_helmet") {
    const dDome = sdRoundedCylinder(sub3(pHead, v3(0, 0.17, 0)), 0.244, 0.076, 0.112);
    const dBackFlare = sdRoundBox(rotX(sub3(pHead, v3(0, 0.085, -0.14)), -0.22), v3(0.265, 0.022, 0.18), 0.014);
    const dShield = sdRoundBox(sub3(pHead, v3(0, 0.188, 0.225)), v3(0.068, 0.072, 0.020), 0.012);
    hit.add(Math.min(dDome, dBackFlare), [220, 38, 38], 0.12, 5);
    hit.add(dShield, [250, 204, 21], 0.10, 5);
  }
}

// ---------- Properly Oriented 3.18mm C-Claw Hand Props (Pitch-Compensated!) ----------
function evalClawPropSDF(hit, pClawCenter, propType, armPitch = 0) {
  if (!propType) return;
  if (propType === "mug" || propType === "heart_mug") {
    // World-upright classic LEGO coffee mug (red or white with red heart & base band) clipped inside C-claw!
    const isHeart = propType === "heart_mug";
    const mCol = isHeart ? [246, 244, 240] : [220, 38, 38];
    const q = rotX(pClawCenter, armPitch * 0.85);
    hit.add(sdRoundedCylinder(q, 0.034, 0.008, 0.078), mCol, 0.12, 8);
    const pm = sub3(q, v3(0, 0.01, 0.135));
    const dBody = Math.max(
      sdRoundedCylinder(pm, 0.095, 0.016, 0.112),
      -sdRoundedCylinder(sub3(pm, v3(0, 0.06, 0)), 0.072, 0.008, 0.075)
    );
    if (dBody < hit.d) {
      let col = mCol;
      if (isHeart) {
        if (Math.abs(pm.y + 0.078) < 0.014) col = [212, 34, 42];
        if (pm.z > 0.04) {
          const hx = pm.x / 0.042;
          const hy = (pm.y + 0.005) / 0.042;
          if (fastHypot(hx, hy - Math.sqrt(Math.abs(hx)) * 0.55) < 0.85) col = [212, 34, 42];
        }
      }
      hit.add(dBody, col, 0.11, 8);
    }
    hit.add(sdRoundedCylinder(sub3(pm, v3(0, 0.078, 0)), 0.072, 0.005, 0.016), [62, 32, 18], 0.18, 8);
  } else if (propType === "umbrella") {
    // Classic Rainy-Night Brick Umbrella (slim black bar clipped in C-claw + warm striped translucent dome!)
    const qu = rotX(pClawCenter, armPitch * 0.85);
    hit.add(sdRoundedCylinder(sub3(qu, v3(0, 0.36, 0)), 0.022, 0.005, 0.44), [24, 28, 38], 0.18, 8);
    const pd = sub3(qu, v3(0, 0.78, 0));
    const dOuter = sdSphere(v3(pd.x, pd.y * 1.45, pd.z), 0.54);
    const dInner = sdSphere(v3(pd.x, (pd.y + 0.03) * 1.45, pd.z), 0.50);
    const dCanopy = Math.max(dOuter, -dInner, -pd.y);
    if (dCanopy < hit.d) {
      const ang = Math.atan2(pd.z, pd.x);
      const wedge = ((Math.floor((ang + Math.PI) / (Math.PI / 3)) % 3) + 3) % 3;
      const uCol = wedge === 0 ? [245, 158, 11] : wedge === 1 ? [248, 250, 252] : [56, 189, 248];
      hit.add(dCanopy, uCol, 0.09, 8);
    }
    hit.add(sdSphere(sub3(qu, v3(0, 1.15, 0)), 0.038), [250, 204, 21], 0.12, 8);
  } else if (propType === "brick_flower") {
    const qf = rotX(pClawCenter, armPitch * 0.85);
    hit.add(sdRoundedCylinder(sub3(qf, v3(0, 0.10, 0)), 0.022, 0.005, 0.14), [22, 163, 74], 0.14, 8);
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5;
      hit.add(sdRoundedCylinder(sub3(qf, v3(Math.cos(a) * 0.068, 0.25, Math.sin(a) * 0.068)), 0.044, 0.010, 0.028), [236, 72, 153], 0.11, 8);
    }
    hit.add(sdRoundedCylinder(sub3(qf, v3(0, 0.265, 0)), 0.042, 0.008, 0.026), [250, 204, 21], 0.09, 8);
  } else if (propType === "wrench") {
    const pw = rotX(pClawCenter, armPitch * 0.45);
    hit.add(sdRoundedCylinder(sub3(pw, v3(0, 0.08, 0)), 0.032, 0.008, 0.22), [148, 163, 184], 0.12, 8);
    const headP = sub3(pw, v3(0, 0.30, 0));
    const dJaw = Math.max(
      sdRoundedCylinder(rotX(headP, Math.PI / 2), 0.092, 0.012, 0.028),
      -sdRoundBox(sub3(headP, v3(0, 0.055, 0)), v3(0.042, 0.075, 0.06), 0.006)
    );
    hit.add(dJaw, [148, 163, 184], 0.12, 8);
  } else if (propType === "sword") {
    const ps = rotX(pClawCenter, armPitch * 0.52 - 0.12);
    hit.add(sdRoundedCylinder(ps, 0.032, 0.008, 0.10), [71, 85, 105], 0.15, 8);
    hit.add(sdSphere(sub3(ps, v3(0, -0.105, 0)), 0.042), [250, 204, 21], 0.12, 8);
    hit.add(sdRoundBox(sub3(ps, v3(0, 0.095, 0)), v3(0.145, 0.025, 0.036), 0.009), [250, 204, 21], 0.12, 8);
    hit.add(sdRoundBox(sub3(ps, v3(0, 0.42, 0)), v3(0.040, 0.31, 0.016), 0.007), [226, 232, 240], 0.09, 8);
  } else if (propType === "shield") {
    // Classic beveled triangular brick castle shield clipped cleanly on the knight's LEFT C-claw!
    const qs = rotY(rotX(sub3(pClawCenter, v3(0, 0.04, 0.11)), armPitch * 0.7), -0.25);
    const dShield = sdRoundBox(qs, v3(0.19, 0.24, 0.026), 0.016);
    if (dShield < hit.d) {
      let sCol = [100, 116, 139];
      if (Math.abs(qs.x) < 0.15 && Math.abs(qs.y) < 0.19 && qs.z > 0.01) {
        sCol = Math.abs(qs.x) < 0.032 || Math.abs(qs.y - 0.02) < 0.032 ? [250, 204, 21] : [220, 38, 38];
      }
      hit.add(dShield, sCol, 0.14, 8);
    }
  } else if (propType === "cleaver") {
    // Silver LEGO chef cleaver for Stop-Motion Brick Ramen ASMR!
    const pk = rotX(pClawCenter, armPitch * 0.75 - 0.25);
    hit.add(sdRoundedCylinder(pk, 0.030, 0.006, 0.09), [30, 41, 59], 0.18, 8);
    hit.add(sdRoundBox(sub3(pk, v3(0, 0.22, 0.045)), v3(0.014, 0.15, 0.088), 0.006), [226, 232, 240], 0.08, 8);
  } else if (propType === "separator") {
    // Iconic Bright Orange Brick Separator held proudly in the C-claw!
    const ps = rotZ(rotX(sub3(pClawCenter, v3(0, 0.04, 0.14)), armPitch * 0.75 + 0.35), -0.2);
    hit.add(sdRoundBox(ps, v3(0.085, 0.038, 0.26), 0.012), [249, 115, 22], 0.12, 8);
    hit.add(sdRoundBox(rotX(sub3(ps, v3(0, -0.022, 0.27)), 0.35), v3(0.082, 0.012, 0.095), 0.005), [249, 115, 22], 0.12, 8);
    hit.add(sdRoundedCylinder(sub3(ps, v3(0, 0.055, -0.10)), 0.052, 0.006, 0.026), [249, 115, 22], 0.11, 8);
  } else if (propType === "brick_2x2" || propType === "brick_cyan") {
    const col = propType === "brick_cyan" ? [14, 165, 233] : [220, 38, 38];
    const qb = rotX(sub3(pClawCenter, v3(0, 0.02, 0.13)), armPitch + 0.38);
    addStuddedBrick(hit, qb, v3(0, 0, 0), v3(0.145, 0.075, 0.145), col, 0.12, 8, true);
  } else if (propType === "brick_1x2_cyan") {
    const qb = rotX(sub3(pClawCenter, v3(0, 0.02, 0.12)), armPitch + 0.42);
    addStuddedBrick(hit, qb, v3(0, 0, 0), v3(0.15, 0.075, 0.085), [14, 165, 233], 0.12, 8, true);
  } else if (propType === "crystal") {
    const q = rotX(pClawCenter, armPitch * 0.78);
    hit.add(sdRoundedCylinder(q, 0.030, 0.006, 0.078), [148, 163, 184], 0.16, 8);
    const pk = sub3(q, v3(0, 0.09, 0.02));
    hit.add(sdTaperedCapsule(pk, v3(0, -0.02, 0), v3(0, 0.24, 0), 0.068, 0.012), [56, 189, 248], 0.04, 8);
    hit.add(sdTaperedCapsule(pk, v3(0, 0.0, 0), v3(0.095, 0.15, 0.02), 0.046, 0.010), [125, 211, 252], 0.04, 8);
    hit.add(sdTaperedCapsule(pk, v3(0, 0.0, 0), v3(-0.085, 0.14, -0.02), 0.044, 0.010), [56, 189, 248], 0.04, 8);
  } else if (propType === "flag") {
    // Counter-rotated flag so pole always points cleanly UP even when arm is cheering overhead!
    const pf = rotX(pClawCenter, armPitch);
    hit.add(sdRoundedCylinder(sub3(pf, v3(0, 0.22, 0)), 0.024, 0.006, 0.34), [226, 232, 240], 0.14, 8);
    hit.add(sdRoundBox(sub3(pf, v3(0.145, 0.45, 0)), v3(0.145, 0.092, 0.015), 0.006), [220, 38, 38], 0.14, 8);
  } else if (propType === "megaphone" || propType === "flashlight") {
    const pf = rotX(pClawCenter, armPitch + 1.50);
    hit.add(sdRoundedCylinder(pf, 0.034, 0.008, 0.11), [30, 41, 59], 0.15, 8);
    hit.add(sdRoundedCylinder(sub3(pf, v3(0, 0.11, 0)), 0.072, 0.014, 0.045), [51, 65, 85], 0.14, 8);
    hit.add(sdRoundedCylinder(sub3(pf, v3(0, 0.156, 0)), 0.058, 0.006, 0.012), propType === "flashlight" ? [254, 240, 138] : [226, 232, 240], propType === "flashlight" ? 0.03 : 0.14, 8);
  } else if (propType === "croissant") {
    const pc = rotY(rotX(sub3(pClawCenter, v3(0, 0.02, 0.09)), armPitch * 0.8), 0.35);
    const dCr = Math.min(
      sdRoundBox(pc, v3(0.085, 0.048, 0.060), 0.028),
      Math.min(sdRoundBox(rotY(sub3(pc, v3(-0.085, -0.005, 0.032)), 0.45), v3(0.062, 0.038, 0.046), 0.022), sdRoundBox(rotY(sub3(pc, v3(0.085, -0.005, 0.032)), -0.45), v3(0.062, 0.038, 0.046), 0.022))
    );
    hit.add(dCr, [245, 158, 11], 0.16, 8);
  } else if (propType === "brick_duck") {
    // Classic 6-brick yellow LEGO duck with the stolen cyan 2x2 brick on its head!
    const qd = rotX(sub3(pClawCenter, v3(0, 0.08, 0.14)), armPitch * 0.85);
    addStuddedBrick(hit, qd, v3(0, 0, 0), v3(0.11, 0.07, 0.14), [250, 204, 21], 0.13, 8, false);
    addStuddedBrick(hit, qd, v3(0, 0.13, 0.06), v3(0.085, 0.065, 0.085), [250, 204, 21], 0.13, 8, false);
    hit.add(sdRoundBox(sub3(qd, v3(0, 0.12, 0.17)), v3(0.065, 0.028, 0.055), 0.008), [249, 115, 22], 0.13, 8);
    addStuddedBrick(hit, qd, v3(0, 0.24, 0.06), v3(0.095, 0.05, 0.095), [14, 165, 233], 0.11, 8, true);
  }
}

// ---------- Canonical LEGO Minifigure SDF Evaluator ----------
function resolveMinifigPalette(theme = "builder", customPalette = null, noAccessories = false) {
  const basePal = getMinifigPreset(theme);
  const mergedPal = customPalette ? { ...basePal, ...customPalette } : basePal;
  return noAccessories ? { ...mergedPal, hat: null, hairStyle: "bald", hairColor: null, defaultBackProp: null } : mergedPal;
}

/** A minifig config with its palette and back accessory resolved once (per frame, not per sample). */
export function prepareMinifigConfig(cfg = {}) {
  const pal = resolveMinifigPalette(cfg.theme || "builder", cfg.customPalette || null, Boolean(cfg.noAccessories));
  const bp = cfg.backProp;
  return { ...cfg, __pal: pal, __backProp: cfg.noAccessories ? null : bp !== undefined && bp !== null ? bp : pal.defaultBackProp || null };
}

export function evalMinifigSDF(pWorld, cfg = {}) {
  const {
    pos = v3(0, 0, 0),
    yaw = 0,
    roll = 0,
    bodyPitch = 0,
    waistPitch = 0,
    headYaw = 0,
    headPitch = 0,
    headRoll = 0,
    blink = 0,
    mouth = 0,
    armLPitch = -0.10,
    armRPitch = -0.15,
    legLPitch = 0,
    legRPitch = 0,
    expression = "smile",
    gazeX = 0,
    gazeY = 0,
    brows = "",
    theme = "builder",
    customPalette = null,
    noAccessories = false,
    shortLegs = false,
    driftMode = "none",
    hasMug = false,
    handPropL = null,
    handPropR = null,
    backProp = null
  } = cfg;

  // Episode configs carry their palette precomputed (prepareMinifigConfig): the preset lookup
  // and merges below cost more than half of a sample otherwise.
  const pal = cfg.__pal || resolveMinifigPalette(theme, customPalette, noAccessories);
  const effectiveBackProp = cfg.__pal ? cfg.__backProp : noAccessories ? null : backProp !== undefined && backProp !== null ? backProp : pal.defaultBackProp || null;

  let p = sub3(pWorld, pos);
  if (roll !== 0) p = add3(rotZ(sub3(p, v3(0, -0.82, 0)), -roll), v3(0, -0.82, 0));
  p = rotY(p, -yaw);
  if (bodyPitch !== 0) p = add3(rotX(sub3(p, v3(0, -0.78, 0)), -bodyPitch), v3(0, -0.78, 0));

  const hit = new SceneHit();
  const dBound = fastHypot(p.x, p.y - 0.08, p.z) - 1.32;
  if (dBound > 0.18) {
    hit.d = dBound;
    return hit;
  }

  const isRobloxDrift = driftMode === "roblox-r6";
  const isVoxelDrift = driftMode === "minecraft-voxel";
  const isHumanDrift = driftMode === "human-fingers";

  const pWaist = rotX(sub3(p, v3(0, -0.15, 0)), -waistPitch);
  const pUpper = add3(pWaist, v3(0, -0.15, 0));

  // 1. Tapered Trapezoidal Torso with Crisp Vector-Quality Pad Prints
  const pTorso = sub3(pUpper, v3(0, 0.125, 0));
  const dTorso = isRobloxDrift
    ? sdRoundBox(pTorso, v3(0.34, 0.30, 0.165), 0.026)
    : isVoxelDrift
    ? sdRoundBox(pTorso, v3(0.30, 0.27, 0.155), 0.003)
    : sdTrapezoidTorso(pTorso, 0.312, 0.240, 0.262, 0.152, 0.020);

  if (dTorso < hit.d) {
    let col = pal.top;
    if (dTorso < 0.012 && pTorso.z > 0.115 && !isVoxelDrift) {
      const det = pal.details || [];
      const ink = [20, 24, 34];
      if (det.includes("collar_v") && pTorso.y > 0.175 && Math.abs(pTorso.x) < (pTorso.y - 0.15) * 0.95) col = pal.skin;
      if (det.includes("hivis_stripes")) {
        if (Math.abs(pTorso.y + 0.10) < 0.036) col = [236, 240, 246];
        else if (Math.abs(Math.abs(pTorso.x) - 0.13) < 0.032 && pTorso.y > -0.12) col = [236, 240, 246];
        else if (Math.abs(pTorso.x) < 0.014) col = ink;
        else if (Math.abs(pTorso.y + 0.10) < 0.044) col = ink;
      }
      if (det.includes("space_orbit")) {
        const rOrb = fastHypot(pTorso.x * 0.85 + pTorso.y * 0.35, pTorso.y * 1.45 - pTorso.x * 0.45);
        const mPlanet = smoothstep(0.078, 0.068, fastHypot(pTorso.x, pTorso.y - 0.02));
        const mRing = smoothstep(0.020, 0.012, Math.abs(rOrb - 0.145));
        const mShip = smoothstep(0.038, 0.028, fastHypot(pTorso.x - 0.13, pTorso.y - 0.09));
        col = mixColor(col, [250, 204, 21], Math.max(mPlanet, mRing));
        col = mixColor(col, [220, 38, 38], mShip);
      }
      if (det.includes("chef_buttons")) {
        if (Math.abs(pTorso.x - 0.02) < 0.008 && pTorso.y < 0.14) col = [203, 213, 225];
        for (const by of [0.06, -0.04, -0.14]) {
          const bm = Math.max(smoothstep(0.021, 0.014, fastHypot(pTorso.x - 0.068, pTorso.y - by)), smoothstep(0.021, 0.014, fastHypot(pTorso.x + 0.068, pTorso.y - by)));
          col = mixColor(col, ink, bm);
        }
      }
      if (det.includes("neckerchief") && pTorso.y > 0.145 && Math.abs(pTorso.x) < 0.135 && pTorso.y > 0.23 - Math.abs(pTorso.x) * 0.65) {
        col = pal.accent || [220, 38, 38];
      }
      if (det.includes("police_badge")) {
        if (Math.abs(pTorso.x) < 0.024 && pTorso.y > -0.16 && pTorso.y < 0.21) col = [214, 222, 232];
        const sx = pTorso.x + 0.13;
        const sy = pTorso.y - 0.08;
        const ang = Math.atan2(sy, sx);
        if (fastHypot(sx, sy) < 0.042 + 0.018 * Math.cos(ang * 5)) col = [250, 204, 21];
      }
      if (det.includes("stripes_horiz") && (Math.floor((pTorso.y + 0.5) / 0.085) & 1)) col = pal.stripe || [241, 245, 249];
      if (det.includes("plaid")) {
        const bx = Math.floor((pTorso.x + 1) / 0.07) & 1;
        const by = Math.floor((pTorso.y + 1) / 0.07) & 1;
        if (bx && by) col = mixColor(col, [0, 0, 0], 0.32);
        else if (bx || by) col = mixColor(col, pal.accent || [255, 255, 255], 0.3);
      }
      if (det.includes("tank_neck") && pTorso.y > 0.1 && Math.abs(pTorso.x) < 0.05 + (pTorso.y - 0.1) * 0.6) col = pal.skin;
      if (det.includes("dress_waist") && Math.abs(pTorso.y + 0.12) < 0.012) col = mixColor(col, [0, 0, 0], 0.25);
      if (det.includes("jacket_open")) {
        const half = 0.062 + Math.max(0, pTorso.y - 0.1) * 0.35;
        if (Math.abs(pTorso.x) < half) col = pTorso.y > 0.225 && Math.abs(pTorso.x) < 0.05 ? pal.skin : pal.accent || [244, 244, 240];
        else if (Math.abs(Math.abs(pTorso.x) - half) < 0.011) col = mixColor(pal.top, [0, 0, 0], 0.3);
      }
      if (det.includes("suit")) {
        const half = pTorso.y > -0.06 ? (pTorso.y + 0.06) * 0.42 : -1;
        if (Math.abs(pTorso.x) < half) col = Math.abs(pTorso.x) < 0.02 && pTorso.y < 0.2 ? pal.accent || [190, 30, 45] : [244, 244, 240];
        else if (Math.abs(Math.abs(pTorso.x) - half) < 0.01) col = mixColor(pal.top, [0, 0, 0], 0.3);
        if (Math.abs(pTorso.x) < 0.022 && pTorso.y <= -0.06 && pTorso.y > -0.12) col = pal.accent || [190, 30, 45];
      }
      if (det.includes("buttons")) {
        if (Math.abs(pTorso.x) < 0.006 && pTorso.y < 0.2) col = mixColor(col, [0, 0, 0], 0.25);
        for (const by of [0.12, 0.02, -0.08, -0.18]) col = mixColor(col, [240, 240, 236], smoothstep(0.016, 0.01, fastHypot(pTorso.x - 0.024, pTorso.y - by)));
      }
      if (det.includes("collar") && pTorso.y > 0.19 && Math.abs(pTorso.x) > 0.012 && Math.abs(pTorso.x) < 0.11 && pTorso.y - 0.19 < (0.11 - Math.abs(pTorso.x)) * 0.8) {
        col = mixColor(pal.top, [255, 255, 255], 0.35);
      }
      if (det.includes("overalls")) {
        const strap = Math.abs(Math.abs(pTorso.x) - 0.1) < 0.02 && pTorso.y >= 0.08;
        if ((Math.abs(pTorso.x) < 0.13 && pTorso.y < 0.08) || strap || pTorso.y < -0.17) col = pal.pants;
        col = mixColor(col, [234, 190, 64], Math.max(smoothstep(0.02, 0.012, fastHypot(pTorso.x - 0.1, pTorso.y - 0.07)), smoothstep(0.02, 0.012, fastHypot(pTorso.x + 0.1, pTorso.y - 0.07))));
      }
      if (det.includes("print_star")) {
        const sx = pTorso.x - 0.09;
        const sy = pTorso.y - 0.07;
        if (fastHypot(sx, sy) < 0.04 + 0.018 * Math.cos(Math.atan2(sy, sx) * 5)) col = pal.accent || [250, 204, 21];
      }
      if (det.includes("print_heart")) {
        const hx = (pTorso.x - 0.09) / 0.05;
        const hy = (pTorso.y - 0.07) / 0.05;
        if (fastHypot(hx, hy - Math.sqrt(Math.abs(hx)) * 0.55) < 0.85) col = pal.accent || [236, 72, 153];
      }
      if (det.includes("knight_crest")) {
        const ty = 0.14 - pTorso.y;
        if (ty >= 0 && ty <= 0.24 && Math.abs(pTorso.x) < 0.12 - Math.max(0, ty - 0.10) * 0.8) {
          col = Math.abs(pTorso.x) < 0.028 || Math.abs(pTorso.y - 0.02) < 0.025 ? [250, 204, 21] : [220, 38, 38];
        }
      }
      if (det.includes("pajama_buttons")) {
        if (Math.abs(pTorso.x) < 0.010 && pTorso.y < 0.20) col = [59, 130, 246];
        for (const by of [0.10, -0.02, -0.14]) {
          const bm = smoothstep(0.022, 0.014, fastHypot(pTorso.x, pTorso.y - by));
          col = mixColor(col, [255, 255, 255], bm);
        }
      }
      if (det.includes("moon_badge")) {
        const d1 = fastHypot(pTorso.x + 0.12, pTorso.y - 0.08);
        const d2 = fastHypot(pTorso.x + 0.098, pTorso.y - 0.095);
        if (d1 < 0.056 && d2 > 0.042) col = [253, 224, 71];
      }
      if (det.includes("hoodie_neat")) {
        if (Math.abs(pTorso.x) < 0.010 && pTorso.y < 0.21) col = [col[0] * 0.72, col[1] * 0.72, col[2] * 0.72];
        if ((Math.abs(pTorso.x - 0.048) < 0.010 || Math.abs(pTorso.x + 0.048) < 0.010) && pTorso.y > 0.08 && pTorso.y < 0.22) col = [255, 255, 255];
        if (pTorso.y < -0.06 && pTorso.y > -0.19 && Math.abs(pTorso.x) < 0.16 && (Math.abs(pTorso.y + 0.06) < 0.012 || Math.abs(Math.abs(pTorso.x) - 0.16) < 0.012)) {
          col = [col[0] * 0.78, col[1] * 0.78, col[2] * 0.78];
        }
      }
      if (det.includes("belt") && pTorso.y < -0.20) {
        col = Math.abs(pTorso.x) < 0.048 ? [250, 204, 21] : ink;
      }
    }
    hit.add(dTorso, col, isRobloxDrift ? 0.34 : 0.14, 2);
  }

  // Back Accessories
  if ((effectiveBackProp === "air_tanks" || effectiveBackProp === "air_tanks_blue") && driftMode === "none") {
    const tCol = effectiveBackProp === "air_tanks_blue" ? [29, 78, 216] : [244, 246, 250];
    const ptL = sub3(pUpper, v3(-0.095, 0.17, -0.235));
    const ptR = sub3(pUpper, v3(0.095, 0.17, -0.235));
    hit.add(Math.min(sdRoundedCylinder(ptL, 0.078, 0.025, 0.19), sdRoundedCylinder(ptR, 0.078, 0.025, 0.19)), tCol, 0.13, 3);
    hit.add(sdRoundBox(sub3(pUpper, v3(0, 0.22, -0.19)), v3(0.14, 0.11, 0.05), 0.014), tCol, 0.15, 3);
  }

  // 2. Neck Post + 3. Head Cylinder + Headgear (tight vertical early-out!)
  if (pUpper.y > 0.12 || hit.d > 0.22) {
    hit.add(sdRoundedCylinder(sub3(pUpper, v3(0, 0.415, 0)), 0.104, 0.010, 0.052), pal.skin, 0.14, 4);

    let pHeadRel = sub3(pUpper, v3(0, 0.625, 0));
    if (headRoll) pHeadRel = rotZ(pHeadRel, -headRoll);
    const pHeadLocal = rotY(rotX(pHeadRel, -headPitch), -headYaw);
    const dHead = isVoxelDrift
      ? sdRoundBox(pHeadLocal, v3(0.23, 0.23, 0.23), 0.002)
      : isRobloxDrift
      ? sdRoundedCylinder(pHeadLocal, 0.225, 0.085, 0.215)
      : sdRoundedCylinder(pHeadLocal, 0.214, 0.046, 0.186);

    if (dHead < hit.d) {
      let hCol = pal.skin;
      if (isVoxelDrift) {
        const vx = Math.floor((pHeadLocal.x + 2) * 10);
        const vy = Math.floor((pHeadLocal.y + 2) * 10);
        const vz = Math.floor((pHeadLocal.z + 2) * 10);
        if ((vx + vy + vz) % 2 === 0) hCol = [hCol[0] - 32, hCol[1] - 32, hCol[2] - 20];
      }
      if (dHead < 0.012 && pHeadLocal.z > 0.08) {
        hCol = evalFaceDecal(pHeadLocal.x / 0.42, pHeadLocal.y / 0.37, expression, { gazeX, gazeY, brows, blink, mouth, features: pal.features || null, featureColor: pal.hairColor || null }, hCol);
      }
      hit.add(dHead, hCol, isRobloxDrift ? 0.30 : 0.12, 4);
    }

    if (!isRobloxDrift && !isVoxelDrift && !pal.hat && (!pal.hairColor || pal.hairStyle === "bald")) {
      const pStud = sub3(pHeadLocal, v3(0, 0.214, 0));
      const dStudOuter = sdRoundedCylinder(pStud, 0.102, 0.009, 0.046);
      const dStudHollow = sdRoundedCylinder(sub3(pStud, v3(0, 0.028, 0)), 0.060, 0.005, 0.036);
      hit.add(Math.max(dStudOuter, -dStudHollow), pal.skin, 0.12, 4);
    }

    if (isHumanDrift) {
      hit.add(sdRoundBox(sub3(pHeadLocal, v3(0, -0.01, 0.245)), v3(0.036, 0.056, 0.070), 0.020), [242, 180, 140], 0.35, 4);
    }

    evalMinifigHeadgearSDF(hit, pHeadLocal, pal, driftMode);
  }

  // 4. Arms & C-Claws
  for (const side of [-1, 1]) {
    const pitch = side < 0 ? armLPitch : armRPitch;
    if (isRobloxDrift) {
      const pSh = sub3(pUpper, v3(side * 0.505, 0.31, 0));
      const pArmLoc = rotX(pSh, -pitch);
      hit.add(sdRoundBox(sub3(pArmLoc, v3(0, -0.19, 0)), v3(0.158, 0.32, 0.158), 0.024), pal.sleeve, 0.34, 6);
      hit.add(sdRoundBox(sub3(pArmLoc, v3(0, -0.45, 0)), v3(0.154, 0.065, 0.154), 0.020), pal.skin, 0.30, 7);
    } else {
      const pSh = sub3(pUpper, v3(side * 0.268, 0.285, 0));
      const pArmLoc = rotX(pSh, -pitch);
      const pElb = v3(side * 0.118, -0.205, 0.018);
      const pWristCuff = v3(side * 0.132, -0.395, 0.095);
      const pWristPeg = v3(side * 0.136, -0.448, 0.122);
      const pClaw = v3(side * 0.140, -0.505, 0.162);

      hit.add(Math.min(sdTaperedCapsule(pArmLoc, v3(0, 0, 0), pElb, 0.088, 0.080), sdTaperedCapsule(pArmLoc, pElb, pWristCuff, 0.080, 0.066)), pal.sleeve, 0.14, 6);
      hit.add(sdTaperedCapsule(pArmLoc, pWristCuff, pWristPeg, 0.048, 0.046), pal.skin, 0.12, 7);

      const pHandLocal = sub3(pArmLoc, pClaw);
      if (isHumanDrift) {
        let dFingers = sdRoundBox(pHandLocal, v3(0.085, 0.055, 0.045), 0.015);
        for (let f = -2; f <= 2; f++) dFingers = Math.min(dFingers, sdRoundBox(sub3(pHandLocal, v3(f * 0.036, -0.095, 0.01)), v3(0.013, 0.068, 0.014), 0.006));
        hit.add(dFingers, [242, 180, 140], 0.35, 7);
      } else {
        hit.add(sdMinifigCClaw(pHandLocal, side, 0), pal.skin, 0.12, 7);
      }

      if (driftMode === "none") {
        const activeProp = side < 0 ? handPropL : handPropR || (hasMug ? "mug" : null);
        evalClawPropSDF(hit, pHandLocal, activeProp, pitch);
      }
    }
  }

  // 5. T-Hip Divider + Dual Legs with Exact Sole Contact at y = -0.860!
  if (p.y < 0.08 || hit.d > 0.24) {
  if (isRobloxDrift) {
    for (const side of [-1, 1]) {
      const pitch = side < 0 ? legLPitch : legRPitch;
      const pHip = sub3(p, v3(side * 0.172, -0.16, 0));
      const pLegLoc = rotX(pHip, -pitch);
      hit.add(sdRoundBox(sub3(pLegLoc, v3(0, -0.35, 0)), v3(0.164, 0.35, 0.164), 0.024), pal.pants, 0.36, 9);
    }
  } else {
    hit.add(sdRoundBox(sub3(p, v3(0, -0.210, 0)), v3(0.308, 0.066, 0.152), 0.014), pal.hip, 0.15, 9);
    hit.add(sdRoundBox(sub3(p, v3(0, -0.340, 0)), v3(0.030, 0.105, 0.144), 0.007), pal.hip, 0.15, 9);

    const legH = shortLegs ? 0.215 : 0.278;
    const legCenterY = shortLegs ? -0.22 : -0.288;
    const toeY = shortLegs ? -0.39 : -0.515;

    for (const side of [-1, 1]) {
      const pitch = shortLegs ? 0 : side < 0 ? legLPitch : legRPitch;
      const pHipPivot = sub3(p, v3(side * 0.166, -0.285, 0));
      const pLegLoc = rotX(pHipPivot, -pitch);
      const dBarrel = sdRoundedCylinder(rotZ(pLegLoc, Math.PI / 2), 0.146, 0.012, 0.128);
      const dShaft = sdRoundBox(sub3(pLegLoc, v3(0, legCenterY, 0)), v3(0.130, legH, 0.148), 0.014);
      const dToe = sdRoundBox(sub3(pLegLoc, v3(0, toeY, 0.036)), v3(0.130, 0.060, 0.145), 0.012);
      let legCol = pal.pants;
      // Printed shorts / skirt legs (bare lower leg) and printed shoes (looks).
      if (pal.legStyle && pLegLoc.y < (shortLegs ? -0.2 : -0.25)) legCol = pal.skin;
      if (pal.shoes && pLegLoc.y < toeY + 0.04) legCol = pal.shoes;
      hit.add(Math.min(dBarrel, dShaft, dToe), legCol, 0.15, 9);
    }
    if (pal.legStyle === "skirt") {
      const q = sub3(p, v3(0, -0.3, 0.004));
      const w = 0.31 + Math.max(0, -q.y) * 0.25;
      hit.add(sdRoundBox(q, v3(w, 0.105, 0.17 + Math.max(0, -q.y) * 0.1), 0.03), pal.pants, 0.15, 9);
    }
  }
  }

  return hit;
}

// ---------- Floor Surface Evaluator ----------
function evalFloorSurface(fp, floorStyle, col1, col2, phase = 0.5) {
  if (floorStyle === "roblox_smooth_grid") {
    const cell = 0.34;
    const gx = Math.floor(fp.x / cell);
    const gz = Math.floor(fp.z / cell);
    const fx = fp.x / cell - gx - 0.5;
    const fz = fp.z / cell - gz - 0.5;
    const base = (gx + gz) & 1 ? [182, 194, 210] : [168, 182, 198];
    return Math.abs(fx) > 0.468 || Math.abs(fz) > 0.468 ? [base[0] * 0.88, base[1] * 0.88, base[2] * 0.88] : base;
  }
  if (floorStyle === "smooth_tile_floor" || floorStyle === "wood_tile_bricks") {
    const plankW = 0.32;
    const row = Math.floor(fp.z / plankW);
    const fz = fp.z / plankW - row;
    const stagger = (row & 1) * 0.64;
    const colIdx = Math.floor((fp.x + stagger) / 1.28);
    const fx = (fp.x + stagger) / 1.28 - colIdx;
    const isSeam = fz < 0.038 || fz > 0.962 || fx < 0.018 || fx > 0.982;
    const base = (row + colIdx) & 1 ? col1 : col2;
    return isSeam ? [base[0] * 0.76, base[1] * 0.76, base[2] * 0.76] : base;
  }
  if (floorStyle === "checker_tile_bricks" || floorStyle === "workbench_plate") {
    const sz = STUD_PITCH * 2;
    const gx = Math.floor(fp.x / sz);
    const gz = Math.floor(fp.z / sz);
    const fx = fp.x / sz - gx;
    const fz = fp.z / sz - gz;
    const isGrout = fx < 0.030 || fx > 0.970 || fz < 0.030 || fz > 0.970;
    const base = (gx + gz) & 1 ? col1 : col2;
    return isGrout ? [base[0] * 0.80, base[1] * 0.80, base[2] * 0.80] : base;
  }
  if (floorStyle === "lava_studs") {
    const w = Math.sin(fp.x * 3.8 + phase * 6.28) + Math.cos(fp.z * 3.4 - phase * 6.28);
    if (w > 0.65) return [254, 240, 138];
    if (w > -0.25) return [249, 115, 22];
    return [185, 28, 28];
  }
  const gx = Math.floor(fp.x / STUD_PITCH);
  const gz = Math.floor((fp.z + STUD_PITCH * 0.5) / STUD_PITCH);
  const fx = fp.x / STUD_PITCH - gx - 0.5;
  const fz = fp.z / STUD_PITCH - gz;
  const r = fastHypot(fx, fz);
  const base = (gx + gz) & 1 ? col1 : col2;
  if (r < 0.34 && (Math.abs(fp.x) > 2.6 || Math.abs(fp.z) > 2.6)) {
    return [clamp(base[0] * 1.08, 0, 255), clamp(base[1] * 1.08, 0, 255), clamp(base[2] * 1.08, 0, 255)];
  }
  if (r > 0.29 && r < 0.38) return [base[0] * 0.88, base[1] * 0.88, base[2] * 0.88];
  return base;
}

// ---------- Analytical Studio Skybox + Softbox Reflection + ACES Filmic Tonemap ----------
function evalStudioSky(rd, bgTop, bgBot, skyMode = "studio") {
  const t = clamp(0.5 - rd.y * 0.85, 0, 1);
  let r = mix(bgTop[0], bgBot[0], t);
  let g = mix(bgTop[1], bgBot[1], t);
  let b = mix(bgTop[2], bgBot[2], t);

  if (skyMode === "space") {
    // Deep space nebula glow + crisp pinprick starfield!
    const neb = Math.exp(-Math.pow(rd.y - 0.12, 2) * 9.0) * 0.35;
    r += 24 * neb;
    g += 46 * neb;
    b += 86 * neb;
    const sx = Math.floor((rd.x + 2) * 95);
    const sy = Math.floor((rd.y + 2) * 95);
    const h = Math.sin(sx * 127.1 + sy * 311.7) * 43758.5453;
    const star = h - Math.floor(h);
    if (star > 0.992 && rd.y > -0.05) {
      const bright = (star - 0.992) * 125;
      r = clamp(r + 220 * bright, 0, 255);
      g = clamp(g + 235 * bright, 0, 255);
      b = clamp(b + 255 * bright, 0, 255);
    }
  } else if (skyMode === "moon_earth") {
    // Pitch-black deep space with crisp stars + large soft-bokeh Earth sphere rising upper-right!
    r = 4;
    g = 6;
    b = 14;
    const sx = Math.floor((rd.x + 2) * 95);
    const sy = Math.floor((rd.y + 2) * 95);
    const h = Math.sin(sx * 127.1 + sy * 311.7) * 43758.5453;
    const star = h - Math.floor(h);
    if (star > 0.990 && rd.y > -0.10) {
      const bright = (star - 0.990) * 110;
      r = clamp(r + 220 * bright, 0, 255);
      g = clamp(g + 235 * bright, 0, 255);
      b = clamp(b + 255 * bright, 0, 255);
    }
    // Soft-bokeh blue & green Earth globe hanging cleanly inside the 9:16 upper-right sky
    const ex = (rd.x - 0.10) / 0.175;
    const ey = (rd.y - 0.23) / 0.175;
    const er = fastHypot(ex, ey);
    if (er < 1.28) {
      const atmo = Math.exp(-Math.max(0, er - 0.92) * 5.2) * 0.45;
      r += 48 * atmo;
      g += 132 * atmo;
      b += 245 * atmo;
      const disk = smoothstep(1.06, 0.86, er);
      if (disk > 0) {
        const cont = Math.sin(ex * 3.8 + 0.6) * Math.cos(ey * 3.4 - 0.4) + Math.sin((ex + ey) * 4.5) * 0.35;
        const cloud = smoothstep(0.45, 0.85, Math.sin(ex * 5.2 - ey * 2.6 + 1.2));
        const shade = clamp(0.45 + 0.65 * clamp(0.55 - ex * 0.45 + ey * 0.45, 0, 1), 0.25, 1.15);
        let erCol = cont > 0.22 ? 68 : 34;
        let egCol = cont > 0.22 ? 178 : 122;
        let ebCol = cont > 0.22 ? 96 : 238;
        erCol = mix(erCol, 245, cloud * 0.72) * shade;
        egCol = mix(egCol, 248, cloud * 0.72) * shade;
        ebCol = mix(ebCol, 255, cloud * 0.72) * shade;
        r = mix(r, erCol, disk);
        g = mix(g, egCol, disk);
        b = mix(b, ebCol, disk);
      }
    }
  } else if (skyMode === "rainy_bokeh") {
    // Deep cinematic rainy night with glowing warm amber & cool cyan out-of-focus city bokeh discs!
    const bkLights = [
      [-0.24, 0.38, 0.055, [255, 214, 130]],
      [-0.12, 0.44, 0.048, [255, 232, 165]],
      [-0.20, 0.24, 0.062, [255, 198, 96]],
      [-0.08, 0.28, 0.045, [255, 244, 212]],
      [-0.18, 0.10, 0.050, [255, 210, 118]],
      [0.06, 0.40, 0.052, [255, 224, 152]],
      [0.16, 0.34, 0.058, [255, 204, 108]],
      [0.24, 0.42, 0.048, [160, 218, 255]],
      [0.12, 0.20, 0.054, [255, 238, 192]],
      [0.22, 0.16, 0.060, [255, 192, 92]],
      [0.02, 0.14, 0.042, [152, 210, 255]],
      [-0.04, 0.34, 0.038, [255, 218, 138]],
      [0.26, 0.26, 0.046, [255, 228, 168]],
      [-0.26, 0.30, 0.044, [156, 214, 255]]
    ];
    for (let k = 0; k < bkLights.length; k++) {
      const [bx, by, br, bc] = bkLights[k];
      const d = fastHypot(rd.x - bx, rd.y - by);
      const disc = smoothstep(br * 1.18, br * 0.72, d) * 0.78 + Math.exp(-(d * d) / (br * br * 2.2)) * 0.25;
      r = clamp(r + bc[0] * disc, 0, 255);
      g = clamp(g + bc[1] * disc, 0, 255);
      b = clamp(b + bc[2] * disc, 0, 255);
    }
  } else if (skyMode === "warm_room") {
    // Warm golden sunlit room interior glow from upper-right window
    const sunGlow = Math.exp(-Math.pow(rd.x - 0.18, 2) * 2.2 - Math.pow(rd.y - 0.22, 2) * 2.2) * 34;
    r = clamp(r + sunGlow * 1.05, 0, 255);
    g = clamp(g + sunGlow * 0.94, 0, 255);
    b = clamp(b + sunGlow * 0.72, 0, 255);
  } else if (skyMode === "volcanic") {
    const glow = Math.exp(-Math.pow(rd.y + 0.08, 2) * 8.0);
    r = clamp(r + 95 * glow, 0, 255);
    g = clamp(g + 38 * glow, 0, 255);
    b = clamp(b + 10 * glow, 0, 255);
  } else {
    // Subtle overhead studio softbox falloff so studio backdrops feel genuinely photographed
    const soft = Math.exp(-rd.x * rd.x * 1.4 - Math.pow(rd.y - 0.25, 2) * 1.8) * 16;
    r = clamp(r + soft, 0, 255);
    g = clamp(g + soft, 0, 255);
    b = clamp(b + soft * 0.95, 0, 255);
  }
  return [r, g, b];
}

function sampleSoftboxIBL(R, rough) {
  // Analytical rectangular overhead & key-side studio softbox reflection for glossy ABS plastic!
  const kKey = smoothstep(0.66 - rough * 0.4, 0.92, R.x * 0.56 + R.y * 0.70 + R.z * 0.44);
  const kTop = smoothstep(0.76 - rough * 0.3, 0.95, R.y) * 0.65;
  const kRim = smoothstep(0.74 - rough * 0.3, 0.94, -R.x * 0.68 + R.y * 0.45 - R.z * 0.56) * 0.45;
  return (kKey * 0.85 + kTop + kRim) * clamp(1.15 - rough * 3.2, 0.08, 1.0);
}

function acesToneChannel(x) {
  // Exposure-calibrated ACES filmic curve: bright vibrant LEGO primaries + clean studio skies + smooth glossy highlight roll-off
  const lin = Math.max(0, (x / 255) * 1.38);
  const mapped = (lin * (2.51 * lin + 0.03)) / (lin * (2.43 * lin + 0.59) + 0.14);
  return clamp(Math.pow(clamp(mapped, 0, 1), 1 / 1.08) * 255, 0, 255);
}

export function render3DViewport(width, height, rawSceneFn, camCfg = {}) {
  const buf = new Uint8Array(width * height * 4);
  if (camCfg.cutToBlack) {
    for (let i = 0; i < width * height; i++) {
      buf[i * 4] = 8;
      buf[i * 4 + 1] = 9;
      buf[i * 4 + 2] = 12;
      buf[i * 4 + 3] = 255;
    }
    return buf;
  }
  const depthBuf = new Float32Array(width * height);
  const matBuf = new Uint8Array(width * height);

  const ro = camCfg.ro || v3(0, 0.30, 3.15);
  const ta = camCfg.ta || v3(0, 0.06, 0);
  const fov = camCfg.fov || 1.9;
  const bgTop = camCfg.bgTop || [147, 197, 253];
  const bgBot = camCfg.bgBot || [240, 249, 255];
  const skyMode = camCfg.skyMode || "studio";
  const floorY = camCfg.floorY === undefined ? -0.86 : camCfg.floorY;
  const floorStyle = camCfg.floorStyle || "studded_baseplate";
  const floorPhase = camCfg.phase ?? 0.5;
  const floorColor1 = camCfg.floorColor1 || [74, 184, 92];
  const floorColor2 = camCfg.floorColor2 || [66, 174, 84];
  const studColor = camCfg.studColor || floorColor1;
  const footZones = camCfg.footZones || null;
  const bounceCol = camCfg.bounceColor || floorColor1;
  const focusDist = camCfg.focusDist ?? len3(sub3(ta, ro));
  const enableBokeh = camCfg.bokeh !== false && width >= 220;
  const aaMode = camCfg.aaMode || (camCfg.fastAA ? "fast" : "adaptive");
  const lightPreset = camCfg.lightPreset || "studio";
  // "tabletop": toy photography by a window. A warm soft key from high front-left, a cool weak
  // fill, a warm back rim, low ambient, deep contact shadows and saturated plastic in the shade
  // (ABS glows its own colour where the light is gone; it does not turn grey). Episode plates
  // use it unless a shot or theme names another preset.
  const tabletop = lightPreset === "tabletop";
  const keyTint =
    tabletop
      ? [1.1, 1.0, 0.84]
      : lightPreset === "warm_sun"
      ? [1.06, 0.99, 0.88]
      : lightPreset === "rainy_night"
      ? [1.08, 0.92, 0.72]
      : lightPreset === "lunar_hard"
      ? [1.05, 1.05, 1.08]
      : [1.0, 1.0, 1.0];
  const rimTint =
    tabletop
      ? [255, 214, 160]
      : lightPreset === "warm_sun"
      ? [255, 232, 186]
      : lightPreset === "rainy_night"
      ? [138, 198, 255]
      : lightPreset === "lunar_hard"
      ? [120, 182, 255]
      : [250, 248, 255];
  const ambBoost = tabletop ? 0.44 : lightPreset === "rainy_night" ? 0.58 : lightPreset === "lunar_hard" ? 0.42 : 1.0;
  const shadowFloor = tabletop ? 0.2 : 0.48;
  const aoFloor = tabletop ? 0.3 : 0.52;

  const sceneFn =
    floorY !== null && floorStyle !== "roblox_smooth_grid" && floorStyle !== "smooth_tile_floor"
      ? (p) => {
          const hit = rawSceneFn(p);
          addBaseplateStuds(hit, p, floorY, studColor, { floorStyle, phase: floorPhase, footZones });
          return hit;
        }
      : rawSceneFn;

  const fw = norm3(sub3(ta, ro));
  let rt = norm3(cross3(fw, v3(0, 1, 0)));
  let up = cross3(rt, fw);
  // Camera roll (dutch angle / handheld roll from the camera rig).
  const camRoll = Number(camCfg.roll) || 0;
  if (camRoll !== 0) {
    const c = Math.cos(camRoll);
    const s = Math.sin(camRoll);
    const rt2 = add3(mul3(rt, c), mul3(up, s));
    up = add3(mul3(up, c), mul3(rt, -s));
    rt = rt2;
  }
  // depthAlpha: store camera distance along the view axis in alpha (encodeDepth codes, 0 = sky)
  // so the edit stage can render depth of field; stills keep an opaque alpha.
  const wantDepth = Boolean(camCfg.depthAlpha);
  const axialBuf = wantDepth ? new Float32Array(width * height).fill(Infinity) : null;

  const keyLight = norm3(
    tabletop
      ? v3(-0.78, 0.62, 0.34)
      : lightPreset === "lunar_hard"
      ? v3(0.72, 0.68, 0.45)
      : lightPreset === "warm_sun"
      ? v3(0.68, 0.76, 0.52)
      : v3(0.56, 0.84, 0.64)
  );
  const fillLight = norm3(tabletop ? v3(0.74, 0.3, 0.6) : v3(-0.68, 0.40, 0.54));
  const rimLight = norm3(tabletop ? v3(0.5, 0.55, -0.68) : v3(-0.52, 0.60, -0.74));
  const maxSteps = camCfg.maxSteps || 44;

  const calcNormal = (p, centerDist) => {
    const e = 0.0022;
    const d0 = centerDist ?? sceneFn(p).d;
    return norm3(v3(sceneFn(v3(p.x + e, p.y, p.z)).d - d0, sceneFn(v3(p.x, p.y + e, p.z)).d - d0, sceneFn(v3(p.x, p.y, p.z + e)).d - d0));
  };

  const calcSoftShadow = (orig, dir) => {
    const h1 = sceneFn(add3(orig, mul3(dir, 0.10))).d;
    const h2 = sceneFn(add3(orig, mul3(dir, 0.26))).d;
    if (tabletop) {
      const h3 = sceneFn(add3(orig, mul3(dir, 0.5))).d;
      return clamp(shadowFloor + (1 - shadowFloor) * clamp(Math.min(h1 * 8.0, h2 * 3.6, h3 * 2.2), 0, 1), shadowFloor, 1.0);
    }
    return clamp(0.48 + 0.52 * clamp(Math.min(h1 * 9.0, h2 * 4.5), 0, 1), 0.48, 1.0);
  };

  const calcAO = (pos, N) => {
    const a1 = sceneFn(add3(pos, mul3(N, 0.038))).d / 0.038;
    const a2 = sceneFn(add3(pos, mul3(N, 0.115))).d / 0.115;
    if (tabletop) return clamp(aoFloor + (1 - aoFloor) * clamp(a1 * 0.55 + a2 * 0.45, 0, 1), aoFloor, 1.0);
    return clamp(0.56 + 0.44 * clamp(a1 * 0.6 + a2 * 0.4, 0, 1), 0.52, 1.0);
  };

  const tracePixel = (fx, fy) => {
    const nx = ((2 * fx) / width - 1) * (width / height);
    const ny = 1 - (2 * fy) / height;
    const rd = norm3(add3(add3(mul3(rt, nx), mul3(up, ny)), mul3(fw, fov)));

    const sky = evalStudioSky(rd, bgTop, bgBot, skyMode);
    let r = sky[0];
    let g = sky[1];
    let b = sky[2];
    let depth = 12.0;
    let matId = 0;
    let axial = Infinity;

    const ocx = ro.x;
    const ocy = ro.y - 0.05;
    const ocz = ro.z;
    const bSphere = ocx * rd.x + ocy * rd.y + ocz * rd.z;
    const cSphere = ocx * ocx + ocy * ocy + ocz * ocz - 4.7 * 4.7;
    const disc = bSphere * bSphere - cSphere;

    let t = disc > 0 ? Math.max(0.2, -bSphere - Math.sqrt(disc)) : 99.0;
    let tMax = disc > 0 ? Math.min(9.8, -bSphere + Math.sqrt(disc)) : 0.0;
    let tf = -1;
    if (floorY !== null && rd.y < -0.001) {
      tf = (floorY - ro.y) / rd.y;
      if (tf > 0 && tf < tMax) tMax = tf + 0.01;
    }

    let hit = null;
    if (disc > 0 && tMax > 0.2) {
      for (let step = 0; step < maxSteps; step++) {
        if (t > tMax) break;
        const pos = add3(ro, mul3(rd, t));
        const res = sceneFn(pos);
        if (res.d < 0.0040) {
          hit = { pos, res, t };
          break;
        }
        t += floorY !== null && pos.y < floorY + 0.11 && Math.abs(pos.x) < 2.65 && Math.abs(pos.z) < 2.65 ? Math.min(res.d, 0.095) : res.d;
      }
    }

    if (hit && (tf <= 0 || hit.t <= tf)) {
      depth = hit.t;
      axial = hit.t * dot3(rd, fw);
      matId = hit.res.id;
      const rough = hit.res.roughness ?? 0.15;
      if (rough <= 0.05) {
        // Glowing translucent LEGO polycarbonate piece
        const base = hit.res.color;
        r = base[0] * 1.18 + 26;
        g = base[1] * 1.18 + 26;
        b = base[2] * 1.18 + 26;
      } else if (hit.res.id === 19) {
        const sh = calcSoftShadow(v3(hit.pos.x, hit.pos.y, hit.pos.z + 0.03), keyLight);
        const base = hit.res.color;
        if (tabletop) {
          // The room behind the set sits a stop under the minifigs: a warm pool of window light
          // falling across the wall from the key side, dimming toward the far corner and the top.
          const pool = Math.exp(-Math.pow(hit.pos.x + 0.9, 2) * 0.35 - Math.pow(hit.pos.y - 0.2, 2) * 0.6);
          const wallLit = (0.46 + 0.3 * pool) * (0.72 + 0.28 * sh);
          r = base[0] * wallLit * 1.04 + 10 * pool;
          g = base[1] * wallLit + 6 * pool;
          b = base[2] * wallLit * 0.9;
        } else {
          const wallLit = 0.56 + 0.46 * sh;
          r = base[0] * wallLit;
          g = base[1] * wallLit;
          b = base[2] * wallLit;
        }
      } else {
        const N = calcNormal(hit.pos, hit.res.d);
        const V = mul3(rd, -1);
        const sh = dot3(N, keyLight) > 0 ? calcSoftShadow(add3(hit.pos, mul3(N, 0.014)), keyLight) : tabletop ? shadowFloor : 0.46;
        const ao = calcAO(hit.pos, N);

        // Wrapped key on the tabletop: the window is a big soft source, so light rolls around a
        // head instead of stopping at a hard terminator.
        const nk = dot3(N, keyLight);
        const keyDiff = (tabletop ? Math.max(0, (nk + 0.22) / 1.22) * 1.12 : Math.max(0, nk)) * sh;
        const fillDiff = Math.max(0, dot3(N, fillLight)) * (tabletop ? 0.1 : 0.30 * ambBoost);
        const skyAmb = (0.36 + 0.16 * (0.5 + 0.5 * N.y)) * ambBoost;
        const bounceAmt = Math.max(0, -N.y) * 0.16 * ao;
        const litR = (skyAmb + keyDiff * 0.74 * keyTint[0] + fillDiff) * ao;
        const litG = (skyAmb + keyDiff * 0.74 * keyTint[1] + fillDiff) * ao;
        const litB = (skyAmb + keyDiff * 0.74 * keyTint[2] + fillDiff) * ao;

        // Dual-lobe glossy ABS clearcoat + analytical studio softbox reflection!
        const H = norm3(add3(keyLight, V));
        const ndh = Math.max(0, dot3(N, H));
        const specTight = Math.pow(ndh, rough < 0.18 ? 84 : 32) * (rough < 0.18 ? 0.54 : 0.20) * sh;
        const specBroad = Math.pow(ndh, 14) * (rough < 0.18 ? 0.16 : 0.08) * sh;

        const ndv = Math.max(0, dot3(N, V));
        const R = sub3(rd, mul3(N, 2 * dot3(rd, N)));
        const fresnel = 0.04 + 0.96 * Math.pow(1 - ndv, 4.0);
        const softbox = sampleSoftboxIBL(R, rough) * (0.28 + 0.72 * fresnel) * sh;
        const rim = Math.pow(1 - ndv, 3.0) * Math.max(0, dot3(N, rimLight)) * (lightPreset === "rainy_night" ? 0.52 : 0.36);

        const base = hit.res.color;
        const specTotal = (specTight + specBroad + softbox * 0.58) * 255;
        r = base[0] * litR + bounceCol[0] * bounceAmt + specTotal * keyTint[0] + rimTint[0] * rim;
        g = base[1] * litG + bounceCol[1] * bounceAmt + specTotal * keyTint[1] + rimTint[1] * rim;
        b = base[2] * litB + bounceCol[2] * bounceAmt + specTotal * keyTint[2] + rimTint[2] * rim;
        if (tabletop) {
          // Light scattered inside the plastic: the shade keeps the brick's own colour (squared,
          // so it saturates) rather than going grey.
          const shade = (1 - Math.min(1, keyDiff)) * ao;
          r += ((base[0] * base[0]) / 255) * 0.08 * shade;
          g += ((base[1] * base[1]) / 255) * 0.08 * shade;
          b += ((base[2] * base[2]) / 255) * 0.08 * shade;
        }
      }
    } else if (tf > 0 && tf < 14.5 && floorY !== null) {
      depth = tf;
      axial = tf * dot3(rd, fw);
      matId = 13;
      const fp = add3(ro, mul3(rd, tf));
      const tileCol = evalFloorSurface(fp, floorStyle, floorColor1, floorColor2, floorPhase);
      const floorShadow =
        floorStyle === "lava_studs" || tf > 5.0
          ? 1.0
          : Math.abs(fp.x) < 2.2 && Math.abs(fp.z) < 2.0
          ? calcSoftShadow(v3(fp.x, floorY + 0.024, fp.z), keyLight)
          : 1.0;
      const floorSpec = floorStyle === "lava_studs" ? 0 : Math.pow(Math.max(0, dot3(v3(0, 1, 0), norm3(add3(keyLight, mul3(rd, -1))))), 32) * 24 * floorShadow;
      const fade = Math.exp(-0.042 * tf * tf);
      r = mix(r, tileCol[0] * (0.98 * floorShadow) + floorSpec, fade);
      g = mix(g, tileCol[1] * (0.98 * floorShadow) + floorSpec, fade);
      b = mix(b, tileCol[2] * (0.98 * floorShadow) + floorSpec, fade);
    }

    return [r, g, b, depth, matId, axial];
  };

  // Pass 1: Primary linear HDR pass. camCfg.adaptive traces a 2-pixel coarse grid first and
  // only traces the pixels whose four grid neighbours disagree (surface id, colour or depth);
  // flat plastic interpolates exactly, silhouettes, prints and stud edges are still traced
  // (about 2-3x faster, used for episode plates).
  const hdr = new Float32Array(width * height * 3);
  const storePx = (p, s) => {
    hdr[p * 3] = s[0];
    hdr[p * 3 + 1] = s[1];
    hdr[p * 3 + 2] = s[2];
    depthBuf[p] = s[3];
    matBuf[p] = s[4];
    if (axialBuf) axialBuf[p] = s[5];
  };
  const adaptive = Boolean(camCfg.adaptive) && width >= 8 && height >= 8;
  if (!adaptive) {
    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) storePx(py * width + px, tracePixel(px + 0.5, py + 0.5));
    }
  } else {
    const coarse = (n) => {
      const pts = [];
      for (let i = 0; i < n; i += 2) pts.push(i);
      if (pts[pts.length - 1] !== n - 1) pts.push(n - 1);
      const lo = new Int32Array(n);
      const hi = new Int32Array(n);
      let k = 0;
      for (let i = 0; i < n; i++) {
        while (k + 1 < pts.length && pts[k + 1] <= i) k++;
        lo[i] = pts[k];
        hi[i] = pts[k] === i ? i : pts[Math.min(k + 1, pts.length - 1)];
      }
      return { pts, lo, hi };
    };
    const cx = coarse(width);
    const cy = coarse(height);
    const done = new Uint8Array(width * height);
    for (const py of cy.pts) {
      for (const px of cx.pts) {
        const p = py * width + px;
        storePx(p, tracePixel(px + 0.5, py + 0.5));
        done[p] = 1;
      }
    }
    const threshold = Number(camCfg.adaptiveThreshold) || 10;
    for (let py = 0; py < height; py++) {
      const y0 = cy.lo[py];
      const y1 = cy.hi[py];
      const wy = y1 === y0 ? 0 : (py - y0) / (y1 - y0);
      for (let px = 0; px < width; px++) {
        const p = py * width + px;
        if (done[p]) continue;
        const x0 = cx.lo[px];
        const x1 = cx.hi[px];
        const wx = x1 === x0 ? 0 : (px - x0) / (x1 - x0);
        const k00 = y0 * width + x0;
        const k10 = y0 * width + x1;
        const k01 = y1 * width + x0;
        const k11 = y1 * width + x1;
        const id = matBuf[k00];
        let uniform = matBuf[k10] === id && matBuf[k01] === id && matBuf[k11] === id;
        if (uniform) {
          for (let c = 0; c < 3 && uniform; c++) {
            const a = hdr[k00 * 3 + c];
            const b = hdr[k10 * 3 + c];
            const d = hdr[k01 * 3 + c];
            const e = hdr[k11 * 3 + c];
            if (Math.max(a, b, d, e) - Math.min(a, b, d, e) > threshold) uniform = false;
          }
        }
        if (uniform && id !== 0) {
          const d0 = depthBuf[k00];
          const dd = Math.max(d0, depthBuf[k10], depthBuf[k01], depthBuf[k11]) - Math.min(d0, depthBuf[k10], depthBuf[k01], depthBuf[k11]);
          if (dd > 0.06 * Math.max(0.3, d0)) uniform = false;
        }
        if (!uniform) {
          storePx(p, tracePixel(px + 0.5, py + 0.5));
          continue;
        }
        const lerp4 = (arr, stride, c) => {
          const top = arr[k00 * stride + c] * (1 - wx) + arr[k10 * stride + c] * wx;
          const bot = arr[k01 * stride + c] * (1 - wx) + arr[k11 * stride + c] * wx;
          return top * (1 - wy) + bot * wy;
        };
        hdr[p * 3] = lerp4(hdr, 3, 0);
        hdr[p * 3 + 1] = lerp4(hdr, 3, 1);
        hdr[p * 3 + 2] = lerp4(hdr, 3, 2);
        depthBuf[p] = lerp4(depthBuf, 1, 0);
        matBuf[p] = id;
        if (axialBuf) axialBuf[p] = id === 0 ? Infinity : lerp4(axialBuf, 1, 0);
      }
    }
  }

  // Pass 2: Fast Edge-Aware Supersampling AA (only true silhouettes & sharp print edges!)
  if (aaMode !== "off") {
    const offsets = aaMode === "fast" ? [[0.28, 0.28]] : [[0.25, 0.25], [0.75, 0.75]];
    const invCount = 1 / (1 + offsets.length);
    for (let py = 1; py < height - 1; py++) {
      for (let px = 1; px < width - 1; px++) {
        const p = py * width + px;
        const id = matBuf[p];
        const r0 = hdr[p * 3];
        const g0 = hdr[p * 3 + 1];
        const b0 = hdr[p * 3 + 2];
        const pL = p - 1;
        const pT = p - width;
        const maxDiff = Math.max(
          Math.abs(r0 - hdr[pL * 3]),
          Math.abs(g0 - hdr[pL * 3 + 1]),
          Math.abs(b0 - hdr[pL * 3 + 2]),
          Math.abs(r0 - hdr[pT * 3]),
          Math.abs(g0 - hdr[pT * 3 + 1]),
          Math.abs(b0 - hdr[pT * 3 + 2])
        );
        if (id !== matBuf[pL] || id !== matBuf[pT] || maxDiff > 26) {
          let sr = r0;
          let sg = g0;
          let sb = b0;
          for (let k = 0; k < offsets.length; k++) {
            const s = tracePixel(px + offsets[k][0], py + offsets[k][1]);
            sr += s[0];
            sg += s[1];
            sb += s[2];
          }
          hdr[p * 3] = sr * invCount;
          hdr[p * 3 + 1] = sg * invCount;
          hdr[p * 3 + 2] = sb * invCount;
        }
      }
    }
  }

  // Pass 3: Subtle 50mm f/2.8 Macro Tabletop Depth-of-Field Bokeh on Far Background Only
  let finalHdr = hdr;
  if (enableBokeh) {
    finalHdr = new Float32Array(hdr);
    const farStart = focusDist + 1.05;
    for (let py = 2; py < height - 2; py++) {
      for (let px = 2; px < width - 2; px++) {
        const p = py * width + px;
        const cd = depthBuf[p];
        if (cd <= farStart) continue;
        const blurAmt = clamp((cd - farStart) * 0.45, 0, 1);
        const rad = blurAmt > 0.55 ? 2 : 1;
        let ar = hdr[p * 3];
        let ag = hdr[p * 3 + 1];
        let ab = hdr[p * 3 + 2];
        let wSum = 1.0;
        const taps = [
          [-rad, 0],
          [rad, 0],
          [0, -rad],
          [0, rad],
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1]
        ];
        for (let k = 0; k < taps.length; k++) {
          const np = (py + taps[k][1]) * width + (px + taps[k][0]);
          if (depthBuf[np] > farStart - 0.15) {
            ar += hdr[np * 3];
            ag += hdr[np * 3 + 1];
            ab += hdr[np * 3 + 2];
            wSum += 1.0;
          }
        }
        finalHdr[p * 3] = mix(hdr[p * 3], ar / wSum, blurAmt * 0.85);
        finalHdr[p * 3 + 1] = mix(hdr[p * 3 + 1], ag / wSum, blurAmt * 0.85);
        finalHdr[p * 3 + 2] = mix(hdr[p * 3 + 2], ab / wSum, blurAmt * 0.85);
      }
    }
  }

  // Pass 4: Optional Falling Rain Streaks + ACES Filmic Tone Mapping + Warm Tabletop Vignette
  const rainOn = Boolean(camCfg.rainOverlay);
  for (let py = 0; py < height; py++) {
    const vy = (py / height - 0.5) * 2;
    for (let px = 0; px < width; px++) {
      const vx = (px / width - 0.5) * 2;
      const vig = camCfg.vignette === false ? 1 : 1.0 - clamp((vx * vx + vy * vy) * (lightPreset === "rainy_night" ? 0.11 : 0.065), 0, 0.24);
      const p = py * width + px;
      let rr = finalHdr[p * 3] * vig;
      let gg = finalHdr[p * 3 + 1] * vig;
      let bb = finalHdr[p * 3 + 2] * vig;
      if (rainOn) {
        const rx = px + py * 0.14;
        const cellX = Math.floor(rx / 16);
        const h = Math.sin(cellX * 91.7) * 43758.5453;
        const rnd = h - Math.floor(h);
        const localX = rx - cellX * 16 - (4 + rnd * 8);
        const dropY = ((py + floorPhase * 240 + rnd * 300) % 92);
        if (Math.abs(localX) < 0.72 && dropY < 22) {
          const streak = (1 - dropY / 22) * 0.55;
          rr += 155 * streak;
          gg += 195 * streak;
          bb += 245 * streak;
        }
      }
      if (tabletop) {
        // Rich toy colour: a little saturation before the filmic curve.
        const lum = rr * 0.2126 + gg * 0.7152 + bb * 0.0722;
        rr = lum + (rr - lum) * 1.14;
        gg = lum + (gg - lum) * 1.14;
        bb = lum + (bb - lum) * 1.14;
      }
      const i = p * 4;
      buf[i] = Math.round(acesToneChannel(rr));
      buf[i + 1] = Math.round(acesToneChannel(gg));
      buf[i + 2] = Math.round(acesToneChannel(bb));
      buf[i + 3] = axialBuf ? encodeDepth(axialBuf[p]) : 255;
    }
  }

  return buf;
}

// ---------- Zero-Dependency PNG Encoder ----------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}
export function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, rowStart + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([signature, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

// ---------- Authentic AFOL / Brickfilm Architectural & Prop Builders ----------
function addBrickWallBackdrop(hit, p, wallCol = [226, 232, 240], trimCol = [203, 213, 225]) {
  if (p.z - (-0.75) > hit.d) return;
  const dWall = sdRoundBox(sub3(p, v3(0, 0.35, -1.08)), v3(2.9, 1.65, 0.06), 0.01);
  if (dWall < hit.d) {
    const row = Math.floor((p.y + 4) / 0.22);
    const fy = (p.y + 4) / 0.22 - row;
    const stagger = (row & 1) * 0.32;
    const fx = (((p.x + stagger + 4) / 0.64) % 1 + 1) % 1;
    const isSeam = fy < 0.045 || fx < 0.025;
    const base = p.y < -0.22 ? trimCol : wallCol;
    hit.add(dWall, isSeam ? [base[0] * 0.80, base[1] * 0.80, base[2] * 0.80] : base, 0.24, 19);
  }
}

function addBrickSeparator(hit, p, center, tiltZ = 0.0, scale = 1.0) {
  // Iconic Bright Orange LEGO Brick Separator (wedge nose + angled spine + top 2-stud grip!)
  const q0 = mul3(sub3(p, center), 1 / scale);
  if ((len3(q0) - 0.72) * scale > hit.d) return;
  const q = rotZ(q0, tiltZ);
  const ORANGE = [249, 115, 22];
  // Main angled handle body
  hit.add(sdRoundBox(rotZ(sub3(q, v3(0.14, 0.04, 0)), 0.14), v3(0.32, 0.048, 0.125), 0.014) * scale, ORANGE, 0.12, 26);
  // Thin pry-wedge tip on the left (-X)
  hit.add(sdRoundBox(rotZ(sub3(q, v3(-0.24, -0.025, 0)), -0.18), v3(0.16, 0.014, 0.122), 0.005) * scale, ORANGE, 0.11, 26);
  // Iconic raised grip ridges + 2 stud-grip cylinders on top!
  for (const sx of [-0.04, 0.12]) {
    hit.add(sdRoundedCylinder(sub3(q, v3(sx, 0.095, 0)), 0.068, 0.008, 0.032) * scale, ORANGE, 0.11, 26);
  }
  hit.add(sdRoundedCylinder(sub3(q, v3(0.30, 0.06, 0)), 0.045, 0.008, 0.062) * scale, [234, 88, 12], 0.14, 26);
}

function addBrickSportsCar(hit, p, center, stages = 4) {
  const q = sub3(p, center);
  if (len3(q) - 0.95 > hit.d) return;
  // Stage 1: Black chassis plate + 4 wheels
  addStuddedBrick(hit, q, v3(0, -0.16, 0), v3(0.52, 0.055, 0.28), [30, 41, 59], 0.16, 40, stages < 2);
  for (const wx of [-0.32, 0.32]) {
    for (const wz of [-0.28, 0.28]) {
      hit.add(sdRoundedCylinder(rotX(sub3(q, v3(wx, -0.22, wz)), Math.PI / 2), 0.115, 0.02, 0.042), [20, 24, 32], 0.38, 41);
      hit.add(sdRoundedCylinder(rotX(sub3(q, v3(wx, -0.22, wz + (wz > 0 ? 0.022 : -0.022))), Math.PI / 2), 0.058, 0.008, 0.025), [226, 232, 240], 0.12, 41);
    }
  }
  // Stage 2: Bright Red brick body + white racing stripe
  if (stages >= 2) {
    addStuddedBrick(hit, q, v3(0, -0.04, 0), v3(0.50, 0.085, 0.26), [220, 38, 38], 0.12, 42, stages < 3);
    hit.add(sdRoundBox(sub3(q, v3(0.50, -0.04, 0.14)), v3(0.025, 0.042, 0.055), 0.008), [254, 240, 138], 0.04, 42);
    hit.add(sdRoundBox(sub3(q, v3(0.50, -0.04, -0.14)), v3(0.025, 0.042, 0.055), 0.008), [254, 240, 138], 0.04, 42);
  }
  // Stage 3: Translucent blue windshield + white roof
  if (stages >= 3) {
    hit.add(sdRoundBox(rotZ(sub3(q, v3(0.08, 0.11, 0)), -0.35), v3(0.14, 0.095, 0.22), 0.015), [125, 211, 252], 0.05, 43);
    addStuddedBrick(hit, q, v3(-0.10, 0.15, 0), v3(0.20, 0.055, 0.22), [248, 250, 252], 0.13, 43, true);
  }
  // Stage 4: Rear brick spoiler wing!
  if (stages >= 4) {
    hit.add(sdRoundBox(sub3(q, v3(-0.44, 0.14, 0)), v3(0.065, 0.025, 0.28), 0.008), [250, 204, 21], 0.12, 44);
    hit.add(sdRoundBox(sub3(q, v3(-0.44, 0.06, -0.16)), v3(0.025, 0.07, 0.025), 0.006), [30, 41, 59], 0.16, 44);
    hit.add(sdRoundBox(sub3(q, v3(-0.44, 0.06, 0.16)), v3(0.025, 0.07, 0.025), 0.006), [30, 41, 59], 0.16, 44);
  }
}

function addInstructionBooklet(hit, p, center) {
  const q = rotY(sub3(p, center), 0.28);
  if (len3(q) - 0.55 > hit.d) return;
  const dBook = sdRoundBox(q, v3(0.26, 0.018, 0.18), 0.008);
  if (dBook < hit.d) {
    let col = [248, 250, 252];
    if (q.y > 0.008) {
      if (Math.abs(q.x) < 0.014) col = [148, 163, 184];
      else if (Math.abs(q.x + 0.13) < 0.08 && Math.abs(q.z) < 0.08) col = [220, 38, 38];
      else if (Math.abs(q.x - 0.12) < 0.09 && Math.abs(q.z + 0.03) < 0.06) col = [56, 189, 248];
    }
    hit.add(dBook, col, 0.22, 45);
  }
}

function addClassicSpaceShip(hit, p, center, phase = 0.5, thrust = false) {
  const q0 = sub3(p, center);
  if (len3(q0) - 1.15 > hit.d) return;
  const q = rotY(rotX(q0, thrust ? -0.38 : 0.0), -0.58);
  // Classic 1979 Blue & Light-Gray Wing-Jet Spaceship with iconic Trans-Yellow canopy!
  addStuddedBrick(hit, q, v3(0, 0, 0), v3(0.24, 0.095, 0.52), [29, 78, 216], 0.13, 60, true);
  // Swept classic gray delta wings
  addStuddedBrick(hit, q, v3(-0.40, -0.02, -0.08), v3(0.28, 0.042, 0.34), [203, 213, 225], 0.14, 61, true);
  addStuddedBrick(hit, q, v3(0.40, -0.02, -0.08), v3(0.28, 0.042, 0.34), [203, 213, 225], 0.14, 61, true);
  // Iconic Trans-Yellow cockpit canopy!
  hit.add(sdRoundBox(rotX(sub3(q, v3(0, 0.16, 0.14)), 0.28), v3(0.17, 0.11, 0.24), 0.022), [250, 204, 21], 0.04, 62);
  // Twin rear thruster bells + glowing Trans-Orange brick flame cones!
  for (const tx of [-0.14, 0.14]) {
    hit.add(sdRoundedCylinder(rotX(sub3(q, v3(tx, 0.0, -0.58)), Math.PI / 2), 0.085, 0.012, 0.085), [71, 85, 105], 0.18, 63);
    if (thrust) {
      const fLen = 0.34 + Math.sin(phase * Math.PI * 10 + tx * 5) * 0.06;
      hit.add(sdTaperedCapsule(sub3(q, v3(tx, 0, -0.66)), v3(0, 0, 0), v3(0, 0, -fLen), 0.082, 0.015), [249, 115, 22], 0.03, 64);
      hit.add(sdTaperedCapsule(sub3(q, v3(tx, 0, -0.66)), v3(0, 0, 0), v3(0, 0, -fLen * 0.62), 0.052, 0.012), [254, 240, 138], 0.03, 64);
    }
  }
}

function addBrickDragonFacingLeft(hit, p, center, phase = 0.5, scale = 1.0, breathingFire = true) {
  // Rebuilt AFOL Brick-Built Castle Dragon clearly facing LEFT (-X) toward the Castle Knight!
  const q0 = mul3(sub3(p, center), 1 / scale);
  if ((len3(q0) - 1.15) * scale > hit.d) return;
  const q = rotY(q0, 0.22); // slight 3/4 turn toward camera while clearly facing the knight on -X!

  // Studded Emerald Green Brick Torso + Tail
  addStuddedBrick(hit, q, v3(0.12, -0.02, 0), v3(0.24, 0.14, 0.16), [22, 163, 74], 0.14, 53, true);
  addStuddedBrick(hit, q, v3(0.42, -0.06, -0.02), v3(0.16, 0.08, 0.09), [21, 128, 61], 0.14, 53, true);
  // Brick Neck + Stepped Dragon Snout facing LEFT (-X)
  addStuddedBrick(hit, q, v3(-0.14, 0.12, 0.02), v3(0.11, 0.11, 0.11), [22, 163, 74], 0.14, 53, false);
  const ph = sub3(q, v3(-0.32, 0.22, 0.04));
  // Upper stepped snout with bright yellow 1x1 stud eyes + white fangs + gold horn slopes!
  addStuddedBrick(hit, ph, v3(0, 0.04, 0), v3(0.20, 0.075, 0.12), [34, 197, 94], 0.13, 53, true);
  // Glowing yellow 1x1 round eye studs on sides of head
  hit.add(sdRoundedCylinder(rotX(sub3(ph, v3(-0.02, 0.06, 0.125)), Math.PI / 2), 0.042, 0.008, 0.018) * scale, [254, 240, 138], 0.04, 53);
  hit.add(sdRoundedCylinder(rotX(sub3(ph, v3(-0.02, 0.06, 0.135)), Math.PI / 2), 0.020, 0.004, 0.014) * scale, [15, 23, 42], 0.14, 53);
  // Gold horn slopes sweeping back
  hit.add(sdTaperedCapsule(ph, v3(0.10, 0.11, 0.07), v3(0.24, 0.22, 0.10), 0.036, 0.010) * scale, [250, 204, 21], 0.12, 53);
  hit.add(sdTaperedCapsule(ph, v3(0.10, 0.11, -0.07), v3(0.24, 0.22, -0.10), 0.036, 0.010) * scale, [250, 204, 21], 0.12, 53);
  // Hinged Lower Brick Jaw angled down
  const pJaw = rotZ(sub3(ph, v3(-0.04, -0.07, 0)), 0.34);
  hit.add(sdRoundBox(pJaw, v3(0.17, 0.035, 0.10), 0.010) * scale, [21, 128, 61], 0.14, 53);
  // Multi-stud Translucent Orange & Yellow Brick Flame Stream blasting LEFT toward the knight!
  if (breathingFire) {
    for (let k = 0; k < 4; k++) {
      const fx = -0.26 - k * 0.12 - ((phase * 0.25) % 0.12);
      const fy = -0.02 + Math.sin(phase * 12 + k * 1.7) * 0.03;
      const rad = 0.068 - k * 0.010;
      hit.add(sdSphere(sub3(ph, v3(fx, fy, 0)), rad) * scale, k % 2 === 0 ? [249, 115, 22] : [254, 240, 138], 0.03, 54);
    }
  }
  // Articulated Crimson Brick Wings flapping dynamically!
  const flap = Math.sin(phase * Math.PI * 6) * 0.42;
  const pwBack = rotX(sub3(q, v3(0.14, 0.22, -0.22)), -0.35 - flap);
  const pwFront = rotX(sub3(q, v3(0.14, 0.22, 0.22)), 0.35 + flap);
  hit.add(Math.min(sdRoundBox(pwBack, v3(0.22, 0.20, 0.022), 0.008), sdRoundBox(pwFront, v3(0.22, 0.20, 0.022), 0.008)) * scale, [220, 38, 38], 0.14, 53);
}

// ---------- Molded Glossy ABS Orange LEGO Cat + Cinematic Props (v1.2.0) ----------
export function evalLegoCatSDF(pWorld, cfg = {}) {
  const { pos = v3(0, 0, 0), yaw = 0, scale = 1.0, mood = "innocent", pawPush = 0.0, pawLift = 0.0 } = cfg;
  let p = mul3(rotY(sub3(pWorld, pos), -yaw), 1 / scale);
  const hit = new SceneHit();
  const dBound = len3(sub3(p, v3(0, 0.28, 0))) - 0.68;
  if (dBound > 0.14) {
    hit.d = dBound * scale;
    return hit;
  }

  const ORANGE = [234, 118, 28];
  const DARK_ORG = [188, 78, 16];
  const CREAM = [252, 246, 236];
  const PINK = [244, 128, 152];
  const GREEN = [92, 198, 48];
  const INK = [18, 20, 26];

  // Sitting sleek molded ABS cat body + soft white chest oval
  const dBody = sdTaperedCapsule(p, v3(0, 0.10, -0.02), v3(0, 0.34, 0.02), 0.155, 0.115);
  const dBase = sdRoundBox(sub3(p, v3(0, 0.04, 0.03)), v3(0.145, 0.045, 0.145), 0.036);
  const dTorso = Math.min(dBody, dBase);
  if (dTorso < hit.d) {
    let cCol = ORANGE;
    if (p.z > 0.06 && fastHypot(p.x / 0.088, (p.y - 0.19) / 0.145) < 1.0) cCol = CREAM;
    hit.add(dTorso * scale, cCol, 0.12, 16);
  }

  // Front sitting paws (right paw can lift / push the heart mug!)
  hit.add(sdSphere(sub3(p, v3(-0.085, 0.048, 0.14)), 0.052) * scale, CREAM, 0.12, 16);
  if (pawPush > 0.01) {
    // Extended horizontal paw pushing right (+X) against the white heart mug!
    const pEnd = v3(0.10 + pawPush * 0.24, 0.18, 0.12);
    const dArm = sdTaperedCapsule(p, v3(0.08, 0.22, 0.06), pEnd, 0.046, 0.044);
    hit.add(dArm * scale, len3(sub3(p, pEnd)) < 0.058 ? CREAM : ORANGE, 0.12, 16);
  } else if (pawLift > 0.01) {
    const pEnd = v3(0.11, 0.14 + pawLift * 0.12, 0.15);
    const dArm = sdTaperedCapsule(p, v3(0.08, 0.20, 0.06), pEnd, 0.044, 0.044);
    hit.add(dArm * scale, len3(sub3(p, pEnd)) < 0.055 ? CREAM : ORANGE, 0.12, 16);
  } else {
    hit.add(sdSphere(sub3(p, v3(0.085, 0.048, 0.14)), 0.052) * scale, CREAM, 0.12, 16);
  }

  // Curved ginger tail wrapping cleanly to the right with cream tip
  const dTail = Math.min(
    sdTaperedCapsule(p, v3(0.0, 0.06, -0.14), v3(0.17, 0.065, -0.08), 0.040, 0.038),
    sdTaperedCapsule(p, v3(0.17, 0.065, -0.08), v3(0.24, 0.052, 0.05), 0.038, 0.034)
  );
  if (dTail < hit.d) {
    hit.add(dTail * scale, p.z > 0.01 && p.x > 0.18 ? CREAM : ORANGE, 0.12, 16);
  }

  // Molded Glossy Cat Head + Sculpted Pointed Ears + Pad-Printed Expressive Green Eyes!
  const ph = sub3(p, v3(0, 0.45, 0.03));
  const dHead = (len3(v3(ph.x / 0.165, ph.y / 0.145, ph.z / 0.148)) - 1.0) * 0.145;
  if (dHead < hit.d) {
    let hCol = ORANGE;
    // Forehead tabby stripes
    if (ph.y > 0.055 && ph.z > 0.05 && (Math.abs(ph.x) < 0.016 || Math.abs(Math.abs(ph.x) - 0.045) < 0.014)) hCol = DARK_ORG;
    // Cream muzzle cheeks
    if (ph.z > 0.09 && fastHypot(ph.x / 0.088, (ph.y + 0.048) / 0.048) < 1.0) hCol = CREAM;
    // 2D Pad-Printed Green Cat Eyes (Innocent wide vs. Smug half-lidded flat stare!)
    if (ph.z > 0.09) {
      const ex = Math.abs(ph.x) - 0.058;
      const ey = ph.y - 0.012;
      const rEye = fastHypot(ex / 0.036, ey / 0.040);
      if (rEye < 1.0) {
        if (mood === "smug" && ey > 0.004) {
          hCol = ey < 0.014 ? INK : DARK_ORG;
        } else {
          hCol = rEye > 0.84 ? INK : GREEN;
          if (fastHypot(ex / 0.013, (ey + 0.004) / 0.028) < 1.0) hCol = INK;
          if (fastHypot((ex + 0.010) / 0.009, (ey - 0.012) / 0.009) < 1.0) hCol = [255, 255, 255];
        }
      }
      // Cute pink triangle nose + w mouth
      if (Math.abs(ph.x) < 0.020 && ph.y < -0.022 && ph.y > -0.048) hCol = PINK;
      if (Math.abs(ph.y + 0.062 - Math.abs(Math.abs(ph.x) - 0.022) * 0.35) < 0.008 && Math.abs(ph.x) < 0.046) hCol = INK;
    }
    hit.add(dHead * scale, hCol, 0.11, 16);
  }

  // Sculpted Triangular Ears (with inner pink concave triangle)
  for (const side of [-1, 1]) {
    const dEar = sdTaperedCapsule(ph, v3(side * 0.095, 0.095, 0.0), v3(side * 0.125, 0.215, 0.01), 0.054, 0.012);
    if (dEar < hit.d) {
      const isInner = ph.z > 0.028 && Math.abs(ph.x - side * 0.105) < 0.028 && ph.y > 0.10 && ph.y < 0.185;
      hit.add(dEar * scale, isInner ? PINK : ORANGE, 0.12, 16);
    }
  }
  return hit;
}

function addHeartMug(hit, p, center, tiltZ = 0, scale = 1.0) {
  const q0 = mul3(sub3(p, center), 1 / scale);
  if ((len3(q0) - 0.42) * scale > hit.d) return;
  const q = rotZ(q0, tiltZ);
  const dBody = Math.max(sdRoundedCylinder(q, 0.135, 0.018, 0.155), -sdRoundedCylinder(sub3(q, v3(0, 0.07, 0)), 0.106, 0.008, 0.10));
  if (dBody < hit.d) {
    let col = [248, 246, 242];
    if (Math.abs(q.y + 0.112) < 0.018) col = [212, 34, 42];
    if (q.z > 0.05) {
      const hx = q.x / 0.052;
      const hy = (q.y + 0.008) / 0.052;
      if (fastHypot(hx, hy - Math.sqrt(Math.abs(hx)) * 0.55) < 0.85) col = [212, 34, 42];
    }
    hit.add(dBody * scale, col, 0.10, 21);
  }
  hit.add(sdRoundedCylinder(sub3(q, v3(0, 0.105, 0)), 0.102, 0.005, 0.018) * scale, [74, 38, 20], 0.18, 21);
  // Crisp white C-handle loop on the right (+X)
  const ph = rotY(sub3(q, v3(0.14, 0, 0)), Math.PI / 2);
  const dHandle = Math.max(
    sdRoundedCylinder(rotX(ph, Math.PI / 2), 0.088, 0.014, 0.022),
    -sdRoundedCylinder(rotX(ph, Math.PI / 2), 0.052, 0.008, 0.045)
  );
  hit.add(dHandle * scale, [248, 246, 242], 0.10, 21);
}

function addDeskLaptop(hit, p, center, crashed = false) {
  const q0 = sub3(p, center);
  if (len3(q0) - 0.65 > hit.d) return;
  const q = crashed ? rotZ(rotY(q0, 0.42), 0.58) : rotY(q0, 0.28);
  hit.add(sdRoundBox(q, v3(0.28, 0.018, 0.20), 0.008), [196, 204, 216], 0.16, 24);
  const pLid = rotX(sub3(q, v3(0, 0.16, -0.18)), crashed ? 0.45 : -0.22);
  const dLid = sdRoundBox(pLid, v3(0.28, 0.17, 0.015), 0.008);
  if (dLid < hit.d) {
    let col = [182, 192, 206];
    if (pLid.z > 0.006 && Math.abs(pLid.x) < 0.24 && Math.abs(pLid.y) < 0.13) col = [30, 41, 59];
    if (pLid.z < -0.006 && fastHypot(pLid.x, pLid.y) < 0.045) col = [245, 158, 11];
    hit.add(dLid, col, 0.14, 24);
  }
}

function addBrickUmbrella(hit, p, center, tiltX = 0, tiltZ = 0, scale = 1.0) {
  const q0 = mul3(sub3(p, center), 1 / scale);
  if ((len3(q0) - 1.3) * scale > hit.d) return;
  const q = rotZ(rotX(q0, tiltX), tiltZ);
  // Slim black pole (kept thin so it doesn't read as clipping through hands)
  hit.add(sdRoundedCylinder(sub3(q, v3(0, 0.02, 0)), 0.018, 0.004, 0.62) * scale, [24, 28, 38], 0.18, 8);
  // Warm striped translucent dome canopy
  const pd = sub3(q, v3(0, 0.62, 0));
  const dOuter = sdSphere(v3(pd.x, pd.y * 1.45, pd.z), 0.56);
  const dInner = sdSphere(v3(pd.x, (pd.y + 0.03) * 1.45, pd.z), 0.52);
  const dCanopy = Math.max(dOuter, -dInner, -pd.y);
  if (dCanopy < hit.d) {
    const ang = Math.atan2(pd.z, pd.x);
    const wedge = ((Math.floor((ang + Math.PI) / (Math.PI / 3)) % 3) + 3) % 3;
    const uCol = wedge === 0 ? [245, 158, 11] : wedge === 1 ? [248, 250, 252] : [56, 189, 248];
    hit.add(dCanopy * scale, uCol, 0.09, 8);
  }
  hit.add(sdSphere(sub3(q, v3(0, 1.01, 0)), 0.034) * scale, [250, 204, 21], 0.12, 8);
  hit.add(sdRoundedCylinder(sub3(q, v3(0, -0.60, 0)), 0.024, 0.005, 0.04) * scale, [250, 204, 21], 0.12, 8);
}

function addBrickFlowerProp(hit, p, center, phase = 0.5, scale = 1.0, bloomed = true) {
  const q = mul3(sub3(p, center), 1 / scale);
  if ((len3(q) - 0.55) * scale > hit.d) return;
  // Molded 3-leaf green LEGO plant stem
  hit.add(sdRoundedCylinder(sub3(q, v3(0, 0.14, 0)), 0.026, 0.006, 0.16) * scale, [22, 163, 74], 0.14, 55);
  for (const side of [-1, 1]) {
    hit.add(sdRoundBox(rotZ(sub3(q, v3(side * 0.095, 0.075, 0)), side * -0.45), v3(0.085, 0.018, 0.042), 0.008) * scale, [34, 197, 94], 0.14, 55);
  }
  if (bloomed) {
    const pulse = 1.0 + Math.sin(phase * Math.PI * 4) * 0.05;
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5;
      hit.add(sdRoundedCylinder(sub3(q, v3(Math.cos(a) * 0.078 * pulse, 0.30, Math.sin(a) * 0.078 * pulse)), 0.052, 0.012, 0.030) * scale, [236, 72, 153], 0.10, 56);
    }
    hit.add(sdRoundedCylinder(sub3(q, v3(0, 0.32, 0)), 0.048, 0.009, 0.028) * scale, [250, 204, 21], 0.08, 56);
  }
}

// ---------- FLAGSHIP 6-SHOT CINEMATIC BRICKFILM:《别推》("Don't Push") ----------
export function buildDontPushCatScene(shotIndex, phase = 0.5) {
  const warmBgTop = [252, 245, 228];
  const warmBgBot = [242, 232, 212];
  const addWarmRoomBackdrop = (hit, p) => {
    addBrickWallBackdrop(hit, p, [246, 238, 220], [234, 224, 204]);
    // Large Sunlit Backlit Window pouring warm afternoon light from upper-right!
    const pw = sub3(p, v3(0.68, 0.68, -1.00));
    if (len3(pw) - 0.92 <= hit.d) {
      hit.add(sdRoundBox(pw, v3(0.62, 0.58, 0.03), 0.012), [252, 248, 240], 0.18, 19);
      const dGlass = sdRoundBox(sub3(pw, v3(0, 0, 0.015)), v3(0.55, 0.50, 0.022), 0.008);
      if (dGlass < hit.d) {
        const isMull = Math.abs(pw.x) < 0.026 || Math.abs(pw.y) < 0.026;
        hit.add(dGlass, isMull ? [252, 248, 240] : [255, 250, 230], isMull ? 0.18 : 0.03, 19);
      }
    }
  };
  const addHoneyDesk = (hit, p, deskY = -0.34, deskZ = 0.05) => {
    const pd = sub3(p, v3(-0.18, deskY, deskZ));
    if (len3(pd) - 1.55 > hit.d) return;
    // Sleek honey-wood desktop tile with warm beige bevel + white legs + coral rug underneath!
    hit.add(sdRoundBox(pd, v3(0.92, 0.055, 0.52), 0.016), [194, 146, 98], 0.16, 20);
    hit.add(sdRoundBox(sub3(pd, v3(0, -0.05, 0)), v3(0.88, 0.028, 0.48), 0.010), [168, 118, 72], 0.18, 20);
    for (const lx of [-0.76, 0.76]) {
      for (const lz of [-0.38, 0.38]) {
        hit.add(sdRoundBox(sub3(pd, v3(lx, -0.29, lz)), v3(0.055, 0.25, 0.055), 0.012), [244, 242, 238], 0.18, 20);
      }
    }
    // Pastel coral circular rug under the desk
    hit.add(sdRoundedCylinder(sub3(p, v3(-0.22, -0.845, 0.12)), 0.92, 0.008, 0.012), [232, 174, 166], 0.35, 20);
  };

  // SHOT 0: Tight Macro Cat + Heart Mug on Desk Edge (cat subtly lifts paw!)
  if (shotIndex === 0) {
    const lift = smoothstep(0.35, 0.9, phase);
    return {
      cam: {
        ro: v3(0.02, 0.28, 1.76 - phase * 0.08),
        ta: v3(0.03, 0.08, 0.14),
        fov: 1.95,
        skyMode: "warm_room",
        lightPreset: "warm_sun",
        bgTop: warmBgTop,
        bgBot: warmBgBot,
        floorY: null,
        bounceColor: [212, 168, 120]
      },
      sceneFn: (p) => {
        const hit = new SceneHit();
        addWarmRoomBackdrop(hit, p);
        hit.add(sdRoundBox(sub3(p, v3(0, -0.26, 0.14)), v3(1.1, 0.065, 0.56), 0.016), [194, 146, 98], 0.16, 20);
        hit.add(sdRoundBox(sub3(p, v3(0, -0.58, 0.12)), v3(1.05, 0.26, 0.52), 0.012), [236, 198, 188], 0.28, 20);
        hit.merge(evalLegoCatSDF(p, { pos: v3(-0.18, -0.168, 0.14), yaw: 0.10, scale: 1.08, mood: "innocent", pawLift: lift }));
        addHeartMug(hit, p, v3(0.27, -0.028, 0.18), 0, 1.08);
        return hit;
      }
    };
  }

  // SHOT 1: Reverse Extreme Close-Up — Teal-Hoodie Owner Suspicious Side-Eye!
  if (shotIndex === 1) {
    return {
      cam: {
        ro: v3(-0.08, 0.52, 1.48),
        ta: v3(0.0, 0.42, 0.0),
        fov: 2.05,
        skyMode: "warm_room",
        lightPreset: "warm_sun",
        bgTop: warmBgTop,
        bgBot: warmBgBot,
        floorY: null,
        bounceColor: [224, 208, 184]
      },
      sceneFn: (p) => {
        const hit = new SceneHit();
        addWarmRoomBackdrop(hit, p);
        hit.merge(
          evalMinifigSDF(p, {
            pos: v3(0, 0, 0),
            yaw: 0.12,
            headYaw: mix(0.02, 0.14, phase),
            armLPitch: -0.55,
            armRPitch: -0.78,
            expression: "suspicious",
            brows: "left-up-right-down",
            gazeX: 0.72,
            gazeY: -0.10,
            theme: "teal"
          })
        );
        // Dark gray desk chair backrest peeking behind right shoulder
        addStuddedBrick(hit, p, v3(0.32, 0.28, -0.26), v3(0.18, 0.24, 0.08), [100, 116, 139], 0.18, 25, true);
        return hit;
      }
    };
  }

  // SHOT 2: Macro Insert — Cat Switches to Half-Lidded Smug Stare & Pushes Heart Mug Over Edge!
  if (shotIndex === 2) {
    const pushT = smoothstep(0.1, 0.9, phase);
    const pawPush = 0.30 + pushT * 0.50;
    // Keep paw tip in contact with the mug surface (no interpenetration).
    const catPos = v3(-0.18, -0.168, 0.14);
    const catYaw = 0.08;
    const catScale = 1.08;
    const pawTipLocal = v3(0.10 + pawPush * 0.24, 0.18, 0.12);
    const pawTipWorldX = catPos.x + (Math.cos(catYaw) * pawTipLocal.x - Math.sin(catYaw) * pawTipLocal.z) * catScale;
    const pawTipWorldY = catPos.y + pawTipLocal.y * catScale;
    const mugScale = 1.08;
    const mugR = 0.135 * mugScale;
    const mugHalfH = 0.155 * mugScale;
    const deskTop = -0.26 + 0.065;
    const mugTilt = -pushT * 0.58;
    // Paw tip touches the mug's left side; keep a small gap = paw radius to avoid SDF penetration.
    const pawRadius = 0.044 * catScale;
    const mugX = pawTipWorldX + mugR + pawRadius + 0.006;
    // Sit on desk at start, then drop as it tips over the edge.
    const mugY = deskTop + mugHalfH - 0.002 - pushT * 0.095;
    return {
      cam: {
        ro: v3(0.04, 0.28, 1.82),
        ta: v3(0.06, 0.08, 0.14),
        fov: 1.95,
        skyMode: "warm_room",
        lightPreset: "warm_sun",
        bgTop: warmBgTop,
        bgBot: warmBgBot,
        floorY: null,
        bounceColor: [212, 168, 120]
      },
      sceneFn: (p) => {
        const hit = new SceneHit();
        addWarmRoomBackdrop(hit, p);
        hit.add(sdRoundBox(sub3(p, v3(0, -0.26, 0.14)), v3(1.1, 0.065, 0.56), 0.016), [194, 146, 98], 0.16, 20);
        hit.add(sdRoundBox(sub3(p, v3(0, -0.58, 0.12)), v3(1.05, 0.26, 0.52), 0.012), [236, 198, 188], 0.28, 20);
        hit.merge(evalLegoCatSDF(p, { pos: v3(catPos.x, -0.168, catPos.z), yaw: catYaw, scale: catScale, mood: "smug", pawPush }));
        addHeartMug(hit, p, v3(mugX, mugY, 0.18), mugTilt, mugScale);
        return hit;
      }
    };
  }

  // SHOT 3: Wide 3/4 Master Room Shot — Owner Dives Horizontally Across the Desk to Catch the Mug!
  if (shotIndex === 3) {
    const diveT = smoothstep(0.0, 0.92, phase);
    const diveX = mix(-0.46, 0.56, diveT);
    const diveY = mix(0.62, 0.08, diveT) + Math.sin(diveT * Math.PI) * 0.18;
    const roll = mix(-0.12, -1.02, smoothstep(0.08, 0.72, diveT));
    const catchT = smoothstep(0.28, 0.52, diveT);
    const deskTop = -0.34 + 0.065;
    const mugScale = 0.92;
    const mugHalfH = 0.155 * mugScale;
    // Mug tumbles off desk edge, then stays above desk/floor (no penetration).
    const mugX = mix(0.44, 0.18, diveT);
    const mugY = Math.max(
      deskTop + mugHalfH - 0.01,
      mix(deskTop + mugHalfH + 0.10, deskTop + mugHalfH + 0.02, diveT) - Math.sin(diveT * Math.PI) * 0.06
    );
    const mugZ = mix(0.02, 0.18, diveT);
    return {
      cam: {
        ro: v3(0.38, 0.58, 3.42),
        ta: v3(0.04, 0.04, 0.08),
        fov: 1.85,
        skyMode: "warm_room",
        lightPreset: "warm_sun",
        bgTop: warmBgTop,
        bgBot: warmBgBot,
        floorY: -0.86,
        floorStyle: "wood_tile_bricks",
        floorColor1: [204, 152, 98],
        floorColor2: [186, 136, 84],
        studColor: [204, 152, 98]
      },
      sceneFn: (p) => {
        const hit = new SceneHit();
        addWarmRoomBackdrop(hit, p);
        addHoneyDesk(hit, p, -0.34, -0.06);
        addDeskLaptop(hit, p, v3(-0.64, -0.257, -0.08), false);
        // Cat sits on desk top (lowest paw reaches about -0.025 in local).
        hit.merge(evalLegoCatSDF(p, { pos: v3(0.12, deskTop + 0.025 * 0.94, 0.04), yaw: 0.22, scale: 0.94, mood: "smug" }));
        hit.merge(
          evalMinifigSDF(p, {
            pos: v3(diveX, diveY, 0.40),
            yaw: 0.50,
            roll,
            armLPitch: -1.75,
            armRPitch: -2.10 - catchT * 0.18,
            expression: "shocked",
            theme: "teal",
            handPropR: null
          })
        );
        // Independent mug stays visible and above the desk surface (no desk penetration).
        addHeartMug(hit, p, v3(mugX, mugY, mugZ + 0.18), -0.65 + diveT * 0.25, mugScale);
        return hit;
      }
    };
  }

  // SHOT 4: Extreme Close-Up Shock — Owner Holding Saved Heart Mug High ("Not that one—")!
  if (shotIndex === 4) {
    return {
      cam: {
        ro: v3(0.10, 0.52, 1.86),
        ta: v3(0.08, 0.44, 0.0),
        fov: 1.98,
        skyMode: "warm_room",
        lightPreset: "warm_sun",
        bgTop: warmBgTop,
        bgBot: warmBgBot,
        floorY: null,
        bounceColor: [224, 208, 184]
      },
      sceneFn: (p) => {
        const hit = new SceneHit();
        addWarmRoomBackdrop(hit, p);
        hit.merge(
          evalMinifigSDF(p, {
            pos: v3(0, 0, 0),
            yaw: 0.06,
            armLPitch: -0.22,
            armRPitch: -2.05,
            expression: "shocked",
            brows: "worried",
            gazeX: -0.35,
            gazeY: -0.15,
            theme: "teal",
            handPropR: "heart_mug"
          })
        );
        return hit;
      }
    };
  }

  // SHOT 5: Brief Smash-Cut to Black (0.0..0.24) -> Wide Payoff with Laptop Crashed on Floor!
  if (phase < 0.24) {
    return { cam: { cutToBlack: true }, sceneFn: () => new SceneHit() };
  }
  return {
    cam: {
      ro: v3(0.32, 0.56, 3.28),
      ta: v3(0.02, -0.04, 0.10),
      fov: 1.85,
      skyMode: "warm_room",
      lightPreset: "warm_sun",
      bgTop: warmBgTop,
      bgBot: warmBgBot,
      floorY: -0.86,
      floorStyle: "wood_tile_bricks",
      floorColor1: [204, 152, 98],
      floorColor2: [186, 136, 84],
      studColor: [204, 152, 98]
    },
    sceneFn: (p) => {
      const hit = new SceneHit();
      addWarmRoomBackdrop(hit, p);
      addHoneyDesk(hit, p, -0.34, -0.06);
      // Orange cat sitting completely innocent on the desk edge!
      hit.merge(evalLegoCatSDF(p, { pos: v3(-0.62, -0.275 + 0.025 * 0.94, 0.06), yaw: 0.28, scale: 0.94, mood: "innocent" }));
      // Laptop now CRASHED half-open on the floor (base rests on floor)!
      addDeskLaptop(hit, p, v3(-0.34, -0.842, 0.54), true);
      // Owner standing deadpan on the right holding his saved heart mug!
      hit.merge(
        evalMinifigSDF(p, {
          pos: v3(0.46, 0.0, 0.22),
          yaw: -0.28,
          armLPitch: -0.18,
          armRPitch: -0.92,
          expression: "deadpan",
          brows: "worried",
          gazeX: -0.75,
          gazeY: -0.45,
          theme: "teal",
          handPropR: "heart_mug"
        })
      );
      return hit;
    }
  };
}

// ---------- RAINY NIGHT SHARED UMBRELLA (Cinematic Warm Bokeh City Lights + Rain!) ----------
export function buildRainyUmbrellaScene(shotIndex, phase = 0.5) {
  const arriveT = shotIndex === 1 ? smoothstep(0.05, 0.85, phase) : 1.0;
  const leaveT = shotIndex === 3 ? smoothstep(0.05, 0.90, phase) : 0.0;
  const redX = shotIndex === 2 ? -0.42 : -0.38;
  const tealX = shotIndex === 0 ? 1.65 : shotIndex === 1 ? mix(1.05, 0.44, arriveT) : shotIndex === 2 ? 0.42 : mix(0.42, 1.15, leaveT);
  const footZones = [{ x: redX, z: 0.08, yaw: 0.22 }, ...(Math.abs(tealX) < 1.2 ? [{ x: tealX, z: 0.08, yaw: -0.22 }] : [])];

  return {
    cam: {
      ro: shotIndex === 2 ? v3(0.0, 0.36, 2.42) : v3(0.0, 0.30, 3.18),
      ta: shotIndex === 2 ? v3(0.0, 0.30, 0.05) : v3(0.0, 0.14, 0.05),
      fov: 1.92,
      skyMode: "rainy_bokeh",
      lightPreset: "rainy_night",
      rainOverlay: true,
      phase,
      bgTop: [10, 16, 36],
      bgBot: [24, 34, 62],
      floorY: -0.86,
      floorStyle: "studded_baseplate",
      floorColor1: [42, 52, 74],
      floorColor2: [34, 44, 64],
      studColor: [52, 64, 90],
      bounceColor: [110, 152, 210],
      footZones
    },
    sceneFn: (p) => {
      const hit = new SceneHit();
      // Bus-stop overhead shelter bar peeking behind
      addStuddedBrick(hit, p, v3(0, 0.94, -0.68), v3(1.5, 0.05, 0.28), [36, 48, 72], 0.16, 19, false);
      // Shared umbrella as a standalone prop for the two "together" shots to avoid hand/head/body clipping.
      const sharedUmbrella = shotIndex === 1 || shotIndex === 2;
      if (sharedUmbrella) {
        const umbX = shotIndex === 1 ? mix(0.06, 0.0, arriveT) : 0.0;
        const umbTiltZ = shotIndex === 1 ? mix(0.08, 0.0, arriveT) : 0.0;
        addBrickUmbrella(hit, p, v3(umbX, 0.44, 0.10), 0.0, umbTiltZ, 1.02);
      }

      // Red-hoodie minifigure waiting in the rain, then holding the gifted brick umbrella!
      hit.merge(
        evalMinifigSDF(p, {
          pos: v3(redX, 0, 0.08),
          yaw: shotIndex === 0 ? 0.10 : 0.22,
          armLPitch: -0.20,
          armRPitch: shotIndex === 3 ? -1.18 : shotIndex === 2 ? -0.86 : -0.32,
          expression: shotIndex === 0 ? "sleepy" : shotIndex === 1 ? "shocked" : "smile",
          gazeX: shotIndex === 0 ? -0.15 : 0.45,
          gazeY: shotIndex === 1 ? 0.25 : 0.0,
          brows: shotIndex === 0 ? "worried" : "",
          theme: "red-hoodie",
          handPropR: shotIndex === 3 ? "umbrella" : null
        })
      );

      if (shotIndex >= 1) {
        const walkSw = shotIndex === 1 || shotIndex === 3 ? Math.sin(phase * Math.PI * 4) * 0.46 : 0;
        hit.merge(
          evalMinifigSDF(p, {
            pos: v3(tealX, 0, 0.08),
            yaw: shotIndex === 3 ? 0.62 : -0.22,
            armLPitch: shotIndex === 2 ? -0.92 : shotIndex === 1 ? -1.05 : -1.85,
            armRPitch: shotIndex === 3 ? walkSw : -0.22,
            legLPitch: walkSw,
            legRPitch: -walkSw,
            expression: "smile",
            gazeX: shotIndex === 3 ? 0 : -0.45,
            theme: "teal",
            handPropL: null
          })
        );
      }
      return hit;
    }
  };
}

// ---------- MOON FLOWER ASTRONAUT (Earth-Rise Starry Space + Brick Flower!) ----------
export function buildMoonFlowerScene(shotIndex, phase = 0.5) {
  const footZones = [{ x: -0.26, z: 0.08, yaw: 0.26 }];
  return {
    cam: {
      ro: shotIndex === 1 ? v3(0.18, 0.12, 2.48) : v3(-0.08, 0.24, 2.86),
      ta: shotIndex === 1 ? v3(0.14, -0.14, 0.18) : v3(0.06, 0.10, 0.06),
      fov: 1.90,
      skyMode: "moon_earth",
      lightPreset: "lunar_hard",
      bgTop: [4, 6, 14],
      bgBot: [10, 14, 26],
      floorY: -0.86,
      floorStyle: "space_crater_plate",
      floorColor1: [118, 126, 140],
      floorColor2: [104, 112, 126],
      studColor: [132, 140, 154],
      bounceColor: [96, 112, 138],
      footZones
    },
    sceneFn: (p) => {
      const hit = new SceneHit();
      hit.merge(
        evalMinifigSDF(p, {
          pos: v3(-0.26, shotIndex === 3 ? Math.abs(Math.sin(phase * Math.PI * 2)) * 0.14 : 0, 0.08),
          yaw: 0.26,
          waistPitch: shotIndex === 1 ? 0.26 : 0,
          armLPitch: shotIndex === 3 ? -2.28 : -0.35,
          armRPitch: shotIndex === 1 ? -1.18 : shotIndex === 3 ? -2.28 : -0.78,
          expression: shotIndex === 0 ? "shocked" : shotIndex === 1 ? "smile" : "grin",
          gazeX: shotIndex < 3 ? 0.62 : 0.15,
          gazeY: shotIndex < 3 ? -0.45 : 0.10,
          theme: "spaceman",
          handPropR: shotIndex === 0 ? "brick_flower" : null
        })
      );
      // Small gray lunar crater brick outcrop + the blooming Magenta Brick Flower!
      addStuddedBrick(hit, p, v3(0.42, -0.79, 0.22), v3(0.24, 0.07, 0.22), [92, 100, 114], 0.22, 50, true);
      addBrickFlowerProp(hit, p, v3(0.42, -0.70, 0.22), phase, 1.25, shotIndex >= 1);
      // Golden glow sparkle studs orbiting the flower as it blooms on the moon!
      if (shotIndex >= 2) {
        for (let k = 0; k < 4; k++) {
          const ang = (k * Math.PI) / 2 + phase * 3.14;
          hit.add(sdSphere(sub3(p, v3(0.42 + Math.cos(ang) * 0.26, -0.36 + Math.sin(phase * 6 + k) * 0.08, 0.22 + Math.sin(ang) * 0.14)), 0.036), [254, 240, 138], 0.03, 57);
        }
      }
      return hit;
    }
  };
}

// ---------- SIX 100% AUTHENTIC AFOL / LEGO COMMUNITY BRICKFILM SCENES ----------

/** 1. Stepping on a 2x4 Red Brick (深夜踩乐高痛击 — Universal LEGO #1 Meme!) */
export function buildSteppingOnBrickScene(shotIndex, phase = 0.5) {
  const isNight = shotIndex < 2;
  const camBase = {
    fov: 1.88,
    bgTop: isNight ? [30, 41, 78] : [71, 85, 138],
    bgBot: isNight ? [71, 85, 118] : [148, 163, 200],
    floorY: -0.86,
    floorStyle: "wood_tile_bricks",
    floorColor1: [204, 152, 98],
    floorColor2: [186, 136, 84],
    studColor: [204, 152, 98]
  };
  const stepX = shotIndex === 0 ? mix(-0.46, -0.14, phase) : shotIndex === 3 ? -0.18 : 0.04;
  const launchY = shotIndex === 2 ? Math.sin(smoothstep(0, 1, phase) * Math.PI) * 0.34 + 0.08 : shotIndex === 3 ? 0.02 : 0;
  const footZones = shotIndex < 2 ? [{ x: stepX, z: 0.06, yaw: 0.28 }] : [];

  return {
    cam: {
      ...camBase,
      ro: shotIndex === 1 ? v3(0.32, 0.04, 2.52) : shotIndex === 2 ? v3(0, 0.36, 3.12) : v3(-0.14, 0.30, 2.94),
      ta: shotIndex === 1 ? v3(0.06, -0.18, 0.12) : v3(0, 0.04, 0.04),
      footZones
    },
    sceneFn: (p) => {
      const hit = new SceneHit();
      const tiptoe = Math.sin(phase * Math.PI * 4) * 0.36;
      hit.merge(
        evalMinifigSDF(p, {
          pos: v3(stepX, launchY, 0.06),
          yaw: shotIndex === 3 ? 0.08 : 0.28,
          bodyPitch: shotIndex === 1 ? -0.10 : 0,
          roll: shotIndex === 3 ? 1.42 : shotIndex === 2 ? Math.sin(phase * Math.PI * 6) * 0.16 : 0,
          headPitch: shotIndex === 1 ? 0.22 : 0,
          armLPitch: shotIndex === 0 ? -0.55 : shotIndex === 1 ? -1.45 : shotIndex === 2 ? -2.25 : -0.35,
          armRPitch: shotIndex === 0 ? -0.55 : shotIndex === 1 ? -1.45 : shotIndex === 2 ? -2.25 : -0.35,
          legLPitch: shotIndex === 0 ? tiptoe : shotIndex === 1 ? -0.42 : shotIndex === 2 ? -0.65 : 0,
          legRPitch: shotIndex === 0 ? -tiptoe : shotIndex === 1 ? 0.12 : shotIndex === 2 ? 0.55 : 0,
          expression: shotIndex === 0 ? "sleepy" : shotIndex === 1 ? "shocked" : shotIndex === 2 ? "tears" : "dizzy",
          gazeX: shotIndex === 0 ? 0.45 : 0,
          gazeY: shotIndex === 1 ? -0.75 : 0,
          brows: shotIndex === 1 ? "worried" : shotIndex === 2 ? "raised" : "",
          theme: "pajama"
        })
      );
      // Brick Bedroom Wall + Moonlit Brick Window + Brick Bed
      addBrickWallBackdrop(hit, p, isNight ? [58, 72, 112] : [96, 112, 152], [203, 213, 225]);
      const pw = sub3(p, v3(-0.74, 0.52, -0.99));
      if (len3(pw) - 0.55 <= hit.d) {
        hit.add(sdRoundBox(pw, v3(0.36, 0.36, 0.03), 0.012), [248, 250, 252], 0.16, 19);
        hit.add(sdRoundBox(sub3(pw, v3(0, 0, 0.015)), v3(0.30, 0.30, 0.022), 0.008), [30, 41, 82], 0.05, 19);
        hit.add(sdSphere(sub3(pw, v3(0.10, 0.10, 0.03)), 0.085), [254, 240, 138], 0.03, 19);
      }
      // THE LETHAL LONE BRIGHT RED 2x4 BRICK ON THE FLOOR!
      addStuddedBrick(hit, p, v3(0.18, -0.785, 0.24), v3(0.28, 0.075, 0.145), [220, 38, 38], 0.10, 21, true);
      // Pain-spark glowing trans-yellow studs bursting upward on Shot 02-03!
      if (shotIndex === 1 || shotIndex === 2) {
        for (let k = 0; k < 4; k++) {
          const ang = (k * Math.PI) / 2 + phase * 3.14;
          const rSp = 0.28 + phase * 0.26;
          hit.add(sdSphere(sub3(p, v3(0.18 + Math.cos(ang) * rSp, -0.58 + phase * 0.45, 0.24 + Math.sin(ang) * 0.15)), 0.055), k & 1 ? [250, 204, 21] : [249, 115, 22], 0.03, 22);
        }
      }
      // Scattered extra toy bricks in background
      addStuddedBrick(hit, p, v3(-0.82, -0.78, -0.54), v3(0.16, 0.075, 0.16), [37, 99, 235], 0.12, 23, true);
      addStuddedBrick(hit, p, v3(0.84, -0.78, -0.48), v3(0.16, 0.075, 0.16), [250, 204, 21], 0.12, 23, true);
      return hit;
    }
  };
}

/** 2. Brick Separator Rescue (橙色起件器掰开死锁2x4薄片 — Peak AFOL Insider Comedy!) */
export function buildBrickSeparatorScene(shotIndex, phase = 0.5) {
  const strain = shotIndex === 1 ? Math.sin(phase * Math.PI * 10) * 0.04 : 0;
  const sepDrop = shotIndex === 2 ? mix(0.95, -0.22, smoothstep(0, 0.72, phase)) : -0.22;
  const popped = shotIndex === 3;
  const popSplit = popped ? smoothstep(0, 0.65, phase) : 0;
  const footZones = [{ x: -0.32 + strain, z: 0.08, yaw: 0.24 }];

  return {
    cam: {
      ro: shotIndex === 1 ? v3(0.14, 0.32, 2.86) : v3(0.08, 0.36, 3.04),
      ta: v3(0.06, -0.02, 0.12),
      fov: 1.88,
      bgTop: shotIndex === 2 ? [254, 243, 199] : [186, 230, 253],
      bgBot: [248, 250, 252],
      floorY: -0.86,
      floorStyle: "studded_baseplate",
      floorColor1: [74, 184, 92],
      floorColor2: [66, 174, 84],
      studColor: [74, 184, 92],
      footZones
    },
    sceneFn: (p) => {
      const hit = new SceneHit();
      hit.merge(
        evalMinifigSDF(p, {
          pos: v3(-0.32 + strain, popped ? Math.abs(Math.sin(phase * Math.PI * 2)) * 0.18 : 0, 0.08),
          yaw: 0.28,
          waistPitch: shotIndex === 1 ? 0.26 : 0,
          armLPitch: shotIndex === 0 ? -0.75 : shotIndex === 1 ? -1.15 : shotIndex === 2 ? -0.55 : -2.35,
          armRPitch: shotIndex === 0 ? -0.75 : shotIndex === 1 ? -1.15 : shotIndex === 2 ? -1.10 : -2.35,
          expression: shotIndex === 0 ? "smirk" : shotIndex === 1 ? "angry" : shotIndex === 2 ? "shocked" : "grin",
          gazeX: shotIndex < 3 ? 0.55 : 0,
          gazeY: shotIndex === 2 ? 0.45 : -0.35,
          brows: shotIndex === 1 ? "furrowed" : shotIndex === 2 ? "raised" : "",
          theme: "smiley",
          handPropR: popped ? "separator" : null
        })
      );
      // Studded Build Pedestal on Right holding the IMPOSSIBLY STUCK 2x4 Blue + Yellow Plates!
      addStuddedBrick(hit, p, v3(0.46, -0.68, 0.24), v3(0.42, 0.18, 0.34), [226, 232, 240], 0.16, 30, false);
      // Bottom Royal Blue 2x4 Plate
      addStuddedBrick(hit, p, v3(0.46, -0.465, 0.24), v3(0.32, 0.032, 0.16), [29, 78, 216], 0.11, 31, popped);
      // Top Bright Yellow 2x4 Plate (stuck dead-tight on Shots 0-2, flies cleanly upward on Shot 3!)
      const topY = popped ? -0.39 + popSplit * 0.36 : -0.402;
      const topX = popped ? 0.46 + popSplit * 0.16 : 0.46;
      addStuddedBrick(hit, p, v3(topX, topY, 0.24), v3(0.32, 0.032, 0.16), [250, 204, 21], 0.11, 32, true);

      // Iconic Bright Orange Brick Separator descending in Shot 02 like Excalibur!
      if (shotIndex === 2) {
        addBrickSeparator(hit, p, v3(0.42, sepDrop, 0.28), -0.22, 1.12);
        // Golden halo glow studs around the descending separator!
        for (const ox of [-0.22, 0.0, 0.22]) {
          hit.add(sdSphere(sub3(p, v3(0.42 + ox, sepDrop + 0.28 + Math.sin(phase * 8 + ox) * 0.04, 0.20)), 0.045), [254, 240, 138], 0.03, 33);
        }
      }
      return hit;
    }
  };
}

/** 3. Stop-Motion Brick Ramen ASMR (乐高定格做饭 — #1 Viral Brickfilm Genre on YouTube/TikTok/Bilibili!) */
export function buildBrickRamenScene(shotIndex, phase = 0.5) {
  const chopAmt = shotIndex === 0 ? Math.abs(Math.sin(phase * Math.PI * 4)) : 0;
  const footZones = [];
  return {
    cam: {
      ro: shotIndex === 0 ? v3(0.26, 0.62, 2.58) : shotIndex === 1 ? v3(-0.22, 0.64, 2.66) : v3(0, 0.66, 2.74),
      ta: v3(0, 0.02, 0.26),
      fov: 1.88,
      bgTop: [254, 243, 199],
      bgBot: [255, 251, 235],
      floorY: -0.86,
      floorStyle: "checker_tile_bricks",
      floorColor1: [254, 249, 238],
      floorColor2: [214, 178, 138],
      studColor: [214, 178, 138],
      footZones
    },
    sceneFn: (p) => {
      const hit = new SceneHit();
      hit.merge(
        evalMinifigSDF(p, {
          pos: v3(0, 0.02, -0.14),
          yaw: shotIndex === 0 ? -0.14 : 0.08,
          armLPitch: shotIndex === 3 ? -1.15 : -0.78,
          armRPitch: shotIndex === 0 ? -0.92 - chopAmt * 0.52 : shotIndex === 3 ? -1.15 : -0.88,
          expression: shotIndex === 3 ? "grin" : shotIndex === 2 ? "shocked" : "smile",
          gazeX: shotIndex === 0 ? -0.25 : 0,
          gazeY: shotIndex < 3 ? -0.45 : 0.05,
          brows: shotIndex === 2 ? "raised" : "",
          theme: "chef",
          handPropR: shotIndex === 0 ? "cleaver" : null
        })
      );
      // Warm Brick Kitchen Wall + Hanging Pendant Lamps + Brick Menu Board
      addBrickWallBackdrop(hit, p, [254, 243, 199], [253, 230, 138]);
      const pm = sub3(p, v3(0.58, 0.62, -0.97));
      if (len3(pm) - 0.55 <= hit.d) {
        hit.add(sdRoundBox(pm, v3(0.36, 0.24, 0.024), 0.010), [146, 96, 56], 0.18, 19);
        hit.add(sdRoundBox(sub3(pm, v3(0, 0, 0.014)), v3(0.30, 0.18, 0.016), 0.008), [30, 41, 59], 0.24, 19);
      }
      // Studded Tabletop Kitchen Counter
      addStuddedBrick(hit, p, v3(0, -0.58, 0.44), v3(1.26, 0.24, 0.42), [180, 120, 74], 0.18, 40, false);
      addStuddedBrick(hit, p, v3(0, -0.32, 0.44), v3(1.30, 0.038, 0.44), [255, 251, 235], 0.14, 40, true);

      if (shotIndex === 0) {
        // Wooden Brick Cutting Board + Bright Orange Brick Carrot + Scattered 1x1 Round Carrot Stud Slices!
        addStuddedBrick(hit, p, v3(0, -0.25, 0.46), v3(0.46, 0.025, 0.26), [217, 164, 108], 0.18, 41, false);
        hit.add(sdTaperedCapsule(sub3(p, v3(-0.22, -0.18, 0.46)), v3(-0.14, 0, 0), v3(0.16, 0, 0), 0.032, 0.068), [249, 115, 22], 0.12, 42);
        // 1x1 Round Orange Brick Stud Slices popping across the board!
        for (const [sx, sz, sy] of [[0.14, 0.46, -0.20 + chopAmt * 0.06], [0.26, 0.42, -0.21], [0.34, 0.52, -0.21]]) {
          hit.add(sdRoundedCylinder(sub3(p, v3(sx, sy, sz)), 0.055, 0.008, 0.022), [249, 115, 22], 0.12, 42);
        }
      } else if (shotIndex === 1 || shotIndex === 2) {
        // Red Brick Ramen Pot over Glowing Trans-Orange Brick Burner Flame Cones + Trans-Blue Water Studs & Yellow Noodle Bricks!
        for (const fx of [-0.14, 0.0, 0.14]) {
          hit.add(sdTaperedCapsule(sub3(p, v3(fx, -0.26, 0.46)), v3(0, 0, 0), v3(0, 0.11 + Math.sin(phase * 12 + fx * 6) * 0.03, 0), 0.055, 0.012), [249, 115, 22], 0.03, 43);
        }
        const pp = sub3(p, v3(0, -0.08, 0.46));
        const dPot = Math.max(sdRoundedCylinder(pp, 0.28, 0.020, 0.14), -sdRoundedCylinder(sub3(pp, v3(0, 0.06, 0)), 0.23, 0.012, 0.11));
        hit.add(dPot, [220, 38, 38], 0.13, 44);
        // Translucent Blue 1x1 Water Studs + Yellow Brick Noodles bubbling inside!
        for (let k = 0; k < 5; k++) {
          const bx = -0.14 + k * 0.07;
          const by = shotIndex === 1 ? mix(0.32, 0.06, smoothstep(0, 0.8, phase)) : 0.07 + Math.sin(phase * 10 + k) * 0.04;
          hit.add(sdRoundedCylinder(sub3(pp, v3(bx, by, (k & 1) * 0.06 - 0.03)), 0.048, 0.008, 0.022), k & 1 ? [56, 189, 248] : [250, 204, 21], k & 1 ? 0.04 : 0.13, 45);
        }
        // White Brick Steam Studs rising in Shot 02!
        if (shotIndex === 2) {
          for (let k = 0; k < 3; k++) {
            const sy = 0.24 + ((phase * 0.45 + k * 0.18) % 0.45);
            hit.add(sdSphere(sub3(pp, v3(Math.sin(phase * 6 + k * 2) * 0.09, sy, 0)), 0.065), [255, 255, 255], 0.18, 46);
          }
        }
      } else {
        // Shot 03: Finished Glossy Black Brick Ramen Bowl with Yellow Noodles, White Egg Tile & Orange Carrot Studs!
        const pb = sub3(p, v3(0, -0.06, 0.48));
        const dBowl = Math.max(sdRoundedCylinder(pb, 0.28, 0.032, 0.13), -sdRoundedCylinder(sub3(pb, v3(0, 0.07, 0)), 0.23, 0.012, 0.10));
        hit.add(dBowl, [24, 28, 38], 0.12, 44);
        hit.add(sdRoundedCylinder(sub3(pb, v3(0, 0.06, 0)), 0.22, 0.008, 0.02), [245, 158, 11], 0.14, 45);
        hit.add(sdRoundBox(sub3(pb, v3(-0.07, 0.09, 0.02)), v3(0.08, 0.025, 0.08), 0.010), [250, 204, 21], 0.14, 45);
        hit.add(sdRoundedCylinder(sub3(pb, v3(0.09, 0.09, -0.02)), 0.068, 0.008, 0.022), [255, 255, 255], 0.12, 45);
        hit.add(sdRoundedCylinder(sub3(pb, v3(0.09, 0.112, -0.02)), 0.036, 0.006, 0.014), [249, 115, 22], 0.12, 45);
        // Brick Chopsticks resting across rim
        hit.add(sdTaperedCapsule(pb, v3(-0.32, 0.14, 0.12), v3(0.34, 0.14, 0.12), 0.018, 0.014), [180, 120, 74], 0.16, 45);
      }
      return hit;
    }
  };
}

/** 4. The Leftover Extra Piece Panic (说明书拼完赛车·桌角多出一块神秘积木!) */
export function buildLeftoverPieceScene(shotIndex, phase = 0.5) {
  const carStages = shotIndex === 0 ? 1 : shotIndex === 1 ? Math.min(4, 2 + Math.floor(phase * 3)) : 4;
  const footZones = [{ x: -0.46, z: 0.06, yaw: 0.34 }];
  return {
    cam: {
      ro: shotIndex === 3 ? v3(0.10, 0.30, 2.80) : v3(0.06, 0.38, 3.12),
      ta: shotIndex === 3 ? v3(0.02, 0.04, 0.14) : v3(0.04, 0.04, 0.06),
      fov: 1.88,
      bgTop: [125, 211, 252],
      bgBot: [241, 245, 249],
      floorY: -0.86,
      floorStyle: "studded_baseplate",
      floorColor1: [74, 184, 92],
      floorColor2: [66, 174, 84],
      studColor: [74, 184, 92],
      footZones
    },
    sceneFn: (p) => {
      const hit = new SceneHit();
      hit.merge(
        evalMinifigSDF(p, {
          pos: v3(-0.46, shotIndex === 2 ? Math.abs(Math.sin(phase * Math.PI * 2)) * 0.18 : 0, 0.06),
          yaw: 0.34,
          armLPitch: shotIndex === 2 ? -2.25 : -0.35,
          armRPitch: shotIndex === 2 ? -1.55 : shotIndex === 3 ? -1.10 : -0.88 - Math.sin(phase * Math.PI * 4) * 0.22,
          expression: shotIndex === 0 ? "smile" : shotIndex === 1 ? "smirk" : shotIndex === 2 ? "grin" : "shocked",
          gazeX: shotIndex === 3 ? 0.35 : 0.45,
          gazeY: shotIndex === 3 ? -0.35 : -0.25,
          brows: shotIndex === 3 ? "left-up-right-down" : "",
          theme: "builder",
          handPropR: shotIndex === 0 ? "wrench" : shotIndex === 1 ? "brick_2x2" : shotIndex === 3 ? "brick_1x2_cyan" : "flag"
        })
      );
      // Printed Brick Instruction Booklet on the green studded baseplate!
      addInstructionBooklet(hit, p, v3(-0.42, -0.78, 0.68));
      // Brick-Built Red & White Sports Car assembling in crisp stop-motion stages!
      addBrickSportsCar(hit, p, v3(0.42, -0.52, -0.02), carStages);
      // Shot 02-03: The Mysterious Leftover Cyan 1x2 Brick sitting right in front!
      if (shotIndex === 2) {
        addStuddedBrick(hit, p, v3(0.06, -0.78, 0.62), v3(0.15, 0.072, 0.085), [14, 165, 233], 0.11, 48, true);
      }
      return hit;
    }
  };
}

/** 5. 1979 Classic Space Crater Mission ("SPACESHIP!!" — Pure AFOL Heritage!) */
export function buildClassicSpaceScene(shotIndex, phase = 0.5) {
  const hopY = shotIndex === 0 ? Math.sin(phase * Math.PI) * 0.32 : 0;
  const runSwing = Math.sin(phase * Math.PI * 2) * 0.52;
  const shipLift = shotIndex === 3 ? smoothstep(0.1, 0.95, phase) * 0.68 : 0;
  const footZones = shotIndex === 0 || shotIndex === 1 || shotIndex === 2 ? [{ x: -0.44, z: 0.14, yaw: 0.32 }] : [];

  return {
    cam: {
      ro: shotIndex === 3 ? v3(0.22, 0.42, 3.25) : v3(-0.22, 0.38, 3.02),
      ta: v3(0.05, 0.06 + shipLift * 0.35, 0),
      fov: 1.88,
      skyMode: "space",
      bgTop: [10, 16, 38],
      bgBot: [28, 38, 68],
      floorY: -0.86,
      floorStyle: "space_crater_plate",
      floorColor1: [176, 186, 200],
      floorColor2: [162, 174, 190],
      studColor: [186, 196, 210],
      bounceColor: [148, 163, 184],
      footZones
    },
    sceneFn: (p) => {
      const hit = new SceneHit();
      hit.merge(
        evalMinifigSDF(p, {
          pos: v3(-0.44, hopY, 0.14),
          yaw: 0.32,
          armLPitch: shotIndex >= 2 ? -2.35 : runSwing,
          armRPitch: shotIndex === 1 ? -1.10 : shotIndex >= 2 ? -2.35 : -runSwing,
          legLPitch: shotIndex === 0 ? -runSwing : 0,
          legRPitch: shotIndex === 0 ? runSwing : 0,
          expression: shotIndex === 1 ? "shocked" : shotIndex >= 2 ? "grin" : "smile",
          gazeX: shotIndex < 3 ? 0.55 : 0.35,
          gazeY: shotIndex === 3 ? 0.45 : -0.15,
          theme: "spaceman",
          handPropR: shotIndex === 1 ? "crystal" : shotIndex === 0 ? "wrench" : null
        })
      );
      // Classic Space Moon Radar Tower in background
      const pb = sub3(p, v3(-0.98, -0.25, -0.92));
      if (len3(pb) - 0.85 <= hit.d) {
        addStuddedBrick(hit, pb, v3(0, -0.45, 0), v3(0.28, 0.16, 0.26), [29, 78, 216], 0.14, 33, true);
        hit.add(sdRoundedCylinder(sub3(pb, v3(0, 0.05, 0)), 0.042, 0.008, 0.34), [203, 213, 225], 0.14, 33);
        hit.add(sdSphere(sub3(pb, v3(0, 0.41, 0)), 0.068), [239, 68, 68], 0.03, 33);
      }
      if (shotIndex < 2) {
        // Scattered Classic Space bricks & glowing crystal before speed-build!
        addStuddedBrick(hit, p, v3(0.46, -0.74, 0.08), v3(0.28, 0.10, 0.26), [29, 78, 216], 0.13, 60, true);
        addStuddedBrick(hit, p, v3(0.76, -0.76, -0.34), v3(0.24, 0.08, 0.22), [203, 213, 225], 0.14, 61, true);
        hit.add(sdTaperedCapsule(sub3(p, v3(0.46, -0.60, 0.10)), v3(0, 0, 0), v3(0.02, 0.30, 0), 0.075, 0.012), [56, 189, 248], 0.03, 62);
      } else {
        // Completed 1979 Classic Space Blue & Gray Wing-Jet Spaceship with Trans-Yellow Canopy!
        addClassicSpaceShip(hit, p, v3(0.36, -0.38 + shipLift, 0.16), phase, shotIndex === 3);
      }
      return hit;
    }
  };
}

/** 6. Castle Drawbridge & Brick Dragon Siege (中世纪骑士+盾牌+投石机战积木龙!) */
export function buildCastleDragonScene(shotIndex, phase = 0.5) {
  const slashPitch = shotIndex === 1 ? -1.25 - Math.sin(phase * Math.PI * 2) * 0.32 : shotIndex === 3 ? -2.25 : -0.92;
  const boulderT = shotIndex === 2 ? smoothstep(0.05, 0.90, phase) : 0;
  const footZones = [{ x: -0.56, z: 0.12, yaw: 0.42 }];

  return {
    cam: {
      ro: shotIndex === 1 ? v3(0.10, 0.36, 3.12) : v3(0.14, 0.42, 3.32),
      ta: v3(0.02, 0.08, 0),
      fov: 1.88,
      skyMode: "volcanic",
      bgTop: [42, 22, 38],
      bgBot: [154, 52, 18],
      floorY: -1.04,
      floorStyle: "lava_studs",
      phase,
      floorColor1: [249, 115, 22],
      floorColor2: [220, 38, 38],
      studColor: [249, 115, 22],
      bounceColor: [251, 146, 60],
      footZones
    },
    sceneFn: (p) => {
      const hit = new SceneHit();
      hit.merge(
        evalMinifigSDF(p, {
          pos: v3(-0.56, 0, 0.12),
          yaw: 0.42,
          armLPitch: -0.82,
          armRPitch: slashPitch,
          expression: shotIndex === 0 ? "shocked" : shotIndex === 3 ? "grin" : "angry",
          gazeX: 0.55,
          gazeY: 0.12,
          theme: "knight",
          handPropL: "shield",
          handPropR: "sword"
        })
      );
      // Studded Stone Brick Castle Bridge over Lava Studs
      addStuddedBrick(hit, p, v3(0, -0.94, 0.10), v3(1.55, 0.085, 0.52), [148, 163, 184], 0.18, 90, true);
      // Medieval Brick Battlement Gate + Glowing Trans-Orange Wall Torches!
      if (p.z - (-0.65) <= hit.d) {
        addStuddedBrick(hit, p, v3(-0.98, 0.10, -0.98), v3(0.32, 0.96, 0.28), [100, 116, 139], 0.20, 91, true);
        addStuddedBrick(hit, p, v3(0.98, 0.10, -0.98), v3(0.32, 0.96, 0.28), [100, 116, 139], 0.20, 91, true);
        addStuddedBrick(hit, p, v3(0, 0.88, -0.98), v3(1.25, 0.18, 0.26), [100, 116, 139], 0.20, 91, true);
        for (const tx of [-0.62, 0.62]) {
          hit.add(sdRoundedCylinder(sub3(p, v3(tx, 0.30, -0.78)), 0.032, 0.008, 0.10), [120, 72, 42], 0.22, 91);
          hit.add(sdSphere(sub3(p, v3(tx, 0.44 + Math.sin(phase * 12 + tx) * 0.02, -0.78)), 0.068), [249, 115, 22], 0.03, 92);
        }
      }
      // Flying 2x2 Round Gray Brick Catapult Boulder bonking the dragon in Shot 02!
      if (shotIndex === 2) {
        const bx = mix(-0.42, 0.46, boulderT);
        const by = 0.06 + Math.sin(boulderT * Math.PI) * 0.48;
        hit.add(sdSphere(sub3(p, v3(bx, by, 0.14)), 0.13), [148, 163, 184], 0.18, 93);
      }
      // Rebuilt Brick-Built Castle Dragon facing LEFT toward the Knight!
      const dragX = shotIndex === 3 ? 0.86 + phase * 0.48 : 0.50;
      const dragY = shotIndex === 3 ? 0.58 + phase * 0.35 : 0.16 + Math.sin(phase * Math.PI * 4) * 0.07;
      addBrickDragonFacingLeft(hit, p, v3(dragX, dragY, 0.06), phase, 1.02, shotIndex < 3);
      return hit;
    }
  };
}

// ---------- Declarative Custom Episode Builder (--spec <episode.json>) ----------
function vecFromArr(arr, def = v3(0, 0, 0)) {
  return Array.isArray(arr) && arr.length >= 3 ? v3(Number(arr[0]) || 0, Number(arr[1]) || 0, Number(arr[2]) || 0) : def;
}
function lerpVec(a, b, t) {
  return v3(mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t));
}

function mapArchetypeTo3DTheme(archetype = "", explicit = "") {
  if (explicit) return explicit;
  const k = String(archetype || "").toLowerCase();
  if (k.includes("smiley")) return "smiley";
  if (k.includes("space")) return "spaceman";
  if (k.includes("chef") || k.includes("ramen") || k.includes("bakery")) return "chef";
  if (k.includes("officer") || k.includes("police")) return "officer";
  if (k.includes("robber") || k.includes("skater")) return "robber";
  if (k.includes("knight") || k.includes("castle")) return "knight";
  if (k.includes("fire")) return "firefighter";
  if (k.includes("zombie")) return "zombie";
  if (k.includes("pajama") || k.includes("sleepy")) return "pajama";
  if (k.includes("commuter")) return "commuter";
  if (k.includes("builder")) return "builder";
  return "builder";
}

function addDeclarativeBackdrop(hit, p, backdrop = "studio", phase = 0.5) {
  if (backdrop === "build_table") {
    // Authentic AFOL Brick-Building Studio Workbench!
    addBrickWallBackdrop(hit, p, [246, 226, 196], [214, 186, 150]);
    // Wall storage bins shelf in background
    const ps = sub3(p, v3(0, 0.72, -0.94));
    if (len3(ps) - 1.35 <= hit.d) {
      addStuddedBrick(hit, ps, v3(0, -0.06, 0), v3(1.18, 0.032, 0.14), [180, 120, 74], 0.18, 19, false);
      addStuddedBrick(hit, ps, v3(-0.76, 0.08, 0.02), v3(0.22, 0.10, 0.11), [220, 38, 38], 0.14, 19, true);
      addStuddedBrick(hit, ps, v3(-0.24, 0.08, 0.02), v3(0.22, 0.10, 0.11), [250, 204, 21], 0.14, 19, true);
      addStuddedBrick(hit, ps, v3(0.28, 0.08, 0.02), v3(0.22, 0.10, 0.11), [29, 78, 216], 0.14, 19, true);
      addStuddedBrick(hit, ps, v3(0.78, 0.08, 0.02), v3(0.20, 0.10, 0.11), [34, 197, 94], 0.14, 19, true);
    }
    // Foreground Green Studded Build Table + Almost-Finished Brick Micro-Rocket missing its cyan nose cone!
    addStuddedBrick(hit, p, v3(0, -0.58, 0.44), v3(1.38, 0.24, 0.42), [148, 163, 184], 0.18, 40, false);
    addStuddedBrick(hit, p, v3(0, -0.32, 0.44), v3(1.42, 0.038, 0.44), [74, 184, 92], 0.14, 40, true);
    // Almost-finished white & red Brick Micro-Rocket on left of workbench (flat top missing its final cyan brick!)
    addStuddedBrick(hit, p, v3(-0.76, -0.18, 0.46), v3(0.18, 0.10, 0.16), [220, 38, 38], 0.13, 41, false);
    addStuddedBrick(hit, p, v3(-0.76, 0.02, 0.46), v3(0.14, 0.11, 0.14), [248, 250, 252], 0.13, 41, true);
  } else if (backdrop === "bedroom") {
    addBrickWallBackdrop(hit, p, [219, 234, 254], [241, 245, 249]);
  } else if (backdrop === "kitchen") {
    addBrickWallBackdrop(hit, p, [254, 243, 199], [253, 230, 138]);
  } else if (backdrop === "castle_bridge") {
    addStuddedBrick(hit, p, v3(0, -0.94, 0.08), v3(1.55, 0.085, 0.52), [148, 163, 184], 0.18, 90, true);
  }
}

function addDeclarativeProp(hit, p, prop = {}, phase = 0.5) {
  if (prop.visiblePhase) {
    const [a, b] = prop.visiblePhase;
    if (phase < a || phase > b) return;
  }
  const p0 = vecFromArr(prop.pos, v3(0, -0.22, 0.46));
  const p1 = prop.moveTo ? vecFromArr(prop.moveTo, p0) : p0;
  const center = lerpVec(p0, p1, smoothstep(0, 1, phase));
  const s0 = Number(prop.scale ?? 1.0);
  const s1 = Number(prop.scaleTo ?? s0);
  const sMul = mix(s0, s1, phase);
  const t = String(prop.type || "brick").toLowerCase();

  if (t === "brick_separator") {
    addBrickSeparator(hit, p, center, prop.tilt || 0, sMul);
  } else if (t === "brick_dragon") {
    addBrickDragonFacingLeft(hit, p, center, phase, sMul, prop.fire !== false);
  } else if (t === "sports_car") {
    addBrickSportsCar(hit, p, center, prop.stages || 4);
  } else if (t === "instruction_booklet") {
    addInstructionBooklet(hit, p, center);
  } else if (t === "brick_duck") {
    const qd = mul3(sub3(p, center), 1 / sMul);
    addStuddedBrick(hit, qd, v3(0, 0, 0), v3(0.14, 0.08, 0.16), [250, 204, 21], 0.13, 55, false);
    addStuddedBrick(hit, qd, v3(0, 0.14, 0.06), v3(0.10, 0.075, 0.10), [250, 204, 21], 0.13, 55, !prop.hasCyanCap);
    hit.add(sdRoundBox(sub3(qd, v3(0, 0.13, 0.19)), v3(0.075, 0.032, 0.065), 0.008) * sMul, [249, 115, 22], 0.13, 55);
    if (prop.hasCyanCap) {
      addStuddedBrick(hit, qd, v3(0, 0.26, 0.06), v3(0.11, 0.055, 0.11), [14, 165, 233], 0.10, 56, true);
    }
  } else {
    const sz = vecFromArr(prop.size, v3(0.16, 0.08, 0.16));
    const col = Array.isArray(prop.color) ? prop.color : [14, 165, 233];
    addStuddedBrick(hit, p, center, mul3(sz, sMul), col, prop.roughness ?? 0.11, 94, prop.studs !== false);
  }
}

// ---------- Episode performance: time-based motion, acting layer, bounce ----------

/**
 * Joint convention of the episode engine. The motion code below, the acting layer (acting.mjs)
 * and the bounce track (spring_motion.mjs) share one convention with the other renderers of
 * this skill family: a positive arm or leg pitch swings the limb FORWARD (arms up in front, a
 * seated leg out in front). evalMinifigSDF predates that and turns the other way, so
 * toMinifigPose() flips the four limb pitches on the way into the SDF. Waist, head and body
 * pitch keep their signs.
 */
export const MINIFIG_HEAD_Y = 0.625;
const MINIFIG_HEAD_RA = 0.214;
const MINIFIG_HEAD_H = 0.2;
/**
 * cinema_rig.mjs frames a figure whose head sits 0.065 higher; the rig aims at each minifig's
 * mark shifted by this, so every shot size puts the minifig face on the same lines.
 */
export const MINIFIG_FRAME_DY = -0.065;

export function toMinifigPose(mot = {}) {
  return {
    ...mot,
    armLPitch: -(Number(mot.armLPitch) || 0),
    armRPitch: -(Number(mot.armRPitch) || 0),
    legLPitch: -(Number(mot.legLPitch) || 0),
    legRPitch: -(Number(mot.legRPitch) || 0)
  };
}

// Minifig legs are short: their steps come quicker than a tall figure's.
const CYCLE_HZ = { walk: 1.1, run: 1.6, sprint: 2.0, push_cart: 0.9, zombie_walk: 0.6, waddle: 1.4 };

/**
 * Resolve one actor's pose at a moment of the shot (episode convention, see toMinifigPose).
 * phase: 0..1 through the shot (eased one-shot actions); tSec: seconds since the shot started
 * (cycles, breathing, blinks and the acting layer run on it). Without tSec the pose is the
 * phase-only still used by legacy callers.
 */
function resolveActorMotion(actor = {}, phase = 0.5, tSec = null, shotCtx = null) {
  const timeBased = tSec !== null && tSec !== undefined && Number.isFinite(Number(tSec));
  const t = timeBased ? Number(tSec) * clamp(Number(actor.slowmo ?? 1) || 1, 0.1, 2) : 0;
  const seed = hash01(actor.castId || actor.id || "actor");
  const moveWin = Array.isArray(actor.moveWindow) ? actor.moveWindow : [0, 1];
  const moveU = clamp((phase - Number(moveWin[0] || 0)) / Math.max(0.05, Number(moveWin[1] ?? 1) - Number(moveWin[0] || 0)), 0, 1);
  const pStart = vecFromArr(actor.fromPos || actor.pos, v3(0, 0, 0));
  const pEnd = vecFromArr(actor.toPos || actor.pos, pStart);
  const travel = len3(sub3(pEnd, pStart));
  const moveS = smoothstep(0, 1, moveU);
  let pos = lerpVec(pStart, pEnd, moveS);
  if (Array.isArray(actor.viaPos)) {
    // A curved walk that passes through viaPos halfway: around someone, not through them.
    const via = vecFromArr(actor.viaPos, pos);
    const ctrl = sub3(mul3(via, 2), mul3(add3(pStart, pEnd), 0.5));
    pos = add3(add3(mul3(pStart, (1 - moveS) * (1 - moveS)), mul3(ctrl, 2 * moveS * (1 - moveS))), mul3(pEnd, moveS * moveS));
  }
  const yaw = mix(Number(actor.fromYaw ?? actor.yaw ?? 0), Number(actor.toYaw ?? actor.yaw ?? 0), smoothstep(0, 1, phase));
  let roll = mix(Number(actor.fromRoll ?? actor.roll ?? 0), Number(actor.toRoll ?? actor.roll ?? 0), smoothstep(0, 1, phase));
  let waistPitch = Number(actor.waistPitch) || 0;
  let headYaw = Number(actor.headYaw) || 0;
  let headPitch = Number(actor.headPitch) || 0;
  let bodyPitch = Number(actor.bodyPitch) || 0;
  // Minifig arms rest a little forward of the torso.
  let armLPitch = 0.1;
  let armRPitch = 0.14;
  let legLPitch = 0;
  let legRPitch = 0;

  let pose = actor.pose || "idle";
  // An idle actor that is told to travel walks there instead of gliding.
  const moving = travel > 0.15 && moveU > 0 && moveU < 1;
  if (pose === "idle" && moving) pose = travel / Math.max(0.3, Number(moveWin[1] ?? 1) - Number(moveWin[0] || 0)) > 1.6 ? "run" : "walk";
  const cycHz = CYCLE_HZ[pose] || 1.0;
  const cyc = timeBased ? Math.sin(2 * Math.PI * cycHz * t + seed * 6.28) : Math.sin(phase * Math.PI * 4);
  if (pose === "walk" || pose === "run" || pose === "sprint" || pose === "waddle") {
    const amp = pose === "walk" ? 0.45 : pose === "waddle" ? 0.3 : 0.72;
    armLPitch = cyc * amp;
    armRPitch = -cyc * amp;
    legLPitch = -cyc * amp;
    legRPitch = cyc * amp;
    if (pose === "waddle") roll += cyc * 0.08;
    // Brickfilm walk: the figure bobs a little on every step.
    if (timeBased) pos.y += Math.abs(cyc) * (pose === "walk" || pose === "waddle" ? 0.025 : 0.05);
  } else if (pose === "jump" || pose === "hop") {
    pos.y += Math.sin(phase * Math.PI) * 0.38;
    armLPitch = 0.85;
    armRPitch = -0.65;
    legLPitch = -0.45;
    legRPitch = 0.45;
  } else if (pose === "cheer") {
    armLPitch = 2.38;
    armRPitch = 2.38;
    pos.y += Math.abs(timeBased ? Math.sin(2 * Math.PI * 1.1 * t) : Math.sin(phase * Math.PI * 2)) * 0.12;
  } else if (pose === "wave" || pose === "swat") {
    armRPitch = 1.95 + (timeBased ? Math.sin(2 * Math.PI * 1.7 * t) : Math.sin(phase * Math.PI * 6)) * 0.38;
  } else if (pose === "reach") {
    const u = smoothstep(0, 1, phase);
    waistPitch += 0.22 * u;
    armRPitch = mix(0.65, 1.35, u);
    armLPitch = 0.45;
  } else if (pose === "slump") {
    const u = smoothstep(0.05, 0.7, phase);
    waistPitch += mix(0.15, 0.92, u);
    armLPitch = 0.45;
    armRPitch = 0.45;
  } else if (pose === "present") {
    armLPitch = 0.25;
    armRPitch = 1.12;
  } else if (pose === "build" || pose === "snap") {
    // Pressing bricks together on the table: both claws forward, short pushes.
    const push = timeBased ? Math.max(0, Math.sin(2 * Math.PI * 1.6 * t + seed * 4)) : Math.abs(Math.sin(phase * Math.PI * 4));
    waistPitch += 0.16;
    armLPitch = 1.05 + push * 0.18;
    armRPitch = 1.12 + push * 0.24;
    headPitch += 0.12;
  } else if (pose === "slam") {
    const u = smoothstep(0.1, 0.7, phase);
    armRPitch = mix(2.1, 0.85, u);
    waistPitch += u * 0.22;
  } else if (pose === "pour") {
    armRPitch = 1.15 + Math.sin(phase * Math.PI) * 0.18;
    armLPitch = 0.55;
  } else if (pose === "recoil") {
    const u = smoothstep(0.05, 0.6, phase);
    waistPitch += -0.24 * u;
    armLPitch = 1.35 * u;
    armRPitch = 1.25 * u;
  } else if (pose === "sit") {
    pos.y -= 0.16;
    legLPitch = 1.48;
    legRPitch = 1.48;
    armLPitch = 0.28;
    armRPitch = 0.28;
  } else if (pose === "push_cart") {
    armLPitch = 1.25;
    armRPitch = 1.25;
    legLPitch = -cyc * 0.55;
    legRPitch = cyc * 0.55;
  } else if (pose === "zombie_walk") {
    armLPitch = 1.48;
    armRPitch = 1.48;
    legLPitch = -cyc * 0.35;
    legRPitch = cyc * 0.35;
  } else if (pose === "hang") {
    const sw = (timeBased ? Math.sin(2 * Math.PI * 0.45 * t + seed * 6.28) : Math.sin(phase * Math.PI * 2)) * 0.14;
    pos.y += 0.3;
    roll += sw;
    armRPitch = 3.05;
    armLPitch = 3.05;
  } else if (pose === "fall_rigid") {
    // A minifig falls like a plank: stiff, arms up.
    const u = smoothstep(0, 1, phase);
    pos.y = mix(pos.y + 0.32, pos.y - 0.38, u);
    waistPitch += -0.3 * u;
    roll += 0.42 * u;
    armLPitch = 2.1;
    armRPitch = 2.1;
  } else if (pose === "faceplant") {
    const u = smoothstep(0.05, 0.65, phase);
    return { pos, yaw, roll, bodyPitch: mix(0.28, 1.48, u), waistPitch: 0, headYaw, headPitch, armLPitch: 0.45, armRPitch: 0.45, legLPitch: 0, legRPitch: 0, blink: 0, mouth: 0, expressionOverride: null };
  } else if (pose === "headdesk") {
    // Face-first onto the tabletop: the legs stay planted, the body folds at the waist, the arms
    // flop forward across the bricks, and the torso gives one small rebound on impact.
    const u = smoothstep(0.05, 0.48, phase);
    const rebound = Math.sin(clamp((phase - 0.48) / 0.22, 0, 1) * Math.PI) * 0.07;
    return { pos, yaw, roll, bodyPitch: 0, waistPitch: mix(0.12, 1.38, u) - rebound, headYaw: 0, headPitch: 0.1 * u, armLPitch: mix(0.4, 2.55, u), armRPitch: mix(0.4, 2.45, u), legLPitch: 0, legRPitch: 0, blink: 0, mouth: 0, expressionOverride: null };
  } else if (pose === "plank_fall") {
    roll = smoothstep(0.05, 0.7, phase) * 1.48;
  } else if (pose === "head_turn") {
    // A minifig head turns on its neck stud.
    headYaw = mix(0, Number(actor.targetHeadYaw ?? 0.68), smoothstep(0.1, 0.75, phase));
  } else if (pose === "sword_slash") {
    armRPitch = 1.28 + Math.sin(phase * Math.PI * 2) * 0.32;
  }

  // Secondary "alive" motion so no frame is a frozen still: breathing, weight shift, micro head
  // movement and blinks. Skipped for poses that are mid-fall.
  let blink = 0;
  if (timeBased && actor.life !== false) {
    const calmPose = !["faceplant", "headdesk", "plank_fall", "fall_rigid"].includes(pose);
    if (calmPose) {
      const breathe = Math.sin(2 * Math.PI * 0.32 * t + seed * 6.28);
      pos.y += breathe * 0.006;
      armLPitch += breathe * 0.025;
      armRPitch -= breathe * 0.02;
      if (pose === "idle" && actor.headYaw === undefined) {
        headYaw += Math.sin(2 * Math.PI * 0.21 * t + seed * 3.1) * 0.045;
        headPitch += Math.sin(2 * Math.PI * 0.17 * t + seed * 5.3) * 0.02;
      }
    }
    const blinkPeriod = 2.6 + seed * 1.9;
    if ((t + seed * 7) % blinkPeriod < 0.11) blink = 1;
  }

  const exprAt = clamp(Number(actor.expressionAt ?? 0.5), 0, 1);
  const expressionOverride = actor.expressionTo && phase >= exprAt ? actor.expressionTo : null;

  const mot = {
    pos,
    yaw,
    roll,
    bodyPitch,
    waistPitch,
    headYaw,
    headPitch,
    headRoll: Number(actor.headRoll) || 0,
    armLPitch,
    armRPitch,
    armLRoll: 0,
    armRRoll: 0,
    legLPitch,
    legRPitch,
    blink,
    mouth: 0,
    expressionOverride
  };
  if (timeBased) {
    // The camera frames the actor's mark, not the bounce of the performance on top of it.
    mot.framePos = v3(pos.x, pos.y, pos.z);
    mot.__moving = moving;
    perform(mot, actor, { t, tRaw: Number(tSec), phase, seed, dur: shotCtx?.dur, speech: shotCtx?.speech });
    delete mot.__moving;
  }
  return mot;
}

/**
 * How performers move between poses.
 * smooth: the eased curves of the acting layer as they are (the default);
 * bounce: pose to pose, a fast travel that lands on a spring (overshoot, one swing back, hold).
 */
export const MOTION_STYLES = ["smooth", "bounce"];
export const DEFAULT_MOTION = "smooth";
export function resolveMotionStyle(spec = {}, cliMotion = null) {
  const raw = String(cliMotion || (spec && spec.motion) || "").toLowerCase();
  return MOTION_STYLES.includes(raw) ? raw : DEFAULT_MOTION;
}

// Falls and frozen poses stop dead: no spring on plastic hitting the table.
const BOUNCE_SKIP_POSES = new Set(["faceplant", "headdesk", "plank_fall", "fall_rigid", "hang"]);
// A gait is a cycle, not a pose change: arms and legs keep their swing, the head and torso bounce.
const BOUNCE_GAIT_POSES = new Set(["walk", "run", "sprint", "waddle", "push_cart", "zombie_walk"]);
const BOUNCE_GAIT_CHANNELS = Object.fromEntries(["roll", "waistPitch", "headYaw", "headPitch", "headRoll"].map((k) => [k, BOUNCE_CHANNELS[k]]));
const BOUNCE_TRACKS = new WeakMap();

/** Flat numbers of a motion record, the way the bounce track reads them. Height is left alone: a hop is a ballistic arc, not a pose. */
function motionChannels(mot) {
  const rec = {};
  for (const k of Object.keys(BOUNCE_CHANNELS)) rec[k] = Number(mot[k]) || 0;
  return rec;
}

function actorBounces(actor = {}) {
  if (actor.motion === "smooth" || actor.bounce === false || actor.acting === false) return false;
  return !BOUNCE_SKIP_POSES.has(String(actor.pose || "idle"));
}

/** The bounce track of one actor in one shot, sampled once and kept (a pure function of the shot). */
function bounceTrackFor(actor, actorIdx, shotCtx) {
  const dur = Number(shotCtx.dur) || 3;
  const owner = shotCtx.shot && typeof shotCtx.shot === "object" ? shotCtx.shot : actor;
  let perShot = BOUNCE_TRACKS.get(owner);
  if (!perShot || perShot.dur !== dur) {
    perShot = { dur, tracks: new Map() };
    BOUNCE_TRACKS.set(owner, perShot);
  }
  const key = `${actorIdx}:${actor.castId || actor.id || ""}:${actor.pose || "idle"}`;
  let track = perShot.tracks.get(key);
  if (!track) {
    const pStart = vecFromArr(actor.fromPos || actor.pos, v3(0, 0, 0));
    const pEnd = vecFromArr(actor.toPos || actor.pos, pStart);
    const gait = BOUNCE_GAIT_POSES.has(String(actor.pose || "idle")) || len3(sub3(pEnd, pStart)) > 0.15;
    const amount = clamp(Number(actor.bounce ?? shotCtx.bounce ?? 1), 0, 1);
    track = buildBounceTrack((t) => motionChannels(resolveActorMotion(actor, clamp(t / dur, 0, 1), t, shotCtx)), dur, {
      channels: gait ? BOUNCE_GAIT_CHANNELS : BOUNCE_CHANNELS,
      amount: Number.isFinite(amount) ? amount : 1
    });
    perShot.tracks.set(key, track);
  }
  return track;
}

/** resolveActorMotion in the episode's motion style. */
function resolveActorMotionStyled(actor = {}, phase = 0.5, tSec = null, shotCtx = null, actorIdx = 0) {
  const mot = resolveActorMotion(actor, phase, tSec, shotCtx);
  if (!shotCtx || shotCtx.motion !== "bounce" || tSec === null || tSec === undefined || !Number.isFinite(Number(tSec))) return mot;
  if (!actorBounces(actor)) return mot;
  const rec = bounceTrackFor(actor, actorIdx, shotCtx).at(Number(tSec));
  for (const [k, v] of Object.entries(rec)) mot[k] = v;
  return mot;
}

/**
 * One actor's pose at tSec seconds into a shot, in the episode's motion style (or opts.motion),
 * in the episode convention (positive limb pitch = forward). For tools and tests.
 */
export function sampleActorMotion(specData = {}, shotIdx = 0, actorIdx = 0, tSec = 0, opts = {}) {
  const shot = (Array.isArray(specData.shots) ? specData.shots : [])[shotIdx] || {};
  const actor = (Array.isArray(shot.actors) ? shot.actors : [])[actorIdx];
  if (!actor) return null;
  const dur = Number(computeEpisodeTimingPlan(specData).shotDurations[shotIdx]) || 3;
  const shotCtx = { dur, speech: speakingWindows(shot, dur), motion: resolveMotionStyle(specData, opts.motion), shot };
  return resolveActorMotionStyled(actor, clamp(Number(tSec) / dur, 0, 1), Number(tSec), shotCtx, actorIdx);
}

/**
 * How much moves in the first moments of an episode, read from the poses the renderer will
 * draw (not from the words of the spec). Returns
 * { seconds, travel (body heights the farthest-moving performer covers), limb (largest joint
 *   swing, radians), mover (cast id), cameraMove (name or null), cuts, shots }.
 */
export function measureOpeningMotion(specData = {}, opts = {}) {
  const seconds = Math.max(0.2, Number(opts.seconds) || 1);
  const shots = Array.isArray(specData.shots) ? specData.shots : [];
  const out = { seconds, travel: 0, limb: 0, mover: null, cameraMove: null, cuts: 0, shots: 0 };
  if (!shots.length) return out;
  const { shotDurations } = computeEpisodeTimingPlan(specData);
  const motion = resolveMotionStyle(specData);
  const height = MINIFIG_HEAD_Y * 2;
  const limbKeys = ["bodyPitch", "waistPitch", "roll", "headYaw", "headPitch", "armLPitch", "armRPitch", "legLPitch", "legRPitch"];
  const best = new Map();
  let start = 0;
  for (let s = 0; s < shots.length && start < seconds; s += 1) {
    const shot = shots[s] || {};
    const dur = Number(shotDurations[s]) || 3;
    const span = Math.min(dur, seconds - start);
    out.shots += 1;
    if (s > 0) out.cuts += 1;
    const camSpec = shot.camera && typeof shot.camera === "object" ? shot.camera : {};
    const shakeAt = Number(camSpec.shakeAt ?? 0) * dur;
    const legacyMove = ["push_in", "pull_out", "side_track", "fall_follow"].includes(camSpec.preset) ? camSpec.preset : null;
    const camMove = camSpec.move && camSpec.move !== "static" ? String(camSpec.move) : legacyMove || (Number(camSpec.shake) > 0 && shakeAt < span ? "shake" : null);
    if (camMove && !out.cameraMove) out.cameraMove = camMove;
    const shotCtx = { dur, speech: speakingWindows(shot, dur), motion, shot };
    const steps = Math.max(2, Math.round(span * 24));
    (Array.isArray(shot.actors) ? shot.actors : []).forEach((ac, idx) => {
      if (!ac || typeof ac !== "object") return;
      const id = String(ac.castId || ac.id || `actor_${idx}`);
      const acc = best.get(id) || { travel: 0, limb: 0 };
      let prev = null;
      const lo = {};
      const hi = {};
      for (let i = 0; i <= steps; i += 1) {
        const t = (span * i) / steps;
        const m = resolveActorMotionStyled(ac, clamp(t / dur, 0, 1), t, shotCtx, idx);
        if (prev) acc.travel += len3(sub3(m.pos, prev)) / height;
        prev = v3(m.pos.x, m.pos.y, m.pos.z);
        for (const k of limbKeys) {
          const v = Number(m[k]) || 0;
          lo[k] = Math.min(lo[k] ?? v, v);
          hi[k] = Math.max(hi[k] ?? v, v);
        }
      }
      for (const k of limbKeys) acc.limb = Math.max(acc.limb, hi[k] - lo[k]);
      best.set(id, acc);
    });
    start += dur;
  }
  for (const [id, acc] of best) {
    if (acc.travel + acc.limb > out.travel + out.limb) out.mover = id;
    out.travel = Math.max(out.travel, acc.travel);
    out.limb = Math.max(out.limb, acc.limb);
  }
  out.travel = Math.round(out.travel * 100) / 100;
  out.limb = Math.round(out.limb * 100) / 100;
  return out;
}

function resolveDeclarativeCamera(shot = {}, backdrop = "studio", phase = 0.5) {
  const camSpec = shot.camera && typeof shot.camera === "object" ? shot.camera : { preset: shot.cameraPreset || "medium" };
  const preset = camSpec.preset || "medium";
  let ro = v3(0, 0.38, 3.25);
  let ta = v3(0, 0.08, 0.08);
  let fov = Number(camSpec.fov) || 1.82;
  const rawPhase = phase;
  // Preset moves ease in and out like a slider on a brickfilm set instead of starting abruptly.
  phase = ease(camSpec.ease || "inOut", phase);

  if (preset === "close_up") {
    ro = v3(0, 0.44, 2.48);
    ta = v3(0, 0.2, 0.1);
  } else if (preset === "push_in") {
    ro = lerpVec(v3(0, 0.44, 3.38), v3(0, 0.4, 2.86), phase);
    ta = v3(0, 0.12, 0.12);
  } else if (preset === "pull_out") {
    ro = lerpVec(v3(0, 0.4, 2.82), v3(0, 0.44, 3.48), phase);
    ta = v3(0, 0.1, 0.08);
  } else if (preset === "wide_two_shot") {
    ro = v3(0, 0.42, 3.48);
    ta = v3(0, 0.08, 0.1);
  } else if (preset === "hero_low") {
    ro = v3(0.26, -0.46, 2.7);
    ta = v3(0, 0.22, 0);
  } else if (preset === "side_track") {
    ro = lerpVec(v3(-0.55, 0.38, 3.3), v3(0.55, 0.38, 3.3), phase);
    ta = v3(mix(-0.2, 0.2, phase), 0.1, 0.08);
  } else if (preset === "high_iso") {
    ro = v3(0.9, 1.15, 2.9);
    ta = v3(0, 0.0, 0.12);
  } else if (preset === "fall_follow") {
    ro = v3(0.35, 0.62 - phase * 0.42, 3.3);
    ta = v3(0, -0.15 * phase, 0);
  }

  if (camSpec.ro || camSpec.fromRo) {
    const r0 = vecFromArr(camSpec.fromRo || camSpec.ro, ro);
    const r1 = vecFromArr(camSpec.toRo || camSpec.ro, r0);
    ro = lerpVec(r0, r1, phase);
  }
  if (camSpec.ta || camSpec.fromTa) {
    const t0 = vecFromArr(camSpec.fromTa || camSpec.ta, ta);
    const t1 = vecFromArr(camSpec.toTa || camSpec.ta, t0);
    ta = lerpVec(t0, t1, phase);
  }
  if (camSpec.shake && !isCinematicCamera(camSpec)) {
    const sh = Number(camSpec.shake) * Math.sin(rawPhase * Math.PI * 10);
    ro = add3(ro, v3(sh, Math.abs(sh) * 0.5, 0));
  }

  const stageTheme = {
    build_table: { bgTop: [238, 214, 178], bgBot: [252, 236, 210], floorY: -0.86, floorStyle: "workbench_plate", floorColor1: [226, 232, 240], floorColor2: [203, 213, 225], studColor: [203, 213, 225] },
    bedroom: { bgTop: [30, 41, 78], bgBot: [71, 85, 118], floorY: -0.86, floorStyle: "wood_tile_bricks", floorColor1: [204, 152, 98], floorColor2: [186, 136, 84], studColor: [204, 152, 98] },
    space_crater: { lightPreset: "lunar_hard", skyMode: "space", bgTop: [10, 16, 38], bgBot: [28, 38, 68], floorY: -0.86, floorStyle: "space_crater_plate", floorColor1: [176, 186, 200], floorColor2: [162, 174, 190], studColor: [186, 196, 210] },
    kitchen: { bgTop: [254, 243, 199], bgBot: [255, 251, 235], floorY: -0.86, floorStyle: "checker_tile_bricks", floorColor1: [254, 249, 238], floorColor2: [214, 178, 138], studColor: [214, 178, 138] },
    castle_bridge: { lightPreset: "warm_sun", skyMode: "volcanic", bgTop: [42, 22, 38], bgBot: [154, 52, 18], floorY: -1.04, floorStyle: "lava_studs", floorColor1: [249, 115, 22], floorColor2: [220, 38, 38], studColor: [249, 115, 22] }
  }[backdrop] || {
    bgTop: camSpec.bgTop || [186, 230, 253],
    bgBot: camSpec.bgBot || [248, 250, 252],
    floorY: camSpec.floorY === undefined ? -0.86 : camSpec.floorY,
    floorStyle: camSpec.floorStyle || "studded_baseplate",
    floorColor1: camSpec.floorColor1 || [74, 184, 92],
    floorColor2: camSpec.floorColor2 || [66, 174, 84],
    studColor: camSpec.studColor || [74, 184, 92]
  };

  return {
    ro,
    ta,
    fov,
    roll: Number(camSpec.rollDeg || 0) * (Math.PI / 180),
    phase: rawPhase,
    skyMode: camSpec.skyMode || stageTheme.skyMode || "studio",
    lightPreset: camSpec.lightPreset || shot.lightPreset || stageTheme.lightPreset || "tabletop",
    bgTop: camSpec.bgTop || stageTheme.bgTop,
    bgBot: camSpec.bgBot || stageTheme.bgBot,
    floorY: camSpec.floorY !== undefined ? camSpec.floorY : stageTheme.floorY,
    floorStyle: camSpec.floorStyle || stageTheme.floorStyle,
    floorColor1: camSpec.floorColor1 || stageTheme.floorColor1,
    floorColor2: camSpec.floorColor2 || stageTheme.floorColor2,
    studColor: camSpec.studColor || stageTheme.studColor
  };
}

export function computeEpisodeTimingPlan(specData = {}) {
  const shots = Array.isArray(specData.shots) && specData.shots.length > 0 ? specData.shots : [{}];
  // One timing rule for the renderer and the edit: edit_pipeline planShotDurations.
  const shotDurations = planShotDurations(specData);
  const totalDurationSec = shotDurations.reduce((a, b) => a + b, 0);

  let shotFrameCounts;
  if (specData.framesPerShot) {
    const baseFrames = clamp(Number(specData.framesPerShot), 4, 24);
    const avgSec = totalDurationSec / shots.length;
    shotFrameCounts = shotDurations.map((d) => Math.max(4, Math.round((d / avgSec) * baseFrames)));
  } else {
    const sampleFps = clamp(Number(specData.sampleFps) || (totalDurationSec > 20 ? 3.0 : 4.0), 2, 12);
    shotFrameCounts = shotDurations.map((d) => Math.max(4, Math.round(d * sampleFps)));
  }
  const totalFrames = shotFrameCounts.reduce((a, b) => a + b, 0);
  const inFps = Number((totalFrames / totalDurationSec).toFixed(4));
  return { shotDurations, totalDurationSec, shotFrameCounts, totalFrames, inFps };
}

function projectHeadToCardBubble(worldPos, cam) {
  const headAbove = v3(worldPos.x, worldPos.y + 1.08, worldPos.z);
  const fw = norm3(sub3(cam.ta, cam.ro));
  const rt = norm3(cross3(fw, v3(0, 1, 0)));
  const up = cross3(rt, fw);
  const rel = sub3(headAbove, cam.ro);
  const vz = Math.max(0.35, dot3(rel, fw));
  const fov = cam.fov || 1.82;
  const nx = (dot3(rel, rt) / vz) * fov;
  const ny = (dot3(rel, up) / vz) * fov;
  const aspect = 312 / 554;
  return {
    bubbleX: clamp(Math.round(6 + 312 * 0.5 * (1 + nx / aspect)), 78, 246),
    bubbleY: clamp(Math.round(6 + 554 * 0.5 * (1 - ny) - 22), 20, 124)
  };
}

const BACKDROP_LANDMARKS = {
  build_table: {
    last_brick: [0.02, -0.21, 0.48],
    micro_rocket: [-0.76, -0.02, 0.46],
    brick_duck: [0.58, -0.16, 0.46]
  },
  bedroom: { red_brick: [0.18, -0.78, 0.24] },
  kitchen: { cutting_board: [0, -0.25, 0.46] }
};

function parseBodyAttitudeRad(att = "") {
  const s = String(att || "").toLowerCase();
  if (!s) return 0;
  const degMatch = s.match(/([0-9]+(?:\.[0-9]+)?)\s*(?:deg|degrees?)/);
  const deg = degMatch ? Number(degMatch[1]) : 8;
  const rad = (deg * Math.PI) / 180;
  if (s.includes("lean-forward") || s.includes("forward-lean")) return rad;
  if (s.includes("recoil") || s.includes("lean-back")) return -rad;
  return 0;
}

function resolveStageTargetMap(shot = {}, specData = {}, actorMotById = new Map(), backdrop = "studio", cam = {}, phase = 0.5) {
  const map = new Map();
  map.set("camera", cam.ro || v3(0, 0.38, 3.25));
  map.set("viewer", cam.ro || v3(0, 0.38, 3.25));
  for (const [k, arr] of Object.entries(BACKDROP_LANDMARKS[backdrop] || {})) map.set(k, vecFromArr(arr));
  for (const st of specData.stageTargets || []) if (st?.id && Array.isArray(st.pos)) map.set(st.id, vecFromArr(st.pos));
  for (const pr of shot.props || []) {
    if (!pr) continue;
    const p0 = vecFromArr(pr.pos, v3(0, -0.22, 0.46));
    const p1 = pr.moveTo ? vecFromArr(pr.moveTo, p0) : p0;
    const center = lerpVec(p0, p1, smoothstep(0, 1, phase));
    if (pr.id) map.set(pr.id, center);
    if (pr.type && !map.has(pr.type)) map.set(pr.type, center);
  }
  for (const [aid, mot] of actorMotById.entries()) map.set(aid, v3(mot.pos.x, mot.pos.y + 0.62, mot.pos.z));
  return map;
}

/** Gaze (pupils + a small head turn toward the target) and hand-prop intents, episode convention. */
function applyActingAndInteractionToMotion(ac = {}, isLeadActor = false, baseMot = {}, shot = {}, targetMap = new Map(), phase = 0.5) {
  const mot = { ...baseMot, gazeX: 0, gazeY: 0, brows: ac.brows || "" };
  const perf = isLeadActor && shot.performance && typeof shot.performance === "object" ? shot.performance : null;
  if (!mot.brows && perf?.eyebrows) mot.brows = perf.eyebrows;
  if (perf?.bodyAttitude && ac.pose !== "slump" && ac.pose !== "faceplant" && ac.pose !== "headdesk") mot.waistPitch += parseBodyAttitudeRad(perf.bodyAttitude);

  const gazeObj = ac.gaze && typeof ac.gaze === "object" ? ac.gaze : null;
  const targetKey = gazeObj?.targetId || (typeof ac.gaze === "string" ? ac.gaze : "") || (isLeadActor ? perf?.gazeTarget || "" : "");
  const explicitTargetPos = gazeObj?.targetPos ? vecFromArr(gazeObj.targetPos) : null;
  if (gazeObj && (gazeObj.horizontal !== undefined || gazeObj.vertical !== undefined)) {
    mot.gazeX = clamp(Number(gazeObj.horizontal) || 0, -1, 1);
    mot.gazeY = clamp(Number(gazeObj.vertical) || 0, -1, 1);
  } else {
    const targetPos = explicitTargetPos || (targetKey && targetKey !== ac.castId && targetMap.has(targetKey) ? targetMap.get(targetKey) : null);
    if (targetPos) {
      const headWorld = v3(mot.pos.x, mot.pos.y + 0.62, mot.pos.z);
      const localRel = rotY(sub3(targetPos, headWorld), -mot.yaw);
      const horiz = Math.max(0.25, fastHypot(localRel.x, Math.abs(localRel.z) + 0.35));
      mot.gazeX = clamp((localRel.x / horiz) * 1.15, -0.95, 0.95);
      mot.gazeY = clamp((localRel.y / horiz) * 0.72, -0.75, 0.75);
      if (ac.headYaw === undefined && ac.pose !== "head_turn") mot.headYaw += clamp(mot.gazeX * 0.16, -0.2, 0.2);
      if (ac.headPitch === undefined && ac.pose !== "faceplant" && ac.pose !== "headdesk") mot.headPitch += clamp(-mot.gazeY * 0.1, -0.14, 0.14);
    }
  }

  // Hand-prop intents (hold | present | clip | tap | slam | point | drop | receive).
  const inter = ac.interaction || (shot.interaction && typeof shot.interaction === "object" && (shot.interaction.actorId ? shot.interaction.actorId === ac.castId : isLeadActor) ? shot.interaction : null);
  if (inter && ac.pose !== "faceplant" && ac.pose !== "headdesk" && ac.pose !== "hang") {
    const hand = String(inter.hand || "right").toLowerCase();
    const intent = String(inter.intent || "hold").toLowerCase();
    let targetPitch = null;
    if (intent === "point") targetPitch = 1.18 + 0.06 * Math.sin(phase * Math.PI * 7) * smoothstep(0.15, 0.3, phase);
    else if (intent === "present") {
      // Lift the piece into view with a little overshoot, then show it off.
      const up = smoothstep(0.03, 0.3, phase);
      targetPitch = mix(0.2, 1.08, up) + 0.14 * Math.sin(Math.PI * clamp((phase - 0.16) / 0.3, 0, 1)) + 0.04 * Math.sin(phase * Math.PI * 5) * up;
    } else if (intent === "hold" || intent === "receive") targetPitch = 1.04 + 0.04 * Math.sin(phase * Math.PI * 3);
    else if (intent === "clip" || intent === "tap") targetPitch = mix(1.3, 0.94, smoothstep(0.15, 0.75, phase));
    else if (intent === "slam") targetPitch = mix(2.0, 0.82, smoothstep(0.1, 0.7, phase));
    else if (intent === "drop") targetPitch = mix(1.16, 0.62, smoothstep(0.2, 0.8, phase));
    if (targetPitch !== null) {
      if (hand === "left" || hand === "both") mot.armLPitch = targetPitch;
      if (hand === "right" || hand === "both") mot.armRPitch = targetPitch;
    }
  }
  return mot;
}

function resolveSignatureActingPose(ce = {}, idx = 0) {
  const perf = ce.performanceDNA || {};
  const sig = `${perf.defaultTemperament || ""} ${perf.signatureGaze || ""} ${perf.actingMomentEn || ""}`.toLowerCase();
  if (sig.includes("deadpan") || sig.includes("unbothered")) {
    return { yaw: idx % 2 === 0 ? 0.22 : -0.22, armLPitch: -0.10, armRPitch: -0.92, expression: "deadpan", brows: "flat", gazeX: 0.45, gazeY: 0, handPropR: "brick_duck" };
  }
  if (sig.includes("side-eye") || sig.includes("hesitat") || sig.includes("overconfident") || sig.includes("builder")) {
    return { yaw: 0.28, waistPitch: 0.10, armLPitch: -0.22, armRPitch: -1.12, expression: "shocked", brows: "left-up-right-down", gazeX: 0.72, gazeY: -0.22, handPropR: "wrench" };
  }
  return { yaw: 0.30, armLPitch: -0.22, armRPitch: -0.78, expression: ce.defaultFace || "smile", brows: "raised", gazeX: 0.35, gazeY: 0 };
}

export function buildDeclarativeEpisodeBuilder(specData = {}) {
  const rawCast = Array.isArray(specData.cast) && specData.cast.length > 0 ? specData.cast : [{ id: "builder", name: "Master Bob", archetype: "classic-builder", rig: "classic-minifig" }];
  // Free looks: "auto" themes get a generated outfit, look text dresses a preset, "builder~2" recolours it.
  const castLooks = resolveEpisodeLooks({ ...specData, cast: rawCast });
  const castEntries = rawCast.map((c, idx) => {
    const vis = c.visualDNA && typeof c.visualDNA === "object" ? c.visualDNA : {};
    const theme = minifigThemeOf(c);
    const lookPal = lookToMinifigPalette(castLooks[idx], theme);
    // Friendly colours ({ shirt: "teal", pants: "navy", hair: "brown" }) dress the matching parts.
    const friendly = normalizePalette({ ...(vis.colors || {}), ...(c.colors || c.palette || {}) }) || {};
    if (friendly.top && !friendly.sleeve) friendly.sleeve = friendly.top;
    if (friendly.pants && !friendly.hip) friendly.hip = friendly.pants;
    const explicit = { ...(vis.customPalette || {}), ...(c.customPalette || {}), ...friendly };
    const customPalette = lookPal || Object.keys(explicit).length ? { ...(lookPal || {}), ...explicit } : null;
    const look = castLooks[idx] && castLooks[idx].look;
    return {
      id: c.id || `cast_${idx}`,
      name: c.name || `Minifig ${idx + 1}`,
      rig: vis.rig || c.rig || specData.rig || "classic-minifig",
      theme,
      customPalette,
      noAccessories: Boolean(vis.noAccessories ?? c.noAccessories),
      shortLegs: (vis.rig || c.rig) === "short-legs" || Boolean(look && look.build === "kid" && (look.given || []).includes("build")),
      defaultFace: vis.face || c.face || "smile",
      defaultBackProp: c.backProp ?? null,
      holds: c.holds || null,
      performanceDNA: c.performanceDNA || {}
    };
  });
  const castMap = new Map(castEntries.map((c) => [c.id, c]));
  const primaryCast = castEntries[0];
  const shotsArr = Array.isArray(specData.shots) && specData.shots.length ? specData.shots : [{}];
  const { shotDurations } = computeEpisodeTimingPlan(specData);
  const motionStyle = resolveMotionStyle(specData);

  /**
   * phase = normalized shot time [0, 1] (eased one-shot actions and camera moves);
   * tSec  = seconds since the shot started (cycles, breathing, blinks, the acting layer).
   *         Defaults to phase * shot duration so stills and legacy callers stay consistent.
   */
  const foregroundCache = new Map();
  // Per shot: how far the spring arm pulls the lens in along the shot (sampled once, smoothed).
  const armCache = new Map();
  // Per shot: the one sightline swing (azimuth, elevation) that holds for the whole shot.
  const swingCache = new Map();
  const buildShotScene = (shotIdx, phase = 0.5, tSec = null, inner = false) => {
    const sIdx = clamp(shotIdx, 0, shotsArr.length - 1);
    const shot = shotsArr[sIdx] || {};
    const dur = shotDurations[sIdx] || 3;
    const tLocal = tSec === null || tSec === undefined ? phase * dur : Number(tSec);
    if (shot.cutToBlack) {
      const cam = { cutToBlack: true, ro: v3(0, 0.38, 3.25), ta: v3(0, 0.08, 0.08), fov: 1.82 };
      return { cam, aimPoint: cam.ta, focusPoints: [cam.ta], autoBubble: { bubbleX: 160, bubbleY: 36 }, actorWorld: [], sceneFn: () => new SceneHit() };
    }
    const backdrop = shot.backdrop || specData.backdrop || "studio";
    let cam = resolveDeclarativeCamera(shot, backdrop, phase);
    const actors = Array.isArray(shot.actors) && shot.actors.length > 0 ? shot.actors : [{ castId: primaryCast.id, pos: [0, 0, 0], pose: "idle" }];
    // Free-form props (scene_kit: spec.assets, inline parts, brick/plate/tile parts) next to the
    // named Lego props; spec.dressing dresses every shot of the set.
    const assetLib = specData.assets && typeof specData.assets === "object" ? specData.assets : {};
    const allProps = [...(Array.isArray(shot.props) ? shot.props : []), ...(Array.isArray(specData.dressing) ? specData.dressing.filter((d) => !d.backdrop || d.backdrop === backdrop) : [])];
    const props = allProps.filter((pr) => !isAssetPlacement(pr, assetLib));
    const assetInstances = allProps
      .filter((pr) => isAssetPlacement(pr, assetLib))
      .map((pr) => placeInstance(pr, assetLib, { phase, tSec: tLocal, floorY: -0.86, id: 97 }))
      .filter(Boolean);
    const blocks = Array.isArray(shot.blocks) ? shot.blocks : [];
    // The set without the cast: backdrop, props, free-form assets and quick bricks.
    const addSet = (hit, p) => {
      addDeclarativeBackdrop(hit, p, backdrop, phase);
      for (const pr of props) addDeclarativeProp(hit, p, pr, phase);
      for (const inst of assetInstances) evalInstance(hit, p.x, p.y, p.z, inst);
      for (const blk of blocks) {
        const b0 = vecFromArr(blk.pos, v3(0, 0, 0));
        const b1 = blk.moveTo ? vecFromArr(blk.moveTo, b0) : b0;
        addStuddedBrick(hit, p, lerpVec(b0, b1, phase), vecFromArr(blk.size, v3(0.24, 0.12, 0.24)), Array.isArray(blk.color) ? blk.color : [239, 68, 68], blk.roughness ?? 0.14, 95, blk.studs !== false);
      }
      return hit;
    };
    /**
     * Spring arm: the lens never sits inside the set or behind a wall. March from the aim point
     * back toward the camera through the set (the cast excluded). Scenery in the camera's half of
     * the arm means a move carried the lens into or behind a wall (a truck along a cave side, an
     * orbit past a column): the camera moves up in front of it, as a game's third-person camera
     * does. Scenery near the subject, such as the build table in front of a minifig, is framing and stays.
     * camera.springArm: false opts out.
     */
    const springArm = (c) => {
      const to = sub3(c.ro, c.ta);
      const L = len3(to);
      if (!(L > 0.45)) return c;
      const dir = mul3(to, 1 / L);
      const at = (t) => addSet(new SceneHit(), add3(c.ta, mul3(dir, t))).d;
      let t = 0.05;
      // The aim point may sit inside a prop or on a wall: get clear of it first.
      for (let k = 0; k < 40 && t < L && at(t) <= 0.06; k++) t += 0.05;
      for (let k = 0; k < 160 && t < L; k++) {
        const d = at(t);
        if (d < 0.03) {
          if (t >= 0.45 * L) return { ...c, ro: add3(c.ta, mul3(dir, Math.max(0.4, t - 0.16))) };
          // Framing near the subject: step through it and keep looking.
          for (let j = 0; j < 80 && t < L && at(t) < 0.03; j++) t += 0.03;
          continue;
        }
        t += Math.max(d * 0.9, 0.02);
      }
      return c;
    };

    const shotCtx = { dur, speech: speakingWindows(shot, dur), motion: motionStyle, shot };
    const baseMotList = actors.map((ac, idx) => resolveActorMotionStyled(ac, phase, tLocal, shotCtx, idx));
    const actorMotById = new Map();
    actors.forEach((ac, idx) => {
      if (ac.castId) actorMotById.set(ac.castId, baseMotList[idx]);
    });

    // Film-grammar cameras (size / subject / angle / move / lens) are solved against the
    // actors' marks at this exact moment, so the framing follows the blocking.
    let aimPoint = cam.ta;
    const hiddenActors = new Set();
    /**
     * Steady coverage. When a body crosses between the lens and the subject, the rig swings the
     * camera around the subject. Decided frame by frame, that swing flips sides as a walker
     * passes someone and the camera pops. Instead one swing holds for the whole shot: the
     * dominant direction over the shot and the largest amount it needs.
     * inner calls: true (fg / arm sampling) use the steady swing, { occl: "frame" } the
     * per-frame rig, { occl: "off" } no sightline clearing at all.
     */
    const steadyCamera = (spec) => {
      const mode = inner && inner !== true ? inner.occl : "steady";
      if (!spec || typeof spec !== "object" || spec.clearSightline === false || spec.ots || spec.pov || mode === "frame") return spec;
      if (mode === "off") return { ...spec, clearSightline: false };
      if (!swingCache.has(sIdx)) {
        const azOf = (c) => Math.atan2(c.ro.x - c.ta.x, c.ro.z - c.ta.z);
        const elOf = (c) => Math.asin(clamp((c.ro.y - c.ta.y) / Math.max(1e-6, len3(sub3(c.ro, c.ta))), -1, 1));
        const samples = [0, 0.2, 0.4, 0.6, 0.8, 1].map((ph) => {
          const a = buildShotScene(sIdx, ph, ph * dur, { occl: "frame" }).cam;
          const b = buildShotScene(sIdx, ph, ph * dur, { occl: "off" }).cam;
          let dAz = azOf(a) - azOf(b);
          if (dAz > Math.PI) dAz -= 2 * Math.PI;
          if (dAz < -Math.PI) dAz += 2 * Math.PI;
          return { az: (dAz * 180) / Math.PI, el: ((elOf(a) - elOf(b)) * 180) / Math.PI };
        });
        const sign = Math.sign(samples.reduce((acc, x) => acc + x.az, 0)) || 1;
        swingCache.set(sIdx, { az: sign * Math.max(0, ...samples.map((x) => x.az * sign)), el: Math.max(0, ...samples.map((x) => x.el)) });
      }
      const sw = swingCache.get(sIdx);
      const out = { ...spec, clearSightline: false };
      if (Math.abs(sw.az) >= 0.5) out.azimuth = Number(spec.azimuth ?? (spec.side === "left" ? -24 : spec.side === "right" ? 24 : 0)) + sw.az;
      if (sw.el >= 0.5) out.elevation = Number(spec.elevation ?? (ANGLES[spec.angle] || ANGLES.eye).elev) + sw.el;
      return out;
    };
    // camera.hold: "end" composes the frame on where everyone ends the shot (an entrance walks
    // into a waiting frame); "start" on where they begin (an exit walks out of it).
    const heldMark = (id) => {
      const hold = shot.camera && shot.camera.hold;
      if (hold !== "end" && hold !== "start") return null;
      const ac0 = actors.find((a) => a.castId === id);
      const m0 = actorMotById.get(id);
      const p = ac0 && (hold === "end" ? ac0.toPos || ac0.pos : ac0.fromPos || ac0.pos);
      return Array.isArray(p) && m0 ? v3(Number(p[0]) || 0, m0.pos.y, Number(p[2]) || 0) : null;
    };
    if (isCinematicCamera(shot.camera)) {
      const staticTargets = resolveStageTargetMap(shot, specData, new Map(), backdrop, cam, phase);
      const rawSubj = shot.camera.subject;
      const subjIds = new Set((Array.isArray(rawSubj) ? rawSubj : [rawSubj]).filter((x) => typeof x === "string"));
      // Insert unit: a brick insert is shot without minifigs standing between the lens and the
      // piece ("keepActors": true keeps everyone in frame).
      const insertUnit = shot.camera.size === "insert" && !shot.camera.keepActors && subjIds.size > 0 && ![...subjIds].some((id) => actorMotById.has(String(id).split(":")[0]));
      const occluders =
        subjIds.size > 0 && !insertUnit
          ? actors.filter((ac) => ac.castId && !subjIds.has(ac.castId) && actorMotById.has(ac.castId)).map((ac) => heldMark(ac.castId) || actorMotById.get(ac.castId).pos)
          : [];
      const solved = solveCinematicCamera(
        steadyCamera(shot.camera),
        {
          floorY: cam.floorY,
          occluders,
          defaultSubjects: actors.map((ac) => ac.castId).filter(Boolean),
          resolveSubject: (id) => {
            // "bob:hand_r" / "bob:hand_l": the piece held in that C-claw.
            const hm = typeof id === "string" ? id.match(/^(.+):(hand_[lr])$/) : null;
            if (hm && actorMotById.has(hm[1])) {
              const m = actorMotById.get(hm[1]);
              const lx = hm[2] === "hand_r" ? 0.27 : -0.27;
              const lz = 0.46;
              const yaw = Number(m.yaw) || 0;
              return { kind: "point", pos: v3(m.pos.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), m.pos.y + 0.14, m.pos.z - lx * Math.sin(yaw) + lz * Math.cos(yaw)) };
            }
            if (actorMotById.has(id)) {
              const m = actorMotById.get(id);
              const mark = heldMark(id) || m.framePos || m.pos;
              // Someone who ends the shot lying down (faceplant forward, plank fall sideways) is
              // framed where the body lands, not on a standing head that is no longer there.
              const lying = (actors.find((a) => a.castId === id) || {}).pose;
              if (lying === "faceplant" || lying === "plank_fall") {
                const yaw = Number(m.yaw) || 0;
                const reach = 0.82;
                const dx = lying === "faceplant" ? Math.sin(yaw) * reach : -Math.cos(yaw) * reach;
                const dz = lying === "faceplant" ? Math.cos(yaw) * reach : Math.sin(yaw) * reach;
                return { kind: "point", pos: v3(mark.x + dx, -0.86 + 0.3, mark.z + dz), extentX: (Math.abs(dx) / reach) * 0.9 };
              }
              // A head-desk folds forward over the table: frame the landing, a little wider.
              if (lying === "headdesk") {
                const yaw = Number(m.yaw) || 0;
                return { kind: "point", pos: v3(mark.x + Math.sin(yaw) * 0.42, -0.12, mark.z + Math.cos(yaw) * 0.42), extentX: 0.6 };
              }
              return { kind: "actor", pos: v3(mark.x, mark.y + MINIFIG_FRAME_DY, mark.z), yaw: m.yaw };
            }
            if (staticTargets.has(id)) return { kind: "point", pos: staticTargets.get(id) };
            return null;
          }
        },
        phase
      );
      cam = { ...cam, ro: solved.ro, ta: solved.ta, fov: solved.fov, roll: solved.roll };
      aimPoint = solved.aim;
      if (insertUnit) {
        const ax = solved.aim.x - solved.ro.x;
        const az = solved.aim.z - solved.ro.z;
        const len2 = ax * ax + az * az || 1;
        for (const [aid, mot] of actorMotById.entries()) {
          const u = clamp(((mot.pos.x - solved.ro.x) * ax + (mot.pos.z - solved.ro.z) * az) / len2, 0, 1);
          const dx = solved.ro.x + ax * u - mot.pos.x;
          const dz = solved.ro.z + az * u - mot.pos.z;
          // Between the lens and the piece, or standing next to it (an insert frames a few studs,
          // so a neighbour shows up as a stray arm or a slab of torso at the edge).
          const nearPiece = fastHypot(mot.pos.x - solved.aim.x, mot.pos.z - solved.aim.z) < 1.0;
          if ((u < 0.97 && fastHypot(dx, dz) < 0.8) || nearPiece) hiddenActors.add(aid);
        }
      }
    }
    if (!inner && !(shot.camera && shot.camera.springArm === false)) {
      // The pull is eased over the shot: the camera starts to move in a little before the wall
      // and eases back out after it, instead of popping on the frame where it touches.
      if (!armCache.has(sIdx)) {
        const N = 24;
        const raw = [];
        for (let i = 0; i <= N; i++) {
          const c0 = buildShotScene(sIdx, i / N, (i / N) * dur, true).cam;
          const L0 = len3(sub3(c0.ro, c0.ta));
          raw.push(L0 > 1e-6 ? len3(sub3(springArm(c0).ro, c0.ta)) / L0 : 1);
        }
        const near = (arr, i, r) => arr.slice(Math.max(0, i - r), i + r + 1);
        const eroded = raw.map((_, i) => Math.min(...near(raw, i, 2)));
        armCache.set(sIdx, eroded.map((_, i) => near(eroded, i, 2).reduce((a, b) => a + b, 0) / near(eroded, i, 2).length));
      }
      const sm = armCache.get(sIdx);
      const x = clamp(phase, 0, 1) * (sm.length - 1);
      const i0 = Math.floor(x);
      const ratio = mix(sm[i0], sm[Math.min(sm.length - 1, i0 + 1)], x - i0);
      if (ratio < 0.999) cam = { ...cam, ro: add3(cam.ta, mul3(sub3(cam.ro, cam.ta), ratio)) };
      // Whatever the easing left, the lens still never ends up behind a wall.
      cam = springArm(cam);
    }
    const targetMap = resolveStageTargetMap(shot, specData, actorMotById, backdrop, cam, phase);

    // Focus for depth of field: the aim point and every subject stay sharp, and so does any other
    // minifig standing behind them (only the set falls off). "focus" / "focusTo" / "focusWindow"
    // on the camera rack between targets.
    const camObj = shot.camera && typeof shot.camera === "object" ? shot.camera : {};
    const focusOf = (ref) => {
      if (Array.isArray(ref) && ref.length >= 3) return v3(Number(ref[0]) || 0, Number(ref[1]) || 0, Number(ref[2]) || 0);
      if (typeof ref !== "string") return null;
      return targetMap.get(ref) || targetMap.get(ref.split(":")[0]) || null;
    };
    let focusPoints = [aimPoint];
    if (camObj.focus !== undefined || camObj.focusTo !== undefined) {
      const fromPt = focusOf(camObj.focus) || aimPoint;
      const toPt = focusOf(camObj.focusTo);
      const win = Array.isArray(camObj.focusWindow) ? camObj.focusWindow : [0.35, 0.65];
      const w0 = clamp(Number(win[0]) || 0, 0, 1);
      const w1 = Math.max(w0 + 1e-3, clamp(Number(win[1]) || 1, 0, 1));
      focusPoints = [toPt ? lerpVec(fromPt, toPt, smoothstep(w0, w1, phase)) : fromPt];
    } else {
      const subjects = new Set();
      for (const s of Array.isArray(camObj.subject) ? camObj.subject : [camObj.subject]) if (typeof s === "string") subjects.add(s.split(":")[0]);
      if (subjects.size === 0) for (const ac of actors) if (ac.castId) subjects.add(ac.castId);
      for (const id of subjects) if (targetMap.has(id) && !hiddenActors.has(id)) focusPoints.push(targetMap.get(id));
      const axis = norm3(sub3(cam.ta, cam.ro));
      const depthOf = (p) => dot3(sub3(p, cam.ro), axis);
      const nearest = Math.min(...focusPoints.map(depthOf));
      for (const [aid] of actorMotById.entries()) {
        if (subjects.has(aid) || hiddenActors.has(aid) || !targetMap.has(aid)) continue;
        if (depthOf(targetMap.get(aid)) > nearest) focusPoints.push(targetMap.get(aid));
      }
    }

    // Foreground framing: camera.foreground puts a brick close to the lens in a lower corner. It
    // is placed from the shot's mid-point camera and stays put in the set, so a moving camera
    // slides past it (parallax) and depth of field turns it into a soft shape that gives the
    // tabletop depth. true | "left" | "right" | { side, color, distance, size }.
    let fgPiece = null;
    if (camObj.foreground && !inner) {
      if (!foregroundCache.has(sIdx)) {
        const fgSpec = typeof camObj.foreground === "object" ? camObj.foreground : { side: camObj.foreground };
        const mid = buildShotScene(sIdx, 0.5, dur * 0.5, true);
        const c = mid.cam;
        const f = norm3(sub3(c.ta, c.ro));
        const r = norm3(cross3(f, v3(0, 1, 0)));
        const u = cross3(r, f);
        // "left" / "right" pin the brick; anything else ("auto") tries both lower corners and
        // keeps the first spot where the brick covers no minifig (checked on screen, in the
        // middle of the shot). With no free corner the shot plays without one.
        const d = clamp(Number(fgSpec.distance) || 0.75, 0.45, 1.6);
        const k = d / 0.75;
        const sz = clamp(Number(fgSpec.size) || 1, 0.4, 2.5) * k;
        const half = v3(0.17 * sz, 0.07 * sz, 0.11 * sz);
        const proj = (P) => {
          const rel = sub3(P, c.ro);
          const z = dot3(rel, f);
          return z > 0.05 ? { x: dot3(rel, r) / z, y: dot3(rel, u) / z, z } : null;
        };
        const bodies = (mid.actorWorld || [])
          .map((a) => {
            const feet = proj(v3(a.pos.x, -0.86, a.pos.z));
            const head = proj(v3(a.pos.x, -0.86 + 1.66, a.pos.z));
            if (!feet || !head) return null;
            const w = 0.3 / feet.z;
            return { x0: Math.min(feet.x, head.x) - w, x1: Math.max(feet.x, head.x) + w, y0: Math.min(feet.y, head.y), y1: Math.max(feet.y, head.y) };
          })
          .filter(Boolean);
        const pinned = fgSpec.side === "left" ? -1 : fgSpec.side === "right" ? 1 : 0;
        const first = pinned || (sIdx % 2 === 0 ? 1 : -1);
        const spots = pinned ? [[pinned, 0.19, -0.33]] : [[first, 0.19, -0.33], [-first, 0.19, -0.33], [first, 0.27, -0.44], [-first, 0.27, -0.44]];
        let center = null;
        for (const [side, ox, oy] of spots) {
          const cand = add3(add3(add3(c.ro, mul3(f, d)), mul3(r, side * ox * k)), mul3(u, oy * k));
          const b = proj(cand);
          const zb = Math.max(0.05, b ? b.z : d);
          const hx = Math.max(half.x, half.z) / zb;
          const hy = half.y / zb + 0.04;
          const hides = b && bodies.some((q) => b.x + hx > q.x0 && b.x - hx < q.x1 && b.y + hy > q.y0 && b.y - hy < q.y1);
          if (pinned || !hides) {
            center = cand;
            break;
          }
        }
        const palette = [[250, 204, 21], [220, 38, 38], [29, 78, 216], [34, 197, 94], [249, 115, 22]];
        const color = Array.isArray(fgSpec.color) ? fgSpec.color : palette[Math.floor(hash01(`fg${sIdx}`) * palette.length) % palette.length];
        foregroundCache.set(sIdx, center ? { center, half, color } : null);
      }
      fgPiece = foregroundCache.get(sIdx);
    }
    const resolvedActors = actors
      .map((ac, idx) => ({ ac, mot: applyActingAndInteractionToMotion(ac, idx === 0, baseMotList[idx], shot, targetMap, phase) }))
      .filter(({ ac }) => !hiddenActors.has(ac.castId));

    cam.footZones = resolvedActors.filter(({ mot }) => Math.abs(mot.pos.y) < 0.08).map(({ mot }) => ({ x: mot.pos.x, z: mot.pos.z, yaw: mot.yaw }));
    const leadMot = resolvedActors.length > 0 ? resolvedActors[0].mot : { pos: v3(0, 0, 0) };
    const autoBubble = projectHeadToCardBubble(leadMot.pos, cam);

    // One SDF config per actor per frame (not per SDF sample).
    const actorCfgs = resolvedActors.map(({ ac, mot }) => {
      const castDef = castMap.get(ac.castId) || primaryCast;
      const holds = castDef.holds;
      const holdsSplit = holds && typeof holds === "object" && !Array.isArray(holds);
      return prepareMinifigConfig({
        ...toMinifigPose(mot),
        theme: ac.theme ? mapArchetypeTo3DTheme(ac.theme, ac.theme) : castDef.theme,
        customPalette: ac.customPalette || castDef.customPalette,
        noAccessories: ac.noAccessories !== undefined ? Boolean(ac.noAccessories) : castDef.noAccessories,
        shortLegs: ac.shortLegs !== undefined ? Boolean(ac.shortLegs) : castDef.shortLegs,
        expression: mot.expressionOverride || ac.expression || shot.expressionPrimary || castDef.defaultFace || "smile",
        handPropL: ac.handPropL !== undefined ? ac.handPropL : holdsSplit ? holds.left ?? null : null,
        handPropR: ac.handPropR !== undefined ? ac.handPropR : holdsSplit ? holds.right ?? null : typeof holds === "string" ? holds : null,
        backProp: ac.backProp !== undefined ? ac.backProp : castDef.defaultBackProp
      });
    });

    return {
      cam,
      aimPoint,
      focusPoints,
      autoBubble,
      actorWorld: resolvedActors.map(({ ac, mot }) => ({ castId: ac.castId, pos: mot.pos, yaw: mot.yaw, headYaw: Number(mot.headYaw) || 0, headPitch: Number(mot.headPitch) || 0 })),
      sceneFn: (p) => {
        const hit = new SceneHit();
        for (const cfg of actorCfgs) hit.merge(evalMinifigSDF(p, cfg));
        addSet(hit, p);
        if (fgPiece) addStuddedBrick(hit, p, fgPiece.center, fgPiece.half, fgPiece.color, 0.13, 96, true);
        return hit;
      }
    };
  };

  return { primaryCast, castEntries, buildShotScene };
}

/**
 * Where each minifig's head lands in a W x H frame of a solved shot (a buildShotScene result):
 * [{ castId, x0, y0, x1, y1, share, visible, facing }], share being the head height as a share
 * of the frame height. Estimated from the camera and the standing head position.
 */
export function actorHeadBoxes(sc, W, H) {
  const fov = (sc.cam && sc.cam.fov) || 1.82;
  return (sc.actorWorld || []).map((a) => {
    const c = projectPoint(v3(a.pos.x, a.pos.y + MINIFIG_HEAD_Y, a.pos.z), sc.cam, W, H);
    const faceYaw = (Number(a.yaw) || 0) + (Number(a.headYaw) || 0);
    const toCam = fastHypot(sc.cam.ro.x - a.pos.x, sc.cam.ro.z - a.pos.z) || 1;
    const facing = (Math.sin(faceYaw) * (sc.cam.ro.x - a.pos.x) + Math.cos(faceYaw) * (sc.cam.ro.z - a.pos.z)) / toCam;
    if (!(c.depth > 0.05)) return { castId: a.castId, x0: 0, y0: 0, x1: 0, y1: 0, share: 0, visible: false, facing };
    const k = ((fov / c.depth) * H) / 2;
    const hw = MINIFIG_HEAD_RA * k;
    const hh = MINIFIG_HEAD_H * k;
    return { castId: a.castId, x0: c.x - hw, y0: c.y - hh, x1: c.x + hw, y1: c.y + hh, share: (2 * hh) / H, visible: c.x >= 0 && c.x <= W && c.y >= 0 && c.y <= H, facing };
  });
}

// ---------- Synthesized Tactile Brick-Click WAV Audio ----------
export function buildEpisodeWavBuffer(shots = [], shotDurationsOrScalar = 2.0) {
  const sampleRate = 22050;
  const durations = Array.isArray(shotDurationsOrScalar) ? shotDurationsOrScalar : shots.map(() => Number(shotDurationsOrScalar) || 2.0);
  const totalSec = Math.max(2, durations.reduce((a, b) => a + b, 0));
  const numSamples = Math.floor(sampleRate * totalSec);
  const pcm = new Int16Array(numSamples);

  let cursorSec = 0;
  for (let s = 0; s < shots.length; s++) {
    const durSec = durations[s] || 2.0;
    const cue = (shots[s].sfxCue || (s === shots.length - 1 ? "win" : s === 0 ? "snap" : "click")).toLowerCase();
    const startSample = Math.floor(cursorSec * sampleRate);
    const shotSamples = Math.floor(durSec * sampleRate);
    cursorSec += durSec;

    for (let i = 0; i < shotSamples && startSample + i < numSamples; i++) {
      const t = i / sampleRate;
      let val = Math.sin(2 * Math.PI * 196 * t) * Math.exp(-(t % 0.5) * 11) * 0.11;
      if ((cue === "snap" || cue === "click") && t < 0.14) {
        val += (Math.sin(2 * Math.PI * 1420 * t) + Math.sin(2 * Math.PI * 640 * t)) * Math.exp(-t * 32) * 0.48;
      } else if (cue === "clatter" && t < 0.45) {
        const sub = t % 0.085;
        val += Math.sin(2 * Math.PI * (980 + Math.floor(t / 0.085) * 190) * sub) * Math.exp(-sub * 36) * 0.44;
      } else if (cue === "boing" && t < 0.45) {
        val += Math.sin(2 * Math.PI * (260 + 440 * (t / 0.45)) * t) * Math.exp(-t * 6) * 0.42;
      } else if (cue === "chime" && t < 0.5) {
        const f = t < 0.16 ? 587.33 : 880.0;
        val += Math.sin(2 * Math.PI * f * t) * Math.exp(-((t % 0.16) * 8)) * 0.40;
      } else if (cue === "drop" && t < 0.7) {
        val += Math.sin(2 * Math.PI * Math.max(120, 680 - 660 * (t / 0.7)) * t) * Math.exp(-t * 3.5) * 0.40;
      } else if (cue === "win" && t < 0.85) {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        val += Math.sin(2 * Math.PI * notes[Math.min(3, Math.floor(t / 0.16))] * t) * Math.exp(-((t % 0.16) * 5)) * 0.42;
      }
      pcm[startSample + i] = clamp(Math.round(val * 28000), -32767, 32767);
    }
  }

  const header = Buffer.alloc(44);
  const byteLen = pcm.length * 2;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + byteLen, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(byteLen, 40);
  return Buffer.concat([header, Buffer.from(pcm.buffer)]);
}

// ---------- Repository Showcase & 6 Cinematic + AFOL Brickfilm Suite Renderer ----------
export function renderRawPanelSet(tmpDir, force = false, shardIdx = 0, shardCount = 1, onlyPrefixes = null, shotsOnly = false) {
  fs.mkdirSync(tmpDir, { recursive: true });
  let taskCounter = 0;
  const writePng = (name, w, h, computeFn) => {
    if (shotsOnly && !/_shot_[0-5]\.png$/.test(name)) return;
    if (onlyPrefixes && !onlyPrefixes.some((p) => name.startsWith(p + "_"))) return;
    const myTask = taskCounter++;
    if (myTask % shardCount !== shardIdx) return;
    const outPath = path.join(tmpDir, name);
    if (!force && fs.existsSync(outPath) && fs.statSync(outPath).size > 1000) return;
    fs.writeFileSync(outPath, encodePNG(w, h, computeFn()));
  };

  const studioCam = {
    ro: v3(0, 0.24, 2.72),
    ta: v3(0, 0.04, 0),
    fov: 1.95,
    bgTop: [224, 242, 254],
    bgBot: [248, 250, 252],
    floorY: -0.86,
    floorStyle: "studded_baseplate",
    floorColor1: [74, 184, 92],
    floorColor2: [66, 174, 84],
    studColor: [74, 184, 92]
  };

  // 1. Scale-Locked 3-View Turnaround (Teal Hoodie Owner + Heart Mug + Molded Orange Cat Scale Lock on 3/4!)
  for (const [fname, yaw, withCat] of [
    ["turn_front.png", 0.0, false],
    ["turn_3q.png", 0.62, true],
    ["turn_side.png", 1.52, false]
  ]) {
    writePng(fname, 420, 520, () =>
      render3DViewport(
        420,
        520,
        (p) => {
          const hit = new SceneHit();
          hit.merge(evalMinifigSDF(p, { pos: v3(withCat ? -0.18 : 0, 0, 0), yaw, armLPitch: -0.18, armRPitch: -0.78, handPropR: "heart_mug", theme: "teal", expression: "smile" }));
          if (withCat) hit.merge(evalLegoCatSDF(p, { pos: v3(0.46, -0.86, 0.08), yaw: -0.18, scale: 0.92, mood: "innocent" }));
          return hit;
        },
        { ...studioCam, lightPreset: "warm_sun", bgTop: [248, 246, 240], bgBot: [240, 238, 232], footZones: [{ x: withCat ? -0.18 : 0, z: 0, yaw }, ...(withCat ? [{ x: 0.46, z: 0.08, yaw: 0, hw: 0.24, hdBack: 0.20, hdFront: 0.20 }] : [])] }
      )
    );
  }

  // 2. High-Impact Close-Up 4-Way Anti-Drift Comparison (inspired by《别推》28.5s close-up audit!)
  const driftModes = [
    ["drift_1_fingers.png", "human-fingers", "shocked", "studded_baseplate", -0.58, -0.78],
    ["drift_2_roblox.png", "roblox-r6", "deadpan", "roblox_smooth_grid", -0.12, -0.18],
    ["drift_3_voxel.png", "minecraft-voxel", "deadpan", "roblox_smooth_grid", -0.38, -0.52],
    ["drift_4_locked.png", "none", "suspicious", "studded_baseplate", -0.26, -0.82]
  ];
  for (const [fname, dMode, expr, fStyle, aL, aR] of driftModes) {
    writePng(fname, 320, 420, () =>
      render3DViewport(
        320,
        420,
        (p) => evalMinifigSDF(p, { yaw: 0.26, armLPitch: aL, armRPitch: aR, driftMode: dMode, expression: expr, brows: dMode === "none" ? "left-up-right-down" : "", gazeX: dMode === "none" ? 0.65 : 0, theme: "teal" }),
        { ...studioCam, lightPreset: "warm_sun", ro: v3(0, 0.36, 1.98), ta: v3(0, 0.28, 0), floorStyle: fStyle, footZones: [{ x: 0, z: 0, yaw: 0.26 }] }
      )
    );
  }

  // 3. Classic Minifigures Lineup (6 Iconic Archetypes with Properly Oriented C-Claw Gear!)
  const classicFigs = [
    ["minifig_smiley.png", "teal", "suspicious", "heart_mug", null],
    ["minifig_builder.png", "builder", "smirk", "separator", null],
    ["minifig_spaceman.png", "spaceman", "grin", "brick_flower", null],
    ["minifig_chef.png", "chef", "smile", "cleaver", null],
    ["minifig_officer.png", "red-hoodie", "smile", "umbrella", null],
    ["minifig_knight.png", "knight", "grin", "sword", "shield"]
  ];
  for (const [fname, thm, expr, propR, propL] of classicFigs) {
    writePng(fname, 260, 340, () =>
      render3DViewport(
        260,
        340,
        (p) => evalMinifigSDF(p, { yaw: 0.30, armLPitch: propL ? -0.78 : -0.18, armRPitch: -0.78, theme: thm, expression: expr, brows: thm === "teal" ? "left-up-right-down" : "", gazeX: thm === "teal" ? 0.55 : 0, handPropR: propR, handPropL: propL }),
        { ...studioCam, ro: v3(0, 0.24, 2.88), ta: v3(0, 0.08, 0), footZones: [{ x: 0, z: 0, yaw: 0.30 }] }
      )
    );
  }

  // 4. Pad-Printed Yellow Head Face Atlas (silky anti-aliased 2D decals + glossy softbox reflection!)
  for (const [fname, expr] of [
    ["face_smile.png", "smile"],
    ["face_deadpan.png", "deadpan"],
    ["face_smirk.png", "smirk"],
    ["face_grin.png", "grin"],
    ["face_shocked.png", "shocked"],
    ["face_tears.png", "tears"],
    ["face_angry.png", "angry"],
    ["face_dizzy.png", "dizzy"]
  ]) {
    writePng(fname, 220, 220, () =>
      render3DViewport(
        220,
        220,
        (p) => evalMinifigSDF(p, { yaw: 0.14, theme: "smiley", expression: expr }),
        { ...studioCam, ro: v3(0, 0.68, 1.24), ta: v3(0, 0.64, 0), floorY: null, bokeh: false }
      )
    );
  }

  // 5. Six Diverse Showcase Suites: 3 Cinematic Brickfilms + 3 Authentic AFOL Hits!
  const suites = [
    ["dontpush", buildDontPushCatScene, 6, 6],
    ["rainy", buildRainyUmbrellaScene, 4, 8],
    ["moon", buildMoonFlowerScene, 4, 8],
    ["step", buildSteppingOnBrickScene, 4, 8],
    ["sep", buildBrickSeparatorScene, 4, 8],
    ["ramen", buildBrickRamenScene, 4, 8]
  ];
  for (const [prefix, builder, shotCount, framesPerShot] of suites) {
    for (let s = 0; s < shotCount; s++) {
      writePng(`${prefix}_shot_${s}.png`, 360, 640, () => {
        const { cam, sceneFn } = builder(s, 0.62);
        return render3DViewport(360, 640, sceneFn, cam);
      });
    }
    let frameIdx = 0;
    for (let s = 0; s < shotCount; s++) {
      for (let f = 0; f < framesPerShot; f++) {
        const phase = (f + 0.5) / framesPerShot;
        const idx = frameIdx++;
        writePng(`${prefix}_anim_${String(idx).padStart(2, "0")}.png`, 270, 480, () => {
          const { cam, sceneFn } = builder(s, phase);
          return render3DViewport(270, 480, sceneFn, { ...cam, fastAA: true, maxSteps: 36 });
        });
      }
    }
  }
}

export function buildBoardsManifest(rawDir) {
  const showcaseDir = path.join(ROOT, "assets", "showcase");
  const catDir = path.join(ROOT, "examples", "dont-push-cat", "assets");
  const rainyDir = path.join(ROOT, "examples", "rainy-night-umbrella", "assets");
  const moonDir = path.join(ROOT, "examples", "moon-flower-astronaut", "assets");
  const stepDir = path.join(ROOT, "examples", "stepping-on-a-brick", "assets");
  const sepDir = path.join(ROOT, "examples", "brick-separator-rescue", "assets");
  const ramenDir = path.join(ROOT, "examples", "brick-ramen-cooking", "assets");
  for (const d of [showcaseDir, catDir, rainyDir, moonDir, stepDir, sepDir, ramenDir]) {
    fs.mkdirSync(d, { recursive: true });
  }

  const wavMap = {};
  for (const [prefix, cues, durs] of [
    ["dontpush", ["chime", "click", "drop", "boing", "snap", "clatter"], [0.75, 0.75, 0.75, 0.75, 0.75, 0.75]],
    ["rainy", ["drop", "chime", "chime", "win"], [1.0, 1.0, 1.0, 1.0]],
    ["moon", ["chime", "snap", "boing", "win"], [1.0, 1.0, 1.0, 1.0]],
    ["step", ["click", "drop", "boing", "clatter"], [1.0, 1.0, 1.0, 1.0]],
    ["sep", ["click", "clatter", "chime", "win"], [1.0, 1.0, 1.0, 1.0]],
    ["ramen", ["snap", "clatter", "chime", "win"], [1.0, 1.0, 1.0, 1.0]]
  ]) {
    const wp = path.join(rawDir, `${prefix}_audio.wav`);
    fs.writeFileSync(wp, buildEpisodeWavBuffer(cues.map((sfxCue) => ({ sfxCue })), durs));
    wavMap[prefix] = wp;
  }

  return {
    rootDir: ROOT,
    rawDir,
    turnaround: {
      outZh: path.join(showcaseDir, "minifig_turnaround_sheet.zh.png"),
      outEn: path.join(showcaseDir, "minifig_turnaround_sheet.en.png"),
      outDefault: [path.join(showcaseDir, "minifig_turnaround_sheet.png")],
      views: [
        { file: "turn_front.png", labelZh: "正面 0° · C型爪与心形杯", labelEn: "Front 0° · C-Claw & Mug" },
        { file: "turn_3q.png", labelZh: "斜侧 45° · 橘猫等比锚定", labelEn: "3/4 View · Cat Scale Lock" },
        { file: "turn_side.png", labelZh: "侧面 90° · 梯形与脚趾台阶", labelEn: "Profile 90° · Silhouette" }
      ]
    },
    drift: {
      outZh: path.join(showcaseDir, "drift_rescue_comparison.zh.png"),
      outEn: path.join(showcaseDir, "drift_rescue_comparison.en.png"),
      outDefault: path.join(showcaseDir, "drift_rescue_comparison.png"),
      panels: [
        { file: "drift_1_fingers.png", labelZh: "× 长出鼻子与五指", labelEn: "× 3D Nose & Five Fingers", r: 225, g: 29, b: 72 },
        { file: "drift_2_roblox.png", labelZh: "× Roblox 矩形箱体", labelEn: "× Roblox R6 Box Body", r: 217, g: 119, b: 6 },
        { file: "drift_3_voxel.png", labelZh: "× MC 直角像素块", labelEn: "× Voxel Cube Head", r: 124, g: 58, b: 237 },
        { file: "drift_4_locked.png", labelZh: "✓ 印刷五官 + C型爪", labelEn: "✓ 2D Print + C-Claw", r: 5, g: 150, b: 105 }
      ]
    },
    classicAssetSheet: {
      minifigsOutZh: path.join(showcaseDir, "classic_minifigs_lineup.zh.png"),
      minifigsOutEn: path.join(showcaseDir, "classic_minifigs_lineup.en.png"),
      minifigsOutDefault: path.join(showcaseDir, "classic_minifigs_lineup.png"),
      facesOutZh: path.join(showcaseDir, "classic_faces_atlas.zh.png"),
      facesOutEn: path.join(showcaseDir, "classic_faces_atlas.en.png"),
      facesOutDefault: path.join(showcaseDir, "classic_faces_atlas.png"),
      minifigs: [
        { file: "minifig_smiley.png", labelZh: "Teal Owner · 卫衣铲屎官", labelEn: "Teal Owner + Heart Mug" },
        { file: "minifig_builder.png", labelZh: "AFOL Builder · 橙色起件器", labelEn: "Builder + Separator" },
        { file: "minifig_spaceman.png", labelZh: "Moon Explorer · 月球种花", labelEn: "Astronaut + Moon Flower" },
        { file: "minifig_chef.png", labelZh: "ASMR Chef · 积木料理厨师", labelEn: "Brick Ramen Chef" },
        { file: "minifig_officer.png", labelZh: "Rainy Night · 雨夜分享伞", labelEn: "Rainy Night + Umbrella" },
        { file: "minifig_knight.png", labelZh: "Castle Knight · 剑盾骑士", labelEn: "Castle Knight" }
      ],
      faces: [
        { file: "face_smile.png", labelZh: "Classic Smile · 经典微笑", labelEn: "Classic Smile :)" },
        { file: "face_deadpan.png", labelZh: "Deadpan · 淡定死鱼眼", labelEn: "Deadpan -_-" },
        { file: "face_smirk.png", labelZh: "Cheeky Smirk · 挑眉坏笑", labelEn: "Cheeky Smirk" },
        { file: "face_grin.png", labelZh: "Big Grin · 露齿大笑", labelEn: "Big Grin :D" },
        { file: "face_shocked.png", labelZh: "Shocked · 震惊大眼", labelEn: "Shocked O_O" },
        { file: "face_tears.png", labelZh: "Crying · 瀑布流泪", labelEn: "Waterfall Tears" },
        { file: "face_angry.png", labelZh: "Fierce · 皱眉怒视", labelEn: "Fierce >_<" },
        { file: "face_dizzy.png", labelZh: "KO Dizzy · 眩晕宕机", labelEn: "KO Dizzy X_X" }
      ]
    },
    cases: [
      {
        prefix: "dontpush",
        cinemaMode: true,
        darkBoard: true,
        framesPerShot: 6,
        totalFrames: 36,
        inFps: 8,
        wavPath: wavMap.dontpush,
        sheetZh: path.join(catDir, "dontpush_storyboard_sheet.zh.png"),
        sheetEn: path.join(catDir, "dontpush_storyboard_sheet.en.png"),
        sheetDefault: path.join(catDir, "dontpush_storyboard_sheet.png"),
        gifPath: path.join(catDir, "dont_push_cat.gif"),
        mp4Path: path.join(catDir, "dont_push_cat.mp4"),
        shots: [
          { labelZh: "01 · 橘猫盯上心形杯", labelEn: "01 · Cat Eyes Heart Mug", subtitleEn: "", subtitleZh: "", savePath: path.join(catDir, "shot_01_cat.png") },
          { labelZh: "02 · 主人斜眼紧盯 (反打)", labelEn: "02 · Owner Side-Eye (Reverse)", subtitleEn: "Don't...", subtitleZh: "别动……", savePath: path.join(catDir, "shot_02_owner.png") },
          { labelZh: "03 · 半眯眼挑衅推杯", labelEn: "03 · Smug Eye-Contact Push", subtitleEn: "Don't push.", subtitleZh: "别推。", savePath: path.join(catDir, "shot_03_push.png") },
          { labelZh: "04 · 飞身跃桌救杯子", labelEn: "04 · Flying Desk Dive-Catch", subtitleEn: "GOT IT!", subtitleZh: "接住了！", savePath: path.join(catDir, "shot_04_dive.png") },
          { labelZh: "05 · 等等…电脑不行!!", labelEn: "05 · Wait... Not the Laptop!", subtitleEn: "Not that one—", subtitleZh: "那个不行——", savePath: path.join(catDir, "shot_05_shock.png") },
          { labelZh: "06 · 黑场巨响 → 电脑坠地", labelEn: "06 · Smash Cut → Floor Payoff", subtitleEn: "DON'T PUSH", subtitleZh: "《别推》", titleOverlay: true, savePath: path.join(catDir, "shot_06_payoff.png") }
        ]
      },
      {
        prefix: "rainy",
        cinemaMode: true,
        darkBoard: true,
        framesPerShot: 8,
        inFps: 8,
        wavPath: wavMap.rainy,
        sheetZh: path.join(rainyDir, "rainy_storyboard_sheet.zh.png"),
        sheetEn: path.join(rainyDir, "rainy_storyboard_sheet.en.png"),
        sheetDefault: path.join(rainyDir, "rainy_storyboard_sheet.png"),
        gifPath: path.join(rainyDir, "rainy_night_umbrella.gif"),
        mp4Path: path.join(rainyDir, "rainy_night_umbrella.mp4"),
        shots: [
          { labelZh: "01 · 暴雨霓虹焦外独等", labelEn: "01 · Rainy Bokeh Bus Stop", subtitleEn: "Pouring rain...", subtitleZh: "雨越下越大…" },
          { labelZh: "02 · 陌生人撑伞走近", labelEn: "02 · Shared Brick Umbrella", subtitleEn: "Here, step in.", subtitleZh: "进来躲会儿雨" },
          { labelZh: "03 · 伞下暖光相视一笑", labelEn: "03 · Warm Bokeh Smile", subtitleEn: "Thank you.", subtitleZh: "谢谢你。" },
          { labelZh: "04 · 把伞留给陌生人", labelEn: "04 · Leaving the Umbrella", subtitleEn: "Keep it!", subtitleZh: "伞留给你！" }
        ]
      },
      {
        prefix: "moon",
        cinemaMode: true,
        darkBoard: true,
        framesPerShot: 8,
        inFps: 8,
        wavPath: wavMap.moon,
        sheetZh: path.join(moonDir, "moon_storyboard_sheet.zh.png"),
        sheetEn: path.join(moonDir, "moon_storyboard_sheet.en.png"),
        sheetDefault: path.join(moonDir, "moon_storyboard_sheet.png"),
        gifPath: path.join(moonDir, "moon_flower_astronaut.gif"),
        mp4Path: path.join(moonDir, "moon_flower_astronaut.mp4"),
        shots: [
          { labelZh: "01 · 地出星空发现嫩芽", labelEn: "01 · Earth-Rise Lunar Sprout", subtitleEn: "A green stem?!", subtitleZh: "月球上有嫩芽？" },
          { labelZh: "02 · C型爪轻扣洋红花瓣", labelEn: "02 · C-Claw Flower Snap", subtitleEn: "Click...", subtitleZh: "轻轻扣上……" },
          { labelZh: "03 · 月面绽放微光颗粒", labelEn: "03 · Lunar Bloom Glow", subtitleEn: "It bloomed!", subtitleZh: "开花了！" },
          { labelZh: "04 · 地球升起·月球之花", labelEn: "04 · Flower Under Earth-Rise", subtitleEn: "Home, look!", subtitleZh: "地球，你看！" }
        ]
      },
      {
        prefix: "step",
        framesPerShot: 8,
        inFps: 8,
        wavPath: wavMap.step,
        sheetZh: path.join(stepDir, "step_storyboard_sheet.zh.png"),
        sheetEn: path.join(stepDir, "step_storyboard_sheet.en.png"),
        sheetDefault: path.join(stepDir, "step_storyboard_sheet.png"),
        gifPath: path.join(stepDir, "stepping_on_a_brick.gif"),
        mp4Path: path.join(stepDir, "stepping_on_a_brick.mp4"),
        shots: [
          { labelZh: "01 · 深夜摸黑踮脚", labelEn: "01 · Midnight Tiptoe", chatEn: "2 AM snack...", bubbleX: 132, bubbleY: 38, savePath: path.join(stepDir, "shot_01_tiptoe.png") },
          { labelZh: "02 · 踩中 2×4 红砖!", labelEn: "02 · THE 2×4 BRICK!", chatEn: "NOOO!!", bubbleX: 162, bubbleY: 36, savePath: path.join(stepDir, "shot_02_impact.png") },
          { labelZh: "03 · 原地痛到起飞", labelEn: "03 · Instant Orbit", chatEn: "MY FOOT!!", bubbleX: 160, bubbleY: 28, savePath: path.join(stepDir, "shot_03_launch.png") },
          { labelZh: "04 · 彻底宕机躺平", labelEn: "04 · Critical KO", chatEn: "999 DMG...", bubbleX: 160, bubbleY: 94, savePath: path.join(stepDir, "shot_04_ko.png") }
        ]
      },
      {
        prefix: "sep",
        framesPerShot: 8,
        inFps: 8,
        wavPath: wavMap.sep,
        sheetZh: path.join(sepDir, "sep_storyboard_sheet.zh.png"),
        sheetEn: path.join(sepDir, "sep_storyboard_sheet.en.png"),
        sheetDefault: path.join(sepDir, "sep_storyboard_sheet.png"),
        gifPath: path.join(sepDir, "brick_separator_rescue.gif"),
        mp4Path: path.join(sepDir, "brick_separator_rescue.mp4"),
        shots: [
          { labelZh: "01 · 发现死锁双薄片", labelEn: "01 · Stuck 2×4 Plates", chatEn: "Easy split...", bubbleX: 122, bubbleY: 38 },
          { labelZh: "02 · 双爪猛掰纹丝不动", labelEn: "02 · Zero Budge Strain", chatEn: "STUCK!!", bubbleX: 122, bubbleY: 38 },
          { labelZh: "03 · 橙色起件器天降", labelEn: "03 · Orange Separator!", chatEn: "THE SAVIOR!", bubbleX: 126, bubbleY: 36 },
          { labelZh: "04 · 咔嗒清脆弹开!", labelEn: "04 · Clean SNAP!", chatEn: "SNAP!!", bubbleX: 126, bubbleY: 32 }
        ]
      },
      {
        prefix: "ramen",
        framesPerShot: 8,
        inFps: 8,
        wavPath: wavMap.ramen,
        sheetZh: path.join(ramenDir, "ramen_storyboard_sheet.zh.png"),
        sheetEn: path.join(ramenDir, "ramen_storyboard_sheet.en.png"),
        sheetDefault: path.join(ramenDir, "ramen_storyboard_sheet.png"),
        gifPath: path.join(ramenDir, "brick_ramen_cooking.gif"),
        mp4Path: path.join(ramenDir, "brick_ramen_cooking.mp4"),
        shots: [
          { labelZh: "01 · 积木切出 1×1 橙粒", labelEn: "01 · Chop 1×1 Studs", chatEn: "Chop! Click!", bubbleX: 160, bubbleY: 36 },
          { labelZh: "02 · 蓝水粒黄面条下锅", labelEn: "02 · Studs Into Pot", chatEn: "Clack-clack!", bubbleX: 160, bubbleY: 36 },
          { labelZh: "03 · 透明橙火粒爆炒", labelEn: "03 · Brick Simmer", chatEn: "Sizzle!", bubbleX: 160, bubbleY: 36 },
          { labelZh: "04 · 积木拉面出锅!", labelEn: "04 · Brick Ramen!", chatEn: "Bon Appetit!", bubbleX: 160, bubbleY: 36 }
        ]
      }
    ]
  };
}

function profileOverridesFromArgv(argv) {
  const get = (flag) => {
    const idx = argv.indexOf(flag);
    return idx !== -1 && argv[idx + 1] ? argv[idx + 1] : undefined;
  };
  return { quality: get("--quality"), fps: get("--fps"), renderFps: get("--render-fps"), resolution: get("--resolution"), stopMotion: get("--stop-motion") };
}

/**
 * The episode's render profile. A stop-motion episode (the default, 12 pictures a second) only
 * renders the plates it shows: the plate rate follows the stop-motion rate unless --render-fps
 * or spec.renderFps says otherwise.
 */
export function resolveEpisodeProfile(specData = {}, overrides = {}) {
  const stop = resolveStopMotion(specData.look || {}, overrides.stopMotion);
  const o = { ...overrides };
  if (stop > 0 && !o.renderFps && !specData.renderFps) o.renderFps = stop;
  return { ...resolveQualityProfile(specData, o), stopMotion: stop };
}

/** Plate file name for shot s, plate k. */
function plateName(prefix, s, k) {
  return `${prefix}_s${String(s).padStart(3, "0")}_p${String(k).padStart(4, "0")}.png`;
}

// Bump when the renderer output changes so kept plates (--keep-tmp) are re-rendered.
const PLATE_RENDERER_VERSION = "1.4.0-director-plates";

// Spec keys only the edit stage reads (finish, captions, sound, publishing): re-grading,
// re-captioning or re-scoring reuses kept plates.
const EDIT_STAGE_SPEC_KEYS = ["style", "look", "audio", "captions", "captionSpeakers", "hookText", "platform", "platforms", "safeZone", "publish", "logline", "endTitle"];
const EDIT_STAGE_SHOT_KEYS = ["grade", "sfx", "sfxCue", "music", "titleCard", "slate", "bloom", "stickers"];
const EDIT_STAGE_CAMERA_KEYS = ["dof", "aperture", "focus", "focusTo", "focusWindow"];

function plateShotKey(shot = {}) {
  const rest = { ...shot };
  for (const key of EDIT_STAGE_SHOT_KEYS) delete rest[key];
  if (rest.camera && typeof rest.camera === "object") {
    rest.camera = { ...rest.camera };
    for (const key of EDIT_STAGE_CAMERA_KEYS) delete rest.camera[key];
  }
  if (Array.isArray(rest.dialogue)) {
    rest.dialogue = rest.dialogue.map((d) => {
      if (!d || typeof d !== "object") return d;
      const line = { ...d };
      for (const key of ["zh", "en", "text"]) if (typeof line[key] === "string") line[key] = stripEmphasis(line[key]);
      return line;
    });
  }
  return JSON.stringify(rest);
}

/**
 * Resumable renders reuse plates that already exist. A per-shot signature (renderer version,
 * profile, global spec, the shot and its predecessor, exact plate times) makes sure a kept plate
 * is only reused when it would render identically; stale shots are cleared.
 */
function syncPlateManifest(tmpRoot, prefix, specData, timeline, profile, extraDirs = []) {
  const manifestPath = path.join(tmpRoot, "plates_manifest.json");
  let prev = {};
  try {
    prev = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch {
    prev = {};
  }
  const { shots: _ignored, ...globalSpec } = specData;
  for (const key of EDIT_STAGE_SPEC_KEYS) delete globalSpec[key];
  const globalKey = JSON.stringify({ v: PLATE_RENDERER_VERSION, W: profile.renderW, H: profile.renderH, steps: profile.maxSteps, aa: profile.aa, spec: globalSpec });
  const globalSig = crypto.createHash("sha1").update(globalKey).digest("hex");
  const next = { version: PLATE_RENDERER_VERSION, global: globalSig, shots: {} };
  const existing = fs.existsSync(tmpRoot) ? fs.readdirSync(tmpRoot) : [];
  let cleared = 0;
  const drop = (dir, f) => {
    const fp = path.join(dir, f);
    if (fs.existsSync(fp)) {
      fs.rmSync(fp, { force: true });
      cleared++;
    }
  };
  if (prev.global !== globalSig) {
    for (const f of existing) if (/^(turn_(front|3q|side)|cast_acting_\d+)\.png$/.test(f)) drop(tmpRoot, f);
    for (const dir of extraDirs) if (dir && fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (f.endsWith("_avatar.png")) drop(dir, f);
  }
  for (const e of timeline.shots) {
    const sig = crypto
      .createHash("sha1")
      .update(globalKey)
      .update(plateShotKey(specData.shots[e.index] || {}))
      .update(plateShotKey(specData.shots[e.index - 1] || {}))
      .update(e.plateTimes.map((t) => t.toFixed(5)).join(","))
      .digest("hex");
    next.shots[e.index] = sig;
    if (!prev.shots || prev.shots[e.index] !== sig) {
      if (existing.includes(`${prefix}_shot_${e.index}.png`)) drop(tmpRoot, `${prefix}_shot_${e.index}.png`);
      const stem = `${prefix}_s${String(e.index).padStart(3, "0")}_p`;
      for (const f of existing) {
        if (f.startsWith(stem) && f.endsWith(".png")) {
          fs.rmSync(path.join(tmpRoot, f), { force: true });
          cleared++;
        }
      }
    }
  }
  fs.writeFileSync(manifestPath, JSON.stringify(next, null, 2), "utf8");
  return cleared;
}

function readSpecFile(specPath) {
  return JSON.parse(fs.readFileSync(specPath, "utf8").replace(/^﻿/, ""));
}

function renderCustomSpecShard(specPath, rawDir, force, shardIdx, shardCount, outDir = "", overrides = {}) {
  const specData = readSpecFile(specPath);
  const { primaryCast, castEntries, buildShotScene } = buildDeclarativeEpisodeBuilder(specData);
  const { shotDurations } = computeEpisodeTimingPlan(specData);
  const profile = resolveEpisodeProfile(specData, overrides);
  const timeline = buildEditTimeline(specData, shotDurations, profile);
  const prefix = (specData.slug || path.basename(specPath, path.extname(specPath)) || "episode").replace(/[^a-z0-9_-]/gi, "_");

  fs.mkdirSync(rawDir, { recursive: true });
  const avatarsDir = outDir ? path.join(outDir, "avatars") : path.join(rawDir, "avatars");
  fs.mkdirSync(avatarsDir, { recursive: true });

  let taskCounter = 0;
  let rendered = 0;
  const writePngTo = (targetDir, name, w, h, computeFn) => {
    const myTask = taskCounter++;
    if (myTask % shardCount !== shardIdx) return;
    const outPath = path.join(targetDir, name);
    if (!force && fs.existsSync(outPath) && fs.statSync(outPath).size > 1000) return;
    fs.writeFileSync(outPath, encodePNG(w, h, computeFn()));
    rendered++;
  };
  const writePng = (name, w, h, computeFn) => writePngTo(rawDir, name, w, h, computeFn);

  const studioCam = {
    ro: v3(0, 0.24, 2.72),
    ta: v3(0, 0.04, 0),
    fov: 1.95,
    bgTop: [224, 242, 254],
    bgBot: [248, 250, 252],
    floorY: -0.86,
    floorStyle: "studded_baseplate",
    floorColor1: [74, 184, 92],
    floorColor2: [66, 174, 84],
    studColor: [74, 184, 92]
  };
  const portraitCam = { ro: v3(0.08, 0.66, 1.44), ta: v3(0, 0.58, 0), fov: 2.08, bgTop: [224, 242, 254], bgBot: [248, 250, 252], floorY: null, bokeh: false };
  const castCfg = (ce, extra = {}) => ({ theme: ce.theme, customPalette: ce.customPalette, noAccessories: ce.noAccessories, shortLegs: ce.shortLegs, backProp: ce.defaultBackProp, ...extra });

  // 1. Turnaround (front / 3/4 / profile) of the lead.
  for (const [fname, yaw] of [["turn_front.png", 0.0], ["turn_3q.png", 0.68], ["turn_side.png", 1.52]]) {
    writePng(fname, 420, 520, () =>
      render3DViewport(420, 520, (p) => evalMinifigSDF(p, castCfg(primaryCast, { yaw, expression: primaryCast.defaultFace || "smile" })), { ...studioCam, footZones: [{ x: 0, z: 0, yaw }] })
    );
  }

  // 2. Cast acting sheet cells + 256x256 avatar crops.
  castEntries.forEach((ce, idx) => {
    const actPose = resolveSignatureActingPose(ce, idx);
    writePng(`cast_acting_${idx}.png`, 380, 460, () =>
      render3DViewport(380, 460, (p) => evalMinifigSDF(p, castCfg(ce, actPose)), { ...studioCam, footZones: [{ x: 0, z: 0, yaw: actPose.yaw || 0 }] })
    );
    const safeId = String(ce.id || `cast_${idx}`).replace(/[^a-z0-9_-]/gi, "_");
    writePngTo(avatarsDir, `${safeId}_avatar.png`, 256, 256, () => render3DViewport(256, 256, (p) => evalMinifigSDF(p, castCfg(ce, { ...actPose, pos: v3(0, 0, 0), waistPitch: 0.05 })), portraitCam));
  });

  // 3. Storyboard keyframes (one still per shot at the beat's key moment).
  const shotCount = specData.shots.length;
  for (let s = 0; s < shotCount; s++) {
    writePng(`${prefix}_shot_${s}.png`, 360, 640, () => {
      const { cam, sceneFn } = buildShotScene(s, 0.55, 0.55 * (shotDurations[s] || 3));
      return render3DViewport(360, 640, sceneFn, cam);
    });
  }

  // 4. Animation plates on the edit timeline grid (handles included for transitions). The lens
  //    (depth of field) and the grade are applied in the edit, so plates carry depth and skip
  //    the viewport's own bokeh and vignette.
  const total = timeline.shots.reduce((acc, e) => acc + e.plateCount, 0);
  const t0 = Date.now();
  for (const e of timeline.shots) {
    for (let k = 0; k < e.plateCount; k++) {
      const t = e.plateTimes[k];
      writePng(plateName(prefix, e.index, k), profile.renderW, profile.renderH, () => {
        const { cam, sceneFn } = buildShotScene(e.index, clamp(t / e.dur, 0, 1), t);
        return render3DViewport(profile.renderW, profile.renderH, sceneFn, {
          ...cam,
          maxSteps: Math.max(36, profile.maxSteps + 8),
          aaMode: profile.aa ? "adaptive" : "fast",
          adaptive: profile.adaptive !== false,
          bokeh: false,
          vignette: false,
          depthAlpha: true
        });
      });
      if (rendered > 0 && rendered % 24 === 0 && taskCounter % shardCount === shardIdx) {
        const mine = Math.ceil(total / shardCount);
        const el = (Date.now() - t0) / 1000;
        console.log(`[shard ${shardIdx + 1}/${shardCount}] ${rendered}/${mine} images · ${(el / rendered).toFixed(1)}s each`);
      }
    }
  }
}

/** Write the review-friendly edit decision list next to the deliverables. */
function writeEditDecisionList(outDir, specData, timeline, profile) {
  const shots = specData.shots || [];
  const edl = {
    title: specData.titleZh || specData.titleEn || specData.slug || "episode",
    durationSec: Number(timeline.totalSec.toFixed(3)),
    fps: profile.fps,
    stopMotion: profile.stopMotion ? `${profile.stopMotion} pictures/s` : "every frame",
    render: { quality: profile.name, plates: `${profile.renderW}x${profile.renderH}@${profile.renderFps}fps`, delivery: `${profile.outW}x${profile.outH}@${profile.fps}fps` },
    shots: timeline.shots.map((e) => {
      const sh = shots[e.index] || {};
      return {
        shot: e.index + 1,
        start: Number(e.start.toFixed(3)),
        end: Number(e.end.toFixed(3)),
        duration: Number(e.dur.toFixed(3)),
        transitionIn: e.transIn,
        role: sh.role || sh.beat || "",
        camera: isCinematicCamera(sh.camera) ? describeCamera(sh.camera, "en") : sh.cameraEn || (sh.camera && sh.camera.preset) || "",
        cameraZh: isCinematicCamera(sh.camera) ? describeCamera(sh.camera, "zh") : sh.cameraZh || "",
        grade: sh.grade || (specData.look && specData.look.grade) || "",
        dialogue: (sh.dialogue || []).map((d) => ({ speaker: d.speaker, zh: d.zh === undefined ? undefined : stripEmphasis(d.zh), en: d.en === undefined ? undefined : stripEmphasis(d.en) })),
        plates: e.plateCount
      };
    })
  };
  fs.writeFileSync(path.join(outDir, "edit_decision_list.json"), JSON.stringify(edl, null, 2), "utf8");
  return edl;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]).endsWith("render_preview.mjs");
if (isMain) {
  if (process.argv.includes("--help") || process.argv.includes("-h")) {
    console.log(`Usage:
  node scripts/render_preview.mjs --spec <episode.json> --out-dir <dir> [options]
  node scripts/render_preview.mjs [--raw-dir <dir>] [--force] [--only <prefixes>] [--shots-only]

Episode options:
  --quality draft|standard|high   plate size, anti-aliasing and ray steps (default standard)
  --style cinematic|in_game       cinematic: macro depth of field, tabletop light, film look, grain
  --stop-motion <n>|off           brickfilm frame holds: n pictures a second (default 12, "on twos")
  --motion smooth|bounce          bounce adds squash, overshoot and settle to moves (default smooth)
  --fps <n> --render-fps <n> --resolution <WxH>
  --workers <n>                   parallel plate renderers (default min(8, cores - 1))
  --force                         re-render every plate (plates are cached by shot)`);
    process.exit(0);
  }

  const getArg = (flag) => {
    const idx = process.argv.indexOf(flag);
    return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : null;
  };
  const specArg = getArg("--spec");
  const outDirArg = getArg("--out-dir");
  const force = process.argv.includes("--force");
  const shardArg = getArg("--shard");

  if (specArg) {
    const absSpec = path.resolve(specArg);
    if (!fs.existsSync(absSpec)) {
      console.error(`ERROR: Spec file not found: ${absSpec}`);
      process.exit(1);
    }
    const specData = readSpecFile(absSpec);
    if (!Array.isArray(specData.shots) || specData.shots.length === 0) {
      console.error("ERROR: Spec file must contain a non-empty shots[] array");
      process.exit(1);
    }
    if (getArg("--motion")) specData.motion = getArg("--motion");
    const overrides = profileOverridesFromArgv(process.argv);
    const outDir = outDirArg ? path.resolve(outDirArg) : path.join(path.dirname(absSpec), "assets");
    const tmpRoot = getArg("--raw-dir") ? path.resolve(getArg("--raw-dir")) : path.join(outDir, ".render_tmp");
    if (shardArg) {
      const [sIdx, sTotal] = shardArg.split("/").map(Number);
      renderCustomSpecShard(absSpec, tmpRoot, force, sIdx, sTotal, outDir, overrides);
      process.exit(0);
    }
    fs.mkdirSync(outDir, { recursive: true });
    fs.mkdirSync(tmpRoot, { recursive: true });

    const slug = (specData.slug || path.basename(absSpec, path.extname(absSpec))).replace(/[^a-z0-9_-]/gi, "_");
    const { shotDurations } = computeEpisodeTimingPlan(specData);
    const profile = resolveEpisodeProfile(specData, overrides);
    const timeline = buildEditTimeline(specData, shotDurations, profile);
    const plateTotal = timeline.shots.reduce((acc, e) => acc + e.plateCount, 0);
    const workers = clamp(Number(getArg("--workers")) || Math.min(8, Math.max(1, os.cpus().length - 1)), 1, 16);
    const stale = syncPlateManifest(tmpRoot, slug, specData, timeline, profile, [path.join(outDir, "avatars")]);
    if (stale > 0) console.log(`Cleared ${stale} stale plates / keyframes (spec, profile or renderer changed)`);
    console.log(
      `Rendering "${slug}": ${timeline.shots.length} shots, ${timeline.totalSec.toFixed(1)}s, ${plateTotal} plates ` +
        `(${profile.renderW}x${profile.renderH} @ ${profile.renderFps}fps) -> ${profile.outW}x${profile.outH} @ ${profile.fps}fps, ` +
        `${profile.stopMotion ? `stop motion ${profile.stopMotion}/s` : "every frame"}, motion ${resolveMotionStyle(specData)}, ${workers} workers [${profile.name}]`
    );
    const renderStart = Date.now();
    const passthrough = [];
    for (const flag of ["--quality", "--fps", "--render-fps", "--resolution", "--motion", "--stop-motion"]) {
      if (getArg(flag)) passthrough.push(flag, getArg(flag));
    }
    await Promise.all(
      Array.from({ length: workers }, (_, i) => new Promise((resolve, reject) => {
        const args = [process.argv[1], "--spec", absSpec, "--out-dir", outDir, "--raw-dir", tmpRoot, "--shard", `${i}/${workers}`, ...passthrough];
        if (force) args.push("--force");
        const child = spawn(process.execPath, args, { stdio: "inherit" });
        child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`Custom shard ${i} exited ${code}`))));
      }))
    );
    console.log(`Plates rendered in ${((Date.now() - renderStart) / 60000).toFixed(1)} min`);

    const { castEntries, buildShotScene } = buildDeclarativeEpisodeBuilder(specData);
    // Boards (turnaround, cast acting sheet, storyboard contact sheet) via System.Drawing on
    // Windows. totalFrames 0: the board composer skips its legacy frame video; the edit below
    // makes the MP4.
    const customManifest = {
      rootDir: outDir,
      rawDir: tmpRoot,
      turnaround: {
        outZh: path.join(outDir, "turnaround_sheet.zh.png"),
        outEn: path.join(outDir, "turnaround_sheet.en.png"),
        outDefault: [path.join(outDir, "turnaround_sheet.png")],
        views: [
          { file: "turn_front.png", labelZh: "正面 0°", labelEn: "Front 0°" },
          { file: "turn_3q.png", labelZh: "斜侧 45°", labelEn: "3/4 View 45°" },
          { file: "turn_side.png", labelZh: "侧面 90°", labelEn: "Profile 90°" }
        ]
      },
      castActingSheet: {
        outZh: path.join(outDir, "cast_acting_sheet.zh.png"),
        outEn: path.join(outDir, "cast_acting_sheet.en.png"),
        outDefault: path.join(outDir, "cast_acting_sheet.png"),
        panels: castEntries.map((ce, idx) => ({
          file: `cast_acting_${idx}.png`,
          titleEn: `${ce.name} (${ce.rig})`,
          titleZh: `${ce.name} (${ce.rig})`,
          momentEn: String(ce.performanceDNA?.actingMomentEn || "Signature acting moment").slice(0, 78),
          momentZh: String(ce.performanceDNA?.actingMomentZh || "标志性瞬间表演").slice(0, 38)
        }))
      },
      drift: { panels: [{ file: "__skip__" }] },
      cases: [
        {
          prefix: slug,
          framePadWidth: 4,
          totalFrames: 0,
          sheetZh: path.join(outDir, "storyboard_sheet.zh.png"),
          sheetEn: path.join(outDir, "storyboard_sheet.en.png"),
          sheetDefault: path.join(outDir, "storyboard_sheet.png"),
          shots: specData.shots.map((sh, idx) => {
            const num = String(idx + 1).padStart(2, "0");
            const { autoBubble } = buildShotScene(idx, 0.55);
            return {
              frameCount: 0,
              labelZh: sh.labelZh || `${num} · ${sh.role || `镜头 ${num}`}`,
              labelEn: sh.labelEn || `${num} · ${(sh.role || `Shot ${num}`).split("/")[0].trim()}`,
              chatEn: sh.chatEn || "",
              bubbleX: sh.bubbleX ?? autoBubble.bubbleX,
              bubbleY: sh.bubbleY ?? autoBubble.bubbleY,
              savePath: path.join(outDir, `shot_${num}.png`)
            };
          })
        }
      ]
    };
    const manifestPath = path.join(tmpRoot, "boards_manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(customManifest, null, 2), "utf8");
    const ps1Path = path.join(ROOT, "scripts", "compose_boards.ps1");
    if (process.platform === "win32" && fs.existsSync(ps1Path) && !process.argv.includes("--no-boards")) {
      try {
        execFileSync("powershell", ["-ExecutionPolicy", "Bypass", "-File", ps1Path, "-ManifestPath", manifestPath], { stdio: "inherit" });
      } catch (err) {
        console.warn(`WARN: board composition failed (${err.message}); continuing with the video edit.`);
      }
    } else {
      specData.shots.forEach((_, idx) => {
        const src = path.join(tmpRoot, `${slug}_shot_${idx}.png`);
        if (fs.existsSync(src)) fs.copyFileSync(src, path.join(outDir, `shot_${String(idx + 1).padStart(2, "0")}.png`));
      });
    }
    writeEditDecisionList(outDir, specData, timeline, profile);
    if (!hasFfmpeg()) {
      console.warn("WARN: ffmpeg not found on PATH: plates and boards are rendered, but the MP4 edit was skipped.");
      process.exit(0);
    }

    // Edit: soundtrack + captions + composited frames (lens, grade, stop-motion holds) -> MP4.
    const cameraAt = (s, phase, t) => {
      const sc = buildShotScene(s, phase, t);
      return { cam: sc.cam, aimPoint: sc.aimPoint, focusPoints: sc.focusPoints };
    };
    const platformArg = getArg("--platform");
    const headAnchor = (s, castId, phase) => {
      const sc = buildShotScene(s, phase);
      const who = sc.actorWorld.find((a) => a.castId === castId) || sc.actorWorld[0];
      if (!who) return null;
      return projectPoint(v3(who.pos.x, who.pos.y + 1.0, who.pos.z), sc.cam, profile.outW, profile.outH);
    };
    const nameOf = new Map((specData.cast || []).map((c) => [c.id, c.displayName || c.name || c.id]));
    const assName = `${slug}.ass`;
    fs.writeFileSync(
      path.join(tmpRoot, assName),
      buildAssSubtitles(specData, timeline, { outW: profile.outW, outH: profile.outH, headAnchor, platform: platformArg, speakerLabel: specData.captionSpeakers ? (id) => nameOf.get(id) || id : null }),
      "utf8"
    );
    fs.copyFileSync(path.join(tmpRoot, assName), path.join(outDir, `${slug}.subtitles.ass`));
    const wavName = `${slug}_audio.wav`;
    fs.writeFileSync(path.join(tmpRoot, wavName), buildSoundtrack(specData, timeline, { baseDir: path.dirname(absSpec) }));
    const style = resolveEpisodeStyle(specData, getArg("--style"));
    const finish = prepareFinish(resolveFinish(specData, style, { stopMotion: overrides.stopMotion }), tmpRoot, slug);
    const frameSource = createFrameSource({
      timeline,
      spec: specData,
      W: profile.renderW,
      H: profile.renderH,
      platePath: (s, k) => path.join(tmpRoot, plateName(slug, s, k)),
      cameraAt,
      style,
      finish,
      depthPlates: true
    });
    const mp4Path = path.join(outDir, `${slug}.mp4`);
    const musicArg = getArg("--music") || (specData.audio && specData.audio.music ? path.resolve(path.dirname(absSpec), specData.audio.music) : null);
    const finishNote = [finish.film ? `film ${finish.film}` : "", finish.dof > 0 ? `f/${finish.aperture}` : "", finish.bloom > 0 ? "bloom" : "", finish.grain > 0 ? "grain" : "", finish.stopMotion ? `on ${24 / finish.stopMotion === 2 ? "twos" : `${finish.stopMotion}/s`}` : ""].filter(Boolean).join(", ");
    console.log(`Editing ${Math.round(timeline.totalSec * profile.fps)} frames -> ${mp4Path} [style ${style}${finishNote ? `: ${finishNote}` : ""}]`);
    await encodeEpisode({
      frameSource,
      timeline,
      W: profile.renderW,
      H: profile.renderH,
      profile,
      workDir: tmpRoot,
      assName,
      wavName,
      mp4Path,
      style,
      finish,
      encoder: getArg("--encoder"),
      musicFile: musicArg,
      musicVolume: specData.audio && specData.audio.musicVolume,
      loudness: specData.audio && specData.audio.loudness,
      onProgress: (f, n, ms) => {
        if (f > 0) console.log(`  edit ${f}/${n} frames (${(((ms / f) * (n - f)) / 1000).toFixed(0)}s left)`);
      }
    });
    if (!process.argv.includes("--no-gif")) {
      try {
        makePreviewGif(mp4Path, path.join(outDir, `${slug}.gif`), { maxSec: timeline.totalSec > 20 ? 12 : 20 });
      } catch (err) {
        console.warn(`WARN: preview GIF failed: ${err.message}`);
      }
    }
    if (!process.argv.includes("--keep-tmp")) fs.rmSync(tmpRoot, { recursive: true, force: true });
    console.log(`Rendered brickfilm episode: ${mp4Path} (${timeline.totalSec.toFixed(1)}s, total ${((Date.now() - renderStart) / 60000).toFixed(1)} min)`);
    process.exit(0);
  }

  const rawDir = getArg("--raw-dir") ? path.resolve(getArg("--raw-dir")) : path.join(ROOT, "tmp", "raw_3d");
  const onlyPrefixes = getArg("--only") ? getArg("--only").split(",") : null;
  const shotsOnly = process.argv.includes("--shots-only");
  if (shardArg) {
    const [sIdx, sTotal] = shardArg.split("/").map(Number);
    renderRawPanelSet(rawDir, force, sIdx, sTotal, onlyPrefixes, shotsOnly);
    process.exit(0);
  }
  fs.mkdirSync(rawDir, { recursive: true });
  const workers = clamp(Number(getArg("--workers")) || 6, 1, 6);
  await Promise.all(
    Array.from({ length: workers }, (_, i) => new Promise((resolve, reject) => {
      const args = [process.argv[1], "--raw-dir", rawDir, "--shard", `${i}/${workers}`];
      if (force) args.push("--force");
      if (shotsOnly) args.push("--shots-only");
      if (onlyPrefixes) args.push("--only", onlyPrefixes.join(","));
      const child = spawn(process.execPath, args, { stdio: "inherit" });
      child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`Shard ${i} exited ${code}`))));
    }))
  );
  console.log(`Rendered raw 3D brickfilm panel set into ${rawDir} using ${workers} parallel workers`);
  if (process.platform === "win32") {
    const manifestPath = path.join(ROOT, "tmp", "boards_manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(buildBoardsManifest(rawDir), null, 2), "utf8");
    const ps1Path = path.join(ROOT, "scripts", "compose_boards.ps1");
    if (fs.existsSync(ps1Path)) {
      execFileSync("powershell", ["-ExecutionPolicy", "Bypass", "-File", ps1Path, "-ManifestPath", manifestPath], { stdio: "inherit" });
    }
  }
}
