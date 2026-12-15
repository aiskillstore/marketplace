#!/usr/bin/env node
/**
 * edit_pipeline.mjs
 * Zero-dependency "editing suite" for the local renderer (Node standard library + ffmpeg).
 *
 * - Quality profiles that decouple render resolution / animation rate from delivery
 *   resolution / frame rate (e.g. 360x640 plates at 12 fps -> 1080x1920 at 24 fps).
 * - An edit timeline with per-shot handles and real transitions (dissolve, dip to black or
 *   white, whip pan, smash cut, zoom-through, wipe).
 * - "Animate on twos, camera on ones": every output frame re-frames the nearest plate to the
 *   camera solved at that exact instant, so dolly / pan / zoom / handheld motion is smooth
 *   at 24-30 fps even when characters animate at 8-12 fps.
 * - Per-shot colour grades + vignette, depth of field from the plates' depth channel and the
 *   delivery finish of film_finish.mjs (film look, bloom, grain), tagged BT.709.
 * - Platform-safe ASS captions (emphasis, pop-in, progress bar), comic speech
 *   bubbles and title cards rendered by libass at delivery resolution (crisp at any render size).
 * - A synthesized stereo score (chord progression, bass, arps, drums with an energy curve), SFX
 *   bank, character voice blips, ducking, room reverb, optional external music / voice-over,
 *   mastered to -14 LUFS.
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { TRANSITIONS, hash01, postCameraJitter, isCinematicCamera, projectPoint } from "./cinema_rig.mjs";
import { BT709_OUTPUT_ARGS, autoAperture, buildFilmLutCube, createBloom, createDepthOfField, deliveryFilterGraph, filmLookTransform, resolveEpisodeStyle, resolveFinish } from "./film_finish.mjs";

export {
  RENDER_STYLES,
  DEFAULT_EPISODE_STYLE,
  FILM_LOOKS,
  normalizeRenderStyle,
  resolveEpisodeStyle,
  resolveFinish,
  deliveryFilterGraph,
  clipFinishChain,
  applyRenderStyle,
  buildFilmLutCube,
  filmLookTransform,
  createDepthOfField,
  createBloom,
  autoAperture,
  encodeDepth,
  BT709_OUTPUT_ARGS
} from "./film_finish.mjs";

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------------------------------
// Quality profiles
// ---------------------------------------------------------------------------------------

export const QUALITY_PROFILES = {
  // renderFps "full" = characters animate on every delivered frame (no more "on twos" stutter).
  // Pass --render-fps 12 for a faster blocking preview.
  draft: { renderW: 270, renderH: 480, renderFps: "full", outW: 720, outH: 1280, maxSteps: 28, adaptive: true, aa: false, crf: 21, preset: "veryfast" },
  standard: { renderW: 360, renderH: 640, renderFps: "full", outW: 1080, outH: 1920, maxSteps: 34, adaptive: true, aa: false, crf: 18, preset: "medium" },
  high: { renderW: 540, renderH: 960, renderFps: "full", outW: 1080, outH: 1920, maxSteps: 40, adaptive: true, aa: true, crf: 17, preset: "slow" },
  ultra: { renderW: 720, renderH: 1280, renderFps: "full", outW: 1080, outH: 1920, maxSteps: 48, adaptive: true, aa: true, crf: 16, preset: "slow" }
};

/** Resolve the effective quality profile from spec + CLI overrides. */
export function resolveQualityProfile(spec = {}, overrides = {}) {
  const name = String(overrides.quality || spec.quality || "standard").toLowerCase();
  const base = { ...(QUALITY_PROFILES[name] || QUALITY_PROFILES.standard), name: QUALITY_PROFILES[name] ? name : "standard" };
  const fps = clamp(Number(overrides.fps || spec.fps) || 24, 12, 60);
  const wanted = overrides.renderFps || spec.renderFps || base.renderFps;
  const renderFps = wanted === "full" || !Number(wanted) ? fps : clamp(Number(wanted), 4, fps);
  const res = String(overrides.resolution || spec.resolution || "").toLowerCase();
  if (res === "720p") Object.assign(base, { outW: 720, outH: 1280 });
  if (res === "1080p") Object.assign(base, { outW: 1080, outH: 1920 });
  if (res === "1440p") Object.assign(base, { outW: 1440, outH: 2560 });
  return { ...base, fps, renderFps };
}

// ---------------------------------------------------------------------------------------
// Edit timeline
// ---------------------------------------------------------------------------------------

const OVERLAP_TRANSITIONS = new Set(["dissolve", "dip_black", "dip_white", "whip_left", "whip_right", "zoom_through", "wipe_left"]);

function transitionInto(shot = {}) {
  const raw = shot.transitionIn || shot.transition;
  const type = typeof raw === "object" && raw ? raw.type : raw;
  const key = TRANSITIONS[type] ? type : "cut";
  const sec = typeof raw === "object" && raw && raw.sec !== undefined ? Number(raw.sec) : TRANSITIONS[key].sec;
  return { type: key, sec: Math.max(0, sec || 0) };
}

/**
 * Editorial shot durations: the one timing rule for the renderer and the clip assembler.
 * clipSecPerShot (one length for every shot) wins; otherwise each shot's durationSec counts,
 * and durationSeconds, when set, is a target the whole cut is rescaled to.
 */
export function planShotDurations(spec = {}) {
  const shots = Array.isArray(spec.shots) && spec.shots.length > 0 ? spec.shots : [{}];
  const clipSec = Number(spec.clipSecPerShot) || 0;
  const sum = shots.reduce((acc, s) => acc + (Number(s.durationSec) || 0), 0);
  const target = clipSec > 0 ? shots.length * clipSec : Number(spec.durationSeconds) || (sum > 0 ? sum : shots.length * 3.75);
  const fallback = target / shots.length;
  const rawDurations = shots.map((s) => (clipSec > 0 ? clipSec : Number(s.durationSec) || fallback));
  const rawSum = rawDurations.reduce((a, b) => a + b, 0) || target;
  const k = clipSec > 0 || !spec.durationSeconds ? 1 : target / rawSum;
  return rawDurations.map((d) => Number((d * k).toFixed(3)));
}

/**
 * Build the edit timeline: absolute shot windows, centred transition overlaps, plate grids.
 * shotDurations comes from planShotDurations.
 *
 * Plates sit exactly on delivered frame times (every frame at full rate, every Nth frame when
 * renderFps < fps), so the camera at a plate is the camera of the frame that shows it: no
 * half-frame offsets, no irregular plate picks, no parallax pops between plates.
 */
export function buildEditTimeline(spec = {}, shotDurations = [], profile = QUALITY_PROFILES.standard) {
  const shots = Array.isArray(spec.shots) ? spec.shots : [];
  const fps = profile.fps || 24;
  const renderFps = profile.renderFps === "full" || !Number(profile.renderFps) ? fps : Math.min(fps, Number(profile.renderFps));
  const plateStep = Math.max(1, Math.round(fps / renderFps));
  let cursor = 0;
  const entries = shots.map((shot, i) => {
    const dur = Math.max(0.2, Number(shotDurations[i]) || 3);
    const e = { index: i, start: cursor, end: cursor + dur, dur, transIn: i === 0 ? { type: "cut", sec: 0 } : transitionInto(shot) };
    cursor += dur;
    return e;
  });
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const next = entries[i + 1];
    if (e.transIn.sec > 0) e.transIn.sec = Math.min(e.transIn.sec, e.dur * 0.45, (entries[i - 1]?.dur || e.dur) * 0.45);
    e.overlapIn = OVERLAP_TRANSITIONS.has(e.transIn.type) ? e.transIn.sec : 0;
    e.hIn = e.overlapIn / 2;
    e.hOut = next && OVERLAP_TRANSITIONS.has(next.transIn.type) ? Math.min(next.transIn.sec, e.dur * 0.45, next.dur * 0.45) / 2 : 0;
    const n0 = Math.ceil((e.start - e.hIn) * fps - 1e-6);
    const n1 = Math.max(n0, Math.ceil((e.end + e.hOut) * fps - 1e-6) - 1);
    const frames = [];
    for (let n = n0; n <= n1; n += plateStep) frames.push(n);
    if (frames[frames.length - 1] !== n1) frames.push(n1);
    e.plateStep = plateStep;
    e.plateFrames = frames;
    e.plateCount = frames.length;
    e.plateTimes = frames.map((n) => n / fps - e.start);
  }
  return { shots: entries, totalSec: cursor, fps, renderFps: fps / plateStep, plateStep };
}

/** Which shots contribute to the output frame at absolute time T, and how. */
export function resolveFrameAt(timeline, T) {
  const shots = timeline.shots;
  let i = shots.findIndex((s) => T >= s.start && T < s.end);
  if (i < 0) i = T < 0 ? 0 : shots.length - 1;
  const cur = shots[i];
  const next = shots[i + 1];
  if (next && next.overlapIn > 0 && T >= next.start - next.overlapIn / 2) {
    const p = (T - (next.start - next.overlapIn / 2)) / next.overlapIn;
    return { a: i, b: i + 1, p: clamp(p, 0, 1), type: next.transIn.type, ta: T - cur.start, tb: T - next.start };
  }
  if (i > 0 && cur.overlapIn > 0 && T < cur.start + cur.overlapIn / 2) {
    const prev = shots[i - 1];
    const p = (T - (cur.start - cur.overlapIn / 2)) / cur.overlapIn;
    return { a: i - 1, b: i, p: clamp(p, 0, 1), type: cur.transIn.type, ta: T - prev.start, tb: T - cur.start };
  }
  const flash = cur.transIn.type === "smash_cut" && T - cur.start < Math.max(0.08, cur.transIn.sec) ? 1 - (T - cur.start) / Math.max(0.08, cur.transIn.sec) : 0;
  return { a: i, b: -1, p: 0, type: "none", ta: T - cur.start, flash };
}

// ---------------------------------------------------------------------------------------
// PNG decode (for plates written by encodePNG or any 8-bit RGB/RGBA PNG)
// ---------------------------------------------------------------------------------------

export function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("Not a PNG");
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
  let bitDepth = 8;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    pos += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) throw new Error(`Unsupported PNG format (depth ${bitDepth}, type ${colorType})`);
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = new Uint8Array(width * height * 4);
  const prev = new Uint8Array(stride);
  const cur = new Uint8Array(stride);
  let rp = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[rp++];
    for (let x = 0; x < stride; x++) {
      const rawByte = raw[rp++];
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let v;
      switch (filter) {
        case 1:
          v = rawByte + a;
          break;
        case 2:
          v = rawByte + b;
          break;
        case 3:
          v = rawByte + ((a + b) >> 1);
          break;
        case 4: {
          const pp = a + b - c;
          const pa = Math.abs(pp - a);
          const pb = Math.abs(pp - b);
          const pc = Math.abs(pp - c);
          v = rawByte + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default:
          v = rawByte;
      }
      cur[x] = v & 255;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      out[o] = cur[x * bpp];
      out[o + 1] = cur[x * bpp + 1];
      out[o + 2] = cur[x * bpp + 2];
      out[o + 3] = bpp === 4 ? cur[x * bpp + 3] : 255;
    }
    prev.set(cur);
  }
  return { width, height, rgba: out };
}

// ---------------------------------------------------------------------------------------
// Pixel operations (RGB float-free, Uint8 RGBA in / out)
// ---------------------------------------------------------------------------------------

/**
 * Affine warp: dst(q) = src(M q + c), bilinear, edge clamped. Alpha is warped too, because
 * animation plates keep camera distance there (see createDepthOfField).
 */
function warpAffine(src, dst, W, H, m00, m01, m10, m11, cx, cy) {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let sx = m00 * x + m01 * y + cx;
      let sy = m10 * x + m11 * y + cy;
      sx = sx < 0 ? 0 : sx > W - 1.001 ? W - 1.001 : sx;
      sy = sy < 0 ? 0 : sy > H - 1.001 ? H - 1.001 : sy;
      const x0 = sx | 0;
      const y0 = sy | 0;
      const fx = sx - x0;
      const fy = sy - y0;
      const i00 = (y0 * W + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + W * 4;
      const i11 = i01 + 4;
      const o = (y * W + x) * 4;
      for (let c = 0; c < 4; c++) {
        const top = src[i00 + c] + (src[i10 + c] - src[i00 + c]) * fx;
        const bot = src[i01 + c] + (src[i11 + c] - src[i01 + c]) * fx;
        dst[o + c] = top + (bot - top) * fy + 0.5;
      }
    }
  }
}

/**
 * Build the output->source affine map for: post jitter (rotJ, zoomJ, dJ) then plate
 * re-framing (similarity: a <- b with scale & rot).
 */
function composeFrameTransform(W, H, reframe, jitter) {
  const cxp = W / 2;
  const cyp = H / 2;
  // Step 1: q' = A1 (q - centre - dJ) + centre
  const cJ = Math.cos(-jitter.rot);
  const sJ = Math.sin(-jitter.rot);
  const zJ = 1 / (jitter.zoom || 1);
  const a1 = [cJ * zJ, -sJ * zJ, sJ * zJ, cJ * zJ];
  const dJx = jitter.dx * H;
  const dJy = jitter.dy * H;
  // Step 2: p = A2 (q' - b) + a
  const cR = Math.cos(-reframe.rot);
  const sR = Math.sin(-reframe.rot);
  const zR = 1 / (reframe.scale || 1);
  const a2 = [cR * zR, -sR * zR, sR * zR, cR * zR];
  // p = A2 A1 q + A2 (A1 (-centre - dJ) + centre - b) + a
  const m00 = a2[0] * a1[0] + a2[1] * a1[2];
  const m01 = a2[0] * a1[1] + a2[1] * a1[3];
  const m10 = a2[2] * a1[0] + a2[3] * a1[2];
  const m11 = a2[2] * a1[1] + a2[3] * a1[3];
  const ux = -cxp - dJx;
  const uy = -cyp - dJy;
  const vx = a1[0] * ux + a1[1] * uy + cxp - reframe.bx;
  const vy = a1[2] * ux + a1[3] * uy + cyp - reframe.by;
  const cx = a2[0] * vx + a2[1] * vy + reframe.ax;
  const cy = a2[2] * vx + a2[3] * vy + reframe.ay;
  return { m00, m01, m10, m11, cx, cy };
}

export const GRADES = {
  neutral: { gain: [1, 1, 1], lift: [0, 0, 0], sat: 1.0, contrast: 1.0 },
  pop: { gain: [1.03, 1.02, 1.0], lift: [0, 0, 0], sat: 1.16, contrast: 1.06 },
  warm: { gain: [1.07, 1.01, 0.9], lift: [6, 2, 0], sat: 1.06, contrast: 1.03 },
  cool: { gain: [0.92, 0.99, 1.08], lift: [0, 2, 8], sat: 0.98, contrast: 1.04 },
  night: { gain: [0.62, 0.7, 0.95], lift: [2, 4, 16], sat: 0.78, contrast: 1.08 },
  noir: { gain: [1, 1, 1], lift: [0, 0, 0], sat: 0.0, contrast: 1.18 },
  danger: { gain: [1.12, 0.84, 0.82], lift: [12, 0, 0], sat: 1.1, contrast: 1.12 },
  dream: { gain: [1.04, 0.98, 1.06], lift: [18, 12, 22], sat: 0.9, contrast: 0.9 },
  flashback: { gain: [1.06, 0.98, 0.84], lift: [20, 14, 4], sat: 0.45, contrast: 0.92 },
  horror: { gain: [0.78, 0.9, 0.86], lift: [0, 6, 4], sat: 0.6, contrast: 1.2 }
};

function buildVignetteMask(W, H, strength) {
  const mask = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = (x / W - 0.5) * 2;
      const ny = (y / H - 0.5) * 2;
      const r = Math.sqrt(nx * nx * 0.9 + ny * ny * 0.55);
      mask[y * W + x] = 1 - strength * clamp((r - 0.55) / 0.75, 0, 1) ** 1.6;
    }
  }
  return mask;
}

function applyGrade(px, W, H, grade, vignette) {
  const g = GRADES[grade] || null;
  if (!g && !vignette) return;
  const gg = g || GRADES.neutral;
  for (let i = 0, k = 0; i < px.length; i += 4, k++) {
    let r = px[i];
    let gr = px[i + 1];
    let b = px[i + 2];
    if (g) {
      r = r * gg.gain[0] + gg.lift[0];
      gr = gr * gg.gain[1] + gg.lift[1];
      b = b * gg.gain[2] + gg.lift[2];
      const l = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
      r = l + (r - l) * gg.sat;
      gr = l + (gr - l) * gg.sat;
      b = l + (b - l) * gg.sat;
      r = (r - 128) * gg.contrast + 128;
      gr = (gr - 128) * gg.contrast + 128;
      b = (b - 128) * gg.contrast + 128;
    }
    if (vignette) {
      const v = vignette[k];
      r *= v;
      gr *= v;
      b *= v;
    }
    px[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    px[i + 1] = gr < 0 ? 0 : gr > 255 ? 255 : gr;
    px[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }
}

/** Horizontal box blur (motion blur for whip pans), radius in pixels. */
function blurHorizontal(src, dst, W, H, radius) {
  const r = Math.max(1, Math.round(radius));
  const span = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    const row = y * W * 4;
    for (let c = 0; c < 3; c++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[row + clamp(k, 0, W - 1) * 4 + c];
      for (let x = 0; x < W; x++) {
        dst[row + x * 4 + c] = acc / span;
        const add = clamp(x + r + 1, 0, W - 1);
        const sub = clamp(x - r, 0, W - 1);
        acc += src[row + add * 4 + c] - src[row + sub * 4 + c];
      }
    }
    for (let x = 0; x < W; x++) dst[row + x * 4 + 3] = 255;
  }
}

function shiftScale(src, dst, W, H, dxPx, scale) {
  const inv = 1 / scale;
  warpAffine(src, dst, W, H, inv, 0, 0, inv, W / 2 - (W / 2) * inv - dxPx * inv, H / 2 - (H / 2) * inv);
}

/** Composite a transition between two prepared frames into dst. */
function compositeTransition(A, B, dst, W, H, type, p, scratch) {
  const n = W * H * 4;
  const e = p * p * (3 - 2 * p);
  if (type === "dissolve") {
    for (let i = 0; i < n; i++) dst[i] = A[i] + (B[i] - A[i]) * e;
    return;
  }
  if (type === "dip_black" || type === "dip_white") {
    const col = type === "dip_white" ? 255 : 0;
    const src = p < 0.5 ? A : B;
    const k = p < 0.5 ? p / 0.5 : (1 - p) / 0.5;
    for (let i = 0; i < n; i++) dst[i] = (i & 3) === 3 ? 255 : src[i] + (col - src[i]) * k;
    return;
  }
  if (type === "whip_left" || type === "whip_right") {
    const dir = type === "whip_left" ? -1 : 1;
    const speed = Math.sin(Math.PI * p);
    const src = p < 0.5 ? A : B;
    const off = p < 0.5 ? dir * -W * 0.9 * (p / 0.5) ** 2 : dir * W * 0.9 * ((1 - p) / 0.5) ** 2;
    shiftScale(src, scratch, W, H, off, 1);
    blurHorizontal(scratch, dst, W, H, 2 + speed * W * 0.09);
    return;
  }
  if (type === "zoom_through") {
    if (p < 0.5) shiftScale(A, scratch, W, H, 0, 1 + 0.9 * (p / 0.5) ** 2);
    else shiftScale(B, scratch, W, H, 0, 1 + 0.5 * ((1 - p) / 0.5) ** 2);
    const flash = 1 - Math.abs(p - 0.5) / 0.5;
    for (let i = 0; i < n; i++) dst[i] = (i & 3) === 3 ? 255 : scratch[i] + (255 - scratch[i]) * flash * 0.35;
    return;
  }
  if (type === "wipe_left") {
    const edge = W * (1 - e);
    const soft = W * 0.06;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const k = clamp((x - edge + soft / 2) / soft, 0, 1);
        dst[i] = A[i] + (B[i] - A[i]) * k;
        dst[i + 1] = A[i + 1] + (B[i + 1] - A[i + 1]) * k;
        dst[i + 2] = A[i + 2] + (B[i + 2] - A[i + 2]) * k;
        dst[i + 3] = 255;
      }
    }
    return;
  }
  dst.set(p < 0.5 ? A : B);
}

// ---------------------------------------------------------------------------------------
// Frame source: plates -> re-framed, focused, graded shot frames
// ---------------------------------------------------------------------------------------

/**
 * The lens effects of one shot on a frame whose alpha holds depth codes. Depth of field:
 * film-grammar cameras keep their subjects sharp (or camera.focus / focusTo) and let the rest
 * fall off; "dof": false keeps a shot sharp, a number scales it, "aperture" sets its own
 * f-number (otherwise wide shots are stopped down, see autoAperture). Then bloom.
 * `view` is { cam, aimPoint, focusPoints } at the frame's instant.
 */
function applyLens(px, shot, view, finish, dof, bloom) {
  const camSpec = shot.camera && typeof shot.camera === "object" ? shot.camera : {};
  if (dof && camSpec.dof !== false && (isCinematicCamera(camSpec) || camSpec.dof !== undefined || finish.dofAll)) {
    const pts = Array.isArray(view.focusPoints) && view.focusPoints.length ? view.focusPoints : [view.aimPoint || view.cam.ta];
    const ro = view.cam.ro;
    const ax = view.cam.ta.x - ro.x;
    const ay = view.cam.ta.y - ro.y;
    const az = view.cam.ta.z - ro.z;
    const al = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
    let near = Infinity;
    let far = 0;
    for (const p of pts) {
      const d = ((p.x - ro.x) * ax + (p.y - ro.y) * ay + (p.z - ro.z) * az) / al;
      if (d > 0.05) {
        if (d < near) near = d;
        if (d > far) far = d;
      }
    }
    if (far > 0) {
      const own = typeof camSpec.dof === "number" ? camSpec.dof : 1;
      dof.apply(px, { near, far }, view.cam.fov || 1.9, { strength: finish.dof * own, aperture: Number(camSpec.aperture) || autoAperture(finish.aperture, near) });
    }
  }
  if (bloom && shot.bloom !== false) bloom.apply(px, finish.bloom * (typeof shot.bloom === "number" ? shot.bloom : 1));
}

/**
 * Finish one still the way the episode's frames are finished, at the still's own size: depth of
 * field and bloom (opts.view = { cam, aimPoint, focusPoints }, and the buffer's alpha holding
 * depth codes), the shot's grade and the vignette, then the film look. Covers use it: they are
 * rendered at full size instead of being pulled from the compressed video. No grain, letterbox
 * or sharpening. Works in place and returns the buffer with an opaque alpha.
 */
export function finishStill(rgba, W, H, opts = {}) {
  const spec = opts.spec || {};
  const shot = opts.shot || {};
  const look = spec.look || {};
  const finish = opts.finish || resolveFinish(spec, resolveEpisodeStyle(spec, opts.style));
  if (opts.view && opts.view.cam) {
    applyLens(rgba, shot, opts.view, finish, finish.dof > 0 ? createDepthOfField(W, H) : null, finish.bloom > 0 ? createBloom(W, H) : null);
  }
  const vignetteStrength = clamp(Number(look.vignette ?? 0.16), 0, 0.8);
  applyGrade(rgba, W, H, shot.grade || look.grade || null, vignetteStrength > 0 ? buildVignetteMask(W, H, vignetteStrength) : null);
  const film = finish.film && finish.filmStrength > 0 ? filmLookTransform(finish.film, finish.filmStrength) : null;
  for (let i = 0; i < rgba.length; i += 4) {
    if (film) {
      const c = film(rgba[i] / 255, rgba[i + 1] / 255, rgba[i + 2] / 255);
      rgba[i] = c[0] * 255 + 0.5;
      rgba[i + 1] = c[1] * 255 + 0.5;
      rgba[i + 2] = c[2] * 255 + 0.5;
    }
    rgba[i + 3] = 255;
  }
  return rgba;
}

/**
 * @param opts.timeline     buildEditTimeline result
 * @param opts.spec         episode spec
 * @param opts.platePath    (shotIdx, plateIdx) -> png path
 * @param opts.cameraAt     (shotIdx, phase, tSec) -> { cam, aimPoint, focusPoints }
 * @param opts.W, opts.H    render (plate) size
 * @param opts.style        clear | fuzzy | cinematic (default: spec.style, then the episode default)
 * @param opts.finish       resolveFinish() result (default: resolved from the spec and style)
 * @param opts.depthPlates  true when plate alpha holds camera distance (encodeDepth); needed for
 *                          depth of field. The lens effects (depth of field, bloom) run here; the
 *                          film look, grain and fuzzy softness run in the encoder at delivery size.
 */
export function createFrameSource(opts) {
  const { timeline, spec, platePath, cameraAt, W, H } = opts;
  const cache = new Map();
  const getPlate = (s, k) => {
    const key = `${s}:${k}`;
    if (cache.has(key)) {
      const v = cache.get(key);
      cache.delete(key);
      cache.set(key, v);
      return v;
    }
    const decoded = decodePNG(fs.readFileSync(platePath(s, k)));
    if (decoded.width !== W || decoded.height !== H) throw new Error(`Plate size mismatch for shot ${s} plate ${k}`);
    cache.set(key, decoded.rgba);
    if (cache.size > 8) cache.delete(cache.keys().next().value);
    return decoded.rgba;
  };
  const look = spec.look || {};
  const style = resolveEpisodeStyle(spec, opts.style);
  const finish = opts.finish || resolveFinish(spec, style);
  const dof = finish.dof > 0 && opts.depthPlates ? createDepthOfField(W, H) : null;
  const bloom = finish.bloom > 0 ? createBloom(W, H) : null;
  const vignetteStrength = clamp(Number(look.vignette ?? 0.16), 0, 0.8);
  const vignette = vignetteStrength > 0 ? buildVignetteMask(W, H, vignetteStrength) : null;
  const plateCamCache = new Map();
  const plateCam = (s, k) => {
    const key = `${s}:${k}`;
    if (!plateCamCache.has(key)) {
      const e = timeline.shots[s];
      const t = e.plateTimes[k];
      plateCamCache.set(key, cameraAt(s, clamp(t / e.dur, 0, 1), t));
    }
    return plateCamCache.get(key);
  };

  /** Render shot s at local time t into dst. */
  const shotFrame = (s, t, dst) => {
    const e = timeline.shots[s];
    const shot = spec.shots[s] || {};
    // Hold each plate from its own frame until the next plate (exact frame at full rate).
    const nf = (t + e.start) * timeline.fps;
    let k = clamp(Math.floor((nf - e.plateFrames[0]) / e.plateStep + 1e-6), 0, e.plateCount - 1);
    if (k + 1 < e.plateCount && e.plateFrames[k + 1] <= nf + 1e-6) k++;
    const plate = getPlate(s, k);
    const from = plateCam(s, k);
    const to = cameraAt(s, clamp(t / e.dur, 0, 1), t);
    const camSpec = shot.camera && typeof shot.camera === "object" ? shot.camera : {};
    const jitter = isCinematicCamera(camSpec) ? postCameraJitter(camSpec, t, e.dur, hash01(`shot${s}`) * 10) : { dx: 0, dy: 0, rot: 0, zoom: 1 };
    const ref = to.aimPoint || to.cam.ta;
    const a = projectPoint(ref, from.cam, W, H);
    const b = projectPoint(ref, to.cam, W, H);
    const scale = clamp(((to.cam.fov || 1.9) / Math.max(1e-3, b.depth)) / ((from.cam.fov || 1.9) / Math.max(1e-3, a.depth)), 0.5, 2);
    const reframe = { scale, rot: (Number(to.cam.roll) || 0) - (Number(from.cam.roll) || 0), ax: a.x, ay: a.y, bx: b.x, by: b.y };
    const identity = Math.abs(reframe.scale - 1) < 1e-4 && Math.abs(reframe.rot) < 1e-5 && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && jitter.zoom === 1 && !jitter.dx && !jitter.dy && !jitter.rot;
    if (identity) dst.set(plate);
    else {
      const m = composeFrameTransform(W, H, reframe, jitter);
      warpAffine(plate, dst, W, H, m.m00, m.m01, m.m10, m.m11, m.cx, m.cy);
    }
    applyLens(dst, shot, to, finish, dof, bloom);
    applyGrade(dst, W, H, shot.grade || look.grade || null, vignette);
  };

  const A = new Uint8Array(W * H * 4);
  const B = new Uint8Array(W * H * 4);
  const S = new Uint8Array(W * H * 4);
  const out = new Uint8Array(W * H * 4);

  // Stop motion: every picture is held for 1 / stopMotion seconds (camera moves and transitions
  // included, as on a real animation stand).
  const stopFps = finish.stopMotion > 0 && finish.stopMotion < timeline.fps ? finish.stopMotion : 0;
  let heldT = null;

  /** Composite the output frame at absolute time T; returns RGBA (reused buffer). */
  const frameAt = (T0) => {
    const T = stopFps ? Math.floor(T0 * stopFps + 1e-6) / stopFps : T0;
    if (stopFps && T === heldT) return out;
    heldT = T;
    const f = resolveFrameAt(timeline, T);
    if (f.b < 0) {
      shotFrame(f.a, f.ta, out);
      if (f.flash > 0) {
        const k = f.flash * 0.85;
        for (let i = 0; i < out.length; i += 4) {
          out[i] += (255 - out[i]) * k;
          out[i + 1] += (255 - out[i + 1]) * k;
          out[i + 2] += (255 - out[i + 2]) * k;
        }
      }
      return out;
    }
    shotFrame(f.a, f.ta, A);
    shotFrame(f.b, f.tb, B);
    compositeTransition(A, B, out, W, H, f.type, f.p, S);
    return out;
  };
  return { style, finish, frameAt, stopFps };
}

// ---------------------------------------------------------------------------------------
// Platforms and caption-safe areas
// ---------------------------------------------------------------------------------------

/**
 * Share of a 9:16 frame that each platform's own interface covers (account line and caption at
 * the bottom, the button rail on the right, tabs at the top), measured from each edge. The
 * numbers are conservative estimates, since the apps change their layouts.
 */
const PLATFORM_ZONES = {
  douyin: { label: "Douyin", labelZh: "抖音", top: 0.1, bottom: 0.22, left: 0.05, right: 0.14 },
  tiktok: { label: "TikTok", labelZh: "TikTok", top: 0.1, bottom: 0.22, left: 0.05, right: 0.14 },
  reels: { label: "Instagram Reels", labelZh: "Instagram Reels", top: 0.11, bottom: 0.22, left: 0.05, right: 0.13 },
  shorts: { label: "YouTube Shorts", labelZh: "YouTube Shorts", top: 0.08, bottom: 0.25, left: 0.05, right: 0.16 },
  xiaohongshu: { label: "Xiaohongshu", labelZh: "小红书", top: 0.09, bottom: 0.2, left: 0.05, right: 0.13 },
  kuaishou: { label: "Kuaishou", labelZh: "快手", top: 0.1, bottom: 0.22, left: 0.05, right: 0.14 },
  wechat: { label: "WeChat Channels", labelZh: "视频号", top: 0.09, bottom: 0.18, left: 0.05, right: 0.12 },
  bilibili: { label: "Bilibili", labelZh: "哔哩哔哩", top: 0.08, bottom: 0.16, left: 0.05, right: 0.1 }
};
const widest = (side) => Math.max(...Object.values(PLATFORM_ZONES).map((z) => z[side]));

/** "universal" (the default) takes the widest margin of every side, so it is safe on all of them. */
export const PLATFORMS = {
  universal: { label: "Universal", labelZh: "通用", top: widest("top"), bottom: widest("bottom"), left: widest("left"), right: widest("right") },
  ...PLATFORM_ZONES
};

const PLATFORM_ALIASES = {
  all: "universal", any: "universal", general: "universal", default: "universal", 通用: "universal", 全平台: "universal",
  抖音: "douyin", dy: "douyin",
  "tik tok": "tiktok", tt: "tiktok",
  instagram: "reels", ins: "reels", ig: "reels", "instagram reels": "reels",
  youtube: "shorts", yt: "shorts", "youtube shorts": "shorts", ytshorts: "shorts",
  小红书: "xiaohongshu", xhs: "xiaohongshu", red: "xiaohongshu", rednote: "xiaohongshu",
  快手: "kuaishou", ks: "kuaishou",
  视频号: "wechat", 微信视频号: "wechat", channels: "wechat", weixin: "wechat", "wechat channels": "wechat",
  b站: "bilibili", bili: "bilibili", 哔哩哔哩: "bilibili"
};

/** Platform ids named by a value such as "douyin", "抖音, 小红书" or ["tiktok", "reels"]. */
export function normalizePlatforms(value) {
  const list = Array.isArray(value) ? value : String(value ?? "").split(/[,，、;；/|+]+/);
  const out = [];
  for (const raw of list) {
    const key = String(raw ?? "").trim().toLowerCase();
    if (!key) continue;
    const id = PLATFORMS[key] ? key : PLATFORM_ALIASES[key] || null;
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/**
 * The caption-safe area for the platforms a video is made for: the widest margin of each side
 * when several are named, "universal" when none is. spec.safeZone overrides single sides,
 * e.g. { "bottom": 0.25 }.
 */
export function resolveSafeZone(spec = {}, platform = null) {
  const ids = normalizePlatforms(platform || spec.platform || spec.platforms || (spec.publish && spec.publish.platforms));
  const picked = ids.length ? ids : ["universal"];
  const zone = { top: 0, bottom: 0, left: 0, right: 0 };
  for (const id of picked) for (const side of Object.keys(zone)) zone[side] = Math.max(zone[side], PLATFORMS[id][side]);
  const own = spec.safeZone && typeof spec.safeZone === "object" ? spec.safeZone : {};
  for (const side of Object.keys(zone)) {
    const v = own[side];
    if (v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v))) zone[side] = clamp(Number(v), 0, 0.4);
  }
  return { ...zone, platforms: picked };
}

// ---------------------------------------------------------------------------------------
// Dialogue timing, captions, chat bubbles and title cards (ASS)
// ---------------------------------------------------------------------------------------

const CJK_RE = /[぀-ヿ㐀-鿿가-힯＀-￯]/;

/** `*word*` marks caption emphasis (drawn in the accent colour). */
const EMPHASIS_RE = /\*([^*\s](?:[^*\n]*[^*\s])?)\*/g;

/** Caption text without its emphasis marks. */
export function stripEmphasis(text = "") {
  return String(text ?? "").replace(EMPHASIS_RE, "$1");
}

/** Estimated reading / speaking time for a caption line. */
export function readingSeconds(text = "") {
  const s = stripEmphasis(text);
  let cjk = 0;
  for (const ch of s) if (CJK_RE.test(ch)) cjk++;
  const words = s.replace(/[぀-ヿ㐀-鿿가-힯＀-￯]/g, " ").split(/\s+/).filter(Boolean).length;
  return clamp(0.5 + cjk / 4.6 + words / 2.7, 0.9, 6.5);
}

/**
 * Absolute dialogue events for the whole timeline (sequential inside each shot). zh / en / text
 * are plain; zhMarked / enMarked / textMarked keep the writer's *emphasis* marks for captions.
 */
export function collectDialogue(spec, timeline) {
  const events = [];
  (spec.shots || []).forEach((shot, i) => {
    const e = timeline.shots[i];
    if (!e) return;
    const lines = Array.isArray(shot.dialogue) ? shot.dialogue : [];
    let cursor = 0.15;
    for (const ln of lines) {
      if (!ln) continue;
      const textMarked = ln.zh || ln.text || ln.en || "";
      const text = stripEmphasis(textMarked);
      const start = ln.start !== undefined ? Number(ln.start) : cursor;
      const dur = ln.dur !== undefined ? Number(ln.dur) : readingSeconds(text);
      const end = Math.min(e.dur + e.hOut, start + dur);
      events.push({
        shot: i,
        speaker: ln.speaker || "",
        zh: stripEmphasis(ln.zh || ""),
        en: stripEmphasis(ln.en || ""),
        text,
        zhMarked: ln.zh || "",
        enMarked: ln.en || "",
        textMarked,
        start: e.start + start,
        end: e.start + Math.max(start + 0.4, end),
        bubble: Boolean(ln.bubble),
        audio: ln.audio || "",
        emotion: ln.emotion || ""
      });
      cursor = Math.max(cursor, start + dur + 0.12);
    }
  });
  return events;
}

function assTime(sec) {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  const cs = Math.floor((s - Math.floor(s)) * 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function assEscape(text = "") {
  return String(text).replace(/\\/g, "＼").replace(/\{/g, "（").replace(/\}/g, "）").replace(/\r?\n/g, "\\N");
}

/** "#RRGGBB" -> ASS colour (&HBBGGRR&); anything else falls back to the default accent yellow. */
function assColor(hex, fallback = "&H15CCFA&") {
  const m = String(hex || "").trim().match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  return m ? `&H${(m[3] + m[2] + m[1]).toUpperCase()}&` : fallback;
}

/** Text width in units: a CJK character is 1, latin letters about half of that. */
function textUnits(text) {
  let u = 0;
  for (const ch of String(text)) u += CJK_RE.test(ch) ? 1 : ch === " " ? 0.32 : ch >= "A" && ch <= "Z" ? 0.68 : 0.56;
  return u;
}

/** Wrap text into lines of at most maxUnits (CJK char = 1 unit, latin ~0.56). */
export function wrapText(text, maxUnits) {
  const s = String(text || "").trim();
  if (textUnits(s) <= maxUnits) return [s];
  const tokens = s.match(/[぀-ヿ㐀-鿿가-힯＀-￯][，。！？、：；”’）》]?|[^\s぀-ヿ㐀-鿿가-힯＀-￯]+\s*|\s+/g) || [s];
  const total = textUnits(s);
  const lineCount = Math.ceil(total / maxUnits);
  const target = total / lineCount;
  const lines = [];
  let cur = [];
  const PUNCT = /[，。！？、：；,.!?;:…]\s*$/;
  for (const tk of tokens) {
    const curText = cur.join("");
    if (curText && textUnits(curText + tk) > target + 0.6 && lines.length < lineCount - 1 && PUNCT.test(tk) && textUnits(curText + tk) <= maxUnits) {
      // The overflowing token closes a phrase and still fits: keep it, break after it.
      lines.push((curText + tk).trim());
      cur = [];
    } else if (curText && textUnits(curText + tk) > target + 0.6 && lines.length < lineCount - 1) {
      // Prefer breaking right after punctuation if it is not too early in the line.
      let cut = cur.length;
      for (let j = cur.length - 1; j > 0; j--) {
        if (PUNCT.test(cur[j]) && textUnits(cur.slice(0, j + 1).join("")) >= target * 0.55) {
          cut = j + 1;
          break;
        }
      }
      lines.push(cur.slice(0, cut).join("").trim());
      cur = [...cur.slice(cut), tk];
      cur[0] = cur[0].trimStart();
    } else if (curText && textUnits((curText + tk).trimEnd()) > maxUnits) {
      // Last planned line is full: start one more instead of running out of the safe area.
      lines.push(curText.trim());
      cur = [tk.trimStart()];
    } else cur.push(tk);
  }
  if (cur.join("").trim()) lines.push(cur.join("").trim());
  return lines;
}

/** One hard line of caption text as escaped characters plus an emphasis flag per character. */
function parseMarked(part) {
  const chars = [];
  const flags = [];
  const push = (seg, on) => {
    for (const ch of seg) {
      chars.push(assEscape(ch));
      flags.push(on);
    }
  };
  let last = 0;
  for (const m of part.matchAll(EMPHASIS_RE)) {
    push(part.slice(last, m.index), false);
    push(m[1], true);
    last = m.index + m[0].length;
  }
  push(part.slice(last), false);
  return { chars, flags };
}

/** Characters [from, to) as ASS text, emphasized runs wrapped in accentTag. */
function renderMarked(chars, flags, from, to, accentTag) {
  let s = "";
  let on = false;
  for (let p = from; p < to; p++) {
    const f = Boolean(flags[p]);
    if (f !== on) {
      s += f ? accentTag : "{\\c}";
      on = f;
    }
    s += chars[p];
  }
  return on ? `${s}{\\c}` : s;
}

/**
 * Wrap caption text that may carry *emphasis* marks. Returns ASS-ready lines: characters are
 * escaped, emphasized runs are wrapped in accentTag, and a line break in the text is kept.
 */
function captionLines(marked, maxUnits, accentTag) {
  const out = [];
  for (const part of String(marked ?? "").split(/\r?\n/)) {
    const { chars, flags } = parseMarked(part);
    const plain = chars.join("");
    if (!plain.trim()) continue;
    let p = 0;
    for (const line of wrapText(plain, maxUnits)) {
      while (p < chars.length && /\s/.test(chars[p])) p++;
      const n = Array.from(line).length;
      out.push(renderMarked(chars, flags, p, p + n, accentTag));
      p += n;
    }
  }
  return out;
}

/** Words a caption chunk should not end on: they belong to what follows. */
const GLUE_WORDS = new Set(
  "a an the of to in on at for with and or but my your his her its our their is are was were be this that so if as by from into i you he she we they it not no very too".split(" ")
);
/** Particles that close a Chinese phrase: they stay with what came before. */
const CJK_TRAILERS = "的了吗呢吧啊呀嘛着过得地们";
const CLAUSE_END = /[，。！？、：；,.!?;:…—]\s*$/;

/**
 * Split a caption into short chunks for word-synced captions: at most maxWords latin words or
 * maxCjk CJK characters each, never across punctuation, never ending on a glue word. Words come
 * from Intl.Segmenter, so Chinese is cut between words, not inside them. Returns
 * [{ text (ASS-ready), plain, weight }] where weight is the chunk's share of the speaking time.
 */
export function captionChunks(marked, opts = {}) {
  const maxWords = clamp(Math.round(Number(opts.maxWords) || 3), 1, 6);
  const maxCjk = clamp(Math.round(Number(opts.maxCjk) || 7), 2, 12);
  const accentTag = opts.accentTag || "{\\c&H15CCFA&}";
  const out = [];
  for (const part of String(marked ?? "").split(/\r?\n/)) {
    const { chars, flags } = parseMarked(part);
    const plain = chars.join("");
    if (!plain.trim()) continue;
    // Tokens: one word with the punctuation and space that follow it, as [from, to) character ranges.
    const tokens = [];
    const segments =
      typeof Intl !== "undefined" && Intl.Segmenter
        ? Array.from(new Intl.Segmenter(CJK_RE.test(plain) ? "zh" : "en", { granularity: "word" }).segment(plain), (s) => ({ text: s.segment, word: Boolean(s.isWordLike) }))
        : (plain.match(/[぀-ヿ㐀-鿿가-힯＀-￯]|[^\s぀-ヿ㐀-鿿가-힯＀-￯]+|\s+/g) || []).map((text) => ({ text, word: /[\p{L}\p{N}]/u.test(text) }));
    let pos = 0;
    for (const seg of segments) {
      const len = Array.from(seg.text).length;
      // "don't" and "it's" arrive as one word; a lone apostrophe or hyphen glues to its word.
      if (seg.word && !(tokens.length && /['’-]$/.test(tokens[tokens.length - 1].text) && !/\s/.test(tokens[tokens.length - 1].text))) tokens.push({ from: pos, to: pos + len, text: seg.text });
      else if (tokens.length) {
        tokens[tokens.length - 1].to = pos + len;
        tokens[tokens.length - 1].text += seg.text;
      } else tokens.push({ from: pos, to: pos + len, text: seg.text });
      pos += len;
    }
    const cost = (tk) => {
      const core = tk.text.replace(/[\s\p{P}]/gu, "");
      if (!core) return 0;
      return CJK_RE.test(core) ? Array.from(core).length / maxCjk : 1 / maxWords;
    };
    // Phrases end at punctuation; each phrase is cut into even chunks.
    let phrase = [];
    const flush = () => {
      if (!phrase.length) return;
      const total = phrase.reduce((a, tk) => a + cost(tk), 0);
      const pieces = Math.max(1, Math.ceil(total - 1e-6));
      const target = total / pieces;
      let cur = [];
      let acc = 0;
      const groups = [];
      for (const tk of phrase) {
        const c = cost(tk);
        if (cur.length && acc + c > target + c / 2 && groups.length < pieces - 1) {
          groups.push(cur);
          cur = [];
          acc = 0;
        }
        cur.push(tk);
        acc += c;
      }
      if (cur.length) groups.push(cur);
      for (let g = 0; g + 1 < groups.length; g++) {
        const a = groups[g];
        const b = groups[g + 1];
        // A glue word moves to the chunk it introduces; a closing particle stays with its phrase.
        if (a.length > 1 && GLUE_WORDS.has(a[a.length - 1].text.trim().toLowerCase())) b.unshift(a.pop());
        else if (b.length > 1 && CJK_TRAILERS.includes(Array.from(b[0].text.trim())[0] || " ") && Array.from(b[0].text.trim()).length === 1) a.push(b.shift());
      }
      for (const grp of groups) {
        let from = grp[0].from;
        let to = grp[grp.length - 1].to;
        while (from < to && /\s/.test(chars[from])) from++;
        while (to > from && /\s/.test(chars[to - 1])) to--;
        if (to <= from) continue;
        const text = chars.slice(from, to).join("");
        // marked: the chunk as source text with its *emphasis* marks, for re-wrapping.
        let marked = "";
        for (let p = from; p < to; p++) marked += (flags[p] && (p === from || !flags[p - 1]) ? "*" : "") + chars[p] + (flags[p] && !(p + 1 < to && flags[p + 1]) ? "*" : "");
        out.push({ text: renderMarked(chars, flags, from, to, accentTag), plain: text, marked, weight: Math.max(0.12, readingSeconds(text) - 0.5) });
      }
      phrase = [];
    };
    for (const tk of tokens) {
      phrase.push(tk);
      if (CLAUSE_END.test(tk.text)) flush();
    }
    flush();
  }
  return out;
}

function roundedBubblePath(w, h, r, tail) {
  // ASS drawing in local pixel space, origin top-left; optional tail at bottom centre (tx).
  const k = r * 0.45;
  const parts = [`m ${r} 0`, `l ${w - r} 0`, `b ${w - k} 0 ${w} ${k} ${w} ${r}`, `l ${w} ${h - r}`, `b ${w} ${h - k} ${w - k} ${h} ${w - r} ${h}`];
  if (tail) {
    const tx = clamp(tail.x, r + tail.w, w - r - tail.w);
    parts.push(`l ${tx + tail.w} ${h}`, `l ${tx + tail.dx} ${h + tail.h}`, `l ${tx - tail.w} ${h}`);
  }
  parts.push(`l ${r} ${h}`, `b ${k} ${h} 0 ${h - k} 0 ${h - r}`, `l 0 ${r}`, `b 0 ${k} ${k} 0 ${r} 0`);
  return parts.join(" ");
}

/** Width of one text unit as a share of the ASS font size (measured with libass, Microsoft YaHei). */
const UNIT_EM_BOLD = 0.77;
const UNIT_EM_REGULAR = 0.72;

/**
 * Caption geometry for a delivery size: the safe area, font sizes and how many text units fit on
 * one line inside it. Captions sit above the platform's own caption block and clear of the
 * button rail on the right.
 */
export function captionLayout(spec = {}, opts = {}) {
  const OW = opts.outW || 1080;
  const OH = opts.outH || 1920;
  const safe = resolveSafeZone(spec, opts.platform);
  const sideMargin = Math.round(OW * Math.max(safe.left, safe.right));
  const availW = OW - 2 * sideMargin;
  const fit = (size, em) => Math.max(4, Math.floor(availW / (size * em)));
  const capSize = Math.round(OH * 0.045);
  const latSize = Math.round(OH * 0.036);
  const enSize = Math.round(OH * 0.027);
  const hookSize = Math.round(OH * 0.047);
  // Word-synced chunks are short, so they are set larger than a full caption line.
  const wordSize = Math.round(OH * 0.054);
  const wordLatSize = Math.round(OH * 0.05);
  const titleLatSize = Math.round(OH * 0.046);
  return {
    safe,
    sideMargin,
    availW,
    marginV: Math.round(OH * safe.bottom),
    hookMarginV: Math.round(OH * (safe.top + 0.01)),
    capSize,
    capUnits: fit(capSize, UNIT_EM_BOLD),
    latSize,
    latUnits: fit(latSize, UNIT_EM_BOLD),
    enSize,
    enUnits: fit(enSize, UNIT_EM_REGULAR),
    hookSize,
    hookUnits: fit(hookSize, UNIT_EM_BOLD),
    wordSize,
    wordUnits: fit(wordSize, UNIT_EM_BOLD),
    wordLatSize,
    wordLatUnits: fit(wordLatSize, UNIT_EM_BOLD),
    titleLatSize,
    titleLatUnits: fit(titleLatSize, UNIT_EM_BOLD)
  };
}

/**
 * Build the ASS subtitle document.
 * @param opts.headAnchor  (shotIdx, castId, phase) -> {x, y, visible} in output pixels
 * @param opts.platform    platform name(s) for the caption-safe area (default: spec.platform, then universal)
 *
 * spec.captions: "zh" (default) | "en" | "zh+en" | "none". With "en" the hook and the title
 * cards use their English text as well.
 * spec.look: captionStyle "pop" (default; lines bounce in) | "words" (2-3 words or one short
 * Chinese phrase at a time, larger, in step with the speech) | "classic" (fade only),
 * captionAccent "#RRGGBB" (emphasis, speaker names, hook, stickers, progress bar),
 * captionWords / captionCjk (chunk sizes for "words"),
 * progressBar true | "top" | "bottom" | { position, height, color }.
 * shot.stickers: [{ text, at, dur, on: castId | x, y, size, angle, color }] comic stickers.
 * shot.titleCard: "text" | { zh, en, sub, sec, position: "top" | "center" | "bottom" }. A top
 * card that would share the screen with the hook moves to the lower third when no caption is
 * there.
 * shot.slate: "Sat 10:00" | { zh, en, sec }: a small time / place tag in the top-left corner,
 * the quiet way to say when and where without a full title card.
 * spec.endTitle: "text" | { zh, en, sub, sec }: the film's title laid over the last picture for
 * its final seconds (default 2.6 s), in the lower third.
 */
export function buildAssSubtitles(spec, timeline, opts = {}) {
  const OW = opts.outW || 1080;
  const OH = opts.outH || 1920;
  const look = spec.look || {};
  const font = look.font || opts.font || "Microsoft YaHei";
  const captionMode = String(spec.captions || "zh").toLowerCase();
  const lay = captionLayout(spec, opts);
  const { capSize, latSize, enSize, marginV, sideMargin } = lay;
  const bubbleSize = Math.round(OH * 0.03);
  const accent = assColor(look.captionAccent);
  const accentStyle = accent.replace("&H", "&H00").replace(/&$/, "");
  const accentTag = `{\\c${accent}}`;
  const captionStyle = String(look.captionStyle || opts.captionStyle || "pop").toLowerCase();
  const wordSync = ["words", "word", "chunks", "karaoke", "逐词", "逐字"].includes(captionStyle);
  // A five-frame pop: 85% -> 106% -> 100%.
  const POP = "\\fscx85\\fscy85\\t(0,90,\\fscx106\\fscy106)\\t(90,180,\\fscx100\\fscy100)";
  const popTag = captionStyle === "classic" ? "" : POP;
  const lines = [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${OW}`,
    `PlayResY: ${OH}`,
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    "YCbCr Matrix: TV.709",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Caption,${font},${capSize},&H00FFFFFF,&H00FFFFFF,&H00101010,&H78000000,-1,0,0,0,100,100,1,0,1,${Math.round(OH * 0.0034)},${Math.round(OH * 0.0016)},2,${sideMargin},${sideMargin},${marginV},1`,
    `Style: CaptionLat,${font},${latSize},&H00FFFFFF,&H00FFFFFF,&H00101010,&H78000000,-1,0,0,0,100,100,0,0,1,${Math.round(OH * 0.003)},${Math.round(OH * 0.0014)},2,${sideMargin},${sideMargin},${marginV},1`,
    `Style: CaptionEn,${font},${enSize},&H00F1F5F9,&H00FFFFFF,&H00101010,&H78000000,0,0,0,0,100,100,0,0,1,${Math.round(OH * 0.0026)},${Math.round(OH * 0.0012)},2,${sideMargin},${sideMargin},${marginV},1`,
    `Style: BubbleBox,${font},20,&H00FFFFFF,&H00FFFFFF,&H00303030,&H64000000,0,0,0,0,100,100,0,0,1,${Math.max(2, Math.round(OH * 0.0018))},${Math.round(OH * 0.002)},7,0,0,0,1`,
    `Style: BubbleText,${font},${bubbleSize},&H00262626,&H00262626,&H00FFFFFF,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1`,
    `Style: Title,${font},${Math.round(OH * 0.056)},&H00FFFFFF,&H00FFFFFF,&H00101010,&H96000000,-1,0,0,0,100,100,2,0,1,${Math.round(OH * 0.004)},${Math.round(OH * 0.002)},5,40,40,0,1`,
    `Style: Slate,${font},${Math.round(OH * 0.019)},&H00F1F5F9,&H00FFFFFF,&H9A1E1E1E,&H00000000,0,0,0,0,100,100,1,0,3,${Math.round(OH * 0.006)},0,7,0,0,0,1`,
    `Style: TitleSub,${font},${Math.round(OH * 0.028)},&H00E2E8F0,&H00FFFFFF,&H00101010,&H96000000,0,0,0,0,100,100,1,0,1,${Math.round(OH * 0.0026)},0,5,40,40,0,1`,
    `Style: Hook,${font},${lay.hookSize},${accentStyle},&H00FFFFFF,&H00101010,&H96000000,-1,0,0,0,100,100,1,0,1,${Math.round(OH * 0.0045)},${Math.round(OH * 0.002)},8,${sideMargin},${sideMargin},${lay.hookMarginV},1`,
    `Style: Bar,${font},20,${accentStyle},&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1`,
    `Style: Sticker,${font},${Math.round(OH * 0.05)},${accentStyle},&H00FFFFFF,&H00101010,&H96000000,-1,0,0,0,100,100,1,0,1,${Math.round(OH * 0.005)},${Math.round(OH * 0.003)},5,0,0,0,1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"
  ];
  const ev = (layer, start, end, style, text, marginV = 0) =>
    lines.push(`Dialogue: ${layer},${assTime(start)},${assTime(end)},${style},,0,0,${Math.round(marginV)},,${text}`);

  // Progress bar: a thin line that fills over the running time (a retention cue for shorts).
  if (look.progressBar) {
    const cfg = typeof look.progressBar === "object" ? look.progressBar : {};
    const position = String(cfg.position || (typeof look.progressBar === "string" ? look.progressBar : "bottom")).toLowerCase();
    const h = Math.max(4, Math.round(OH * clamp(Number(cfg.height) || 0.006, 0.002, 0.02)));
    const y = position === "top" ? 0 : OH - h;
    const colour = cfg.color ? `\\1c${assColor(cfg.color)}` : "";
    ev(1, 0, timeline.totalSec, "Bar", `{\\an7\\pos(0,${y})${colour}\\fscx0\\t(0,${Math.round(timeline.totalSec * 1000)},\\fscx100)\\p1}m 0 0 l ${OW} 0 l ${OW} ${h} l 0 ${h}{\\p0}`);
  }

  // Hook text (first seconds, top of the safe area).
  const preferEn = captionMode === "en";
  const hook = spec.hookText;
  let hookEnd = 0;
  if (hook) {
    const txt = typeof hook === "string" ? hook : (preferEn ? hook.en || hook.zh : hook.zh || hook.en) || "";
    if (txt) {
      hookEnd = Math.min(timeline.totalSec, Number(hook.sec) || 2.6);
      ev(5, 0, hookEnd, "Hook", `{\\fad(120,200)${popTag}}${captionLines(txt, lay.hookUnits, "{\\c&HFFFFFF&}").join("\\N")}`);
    }
  }

  // Captions.
  const dialogue = collectDialogue(spec, timeline);
  if (captionMode !== "none") {
    for (const d of dialogue) {
      if (d.bubble && captionMode !== "always") continue;
      const zh = d.zhMarked || (captionMode === "en" ? "" : d.textMarked);
      const primary = captionMode === "en" ? d.enMarked || d.textMarked : zh || d.enMarked;
      if (!primary) continue;
      const cjk = CJK_RE.test(primary);
      const speaker = opts.speakerLabel && d.speaker ? `${accentTag}${assEscape(opts.speakerLabel(d.speaker))}：{\\c}` : "";
      const enLines = captionMode === "zh+en" && d.en && zh ? captionLines(d.enMarked, lay.enUnits, accentTag) : [];
      // Bilingual: English sits on the baseline, Chinese is lifted above it (never overlapping).
      const lift = enLines.length ? enLines.length * enSize * 1.25 + capSize * 0.25 : 0;
      const style = cjk ? "Caption" : "CaptionLat";
      const chunks = wordSync ? captionChunks(primary, { maxWords: look.captionWords, maxCjk: look.captionCjk, accentTag }) : [];
      if (chunks.length > 1) {
        // Word-synced: each chunk pops in when its words are spoken and holds until the next.
        const total = chunks.reduce((a, c) => a + c.weight, 0);
        const span = Math.max(0.2, d.end - d.start - 0.12);
        let t = d.start;
        const big = `\\fs${cjk ? lay.wordSize : lay.wordLatSize}`;
        chunks.forEach((c, k) => {
          const next = k === chunks.length - 1 ? d.end : t + (span * c.weight) / total;
          // A chunk wider than the safe area (three long words) wraps like any caption.
          const wrappedChunk = captionLines(c.marked, cjk ? lay.wordUnits : lay.wordLatUnits, accentTag);
          const fit = wrappedChunk.length > 1 ? wrappedChunk.join("\\N") : c.text;
          ev(2, t, next, style, `{${k === chunks.length - 1 ? "\\fad(0,90)" : ""}${big}${POP}}${k === 0 ? speaker : ""}${fit}`, marginV + lift);
          t = next;
        });
      } else {
        const wrapped = captionLines(primary, cjk ? lay.capUnits : lay.latUnits, accentTag).join("\\N");
        ev(2, d.start, d.end, style, `{\\fad(60,90)${popTag}}${speaker}${wrapped}`, marginV + lift);
      }
      if (enLines.length) ev(2, d.start, d.end, "CaptionEn", `{\\fad(60,90)}${enLines.join("\\N")}`, marginV);
    }
  }

  // Bubbles: explicit bubble lines + legacy per-shot chatEn.
  const bubbles = dialogue.filter((d) => d.bubble).map((d) => ({ shot: d.shot, speaker: d.speaker, text: d.zh || d.en || d.text, start: d.start, end: d.end }));
  (spec.shots || []).forEach((shot, i) => {
    const e = timeline.shots[i];
    if (!e || !shot.chatEn) return;
    const lead = (Array.isArray(shot.actors) && shot.actors[0] && shot.actors[0].castId) || (spec.cast && spec.cast[0] && spec.cast[0].id) || "";
    bubbles.push({ shot: i, speaker: shot.chatSpeaker || lead, text: shot.chatEn, start: e.start + Math.min(0.2, e.dur * 0.1), end: e.end - Math.min(0.15, e.dur * 0.05) });
  });
  for (const bb of bubbles) {
    const e = timeline.shots[bb.shot];
    const midPhase = clamp((bb.start + bb.end) / 2 - e.start, 0, e.dur) / e.dur;
    const anchor = typeof opts.headAnchor === "function" ? opts.headAnchor(bb.shot, bb.speaker, midPhase) : null;
    const textLines = wrapText(assEscape(bb.text), CJK_RE.test(bb.text) ? 10 : 18);
    const maxUnits = Math.max(...textLines.map((l) => textUnits(l)));
    const pad = Math.round(bubbleSize * 0.55);
    const w = Math.round(Math.max(bubbleSize * 2.4, maxUnits * bubbleSize * 1.02 + pad * 2));
    const h = Math.round(textLines.length * bubbleSize * 1.22 + pad * 1.6);
    const tailH = Math.round(bubbleSize * 0.7);
    let x;
    let y;
    let tail = null;
    if (anchor && anchor.visible) {
      x = clamp(anchor.x - w / 2, OW * 0.04, OW * 0.96 - w);
      y = clamp(anchor.y - h - tailH - OH * 0.012, OH * 0.075, OH * 0.62);
      tail = { x: clamp(anchor.x - x, w * 0.2, w * 0.8), w: Math.round(bubbleSize * 0.35), h: tailH, dx: 0 };
    } else {
      x = (OW - w) / 2;
      y = OH * lay.safe.top;
    }
    const drawing = roundedBubblePath(w, h, Math.round(Math.min(h / 2, bubbleSize * 0.7)), tail);
    ev(3, bb.start, bb.end, "BubbleBox", `{\\fad(70,110)\\pos(${Math.round(x)},${Math.round(y)})\\p1}${drawing}{\\p0}`);
    ev(4, bb.start, bb.end, "BubbleText", `{\\fad(70,110)\\pos(${Math.round(x + w / 2)},${Math.round(y + h / 2)})}${textLines.join("\\N")}`);
  }

  // Comic stickers: a short word that pops on a beat ("???", "+1", "ZZZ"), above a character's
  // head ("on": cast id) or at a frame position (x, y in 0-1), kept inside the safe area.
  (spec.shots || []).forEach((shot, i) => {
    const e = timeline.shots[i];
    if (!e || !Array.isArray(shot.stickers)) return;
    shot.stickers.forEach((st, k) => {
      const o = st && typeof st === "object" ? st : { text: st };
      if (!o.text) return;
      const at = clamp(Number(o.at) || 0, 0, Math.max(0, e.dur - 0.2));
      const dur = clamp(Number(o.dur) || 1.1, 0.3, Math.max(0.3, e.dur - at));
      const size = Math.round(OH * clamp(Number(o.size) || 0.062, 0.02, 0.12));
      let x = OW * clamp(Number(o.x ?? 0.5), 0, 1);
      let y = OH * clamp(Number(o.y ?? 0.3), 0, 1);
      if (o.on && typeof opts.headAnchor === "function") {
        const a = opts.headAnchor(i, o.on, clamp((at + dur / 2) / e.dur, 0, 1));
        if (a && a.visible) {
          x = a.x + OW * (Number.isFinite(Number(o.dx)) ? Number(o.dx) : k % 2 === 0 ? 0.14 : -0.14);
          y = a.y - OH * (Number.isFinite(Number(o.dy)) ? Number(o.dy) : 0.05);
        }
      }
      x = clamp(x, OW * (lay.safe.left + 0.08), OW * (1 - lay.safe.right - 0.08));
      y = clamp(y, OH * (lay.safe.top + 0.03), OH * (1 - lay.safe.bottom - 0.05));
      const angle = Number.isFinite(Number(o.angle)) ? Number(o.angle) : k % 2 === 0 ? 8 : -8;
      const colour = o.color ? `\\c${assColor(o.color)}` : "";
      ev(7, e.start + at, e.start + at + dur, "Sticker", `{\\an5\\pos(${Math.round(x)},${Math.round(y)})\\frz${angle}\\fs${size}${colour}\\fad(0,120)${POP}}${assEscape(String(o.text))}`);
    });
  });

  // Title cards (chapter / time skip / location).
  (spec.shots || []).forEach((shot, i) => {
    const e = timeline.shots[i];
    const tc = shot.titleCard;
    if (!e || !tc) return;
    const main = typeof tc === "string" ? tc : (preferEn ? tc.en || tc.zh : tc.zh || tc.en) || "";
    const sub = typeof tc === "object" ? (!preferEn && tc.zh && tc.en ? tc.en : tc.sub || "") : "";
    const start = e.start + 0.05;
    const end = e.start + Math.min(e.dur, Number(tc.sec) || Math.min(2.2, e.dur));
    // Long cards wrap inside the 9:16 frame (the title font fits ~8 CJK characters per line;
    // latin titles are set a little smaller so a sentence takes two lines, not four).
    const latin = Boolean(main) && !CJK_RE.test(main);
    const mainSize = latin ? lay.titleLatSize : Math.round(OH * 0.056);
    const mainLines = main ? wrapText(assEscape(main), latin ? lay.titleLatUnits : 8) : [];
    const subLines = sub ? wrapText(assEscape(sub), 17) : [];
    const mainH = mainLines.length * mainSize * 1.12;
    const subH = subLines.length * OH * 0.031;
    let position = String((typeof tc === "object" && tc.position) || "top").toLowerCase();
    // A top card and the hook would stack over the faces: the card takes the lower third when
    // no caption is using it.
    const captioned = captionMode !== "none" && dialogue.some((d) => !(d.bubble && captionMode !== "always") && d.start < end && d.end > start);
    if (position === "top" && start < hookEnd && !captioned) position = "bottom";
    let yMain = Math.round(OH * (position === "center" ? 0.46 : 0.3));
    if (["bottom", "lower", "lower-third"].includes(position)) yMain = Math.round(OH * (1 - lay.safe.bottom) - subH - mainH / 2 - OH * 0.012);
    const subY = Math.round(yMain + mainH / 2 + subH / 2 + OH * 0.006);
    if (main) ev(6, start, end, "Title", `{\\fad(160,220)\\pos(${OW / 2},${yMain})${latin ? `\\fs${mainSize}` : ""}}${mainLines.join("\\N")}`);
    if (sub) ev(6, start, end, "TitleSub", `{\\fad(160,220)\\pos(${OW / 2},${subY})}${subLines.join("\\N")}`);
  });

  // Slates: a small time / place tag (top-left, inside the platform-safe area).
  (spec.shots || []).forEach((shot, i) => {
    const e = timeline.shots[i];
    const sl = shot.slate;
    if (!e || !sl) return;
    const text = typeof sl === "string" ? sl : (preferEn ? sl.en || sl.zh : sl.zh || sl.en) || "";
    if (!text) return;
    const end = e.start + Math.min(e.dur, Number(sl.sec) || Math.min(2.6, e.dur));
    const x = Math.round(OW * Math.max(0.06, lay.safe.left + 0.02));
    const y = Math.round(OH * (lay.safe.top + 0.012));
    ev(6, e.start + 0.1, end, "Slate", `{\\an7\\fad(200,260)\\pos(${x},${y})}${assEscape(text)}`);
  });

  // End title over the last picture.
  const et = spec.endTitle;
  const lastShot = timeline.shots[timeline.shots.length - 1];
  if (et && lastShot) {
    const main = typeof et === "string" ? et : (preferEn ? et.en || et.zh : et.zh || et.en) || "";
    const sub = typeof et === "object" ? et.sub || (!preferEn && et.zh && et.en ? et.en : "") : "";
    const sec = Math.min(lastShot.dur, Number(typeof et === "object" ? et.sec : 0) || 2.6);
    const start = timeline.totalSec - sec;
    const latin = Boolean(main) && !CJK_RE.test(main);
    const mainSize = latin ? lay.titleLatSize : Math.round(OH * 0.056);
    const mainLines = main ? wrapText(assEscape(main), latin ? lay.titleLatUnits : 8) : [];
    const subLines = sub ? wrapText(assEscape(sub), 17) : [];
    const mainH = mainLines.length * mainSize * 1.12;
    const subH = subLines.length * OH * 0.031;
    const yMain = Math.round(OH * (1 - lay.safe.bottom) - subH - mainH / 2 - OH * 0.02);
    const subY = Math.round(yMain + mainH / 2 + subH / 2 + OH * 0.006);
    if (main) ev(6, start, timeline.totalSec, "Title", `{\\fad(260,0)\\pos(${OW / 2},${yMain})${latin ? `\\fs${mainSize}` : ""}}${mainLines.join("\\N")}`);
    if (sub) ev(6, start + 0.25, timeline.totalSec, "TitleSub", `{\\fad(260,0)\\pos(${OW / 2},${subY})}${subLines.join("\\N")}`);
  }

  return `${lines.join("\n")}\n`;
}

/**
 * Title art for a cover image, as an ASS document with its events at 0 s: the look of the hook,
 * larger, over a soft shadow so it reads on any picture and at thumbnail size. The text stays
 * inside the centre 3:4 area, which is what profile grids crop a 9:16 cover to.
 * @param opts.title     text; may carry *emphasis* marks and line breaks
 * @param opts.sub       optional smaller line under the title
 * @param opts.badge     optional small label above the title, e.g. "Part 1"
 * @param opts.position  "top" (default) | "bottom"
 * Returns { ass, box } with box = the text block in output pixels { x0, y0, x1, y1 }, or null
 * when there is nothing to draw.
 */
export function buildCoverAss(spec = {}, opts = {}) {
  const OW = opts.outW || 1080;
  const OH = opts.outH || 1920;
  const look = spec.look || {};
  const font = look.font || opts.font || "Microsoft YaHei";
  const title = String(opts.title ?? "").trim();
  if (!title) return null;
  const accent = assColor(look.captionAccent);
  const areaH = Math.min(OH, (OW * 4) / 3);
  const areaTop = (OH - areaH) / 2;
  const side = Math.round(OW * 0.07);
  const availW = OW - 2 * side;
  const cjk = CJK_RE.test(stripEmphasis(title));
  // The largest size that sets the title in two lines; a long one steps down and may take three.
  let size = 0;
  let titleLines = [];
  for (const share of cjk ? [0.074, 0.064, 0.055] : [0.066, 0.057, 0.049]) {
    size = Math.round(OH * share);
    titleLines = captionLines(title, Math.max(4, Math.floor(availW / (size * UNIT_EM_BOLD))), "{\\c&HFFFFFF&}");
    if (titleLines.length <= 2) break;
  }
  if (!titleLines.length) return null;
  const sub = String(opts.sub ?? "").trim();
  const subSize = Math.round(OH * 0.033);
  const subLines = sub ? wrapText(assEscape(stripEmphasis(sub)), Math.max(6, Math.floor(availW / (subSize * UNIT_EM_BOLD)))) : [];
  const badge = String(opts.badge ?? "").trim();
  const badgeSize = Math.round(OH * 0.026);
  const badgeH = badge ? Math.round(badgeSize * 1.7) : 0;
  const badgeGap = badge ? Math.round(OH * 0.008) : 0;
  const mainH = titleLines.length * size * 1.16;
  const subH = subLines.length * subSize * 1.3;
  const blockH = badgeH + badgeGap + mainH + subH;
  const bottom = String(opts.position || "top").toLowerCase() === "bottom";
  // The lower edge keeps clear of the play count that grids print over a cover.
  const y0 = Math.round(bottom ? areaTop + areaH * 0.9 - blockH : areaTop + areaH * 0.055);
  const cx = Math.round(OW / 2);
  const outline = Math.max(3, Math.round(OH * 0.0058));
  const lines = [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${OW}`,
    `PlayResY: ${OH}`,
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Cover,${font},${size},${accent.replace("&H", "&H00").replace(/&$/, "")},&H00FFFFFF,&H00101010,&H96000000,-1,0,0,0,100,100,1,0,1,${outline},${Math.round(OH * 0.003)},8,0,0,0,1`,
    `Style: CoverBadge,${font},${badgeSize},&H00181818,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,1,0,1,0,0,5,0,0,0,1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"
  ];
  const ev = (layer, style, text) => lines.push(`Dialogue: ${layer},0:00:00.00,9:59:59.00,${style},,0,0,0,,${text}`);
  const subTag = subLines.length ? `\\N{\\fs${subSize}\\c&HFFFFFF&\\bord${Math.max(2, Math.round(outline * 0.6))}}${subLines.join("\\N")}` : "";
  const body = `${titleLines.join("\\N")}${subTag}`;
  const yText = y0 + badgeH + badgeGap;
  // A soft dark halo first, then the text with its hard outline.
  ev(0, "Cover", `{\\an8\\pos(${cx},${yText})\\1a&HFF&\\3a&H70&\\4a&HFF&\\bord${Math.round(OH * 0.011)}\\blur${Math.round(OH * 0.011)}}${body.replace(/\{\\c[^}]*\}/g, "").replace(/\\bord\d+/g, "")}`);
  ev(1, "Cover", `{\\an8\\pos(${cx},${yText})}${body}`);
  if (badge) {
    const bw = Math.round(textUnits(badge) * badgeSize * UNIT_EM_BOLD + badgeSize * 1.5);
    const bx = Math.round(cx - bw / 2);
    ev(1, "Cover", `{\\an7\\pos(${bx},${y0})\\bord0\\shad0\\1c${accent}\\p1}${roundedBubblePath(bw, badgeH, Math.round(badgeH / 2), null)}{\\p0}`);
    ev(2, "CoverBadge", `{\\pos(${cx},${Math.round(y0 + badgeH / 2)})}${assEscape(badge)}`);
  }
  const widest = Math.max(...titleLines.map((l) => textUnits(l.replace(/\{[^}]*\}/g, ""))), 1) * size * UNIT_EM_BOLD;
  const half = Math.min(availW, widest) / 2 + outline * 2;
  return { ass: `${lines.join("\n")}\n`, box: { x0: Math.round(cx - half), y0, x1: Math.round(cx + half), y1: Math.round(y0 + blockH) } };
}

// ---------------------------------------------------------------------------------------
// Soundtrack synthesis
// ---------------------------------------------------------------------------------------

const SR = 44100;

function makeRng(seed = 1) {
  let s = (Math.floor(seed * 2147483646) || 1) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const PROGRESSIONS = {
  comedy: { root: 261.63, chords: [[0, "maj"], [7, "maj"], [9, "min"], [5, "maj"]], bpm: 118 },
  cozy: { root: 261.63, chords: [[0, "maj"], [9, "min"], [5, "maj"], [7, "maj"]], bpm: 96 },
  drama: { root: 220.0, chords: [[0, "min"], [8, "maj"], [3, "maj"], [10, "maj"]], bpm: 84 },
  tension: { root: 220.0, chords: [[0, "min"], [0, "min"], [8, "maj"], [7, "maj"]], bpm: 76 },
  action: { root: 220.0, chords: [[0, "min"], [10, "maj"], [8, "maj"], [10, "maj"]], bpm: 136 },
  horror: { root: 207.65, chords: [[0, "min"], [1, "maj"], [0, "min"], [6, "dim"]], bpm: 68 },
  // Trailer writing: a low drone, a sixteenth-note ostinato and taiko hits.
  epic: { root: 293.66, chords: [[0, "min"], [8, "maj"], [3, "maj"], [10, "maj"]], bpm: 100, style: "epic" }
};

/** Score moods for audio.mood (anything else falls back to "comedy"). */
export const SCORE_MOODS = Object.keys(PROGRESSIONS);

const semi = (f, n) => f * Math.pow(2, n / 12);
function chordTones(rootHz, quality) {
  const third = quality === "maj" ? 4 : 3;
  const fifth = quality === "dim" ? 6 : 7;
  return [rootHz, semi(rootHz, third), semi(rootHz, fifth)];
}

function addTone(buf, startSec, durSec, freqFn, amp, envFn, wave = "sine") {
  const s0 = Math.floor(startSec * SR);
  const n = Math.floor(durSec * SR);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    phase += (2 * Math.PI * freqFn(t)) / SR;
    let w;
    if (wave === "square") w = Math.sin(phase) > 0 ? 0.6 : -0.6;
    else if (wave === "tri") w = (2 / Math.PI) * Math.asin(Math.sin(phase));
    else if (wave === "soft") w = Math.sin(phase) + 0.25 * Math.sin(2 * phase) + 0.1 * Math.sin(3 * phase);
    else if (wave === "saw") w = 0.55 * (Math.sin(phase) + Math.sin(2 * phase) / 2 + Math.sin(3 * phase) / 3 + Math.sin(4 * phase) / 4 + Math.sin(5 * phase) / 5 + Math.sin(6 * phase) / 6);
    else w = Math.sin(phase);
    buf[idx] += w * amp * envFn(t, durSec);
  }
}

function addNoise(buf, startSec, durSec, amp, envFn, rng, color = "white", sweep = null) {
  const s0 = Math.floor(startSec * SR);
  const n = Math.floor(durSec * SR);
  let lp = 0;
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= buf.length) continue;
    const t = i / SR;
    let x = rng() * 2 - 1;
    if (color === "high") {
      const y = x - prev;
      prev = x;
      x = y * 0.6;
    } else if (color === "low" || sweep) {
      const cutoff = sweep ? sweep(t, durSec) : 0.08;
      lp += (x - lp) * clamp(cutoff, 0.002, 1);
      x = lp * (sweep ? 1.6 : 2.2);
    }
    buf[idx] += x * amp * envFn(t, durSec);
  }
}

const envDecay = (k) => (t) => Math.exp(-t * k);
const envAD = (a, k) => (t) => (t < a ? t / a : Math.exp(-(t - a) * k));
const envBell = (t, d) => Math.sin(Math.PI * clamp(t / d, 0, 1)) ** 2;

/** Sound-effect bank. Unknown names fall back to a soft click. */
export function addSfx(buf, name, at, rng) {
  const n = String(name || "").toLowerCase();
  switch (n) {
    case "whoosh":
    case "swoosh":
      addNoise(buf, at, 0.38, 0.55, envBell, rng, "low", (t, d) => 0.02 + 0.25 * Math.sin(Math.PI * (t / d)));
      break;
    case "impact":
    case "thud":
      addTone(buf, at, 0.42, (t) => 95 * Math.exp(-t * 6) + 38, 0.85, envDecay(9), "soft");
      addNoise(buf, at, 0.12, 0.35, envDecay(30), rng, "low");
      break;
    case "pop":
      addTone(buf, at, 0.09, (t) => 520 + 2400 * t * 10, 0.4, envDecay(40));
      break;
    case "boing":
      addTone(buf, at, 0.5, (t) => 220 + 380 * (t / 0.5) + 30 * Math.sin(t * 60), 0.45, envDecay(5));
      break;
    case "chime":
    case "ding":
      addTone(buf, at, 0.9, () => 1046.5, 0.32, envAD(0.004, 4));
      addTone(buf, at + 0.11, 0.9, () => 1568, 0.22, envAD(0.004, 4.5));
      break;
    case "brick_click":
    case "snap":
      // Two studs seating: a bright plastic tick and the hollow knock of the brick body.
      addTone(buf, at, 0.05, () => 3150, 0.3, envDecay(120));
      addNoise(buf, at, 0.03, 0.22, envDecay(160), rng, "white");
      addTone(buf, at + 0.012, 0.09, () => 1240, 0.26, envDecay(60), "tri");
      break;
    case "clatter":
    case "brick_pile":
      // A handful of loose bricks: irregular clicks thinning out.
      for (let k = 0; k < 9; k++) {
        const dt = 0.03 + k * k * 0.009 + rng() * 0.03;
        addTone(buf, at + dt, 0.05, () => 1800 + rng() * 1900, 0.2 * (1 - k / 11), envDecay(110));
        addNoise(buf, at + dt, 0.025, 0.12 * (1 - k / 11), envDecay(170), rng, "white");
      }
      break;
    case "stud_step":
      // A minifig foot landing on a baseplate: a tiny tock.
      addTone(buf, at, 0.05, () => 1450, 0.18, envDecay(90), "tri");
      break;
    case "clack":
      addTone(buf, at, 0.16, () => 920, 0.35, envDecay(34));
      addTone(buf, at, 0.16, () => 410, 0.3, envDecay(28));
      break;
    case "siren":
      addTone(buf, at, 1.3, (t) => (Math.floor(t * 4) % 2 === 0 ? 660 : 520), 0.22, (t, d) => clamp(1 - t / d, 0, 1), "tri");
      break;
    case "buzz":
    case "wrong":
      addTone(buf, at, 0.55, () => 140, 0.32, envDecay(3), "square");
      break;
    case "drop":
      addTone(buf, at, 0.75, (t) => Math.max(110, 680 - 680 * (t / 0.75)), 0.4, envDecay(3));
      break;
    case "win":
    case "success":
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => addTone(buf, at + i * 0.11, 0.5, () => f, 0.3, envAD(0.005, 6), "tri"));
      break;
    case "fail":
    case "sad_trombone":
      [392, 370, 349, 311].forEach((f, i) => addTone(buf, at + i * 0.32, i === 3 ? 0.9 : 0.34, (t) => f + (i === 3 ? 6 * Math.sin(t * 30) : 0), 0.26, envAD(0.02, i === 3 ? 1.6 : 4), "square"));
      break;
    case "record_scratch":
      addNoise(buf, at, 0.42, 0.45, envDecay(5), rng, "low", (t) => 0.05 + 0.4 * Math.abs(Math.sin(t * 38)));
      break;
    case "footstep":
    case "step":
      addTone(buf, at, 0.08, () => 85, 0.35, envDecay(45), "soft");
      break;
    case "heartbeat":
      addTone(buf, at, 0.16, () => 60, 0.75, envDecay(22), "soft");
      addTone(buf, at + 0.22, 0.16, () => 55, 0.6, envDecay(22), "soft");
      break;
    case "sparkle":
    case "magic":
      for (let i = 0; i < 7; i++) addTone(buf, at + i * 0.06, 0.25, () => 1400 + rng() * 1800, 0.12, envDecay(14));
      break;
    case "riser":
      addNoise(buf, at, 1.6, 0.4, (t, d) => (t / d) ** 2, rng, "low", (t, d) => 0.01 + 0.4 * (t / d));
      addTone(buf, at, 1.6, (t) => 200 + 600 * (t / 1.6) ** 2, 0.12, (t, d) => (t / d) ** 2, "tri");
      break;
    case "glitch":
      for (let i = 0; i < 6; i++) addTone(buf, at + i * 0.045, 0.04, () => 300 + rng() * 2000, 0.25, () => 1, "square");
      break;
    case "laugh":
    case "giggle":
      for (let i = 0; i < 5; i++) addTone(buf, at + i * 0.12, 0.09, (t) => 520 - i * 18 + 40 * Math.sin(t * 80), 0.2, envAD(0.01, 18), "tri");
      break;
    case "boom":
    case "sub_boom":
      // Trailer hit: a sub sweep with a body that a phone speaker can still play.
      addTone(buf, at, 1.8, (t) => 34 + 46 * Math.exp(-t * 9), 0.9, envDecay(2.6), "soft");
      addTone(buf, at, 0.9, (t) => 78 + 60 * Math.exp(-t * 14), 0.5, envDecay(5), "soft");
      addNoise(buf, at, 0.5, 0.4, envDecay(9), rng, "low");
      addNoise(buf, at, 0.06, 0.22, envDecay(70), rng, "white");
      break;
    case "braam": {
      // Trailer brass blast: detuned saws on a low D with its fifth and octave.
      const env = (t) => clamp(t / 0.05, 0, 1) * Math.exp(-Math.max(0, t - 0.9) * 3.2) * (1 - 0.12 * Math.sin(t * 38) ** 2);
      for (const [f, a] of [[73.42, 0.3], [73.86, 0.22], [110, 0.16], [146.24, 0.14]]) addTone(buf, at, 2.2, () => f, a, env, "saw");
      addTone(buf, at, 2.2, () => 36.71, 0.45, env, "soft");
      addNoise(buf, at, 0.5, 0.18, envDecay(7), rng, "low");
      break;
    }
    case "swell":
    case "reverse":
      // Reverse-cymbal swell that cuts off on the beat it leads into.
      addNoise(buf, at, 1.2, 0.3, (t, d) => (t / d) ** 3, rng, "high");
      addNoise(buf, at, 1.2, 0.34, (t, d) => (t / d) ** 2.4, rng, "low", (t, d) => 0.05 + 0.6 * (t / d) ** 2);
      break;
    case "sub_drop":
      addTone(buf, at, 1.5, (t) => 28 + 70 * Math.exp(-t * 2.4), 0.8, (t, d) => clamp(t / 0.02, 0, 1) * clamp((d - t) / 0.5, 0, 1), "soft");
      break;
    case "tick":
      addTone(buf, at, 0.03, () => 2100, 0.3, envDecay(160));
      addTone(buf, at, 0.05, () => 1200, 0.2, envDecay(90));
      break;
    default:
      addTone(buf, at, 0.3, () => 640, 0.3, envDecay(10));
  }
}

/** Cue names addSfx knows (shot.sfx[].cue, and music cues that are effects). */
export const SFX_CUES = [
  "whoosh", "swoosh", "impact", "thud", "pop", "boing", "chime", "ding", "clack", "siren", "buzz", "wrong", "drop", "win", "success", "fail", "sad_trombone",
  "record_scratch", "footstep", "step", "brick_click", "snap", "clatter", "brick_pile", "stud_step", "heartbeat", "sparkle", "magic", "riser", "glitch", "laugh", "giggle", "boom", "sub_boom", "braam", "swell", "reverse", "sub_drop", "tick"
];

/**
 * The score, written to four buses so the mix can place them: padL / padR (pad and arps; the two
 * sides are slightly detuned, which is wide on headphones and a plain chorus on a phone speaker),
 * low (bass, kick, taiko: always centred) and perc (snare, hats).
 */
function addMusic(bus, totalSec, energyAt, cueAt, mood, rng) {
  const prog = PROGRESSIONS[mood] || PROGRESSIONS.comedy;
  const bpm = prog.bpmOverride || prog.bpm;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const bars = Math.ceil(totalSec / bar) + 1;
  const epic = prog.style === "epic";
  // The score resolves on the final frame: the pattern stops a moment before the end and a held
  // tonic chord rings out to it, instead of the music being cut mid-bar.
  const finale = totalSec > bar * 1.5 ? totalSec - Math.min(1.6, bar) : Infinity;
  if (Number.isFinite(finale) && cueAt(finale) !== "stop") {
    const hold = totalSec - finale;
    const ring = (t, d) => clamp(t / 0.012, 0, 1) * Math.max(0, 1 - t / d) ** 1.4;
    const tonic = chordTones(prog.root, prog.chords[0][1]);
    for (const f of tonic) {
      addTone(bus.padL, finale, hold, () => (f / 2) * 0.9985, 0.07, ring, "soft");
      addTone(bus.padR, finale, hold, () => (f / 2) * 1.0015, 0.07, ring, "soft");
      addTone(bus.padL, finale, hold, () => f * 2, 0.018, ring, "tri");
      addTone(bus.padR, finale, hold, () => f * 2 * 1.002, 0.018, ring, "tri");
    }
    addTone(bus.low, finale, hold, () => prog.root / 4, 0.24, ring, "soft");
    addTone(bus.low, finale, 0.22, (t) => 45 + 90 * Math.exp(-t * 30), 0.45, envDecay(16));
  }
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar;
    if (t0 >= Math.min(totalSec, finale)) break;
    const [off, qual] = prog.chords[b % prog.chords.length];
    const rootHz = semi(prog.root, off);
    const tones = chordTones(rootHz, qual);
    const eBar = energyAt(t0 + bar / 2);
    const muted = (t) => t >= finale || cueAt(t) === "stop";
    const gate = (env) => (t, d) => (muted(t0 + t) ? 0 : env(t, d));
    const padEnv = gate((t, d) => clamp(t / 0.25, 0, 1) * clamp((d - t) / 0.2, 0, 1) * clamp((finale - t0 - t) / 0.12, 0, 1));
    for (const f of tones) {
      addTone(bus.padL, t0, bar + 0.05, () => (f / 2) * 0.9985, 0.035 + 0.02 * eBar, padEnv, "soft");
      addTone(bus.padR, t0, bar + 0.05, () => (f / 2) * 1.0015, 0.035 + 0.02 * eBar, padEnv, "soft");
    }
    if (epic) addTone(bus.low, t0, bar + 0.05, () => rootHz / 4, 0.07 + 0.05 * eBar, padEnv, "soft");
    for (let q = 0; q < 8; q++) {
      const tb = t0 + q * (beat / 2);
      const eNow = energyAt(tb);
      if (muted(tb)) continue;
      if (eNow > 0.25 && (q % 4 === 0 || (eNow > 0.75 && q % 2 === 0))) addTone(bus.low, tb, beat * 0.9, () => rootHz / 4, 0.2, envAD(0.005, 5), "soft");
      if (eNow > 0.35 && q % 4 === 0) addTone(bus.low, tb, 0.22, (t) => 45 + 90 * Math.exp(-t * 30), 0.5, envDecay(16));
      if (eNow > 0.7 && q % 4 === 2) {
        addNoise(bus.perc, tb, 0.18, 0.16, envDecay(24), rng, "white");
        addTone(bus.perc, tb, 0.12, () => 190, 0.1, envDecay(26));
      }
      if (eNow > 0.5) addNoise(bus.perc, tb, 0.05, 0.05, envDecay(85), rng, "high");
      if (eNow > 0.55 && !epic) {
        const f = tones[(q + b) % 3] * (q % 4 === 3 ? 2 : 1);
        addTone(q % 2 === 0 ? bus.padL : bus.padR, tb, beat * 0.45, () => f, (0.03 + 0.02 * eNow) * 1.25, envAD(0.004, 9), "tri");
      }
    }
    if (epic) {
      // Trailer writing: a sixteenth-note ostinato that swaps sides, and taiko on 1, the "and"
      // of 2 and 3, with a pickup into the next bar once the energy is up.
      for (let s = 0; s < 16; s++) {
        const ts = t0 + s * (beat / 4);
        const eNow = energyAt(ts);
        if (muted(ts) || eNow < 0.3) continue;
        const f = tones[[0, 0, 2, 0, 1, 0, 2, 0][s % 8]];
        addTone(s % 2 === 0 ? bus.padL : bus.padR, ts, beat * 0.22, () => f, (0.03 + 0.03 * eNow) * (s % 4 === 0 ? 1.3 : 1), envAD(0.003, 16), "saw");
        if (s === 0 || s === 6 || s === 8 || (eNow > 0.7 && (s === 13 || s === 14))) {
          addTone(bus.low, ts, 0.5, (t) => 52 + 70 * Math.exp(-t * 22), 0.55 * (0.6 + 0.4 * eNow), envDecay(7), "soft");
          addNoise(bus.perc, ts, 0.25, 0.1, envDecay(14), rng, "low");
        }
      }
    }
  }
}

/** Decode any audio file to mono float32 @ 44.1 kHz via ffmpeg. */
function decodeAudioFile(file) {
  const out = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "f32le", "-ac", "1", "-ar", String(SR), "pipe:1"], { maxBuffer: 1024 * 1024 * 512 });
  return new Float32Array(out.buffer, out.byteOffset, Math.floor(out.length / 4));
}

/**
 * Schroeder reverb in place (four damped feedback combs into two all-passes), about a one-second
 * tail. `spread` lengthens the delays so the two sides are decorrelated.
 */
function reverbInPlace(buf, spread = 0) {
  const combs = [1557, 1617, 1491, 1422].map((len) => ({ line: new Float32Array(len + spread), pos: 0, lp: 0 }));
  const passes = [225, 556].map((len) => ({ line: new Float32Array(len + spread), pos: 0 }));
  const feedback = 0.8;
  const damp = 0.28;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    let acc = 0;
    for (const c of combs) {
      const y = c.line[c.pos];
      c.lp = y * (1 - damp) + c.lp * damp;
      c.line[c.pos] = x + c.lp * feedback;
      c.pos = c.pos + 1 === c.line.length ? 0 : c.pos + 1;
      acc += y;
    }
    let v = acc * 0.25;
    for (const p of passes) {
      const y = p.line[p.pos];
      p.line[p.pos] = v + y * 0.5;
      p.pos = p.pos + 1 === p.line.length ? 0 : p.pos + 1;
      v = y - v * 0.5;
    }
    buf[i] = v;
  }
}

/**
 * Integrated loudness of a stereo signal in LUFS (ITU-R BS.1770: K-weighting, 400 ms blocks,
 * absolute and relative gates).
 */
export function integratedLoudness(L, R, sampleRate = SR) {
  const biquad = (b0, b1, b2, a1, a2) => {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    return (x) => {
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      return y;
    };
  };
  const stages = () => {
    // Stage 1: high shelf (+4 dB above ~1.7 kHz). Stage 2: RLB high-pass at 38 Hz.
    const k1 = Math.tan((Math.PI * 1681.974450955533) / sampleRate);
    const vh = Math.pow(10, 3.999843853973347 / 20);
    const vb = Math.pow(vh, 0.4996667741545416);
    const q1 = 0.7071752369554196;
    const a01 = 1 + k1 / q1 + k1 * k1;
    const shelf = biquad((vh + (vb * k1) / q1 + k1 * k1) / a01, (2 * (k1 * k1 - vh)) / a01, (vh - (vb * k1) / q1 + k1 * k1) / a01, (2 * (k1 * k1 - 1)) / a01, (1 - k1 / q1 + k1 * k1) / a01);
    const k2 = Math.tan((Math.PI * 38.13547087602444) / sampleRate);
    const q2 = 0.5003270373238773;
    const a02 = 1 + k2 / q2 + k2 * k2;
    const high = biquad(1, -2, 1, (2 * (k2 * k2 - 1)) / a02, (1 - k2 / q2 + k2 * k2) / a02);
    return (x) => high(shelf(x));
  };
  const fl = stages();
  const fr = stages();
  const hop = Math.round(sampleRate * 0.1);
  const n = Math.min(L.length, R.length);
  const hops = Math.floor(n / hop);
  if (hops < 4) return -Infinity;
  const energy = new Float64Array(hops);
  for (let h = 0; h < hops; h++) {
    let acc = 0;
    for (let i = h * hop; i < (h + 1) * hop; i++) {
      const l = fl(L[i]);
      const r = fr(R[i]);
      acc += l * l + r * r;
    }
    energy[h] = acc / hop;
  }
  const blocks = [];
  for (let h = 0; h + 4 <= hops; h++) blocks.push((energy[h] + energy[h + 1] + energy[h + 2] + energy[h + 3]) / 4);
  const lufs = (z) => -0.691 + 10 * Math.log10(z);
  const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const loud = blocks.filter((z) => z > 0 && lufs(z) > -70);
  if (!loud.length) return -Infinity;
  const gate = lufs(mean(loud)) - 10;
  const kept = loud.filter((z) => lufs(z) > gate);
  return kept.length ? lufs(mean(kept)) : -Infinity;
}

/** Peak ceiling of the master (about -2.2 dBFS, which leaves room for inter-sample peaks under -1.5 dBTP). */
const MASTER_CEILING = 0.776;

/** Look-ahead peak limiter on a stereo pair, in place: 5 ms look-ahead, linear attack, 80 ms release. */
function limitInPlace(L, R, ceiling, sampleRate = SR) {
  const n = L.length;
  const look = Math.max(8, Math.round(sampleRate * 0.005));
  const need = new Float32Array(n);
  let any = false;
  for (let i = 0; i < n; i++) {
    const p = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    if (p > ceiling) {
      need[i] = ceiling / p;
      any = true;
    } else need[i] = 1;
  }
  if (!any) return;
  // Smallest gain needed over the next `look` samples (monotonic queue), so the gain is already
  // down when a peak arrives.
  const ahead = new Float32Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (let j = 0; j < n + look; j++) {
    if (j < n) {
      while (tail > head && need[queue[tail - 1]] >= need[j]) tail--;
      queue[tail++] = j;
    }
    const i = j - look;
    if (i >= 0) {
      while (queue[head] < i) head++;
      ahead[i] = need[queue[head]];
    }
  }
  // Averaging that minimum over the same window gives a linear attack that reaches the needed
  // gain exactly at the peak; the gain then recovers exponentially.
  const release = 1 - Math.exp(-1 / (sampleRate * 0.08));
  let acc = 0;
  let g = 1;
  for (let i = 0; i < n; i++) {
    acc += ahead[i];
    if (i >= look) acc -= ahead[i - look];
    const a = acc / Math.min(i + 1, look);
    g = a < g ? a : g + (a - g) * release;
    const applied = g < need[i] ? g : need[i];
    L[i] *= applied;
    R[i] *= applied;
  }
}

/**
 * Build the episode soundtrack as a 16-bit stereo WAV buffer: score + SFX + voice blips (or
 * external voice-over files) with dialogue ducking, a short room reverb, and a master that
 * already sits at the delivery loudness (-14 LUFS), so the encoder only trims it and the first
 * seconds are as loud as the rest.
 */
export function buildSoundtrack(spec, timeline, opts = {}) {
  const totalSec = Math.max(1, timeline.totalSec);
  const n = Math.ceil(totalSec * SR) + SR;
  const mk = () => new Float32Array(n);
  const bus = { padL: mk(), padR: mk(), low: mk(), perc: mk() };
  const fxL = mk();
  const fxR = mk();
  const voiceL = mk();
  const voiceR = mk();
  const audio = spec.audio || {};
  const rng = makeRng(hash01(spec.slug || spec.titleEn || "episode") + 0.1234);
  const mood = String(audio.mood || spec.tone || "comedy").toLowerCase();
  const shots = spec.shots || [];

  // Energy curve: explicit per-shot music.energy, else derived from story position.
  const energyPoints = timeline.shots.map((e, i) => {
    const m = shots[i] && shots[i].music;
    const pos = e.start / totalSec;
    const fallback = pos < 0.06 ? 0.7 : pos < 0.3 ? 0.45 : pos < 0.78 ? 0.45 + (pos - 0.3) * 0.9 : pos < 0.92 ? 0.95 : 0.5;
    return { t: e.start, end: e.end, e: clamp(Number(m && m.energy !== undefined ? m.energy : fallback), 0, 1), cue: (m && m.cue) || "" };
  });
  const energyAt = (t) => {
    const idx = energyPoints.findIndex((p) => t >= p.t && t < p.end);
    const cur = energyPoints[idx < 0 ? energyPoints.length - 1 : idx];
    const prev = energyPoints[Math.max(0, (idx < 0 ? energyPoints.length - 1 : idx) - 1)];
    const k = clamp((t - cur.t) / 0.5, 0, 1);
    return mix(prev.e, cur.e, k);
  };
  const cueAt = (t) => {
    const p = energyPoints.find((q) => t >= q.t && t < q.end);
    return p ? p.cue : "";
  };

  if (audio.score !== false && !audio.music) {
    const prog = PROGRESSIONS[mood] || PROGRESSIONS.comedy;
    if (audio.bpm) prog.bpmOverride = Number(audio.bpm);
    addMusic(bus, totalSec, energyAt, cueAt, mood, rng);
    delete prog.bpmOverride;
  }

  // Stereo SFX: each cue is rendered once in mono and then placed. pan -1 (left) .. 1 (right);
  // with panTo the sound travels across the frame while it plays (whip pans).
  const scratch = new Float32Array(Math.ceil(SR * 2.8));
  const placeSfx = (name, at, pan = 0, panTo = null) => {
    scratch.fill(0);
    addSfx(scratch, name, 0, rng);
    let last = scratch.length - 1;
    while (last > 0 && scratch[last] === 0) last--;
    const s0 = Math.floor(at * SR);
    for (let i = 0; i <= last; i++) {
      const idx = s0 + i;
      if (idx < 0 || idx >= n) continue;
      const p = panTo === null ? pan : pan + (panTo - pan) * (i / Math.max(1, last));
      const a = (clamp(p, -1, 1) + 1) * (Math.PI / 4);
      fxL[idx] += scratch[i] * Math.cos(a) * Math.SQRT2;
      fxR[idx] += scratch[i] * Math.sin(a) * Math.SQRT2;
    }
  };

  // Music cues that are effects (hit / riser / drop / boom / braam / swell).
  for (const p of energyPoints) {
    if (p.cue === "hit") {
      placeSfx("impact", p.t);
      addNoise(fxL, p.t, 1.2, 0.18, envDecay(3), rng, "high");
      addNoise(fxR, p.t, 1.2, 0.18, envDecay(3), rng, "high");
    } else if (p.cue === "riser") placeSfx("riser", Math.max(0, p.end - 1.6));
    else if (p.cue === "swell") placeSfx("swell", Math.max(0, p.end - 1.2));
    else if (p.cue === "drop" || p.cue === "boom" || p.cue === "braam" || p.cue === "sub_drop") placeSfx(p.cue, p.t);
  }

  // SFX: shot.sfx [{cue, at, pan}] | shot.sfxCue (legacy, at shot start) + transition whooshes.
  if (audio.sfx !== false) {
    shots.forEach((shot, i) => {
      const e = timeline.shots[i];
      if (!e) return;
      const list = Array.isArray(shot.sfx) ? shot.sfx : shot.sfxCue ? [{ cue: shot.sfxCue, at: 0 }] : [];
      for (const s of list) {
        const cue = typeof s === "string" ? s : s.cue;
        const at = typeof s === "string" ? 0 : Number(s.at) || 0;
        if (cue) placeSfx(cue, e.start + at, typeof s === "object" ? clamp(Number(s.pan) || 0, -1, 1) : 0);
      }
      const tt = e.transIn.type;
      if (tt === "whip_left") placeSfx("whoosh", e.start - e.overlapIn / 2, 0.6, -0.6);
      else if (tt === "whip_right") placeSfx("whoosh", e.start - e.overlapIn / 2, -0.6, 0.6);
      else if (tt === "zoom_through") placeSfx("whoosh", e.start - e.overlapIn / 2);
      if (tt === "smash_cut") placeSfx("impact", e.start);
      // Footsteps for walking / running actors, alternating feet a little left and right.
      for (const ac of Array.isArray(shot.actors) ? shot.actors : []) {
        const travelling = ac.fromPos && ac.toPos && Math.hypot(ac.toPos[0] - ac.fromPos[0], ac.toPos[2] - ac.fromPos[2]) > 0.15;
        if (!travelling && !["walk", "run", "sprint"].includes(ac.pose)) continue;
        const rate = ac.pose === "run" || ac.pose === "sprint" ? 3.0 : 1.9;
        let foot = 1;
        for (let t = 0.1; t < e.dur; t += 1 / rate) {
          placeSfx("footstep", e.start + t, 0.14 * foot);
          foot = -foot;
        }
      }
    });
  }

  // Dialogue: external voice-over files or character voice blips (each speaker sits slightly
  // to one side so two voices are easier to tell apart).
  const dialogue = collectDialogue(spec, timeline);
  const cast = Array.isArray(spec.cast) ? spec.cast : [];
  const baseDir = opts.baseDir || process.cwd();
  const blip = new Float32Array(Math.ceil(SR * 0.25));
  for (const d of dialogue) {
    if (d.audio) {
      try {
        const pcm = decodeAudioFile(path.resolve(baseDir, d.audio));
        const s0 = Math.floor(d.start * SR);
        for (let i = 0; i < pcm.length && s0 + i < n; i++) {
          voiceL[s0 + i] += pcm[i];
          voiceR[s0 + i] += pcm[i];
        }
        continue;
      } catch (err) {
        console.warn(`WARN: could not decode voice file ${d.audio}: ${err.message}`);
      }
    }
    if (audio.blips === false) continue;
    const member = cast.find((c) => c.id === d.speaker) || {};
    const pitch = Number(member.voicePitch) || 210 + hash01(d.speaker || "x") * 220;
    const side = (hash01(`pan:${d.speaker || "x"}`) - 0.5) * 0.36;
    const gl = Math.cos((side + 1) * (Math.PI / 4)) * Math.SQRT2;
    const gr = Math.sin((side + 1) * (Math.PI / 4)) * Math.SQRT2;
    const syll = [];
    for (const ch of String(d.text)) {
      if (CJK_RE.test(ch)) syll.push(ch);
      else if (/[A-Za-z0-9]/.test(ch)) {
        if (!syll.length || syll[syll.length - 1] !== "~") syll.push("~");
      } else if (/[，。！？,.!?…]/.test(ch)) syll.push(" ");
    }
    const count = Math.max(1, syll.length);
    const span = Math.max(0.3, d.end - d.start - 0.1);
    const step = clamp(span / count, 0.07, 0.17);
    let t = d.start;
    const emoBoost = /angry|shout|shock|panic/.test(d.emotion) ? 1.25 : /sad|cry/.test(d.emotion) ? 0.82 : 1;
    for (const s of syll) {
      if (t > d.end) break;
      if (s !== " ") {
        const f = pitch * emoBoost * (0.9 + rng() * 0.25);
        blip.fill(0);
        addTone(blip, 0, step * 0.8, (tt) => f * (1 - tt * 0.6), 0.16, envAD(0.006, 18), "square");
        const s0 = Math.floor(t * SR);
        const len = Math.min(blip.length, Math.ceil(step * 0.8 * SR) + 1);
        for (let i = 0; i < len && s0 + i < n; i++) {
          voiceL[s0 + i] += blip[i] * gl;
          voiceR[s0 + i] += blip[i] * gr;
        }
      }
      t += step;
    }
  }

  // Mix with ducking under dialogue (about 6 dB under voice blips, 10 dB under a recorded
  // voice, which has to stay clear); keep a reverb send beside the dry mix.
  const duck = new Uint8Array(n);
  for (const d of dialogue) {
    const a = Math.floor((d.start - 0.15) * SR);
    const b = Math.floor((d.end + 0.2) * SR);
    const depth = d.audio ? 2 : 1;
    for (let i = Math.max(0, a); i < Math.min(n, b); i++) if (duck[i] < depth) duck[i] = depth;
  }
  const len = Math.ceil(totalSec * SR);
  const musicGain = Number(audio.scoreVolume ?? 0.75);
  const wet = 0.3 * clamp(Number(audio.reverb ?? 1), 0, 2);
  const dryL = bus.padL;
  const dryR = bus.padR;
  const sendL = bus.low;
  const sendR = bus.perc;
  let g = 1;
  for (let i = 0; i < n; i++) {
    g += ((duck[i] === 2 ? 0.32 : duck[i] ? 0.5 : 1) - g) * 0.0008;
    const mg = musicGain * g;
    const padL = bus.padL[i];
    const padR = bus.padR[i];
    const low = bus.low[i];
    const perc = bus.perc[i];
    dryL[i] = (padL + low + perc) * mg + fxL[i] * 0.9 + voiceL[i] * 0.85;
    dryR[i] = (padR + low + perc) * mg + fxR[i] * 0.9 + voiceR[i] * 0.85;
    sendL[i] = (padL * 0.55 + perc * 0.4) * mg + fxL[i] * 0.32 + voiceL[i] * 0.06;
    sendR[i] = (padR * 0.55 + perc * 0.4) * mg + fxR[i] * 0.32 + voiceR[i] * 0.06;
  }
  if (wet > 0) {
    reverbInPlace(sendL, 0);
    reverbInPlace(sendR, 23);
    for (let i = 0; i < n; i++) {
      dryL[i] += sendL[i] * wet;
      dryR[i] += sendR[i] * wet;
    }
  }

  // Master: one gain to the delivery loudness, then a look-ahead limiter. Limiting lowers the
  // loudness a little, so the gain is corrected and applied again until it settles. The gain is
  // capped at +14 dB so a sparse mix is not dragged up to full level.
  const target = Number(audio.loudness ?? -14);
  const mixL = dryL.subarray(0, len);
  const mixR = dryR.subarray(0, len);
  const outL = fxL.subarray(0, len);
  const outR = fxR.subarray(0, len);
  const measured = integratedLoudness(mixL, mixR, SR);
  let gain = Number.isFinite(measured) ? clamp(Math.pow(10, (target - measured) / 20), 0.1, 5) : 1;
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i < len; i++) {
      outL[i] = mixL[i] * gain;
      outR[i] = mixR[i] * gain;
    }
    limitInPlace(outL, outR, MASTER_CEILING, SR);
    const now = round < 3 && Number.isFinite(measured) ? integratedLoudness(outL, outR, SR) : target;
    if (!Number.isFinite(now) || Math.abs(target - now) < 0.2 || gain >= 5) break;
    gain = clamp(gain * Math.pow(10, (target - now) / 20), 0.1, 5);
  }
  // A few milliseconds of fade at both ends, so the file never starts or stops on a click.
  const edge = Math.min(len >> 1, Math.round(SR * 0.012));
  for (let i = 0; i < edge; i++) {
    const k = i / edge;
    outL[i] *= k;
    outR[i] *= k;
    outL[len - 1 - i] *= k;
    outR[len - 1 - i] *= k;
  }
  const pcm = new Int16Array(len * 2);
  for (let i = 0; i < len; i++) {
    pcm[2 * i] = clamp(Math.round(outL[i] * 32767), -32767, 32767);
    pcm[2 * i + 1] = clamp(Math.round(outR[i] * 32767), -32767, 32767);
  }
  const header = Buffer.alloc(44);
  const byteLen = pcm.length * 2;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + byteLen, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(SR, 24);
  header.writeUInt32LE(SR * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(byteLen, 40);
  return Buffer.concat([header, Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength)]);
}

// ---------------------------------------------------------------------------------------
// Encode
// ---------------------------------------------------------------------------------------

export function hasFfmpeg() {
  try {
    execFileSync("ffmpeg", ["-hide_banner", "-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/**
 * Write the film look of a finish as a .cube file into ffmpeg's working folder and return the
 * finish with lutName set (the finish itself when it has no film look).
 */
export function prepareFinish(finish, workDir, baseName = "episode") {
  if (!finish || !finish.film || !(finish.filmStrength > 0)) return finish;
  const lutName = `${String(baseName).replace(/[^a-z0-9_-]/gi, "_")}_look.cube`;
  fs.writeFileSync(path.join(workDir, lutName), buildFilmLutCube(finish.film, 33, finish.filmStrength), "utf8");
  return { ...finish, lutName };
}

/** Delivery loudness in LUFS (integrated): what short-video platforms normalize to. */
export const DELIVERY_LUFS = -14;

/**
 * Measure an audio graph that ends in [label] (a quick ffmpeg pass over the audio only).
 * `inputs` are ffmpeg input arguments, `graph` a filter_complex that uses them.
 * Returns { i, tp } in LUFS / dBTP, or null when the measurement failed.
 */
export function measureLoudness({ inputs, graph, label = "mix", cwd, durationSec }) {
  const args = ["-hide_banner", "-nostats", ...inputs, "-filter_complex", `${graph};[${label}]loudnorm=print_format=json[lm_out]`, "-map", "[lm_out]"];
  if (durationSec > 0) args.push("-t", Number(durationSec).toFixed(3));
  args.push("-f", "null", "-");
  const run = spawnSync("ffmpeg", args, { cwd, encoding: "utf8", maxBuffer: 1 << 26 });
  if (run.status !== 0) return null;
  const m = String(run.stderr || "").match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const i = Number(j.input_i);
    return Number.isFinite(i) ? { i, tp: Number(j.input_tp) } : null;
  } catch {
    return null;
  }
}

/**
 * Filter chain that brings a measured mix to the delivery loudness with one fixed gain and, only
 * if peaks would get too close to full scale, a limiter. Single-pass loudnorm rides the gain, so
 * the first seconds come out at a different level than the rest; it is only the fallback for a
 * mix that could not be measured.
 */
export function loudnessChain(measured, target = DELIVERY_LUFS) {
  const goal = Number.isFinite(Number(target)) ? Number(target) : DELIVERY_LUFS;
  if (!measured || !Number.isFinite(measured.i)) return `loudnorm=I=${goal}:TP=-1.5:LRA=11`;
  const gain = clamp(goal - measured.i, -30, 20);
  const chain = [`volume=${gain.toFixed(2)}dB`];
  if (!Number.isFinite(measured.tp) || measured.tp + gain > -2) chain.push(`alimiter=limit=${MASTER_CEILING}:attack=5:release=80:level=false`);
  return chain.join(",");
}

// ---------------------------------------------------------------------------------------
// Video encoder: libx264 when this ffmpeg has it, otherwise the best encoder that works
// ---------------------------------------------------------------------------------------

/** Preference order. LGPL, distro and app-bundled ffmpeg builds often ship without libx264. */
export const VIDEO_ENCODERS = ["libx264", "libopenh264", "h264_videotoolbox", "h264_nvenc", "h264_qsv", "h264_amf", "h264_mf", "mpeg4"];
// Encoders that refused "-profile:v high" in the smoke test and run with their own default.
const PLAIN_ENCODERS = new Set();
let resolvedEncoder = null;

/** Target bitrate for encoders without a constant-quality mode, from size, rate and CRF. */
export function deliveryBitrate(width, height, fps, crf = 18) {
  const bpp = crf <= 16 ? 0.2 : crf <= 18 ? 0.16 : crf <= 20 ? 0.13 : 0.1;
  const raw = (Number(width) || 1080) * (Number(height) || 1920) * (Number(fps) || 30) * bpp;
  return Math.round(clamp(raw, 1.5e6, 30e6) / 1e5) * 1e5;
}

/**
 * ffmpeg output arguments that pick the encoder and its quality (pixel format, colour tags and
 * container flags follow them). q = { preset, crf, tune, width, height, fps }.
 */
export function videoEncoderArgs(encoder = "libx264", q = {}) {
  const crf = Number(q.crf) || 18;
  if (encoder === "libx264") return ["-c:v", "libx264", "-preset", q.preset || "medium", "-crf", String(crf), "-tune", q.tune || "animation", "-profile:v", "high"];
  if (encoder === "mpeg4") return ["-c:v", "mpeg4", "-q:v", String(crf <= 17 ? 2 : crf <= 19 ? 3 : 5)];
  const rate = deliveryBitrate(q.width, q.height, q.fps, crf);
  const args = ["-c:v", encoder, "-b:v", String(rate), "-g", String(Math.max(12, Math.round((Number(q.fps) || 30) * 2)))];
  if (encoder !== "libopenh264" && encoder !== "h264_mf") args.push("-maxrate", String(Math.round(rate * 1.5)), "-bufsize", String(rate * 2));
  if (!PLAIN_ENCODERS.has(encoder)) args.push("-profile:v", "high");
  return args;
}

/**
 * The encoder to deliver with: `preferred` (or the ROBLOX_VIDEO_ENCODER environment variable)
 * when it works, else the first of VIDEO_ENCODERS this ffmpeg lists and can really run (hardware
 * encoders are listed on machines that have no such hardware, so each one is tried on a few
 * frames first). Without ffmpeg the answer is libx264 and ffmpeg reports the real problem.
 */
export function resolveVideoEncoder(preferred) {
  const want = String(preferred || process.env.ROBLOX_VIDEO_ENCODER || "").trim();
  if (!want && resolvedEncoder) return resolvedEncoder;
  let listed = new Set();
  try {
    const r = spawnSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" });
    listed = new Set(String(r.stdout || "").split(/\r?\n/).map((l) => (l.match(/^\s*V[\w.]{5}\s+(\S+)/) || [])[1]).filter(Boolean));
  } catch {
    listed = new Set();
  }
  if (listed.size === 0) return want || "libx264";
  const works = (name) => {
    for (const plain of [false, true]) {
      if (plain) PLAIN_ENCODERS.add(name);
      else PLAIN_ENCODERS.delete(name);
      const probe = ["-v", "error", "-f", "lavfi", "-i", "color=c=gray:s=320x568:r=30:d=0.4", ...videoEncoderArgs(name, { width: 320, height: 568, fps: 30 }), "-pix_fmt", "yuv420p", "-f", "null", "-"];
      try {
        if (spawnSync("ffmpeg", probe, { stdio: "ignore" }).status === 0) return true;
      } catch {
        // try the next variant
      }
      if (name === "libx264" || name === "mpeg4") break;
    }
    PLAIN_ENCODERS.delete(name);
    return false;
  };
  if (want && !listed.has(want)) console.warn(`WARN: this ffmpeg has no "${want}" video encoder; picking another one.`);
  const order = want ? [want, ...VIDEO_ENCODERS.filter((n) => n !== want)] : VIDEO_ENCODERS;
  let chosen = "";
  for (const name of order) {
    if (!listed.has(name)) continue;
    if (name === "libx264" || works(name)) {
      chosen = name;
      break;
    }
  }
  if (!chosen) return want || "libx264";
  if (chosen !== "libx264" && chosen !== want) {
    console.warn(
      chosen === "mpeg4"
        ? "NOTE: this ffmpeg has no working H.264 encoder; encoding MPEG-4 Part 2 instead. Good for a preview, re-encode to H.264 before posting."
        : `NOTE: this ffmpeg has no libx264; encoding H.264 with ${chosen} at a fixed bitrate instead.`
    );
  }
  if (!want) resolvedEncoder = chosen;
  return chosen;
}

/**
 * Stream composited frames into ffmpeg: upscale to delivery size with the style's finish
 * (deliveryFilterGraph: film look, optional grain and letterbox; lanczos + strong unsharp drew
 * dark/bright halos around characters), BT.709 conversion and tags, libass subtitles at delivery
 * resolution and stereo AAC audio at the delivery loudness.
 */
export async function encodeEpisode(opts) {
  const { frameSource, timeline, W, H, profile, workDir, assName, wavName, mp4Path, musicFile, musicVolume } = opts;
  const fps = profile.fps;
  const totalFrames = Math.max(1, Math.round(timeline.totalSec * fps));
  const style = opts.style || frameSource.style || "clear";
  const finish = prepareFinish(opts.finish || frameSource.finish || null, workDir, path.basename(mp4Path, path.extname(mp4Path)));
  const videoGraph = deliveryFilterGraph(profile, style, assName, "0:v", "v", finish);
  const args = ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${H}`, "-r", String(fps), "-i", "pipe:0"];
  let audioFilter = "";
  if (wavName) args.push("-i", wavName);
  if (wavName && musicFile) {
    // An external bed changes the level of the mastered soundtrack: measure the mix, then trim it.
    const bedInput = ["-stream_loop", "-1", "-i", musicFile];
    const mixGraph = (a, b) => `[${b}:a]volume=${Number(musicVolume ?? 0.35)},aformat=sample_rates=44100:channel_layouts=stereo[bed];[${a}:a][bed]amix=inputs=2:duration=first:normalize=0[mix]`;
    const measured = measureLoudness({ inputs: ["-i", wavName, ...bedInput], graph: mixGraph(0, 1), cwd: workDir, durationSec: timeline.totalSec });
    args.push(...bedInput);
    audioFilter = `${mixGraph(1, 2)};[mix]${loudnessChain(measured, opts.loudness)}[a]`;
  } else if (wavName) {
    // buildSoundtrack already masters to the delivery loudness.
    audioFilter = "[1:a]anull[a]";
  }
  args.push("-filter_complex", `${videoGraph}${audioFilter ? `;${audioFilter}` : ""}`, "-map", "[v]");
  if (audioFilter) args.push("-map", "[a]", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2");
  // Grain is noise the "animation" tune would smear into blocks; "film" keeps it fine.
  const tune = opts.tune || (finish && finish.grain > 0 ? "film" : "animation");
  const encoder = resolveVideoEncoder(opts.encoder);
  args.push(...videoEncoderArgs(encoder, { preset: profile.preset, crf: profile.crf, tune, width: profile.outW, height: profile.outH, fps }), "-pix_fmt", "yuv420p", ...BT709_OUTPUT_ARGS, "-r", String(fps), "-t", timeline.totalSec.toFixed(3), "-movflags", "+faststart", mp4Path);

  const ff = spawn("ffmpeg", args, { cwd: workDir, stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((resolve, reject) => {
    ff.on("error", reject);
    ff.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`))));
  });
  const rgb = Buffer.alloc(W * H * 3);
  const t0 = Date.now();
  for (let f = 0; f < totalFrames; f++) {
    const rgba = frameSource.frameAt(f / fps);
    for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
      rgb[j] = rgba[i];
      rgb[j + 1] = rgba[i + 1];
      rgb[j + 2] = rgba[i + 2];
    }
    if (!ff.stdin.write(Buffer.from(rgb))) await new Promise((r) => ff.stdin.once("drain", r));
    if (opts.onProgress && f % Math.max(1, fps * 2) === 0) opts.onProgress(f, totalFrames, Date.now() - t0);
  }
  ff.stdin.end();
  await done;
  return { totalFrames, style, finish, encoder };
}

export function makePreviewGif(mp4Path, gifPath, opts = {}) {
  const maxSec = Number(opts.maxSec) || 15;
  const width = Number(opts.width) || 270;
  const fps = Number(opts.fps) || 12;
  execFileSync(
    "ffmpeg",
    ["-y", "-v", "error", "-t", String(maxSec), "-i", mp4Path, "-vf", `fps=${fps},scale=${width}:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, gifPath],
    { stdio: "inherit" }
  );
}
