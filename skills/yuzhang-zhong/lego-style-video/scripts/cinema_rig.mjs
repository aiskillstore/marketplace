#!/usr/bin/env node
/**
 * cinema_rig.mjs
 * Zero-dependency virtual camera rig shared by the local renderer, the director and the
 * prompt compiler.
 *
 * A shot's camera is described in film grammar instead of raw coordinates:
 *   { size: "mcu", subject: "mo", angle: "low", lens: 50, move: "push_in", ease: "inOut",
 *     side: "right", ots: "bob", handheld: 0.2, shake: 0.4, shakeAt: 0.6, dutch: 8 }
 * and is solved per frame into { ro, ta, fov, roll } for the ray-marcher.
 *
 * World conventions (render_preview.mjs): +y up, actors stand on floorY = -0.86 with their
 * root at y = 0, the camera lives on the +z side of the set (sets are built like stages).
 * The renderer's fov parameter is the focal multiplier: tan(vfov / 2) = 1 / fov.
 */

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
const add3 = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const sub3 = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const mul3 = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const dot3 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len3 = (a) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
const norm3 = (a) => {
  const l = len3(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
const cross3 = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const lerp3 = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) });
const DEG = Math.PI / 180;

export const ASPECT_9_16 = 9 / 16;
export const FLOOR_Y = -0.86;

/**
 * Shot sizes: frameH is the world-space height visible at the subject plane; aimY is the
 * framing anchor above the actor root. Calibrated on a blocky figure (feet -0.86, head 0.48..0.90,
 * eyes ~0.78); render_preview.mjs hands the rig each minifigure's mark shifted by
 * MINIFIG_FRAME_DY so the minifig's lower head (0.44..0.81, eyes ~0.66) lands on the same lines. A 9:16 frame is width-limited, so sizes are set by how much of the body's
 * WIDTH fits (CU: head ~65% of frame width) and aimY puts the eyes near the upper third. On the
 * close sizes that also keeps the face between the hook text at the top and the captions below:
 * a head centred in a 9:16 frame leaves a third of the picture empty above it and puts the mouth
 * under the caption.
 */
export const SHOT_SIZES = {
  ews: { frameH: 5.8, aimY: 0.1, en: "extreme wide shot", zh: "大远景", code: "EWS" },
  ws: { frameH: 3.8, aimY: 0.08, en: "wide shot", zh: "远景/全景", code: "WS" },
  fs: { frameH: 2.7, aimY: 0.14, en: "full shot", zh: "全身景", code: "FS" },
  mws: { frameH: 2.3, aimY: 0.22, en: "medium wide (cowboy) shot", zh: "中远景", code: "MWS" },
  ms: { frameH: 1.98, aimY: 0.38, en: "medium shot", zh: "中景", code: "MS" },
  mcu: { frameH: 1.7, aimY: 0.53, en: "medium close-up", zh: "中近景", code: "MCU" },
  cu: { frameH: 1.2, aimY: 0.53, en: "close-up", zh: "近景特写", code: "CU" },
  ecu: { frameH: 0.82, aimY: 0.6, en: "extreme close-up", zh: "大特写", code: "ECU" },
  insert: { frameH: 0.95, aimY: 0, en: "insert detail shot", zh: "道具插入特写", code: "INS" }
};
export const SHOT_SIZE_ORDER = ["ews", "ws", "fs", "mws", "ms", "mcu", "cu", "ecu"];

export const ANGLES = {
  eye: { elev: 4, en: "eye-level", zh: "平视" },
  low: { elev: -16, en: "low angle", zh: "低角度仰拍" },
  worm: { elev: -30, en: "worm's-eye angle", zh: "极低角度仰拍" },
  high: { elev: 26, en: "high angle", zh: "高角度俯拍" },
  overhead: { elev: 72, en: "overhead top-down angle", zh: "顶拍俯视" },
  dutch: { elev: 4, roll: 10, en: "dutch tilt", zh: "倾斜构图" }
};

/**
 * Camera moves with vocabulary for every target engine so the local render, the director's
 * notes and external prompts all describe the same move.
 */
export const CAMERA_MOVES = {
  static: { en: "locked-off static camera", zh: "固定机位", hailuo: "[Static shot]", motivation: "let the performance play; deadpan comedy; button beats" },
  push_in: { en: "slow dolly push-in", zh: "缓慢推近", hailuo: "[Push in]", motivation: "realization, rising tension, intimacy" },
  pull_out: { en: "dolly pull-back", zh: "缓慢拉远", hailuo: "[Pull out]", motivation: "reveal context, isolation, ending" },
  zoom_punch: { en: "snap zoom punch-in", zh: "急推变焦（喜剧冲击）", hailuo: "[Zoom in]", motivation: "comedic emphasis, shock reaction" },
  crash_zoom: { en: "fast crash zoom", zh: "快速变焦推进", hailuo: "[Zoom in]", motivation: "sudden discovery, punchline" },
  zoom_out: { en: "zoom out", zh: "变焦拉远", hailuo: "[Zoom out]", motivation: "reveal the absurd wider situation" },
  dolly_zoom: { en: "dolly zoom (vertigo effect)", zh: "希区柯克变焦", hailuo: "[Push in, Zoom out]", motivation: "dread, world-shifting realization" },
  truck_left: { en: "lateral truck left", zh: "横移向左", hailuo: "[Truck left]", motivation: "parallax energy, following a walk" },
  truck_right: { en: "lateral truck right", zh: "横移向右", hailuo: "[Truck right]", motivation: "parallax energy, following a walk" },
  pan_left: { en: "pan left onto the subject", zh: "左摇至主体", hailuo: "[Pan left]", motivation: "redirect attention, reveal who is there" },
  pan_right: { en: "pan right onto the subject", zh: "右摇至主体", hailuo: "[Pan right]", motivation: "redirect attention, reveal who is there" },
  tilt_up: { en: "tilt up to the subject", zh: "上摇至主体", hailuo: "[Tilt up]", motivation: "reveal height/power, feet-to-face intro" },
  tilt_down: { en: "tilt down to the subject", zh: "下摇至主体", hailuo: "[Tilt down]", motivation: "discover the object below, defeat" },
  crane_up: { en: "crane up and over", zh: "升降机上升", hailuo: "[Pedestal up, Tilt down]", motivation: "ending, scale, leaving the scene" },
  crane_down: { en: "crane down into the scene", zh: "升降机下降入场", hailuo: "[Pedestal down]", motivation: "establishing, entering a new location" },
  orbit_left: { en: "arc orbit left around the subject", zh: "向左环绕主体", hailuo: "[Truck left, Pan right]", motivation: "triumph, transformation, showing off" },
  orbit_right: { en: "arc orbit right around the subject", zh: "向右环绕主体", hailuo: "[Truck right, Pan left]", motivation: "triumph, transformation, showing off" },
  follow: { en: "tracking follow shot", zh: "跟拍", hailuo: "[Tracking shot]", motivation: "chase, journey, momentum" },
  whip_in: { en: "whip pan landing on the subject", zh: "甩镜入画", hailuo: "[Pan right]", motivation: "energetic arrival, comedic interruption" },
  whip_out: { en: "whip pan away", zh: "甩镜出画", hailuo: "[Pan left]", motivation: "exit to the next scene (pairs with whip transition)" },
  handheld: { en: "handheld documentary camera", zh: "手持跟拍质感", hailuo: "[Shake]", motivation: "chaos, panic, realism" }
};

export const TRANSITIONS = {
  cut: { en: "hard cut", zh: "硬切", sec: 0 },
  match_cut: { en: "match cut", zh: "匹配剪辑", sec: 0 },
  smash_cut: { en: "smash cut with flash frame", zh: "冲击硬切（闪白一帧）", sec: 0.12 },
  dissolve: { en: "cross dissolve", zh: "叠化", sec: 0.5 },
  dip_black: { en: "dip to black", zh: "黑场过渡", sec: 0.6 },
  dip_white: { en: "dip to white / flash", zh: "闪白过渡", sec: 0.35 },
  whip_left: { en: "whip-pan transition (left)", zh: "甩镜转场（向左）", sec: 0.28 },
  whip_right: { en: "whip-pan transition (right)", zh: "甩镜转场（向右）", sec: 0.28 },
  zoom_through: { en: "zoom-through transition", zh: "推镜穿越转场", sec: 0.32 },
  wipe_left: { en: "soft wipe left", zh: "左划像", sec: 0.4 }
};

/** 35mm-equivalent focal length (long side 36mm on a 9:16 frame) -> renderer fov multiplier. */
export function lensToFov(mm = 35) {
  return clamp(Number(mm) || 35, 12, 200) / 18;
}
export function fovToLens(fov = 1.9) {
  return Math.round(fov * 18);
}

export function ease(name = "inOut", u = 0) {
  const t = clamp(u, 0, 1);
  switch (name) {
    case "linear":
      return t;
    case "in":
      return t * t * t;
    case "out":
      return 1 - Math.pow(1 - t, 3);
    case "snap":
      return 1 - Math.pow(1 - t, 6);
    case "snapIn": {
      const k = clamp(t / 0.22, 0, 1);
      return 1 - Math.pow(1 - k, 4);
    }
    case "late": {
      const k = clamp((t - 0.6) / 0.4, 0, 1);
      return k * k * (3 - 2 * k);
    }
    case "inOut":
    default:
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
}

/** Deterministic string hash -> [0, 1). */
export function hash01(str = "") {
  let h = 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

/** Smooth band-limited noise in [-1, 1] built from incommensurate sines. */
export function smoothNoise(t, seed = 0) {
  const s = seed * 17.17;
  return (
    0.5 * Math.sin(t * 1.31 * 2 * Math.PI + s) +
    0.3 * Math.sin(t * 2.67 * 2 * Math.PI + s * 1.7) +
    0.2 * Math.sin(t * 4.93 * 2 * Math.PI + s * 2.3)
  );
}

export function isCinematicCamera(cam) {
  return Boolean(
    cam &&
      typeof cam === "object" &&
      (cam.size || cam.move || cam.subject || cam.angle || cam.lens || cam.ots || cam.pov || cam.side || cam.azimuth !== undefined)
  );
}

// Face-plane depth in front of the actor root: close shots must measure distance to the
// decal face, not to the hips, or perspective makes them twice as tight as intended.
const FACE_DEPTH = { ecu: 0.24, cu: 0.22, mcu: 0.17, ms: 0.1, mws: 0.04 };
export const DEFAULT_LENS = { ews: 24, ws: 28, fs: 30, mws: 32, ms: 35, mcu: 45, cu: 60, ecu: 75, insert: 50 };

function subjectPoint(entry, sizeKey) {
  if (!entry) return null;
  if (entry.kind === "actor") {
    const aimY = sizeKey === "insert" ? 0.4 : (SHOT_SIZES[sizeKey] || SHOT_SIZES.ms).aimY;
    const depth = FACE_DEPTH[sizeKey] || 0;
    const yaw = Number(entry.yaw) || 0;
    return v3(entry.pos.x + Math.sin(yaw) * depth, entry.pos.y + aimY, entry.pos.z + Math.cos(yaw) * depth);
  }
  return v3(entry.pos.x, entry.pos.y, entry.pos.z);
}

/** Distance from point p to segment ab. */
function segmentDistance(p, a, b) {
  const ab = sub3(b, a);
  const t = clamp(dot3(sub3(p, a), ab) / Math.max(1e-6, dot3(ab, ab)), 0, 1);
  return len3(sub3(p, add3(a, mul3(ab, t))));
}

/**
 * Solve a cinematic camera spec into ray-marcher parameters.
 *
 * @param camSpec  film-grammar camera object (see file header)
 * @param ctx      { resolveSubject(id) -> {kind, pos, yaw} | null, defaultSubjects: [ids],
 *                   floorY, durationSec }
 * @param u        normalized shot time in [0, 1]
 * @returns { ro, ta, fov, roll, aim, size }
 */
export function solveCinematicCamera(camSpec = {}, ctx = {}, u = 0.5) {
  const sizeKey = SHOT_SIZES[camSpec.size] ? camSpec.size : "ms";
  const size = SHOT_SIZES[sizeKey];
  const k = clamp(Number(camSpec.intensity ?? 1), 0, 3);
  const move = CAMERA_MOVES[camSpec.move] ? camSpec.move : "static";
  const e = ease(camSpec.ease || (move === "zoom_punch" ? "snapIn" : move === "crash_zoom" ? "snap" : move === "whip_out" ? "late" : move === "whip_in" ? "snap" : "inOut"), u);
  const floorY = ctx.floorY === undefined || ctx.floorY === null ? FLOOR_Y : ctx.floorY;
  const resolve = typeof ctx.resolveSubject === "function" ? ctx.resolveSubject : () => null;

  // 1. Subjects -> aim point and the horizontal spread the frame must contain.
  let subjectIds = camSpec.subject ?? ctx.defaultSubjects ?? [];
  if (!Array.isArray(subjectIds) || (subjectIds.length === 3 && subjectIds.every((n) => typeof n === "number"))) {
    subjectIds = [subjectIds];
  }
  const points = [];
  // Half-width a subject covers on its own (a minifig lying on the floor is a body length
  // wide, not a shoulder width): resolveSubject may return extentX, the true half-extent.
  const extents = [];
  for (const id of subjectIds) {
    if (Array.isArray(id) && id.length === 3) {
      points.push(v3(Number(id[0]), Number(id[1]), Number(id[2])));
      extents.push(0);
    } else {
      const entry = resolve(id);
      const p = subjectPoint(entry, sizeKey);
      if (p) {
        points.push(p);
        extents.push(Math.max(0, Number(entry && entry.extentX) || 0));
      }
    }
  }
  if (points.length === 0) {
    points.push(v3(0, size.aimY, 0));
    extents.push(0);
  }
  let aim = points.reduce((acc, p) => add3(acc, p), v3(0, 0, 0));
  aim = mul3(aim, 1 / points.length);
  let spreadX = 0;
  let spreadY = 0;
  // The two-shot margin below already holds half a standing body on each side.
  points.forEach((p, i) => {
    spreadX = Math.max(spreadX, (Math.abs(p.x - aim.x) + (points.length > 1 ? Math.max(0, extents[i] - 0.38) : extents[i])) * 2);
    spreadY = Math.max(spreadY, Math.abs(p.y - aim.y) * 2);
  });

  let fov = lensToFov(camSpec.lens || DEFAULT_LENS[sizeKey] || 35);
  const aspect = ctx.aspect || ASPECT_9_16;
  // Frame height needed at the subject plane (multi-subject frames grow to contain everyone).
  let frameH = size.frameH;
  if (points.length > 1) {
    frameH = Math.max(frameH, (spreadX + 0.95) / aspect, spreadY + size.frameH * 0.6);
  } else if (spreadX > 0 && sizeKey !== "insert") {
    // One subject lying down: the frame is wide enough for the whole body.
    frameH = Math.max(frameH, (spreadX + 0.3) / aspect);
  }

  // 2. Orientation: azimuth around the subject (+ = camera swings to screen-right / +x side).
  const angle = ANGLES[camSpec.angle] || ANGLES.eye;
  let azimuthDeg = Number(camSpec.azimuth ?? (camSpec.side === "left" ? -24 : camSpec.side === "right" ? 24 : 0));
  let elevDeg = Number(camSpec.elevation ?? (sizeKey === "insert" && !camSpec.angle ? 24 : angle.elev));
  let rollDeg = Number(camSpec.dutch ?? angle.roll ?? 0);

  // 3. Moves that change framing distance, lens or angle.
  let distScale = 1;
  let fovScale = 1;
  let lateral = 0;
  let vertical = 0;
  let aimLateral = 0;
  let aimVertical = 0;
  switch (move) {
    case "push_in":
      distScale = mix(1 + 0.24 * k, 1 - 0.12 * k, e);
      break;
    case "pull_out":
      distScale = mix(1 - 0.1 * k, 1 + 0.38 * k, e);
      break;
    case "zoom_punch":
      fovScale = mix(1, 1 + 0.3 * k, e);
      break;
    case "crash_zoom":
      fovScale = mix(1, 1 + 0.6 * k, e);
      break;
    case "zoom_out":
      fovScale = mix(1 + 0.6 * k, 1, e);
      break;
    case "dolly_zoom":
      distScale = mix(1, 1 + 0.65 * k, e);
      fovScale = distScale;
      break;
    case "truck_left":
      lateral = mix(0.32, -0.32, e) * k;
      break;
    case "truck_right":
      lateral = mix(-0.32, 0.32, e) * k;
      break;
    case "pan_left":
      aimLateral = mix(0.55, 0, e) * k;
      break;
    case "pan_right":
      aimLateral = mix(-0.55, 0, e) * k;
      break;
    case "tilt_up":
      aimVertical = mix(-0.6, 0, e) * k;
      break;
    case "tilt_down":
      aimVertical = mix(0.6, 0, e) * k;
      break;
    case "crane_up":
      vertical = mix(-0.15, 0.55, e) * k;
      elevDeg += mix(0, 18, e) * k;
      distScale = mix(1, 1.15, e);
      break;
    case "crane_down":
      vertical = mix(0.6, 0, e) * k;
      elevDeg += mix(22, 0, e) * k;
      break;
    case "orbit_left":
      azimuthDeg += mix(22, -22, e) * k;
      break;
    case "orbit_right":
      azimuthDeg += mix(-22, 22, e) * k;
      break;
    case "whip_in":
      aimLateral = mix(-1.6, 0, e) * k * (camSpec.whipDir === "left" ? -1 : 1);
      break;
    case "whip_out":
      aimLateral = mix(0, 1.6, e) * k * (camSpec.whipDir === "left" ? -1 : 1);
      break;
    default:
      break;
  }
  fov *= fovScale;
  azimuthDeg = clamp(azimuthDeg, -78, 78);
  elevDeg = clamp(elevDeg, -40, 80);

  const dist = (frameH / 2) * (fov / fovScale) * distScale;
  const el = elevDeg * DEG;
  const placeCamera = (azDeg) => {
    const az = azDeg * DEG;
    return add3(aim, mul3(v3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), dist));
  };
  let ro = placeCamera(azimuthDeg);
  let ta = v3(aim.x, aim.y, aim.z);

  // Clear the sightline: if another actor's body sits between lens and subject, swing the
  // camera around the subject (away from the blocker) until the line of sight is clean.
  const occluders = Array.isArray(ctx.occluders) ? ctx.occluders : [];
  if (occluders.length > 0 && !camSpec.ots && !camSpec.pov && camSpec.clearSightline !== false) {
    // Score a camera by how much of the frame other bodies cover: sightlines to the aim point,
    // the lower frame and both frame sides (a blocker filling half a close-up is as bad as one
    // covering the face). 0 = clean.
    const coverage = (camPos) => {
      const fwd0 = norm3(sub3(aim, camPos));
      const right0 = norm3(cross3(fwd0, v3(0, 1, 0)));
      const halfW = (frameH / 2) * aspect;
      const targets = [
        [aim, 3],
        [v3(aim.x, aim.y - frameH * 0.28, aim.z), 2],
        [add3(aim, mul3(right0, halfW * 0.6)), 1],
        [add3(aim, mul3(right0, -halfW * 0.6)), 1],
        [add3(v3(aim.x, aim.y - frameH * 0.28, aim.z), mul3(right0, halfW * 0.6)), 1],
        [add3(v3(aim.x, aim.y - frameH * 0.28, aim.z), mul3(right0, -halfW * 0.6)), 1]
      ];
      let score = 0;
      for (const [target, w] of targets) {
        let hit = false;
        for (let t = 0; t <= 1.0001 && !hit; t += 0.04) {
          const p = lerp3(camPos, target, t);
          if (len3(sub3(p, target)) < 0.32) continue;
          for (const o of occluders) {
            if (Math.hypot(p.x - o.x, p.z - o.z) < 0.56 && p.y > o.y - 0.9 && p.y < o.y + 1.12) {
              hit = true;
              break;
            }
          }
        }
        if (hit) score += w;
      }
      return score;
    };
    const base = coverage(ro);
    if (base > 0) {
      const blockers = occluders.filter((o) => segmentDistance(v3(o.x, o.y + 0.4, o.z), ro, aim) < 0.9);
      const avgOx = (blockers.length ? blockers : occluders).reduce((acc, o) => acc + o.x, 0) / (blockers.length || occluders.length);
      const awaySign = aim.x >= avgOx ? 1 : -1;
      let best = { r: ro, score: base, cost: 0 };
      const consider = (r, cost) => {
        const sc = coverage(r);
        // Each covered sightline outweighs ~25 degrees of extra swing.
        if (sc * 25 + cost < best.score * 25 + best.cost) best = { r, score: sc, cost };
      };
      for (let step = 1; step <= 8 && best.score > 0; step++) {
        for (const dir of [awaySign, -awaySign]) {
          const cand = azimuthDeg + dir * step * 9;
          if (cand < -78 || cand > 78) continue;
          consider(placeCamera(cand), step * 9 + (dir === awaySign ? 0 : 4));
        }
      }
      if (best.score > 0) {
        // Crane up and look over the blocker.
        for (const lift of [16, 30, 44]) {
          const az = azimuthDeg * DEG;
          const elv = (elevDeg + lift) * DEG;
          consider(add3(aim, mul3(v3(Math.sin(az) * Math.cos(elv), Math.sin(elv), Math.cos(az) * Math.cos(elv)), dist)), lift * 1.2);
        }
      }
      ro = best.r;
    }
  }

  // 4. Over-the-shoulder / point-of-view placements.
  const fgId = camSpec.ots || camSpec.pov;
  const fg = fgId ? resolve(fgId) : null;
  if (fg && fg.kind === "actor") {
    const fgHead = v3(fg.pos.x, fg.pos.y + 0.72, fg.pos.z);
    const away = norm3(v3(fgHead.x - aim.x, 0, fgHead.z - aim.z));
    if (camSpec.pov) {
      ro = add3(fgHead, mul3(away, -0.12));
      fov = lensToFov(camSpec.lens || 24) * fovScale;
    } else {
      // Blocky shoulders are wide: place the sightline beside the foreground head so only the
      // head/shoulder edge (about a quarter of the frame) intrudes, like a real OTS.
      const toFg = sub3(fgHead, aim);
      const dFgAim = len3(toFg);
      let perp = v3(-away.z, 0, away.x);
      if (perp.z < 0) perp = mul3(perp, -1);
      const camDist = Math.max(dist, dFgAim + 0.75);
      const dFg = camDist - dFgAim;
      const hwAtFg = (dFg / fov) * aspect;
      // Keep the near head and hair to roughly a quarter of the frame width: a foreground that
      // fills a third or more reads as a blocked shot and can cover the subject's face.
      const margin = Math.max(0.13, 0.34 - 0.56 * hwAtFg);
      const beside = add3(fgHead, add3(mul3(perp, hwAtFg + margin), v3(0, 0.06, 0)));
      ro = add3(aim, mul3(norm3(sub3(beside, aim)), camDist));
      const camFwd = norm3(sub3(aim, ro));
      const camRight = norm3(cross3(camFwd, v3(0, 1, 0)));
      const shoulderSide = Math.sign(dot3(sub3(fgHead, aim), camRight)) || -1;
      camSpec = { ...camSpec, frameOffset: camSpec.frameOffset || [-0.04 * shoulderSide, 0.03] };
    }
  }

  // 5. Lateral / vertical rig offsets in camera space.
  const fwd = norm3(sub3(ta, ro));
  const right = norm3(cross3(fwd, v3(0, 1, 0)));
  if (lateral) {
    ro = add3(ro, mul3(right, lateral));
    ta = add3(ta, mul3(right, lateral));
  }
  if (vertical) ro = add3(ro, v3(0, vertical, 0));
  if (aimLateral) ta = add3(ta, mul3(right, aimLateral));
  if (aimVertical) ta = add3(ta, v3(0, aimVertical, 0));

  // 6. Composition offset: place the subject at frameOffset (x right, y up, in half-frame units).
  const off = Array.isArray(camSpec.frameOffset) ? camSpec.frameOffset : null;
  if (off) {
    const dCam = len3(sub3(ta, ro));
    const halfH = dCam / fov;
    const halfW = halfH * aspect;
    const up = cross3(right, norm3(sub3(ta, ro)));
    ta = add3(ta, add3(mul3(right, -Number(off[0] || 0) * halfW), mul3(up, -Number(off[1] || 0) * halfH)));
  }

  // 7. Physical limits: never below the floor, never outside the lit set.
  const minY = floorY + 0.08;
  if (ro.y < minY) ro = v3(ro.x, minY, ro.z);
  const r = len3(ro);
  if (r > 8.6) ro = mul3(ro, 8.6 / r);

  return { ro, ta, fov, roll: rollDeg * DEG, aim, size: sizeKey };
}

/** Camera basis with roll applied (identical to render3DViewport). */
export function cameraBasis(cam) {
  const fw = norm3(sub3(cam.ta, cam.ro));
  let rt = norm3(cross3(fw, v3(0, 1, 0)));
  let up = cross3(rt, fw);
  const roll = Number(cam.roll) || 0;
  if (roll !== 0) {
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    const rt2 = add3(mul3(rt, c), mul3(up, s));
    up = add3(mul3(up, c), mul3(rt, -s));
    rt = rt2;
  }
  return { fw, rt, up };
}

/** Project a world point to pixel coordinates for a width x height viewport. */
export function projectPoint(p, cam, width, height) {
  const { fw, rt, up } = cameraBasis(cam);
  const rel = sub3(p, cam.ro);
  const z = dot3(rel, fw);
  if (z <= 1e-4) return { x: width / 2, y: height / 2, depth: z, visible: false };
  const fov = cam.fov || 1.9;
  const nx = (dot3(rel, rt) / z) * fov;
  const ny = (dot3(rel, up) / z) * fov;
  const aspect = width / height;
  const x = ((nx / aspect + 1) / 2) * width;
  const y = ((1 - ny) / 2) * height;
  return { x, y, depth: z, visible: x >= 0 && x <= width && y >= 0 && y <= height };
}

/**
 * 2D similarity transform that re-frames a plate rendered with camera `from` so it matches
 * camera `to` at the reference point. Used to give 24/30 fps smooth camera motion while the
 * expensive 3D plates are rendered at a lower animation rate ("animate on twos, camera on ones").
 */
export function plateReframe(from, to, refPoint, width, height) {
  const a = projectPoint(refPoint, from, width, height);
  const b = projectPoint(refPoint, to, width, height);
  if (!a.visible && !b.visible) return { scale: 1, rot: 0, ax: a.x, ay: a.y, bx: b.x, by: b.y };
  const scaleFrom = (from.fov || 1.9) / Math.max(1e-3, a.depth);
  const scaleTo = (to.fov || 1.9) / Math.max(1e-3, b.depth);
  return {
    scale: clamp(scaleTo / scaleFrom, 0.5, 2),
    rot: (Number(to.roll) || 0) - (Number(from.roll) || 0),
    ax: a.x,
    ay: a.y,
    bx: b.x,
    by: b.y
  };
}

/**
 * Post-camera 2D layer evaluated at the OUTPUT frame rate: handheld drift and impact shake.
 * Returns offsets in pixels-per-frame-height units, roll in radians and the zoom margin.
 */
export function postCameraJitter(camSpec = {}, tSec = 0, durationSec = 1, seed = 0) {
  const hand = clamp(Number(camSpec.handheld ?? (camSpec.move === "handheld" ? 0.6 : 0)), 0, 1);
  const shake = clamp(Number(camSpec.shake ?? 0), 0, 1.5);
  let dx = 0;
  let dy = 0;
  let rot = 0;
  if (hand > 0) {
    dx += smoothNoise(tSec * 0.9, seed + 1) * 0.0065 * hand;
    dy += smoothNoise(tSec * 0.8, seed + 2) * 0.0055 * hand;
    rot += smoothNoise(tSec * 0.6, seed + 3) * 0.006 * hand;
  }
  if (shake > 0) {
    const at = clamp(Number(camSpec.shakeAt ?? 0.15), 0, 1) * durationSec;
    const dt = tSec - at;
    if (dt >= 0 && dt < 0.7) {
      const env = Math.exp(-dt * 9) * shake;
      dx += Math.sin(dt * 2 * Math.PI * 17) * 0.018 * env;
      dy += Math.cos(dt * 2 * Math.PI * 13) * 0.014 * env;
      rot += Math.sin(dt * 2 * Math.PI * 11) * 0.012 * env;
    }
  }
  const margin = 1 + Math.min(0.08, 2.2 * (Math.abs(0.0065 * hand) + 0.018 * shake) + 0.006 * hand);
  return { dx, dy, rot, zoom: hand > 0 || shake > 0 ? margin : 1 };
}

/** Human-readable camera line for notes and external prompts. */
export function describeCamera(camSpec = {}, lang = "en") {
  const size = SHOT_SIZES[camSpec.size] || SHOT_SIZES.ms;
  const angle = ANGLES[camSpec.angle] || ANGLES.eye;
  const move = CAMERA_MOVES[camSpec.move] || CAMERA_MOVES.static;
  const lens = camSpec.lens || DEFAULT_LENS[camSpec.size] || 35;
  const extras = [];
  if (camSpec.ots) extras.push(lang === "zh" ? `越过${camSpec.ots}肩膀` : `over ${camSpec.ots}'s shoulder`);
  if (camSpec.pov) extras.push(lang === "zh" ? `${camSpec.pov}主观视角` : `${camSpec.pov}'s point of view`);
  if (Number(camSpec.handheld) > 0 && camSpec.move !== "handheld") extras.push(lang === "zh" ? "轻微手持晃动" : "subtle handheld drift");
  if (Number(camSpec.shake) > 0) extras.push(lang === "zh" ? "冲击震屏" : "impact camera shake");
  if (Number(camSpec.dutch) > 0) extras.push(lang === "zh" ? `${camSpec.dutch}°倾斜` : `${camSpec.dutch}° dutch tilt`);
  if (lang === "zh") {
    return `${size.zh}，${angle.zh}，${lens}mm，${move.zh}${extras.length ? `，${extras.join("，")}` : ""}`;
  }
  return `${size.en}, ${angle.en}, ${lens}mm lens, ${move.en}${extras.length ? `, ${extras.join(", ")}` : ""}`;
}

export const _internal = { v3, add3, sub3, mul3, len3, norm3, cross3, lerp3, clamp, mix };
