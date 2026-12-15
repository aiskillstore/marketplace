#!/usr/bin/env node
/**
 * scene_kit.mjs
 * Free-form props, sets, hand props, accessories and character colours for the local renderer
 * (zero dependencies). Nothing here is a template: every object is built from primitive parts
 * with any size, colour, material and pattern, then placed, animated or attached anywhere.
 *
 * World conventions (same as the actors):
 *   x = screen left/right, y = up, z = toward the camera. A character is ~1.85 units tall and
 *   stands on the floor at pos y = 0. Placement `pos` y is HEIGHT ABOVE THE FLOOR, so an asset
 *   whose parts start at y = 0 stands on the floor.
 *
 * Asset (spec.assets.<name>, an inline { parts }, or a single part object):
 *   { "description": "gold trophy cup", "descriptionZh": "金色奖杯",
 *     "parts": [
 *       { "shape": "cylinder", "radius": 0.09, "height": 0.2, "at": [0, 0.1, 0], "color": "gold", "material": "metal" },
 *       { "shape": "torus", "radius": 0.06, "thickness": 0.015, "at": [0.1, 0.12, 0], "rotate": [0, 0, 90], "color": "#eab308" },
 *       { "asset": "logo_plate", "at": [0, 0.1, 0.09], "scale": 0.5 }               // nest other assets
 *     ] }
 *
 * Part shapes: box (size [w,h,d]), sphere (radius), ellipsoid (size), cylinder (radius, height),
 *   capsule (radius, height), cone (radius, radiusTop, height), torus (radius, thickness),
 *   wedge (size; a ramp rising toward -z). A part without "at" rests on the ground (bottom at
 *   y = 0); with "at" it is centred there. Aliases: cube/block/panel/slab, ball, egg, tube/can/disc,
 *   pill/rod, ring/donut, ramp, pyramid.
 * Look: color (name, #hex, rgb() or [r,g,b]), material (plastic smooth matte wood fabric stone
 *   metal chrome glossy glass neon/glow), roughness (0..1 override), bevel, pattern
 *   (stripes | checker | dots) + color2 + patternScale.
 * Placement (shot.props[], spec.dressing[], backdrop parts[], accessories[]):
 *   { "asset": "gold_cup" | "parts": [...], "id": "trophy", "pos": [x, y, z], "rotate": [rx, ry, rz],
 *     "turn": 30, "scale": 1, "moveTo": [...], "scaleTo": 1.4, "spin": 90, "bob": 0.03,
 *     "visiblePhase": [0.3, 1] }
 */

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth01 = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const hyp2 = (a, b) => Math.sqrt(a * a + b * b);
const hyp3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);
const DEG = Math.PI / 180;

export const FLOOR_Y = -0.86;

// ---------------------------------------------------------------------------------------
// Colours and materials
// ---------------------------------------------------------------------------------------

export const NAMED_COLORS = {
  white: [248, 250, 252], black: [17, 24, 39], gray: [148, 163, 184], grey: [148, 163, 184], darkgray: [71, 85, 105],
  lightgray: [226, 232, 240], silver: [203, 213, 225], red: [239, 68, 68], darkred: [153, 27, 27], crimson: [220, 38, 38],
  orange: [249, 115, 22], amber: [245, 158, 11], yellow: [250, 204, 21], gold: [234, 179, 8], lime: [132, 204, 22],
  green: [34, 197, 94], darkgreen: [21, 128, 61], olive: [132, 145, 60], mint: [110, 231, 183], teal: [20, 184, 166],
  cyan: [34, 211, 238], sky: [56, 189, 248], skyblue: [125, 211, 252], blue: [59, 130, 246], navy: [30, 58, 138],
  indigo: [99, 102, 241], purple: [168, 85, 247], violet: [139, 92, 246], lavender: [196, 181, 253], pink: [236, 72, 153],
  hotpink: [244, 114, 182], rose: [244, 63, 94], magenta: [217, 70, 239], brown: [146, 64, 14], chocolate: [120, 53, 15],
  tan: [210, 180, 140], beige: [237, 228, 205], cream: [254, 243, 199], wood: [180, 120, 70], darkwood: [120, 72, 40],
  peach: [253, 186, 140], skin: [245, 205, 160],
  白: [248, 250, 252], 黑: [17, 24, 39], 灰: [148, 163, 184], 银: [203, 213, 225], 红: [239, 68, 68], 橙: [249, 115, 22],
  黄: [250, 204, 21], 金: [234, 179, 8], 绿: [34, 197, 94], 青: [20, 184, 166], 蓝: [59, 130, 246], 天蓝: [56, 189, 248],
  藏青: [30, 58, 138], 紫: [168, 85, 247], 粉: [236, 72, 153], 棕: [146, 64, 14], 木: [180, 120, 70], 米: [237, 228, 205]
};

/** Parse "#rgb", "#rrggbb", "rgb(r,g,b)", a colour name or [r, g, b]. */
export function parseColor(c, fallback = [200, 200, 200]) {
  if (Array.isArray(c) && c.length >= 3) return [clamp(Number(c[0]) || 0, 0, 255), clamp(Number(c[1]) || 0, 0, 255), clamp(Number(c[2]) || 0, 0, 255)];
  if (typeof c === "string") {
    const s = c.trim().toLowerCase().replace(/\s+/g, "");
    if (NAMED_COLORS[s]) return NAMED_COLORS[s].slice();
    if (NAMED_COLORS[c.trim()]) return NAMED_COLORS[c.trim()].slice();
    let m = s.match(/^#?([0-9a-f]{6})$/);
    if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
    m = s.match(/^#?([0-9a-f]{3})$/);
    if (m) return [...m[1]].map((h) => parseInt(h + h, 16));
    m = s.match(/^rgb\((\d+),(\d+),(\d+)\)$/);
    if (m) return [clamp(+m[1], 0, 255), clamp(+m[2], 0, 255), clamp(+m[3], 0, 255)];
  }
  return fallback ? fallback.slice() : null;
}

/** Roughness per material. <= 0.06 renders self-lit (neon / screens / lamps). */
export const MATERIALS = {
  plastic: 0.32, smooth: 0.22, matte: 0.5, wood: 0.46, fabric: 0.55, stone: 0.5, rubber: 0.6,
  metal: 0.14, chrome: 0.1, glossy: 0.12, glass: 0.08, ice: 0.09, neon: 0.04, glow: 0.04, light: 0.04, screen: 0.05
};

const SHAPE_ALIASES = {
  cube: "box", block: "box", panel: "box", slab: "box", plank: "box", ball: "sphere", orb: "sphere", egg: "ellipsoid",
  tube: "cylinder", can: "cylinder", disc: "cylinder", disk: "cylinder", pill: "capsule", rod: "capsule", stick: "capsule",
  ring: "torus", donut: "torus", ramp: "wedge", pyramid: "cone"
};
export const SHAPES = ["box", "sphere", "ellipsoid", "cylinder", "capsule", "cone", "torus", "wedge", "brick", "plate", "tile"];

// ---------------------------------------------------------------------------------------
// Transforms
// ---------------------------------------------------------------------------------------

/** World->local rotation (transpose of R = Ry * Rx * Rz) for rotate = [rx, ry, rz] in degrees. */
function inverseRotation(rot) {
  const rx = (Number(rot && rot[0]) || 0) * DEG;
  const ry = (Number(rot && rot[1]) || 0) * DEG;
  const rz = (Number(rot && rot[2]) || 0) * DEG;
  if (!rx && !ry && !rz) return null;
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  // R = Ry * Rx * Rz
  const r00 = cy * cz + sy * sx * sz, r01 = -cy * sz + sy * sx * cz, r02 = sy * cx;
  const r10 = cx * sz, r11 = cx * cz, r12 = -sx;
  const r20 = -sy * cz + cy * sx * sz, r21 = sy * sz + cy * sx * cz, r22 = cy * cx;
  // inverse = transpose
  return [r00, r10, r20, r01, r11, r21, r02, r12, r22];
}

const vec3 = (a, d = [0, 0, 0]) => (Array.isArray(a) && a.length >= 3 ? [Number(a[0]) || 0, Number(a[1]) || 0, Number(a[2]) || 0] : d.slice());

// ---------------------------------------------------------------------------------------
// Part SDFs (local space)
// ---------------------------------------------------------------------------------------

function sdBox(x, y, z, hx, hy, hz, r) {
  const qx = Math.abs(x) - hx + r;
  const qy = Math.abs(y) - hy + r;
  const qz = Math.abs(z) - hz + r;
  return hyp3(qx > 0 ? qx : 0, qy > 0 ? qy : 0, qz > 0 ? qz : 0) + Math.min(Math.max(qx, qy, qz), 0) - r;
}
function sdCylinder(x, y, z, ra, rb, h) {
  const dx = hyp2(x, z) - ra + rb;
  const dy = Math.abs(y) - h + rb;
  return Math.min(Math.max(dx, dy), 0) + hyp2(dx > 0 ? dx : 0, dy > 0 ? dy : 0) - rb;
}
function sdCappedCone(x, y, z, h, r1, r2) {
  const qx = hyp2(x, z);
  const qy = y;
  const k1x = r2, k1y = h;
  const k2x = r2 - r1, k2y = 2 * h;
  const cax = qx - Math.min(qx, qy < 0 ? r1 : r2);
  const cay = Math.abs(qy) - h;
  const k2d = k2x * k2x + k2y * k2y || 1e-9;
  const t = clamp(((k1x - qx) * k2x + (k1y - qy) * k2y) / k2d, 0, 1);
  const cbx = qx - k1x + k2x * t;
  const cby = qy - k1y + k2y * t;
  const s = cbx < 0 && cay < 0 ? -1 : 1;
  return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby));
}

function partDistance(p, x, y, z) {
  switch (p.shape) {
    case "sphere":
      return hyp3(x, y, z) - p.r;
    case "ellipsoid":
      return (hyp3(x / p.hx, y / p.hy, z / p.hz) - 1) * p.minH;
    case "cylinder":
      return sdCylinder(x, y, z, p.r, p.bevel, p.hh);
    case "capsule": {
      const ay = Math.abs(y) - p.seg;
      return hyp3(x, ay > 0 ? ay : 0, z) - p.r;
    }
    case "cone":
      return sdCappedCone(x, y, z, p.hh, p.r, p.rTop);
    case "torus":
      return hyp2(hyp2(x, z) - p.r, y) - p.t;
    case "wedge":
      return Math.max(sdBox(x, y, z, p.hx, p.hy, p.hz, p.bevel), (y * p.hz + z * p.hy) * p.wn);
    default:
      return sdBox(x, y, z, p.hx, p.hy, p.hz, p.bevel);
  }
}

function patternColor(p, x, y, z) {
  if (!p.pattern) return p.color;
  const s = p.patternScale;
  if (p.pattern === "stripes") return Math.floor(y / s) & 1 ? p.color2 : p.color;
  if (p.pattern === "checker") return (Math.floor(x / s) + Math.floor(y / s) + Math.floor(z / s)) & 1 ? p.color2 : p.color;
  if (p.pattern === "dots") {
    const fx = x / s - Math.floor(x / s) - 0.5;
    const fy = y / s - Math.floor(y / s) - 0.5;
    return fx * fx + fy * fy < 0.09 ? p.color2 : p.color;
  }
  return p.color;
}

// ---------------------------------------------------------------------------------------
// Compile assets
// ---------------------------------------------------------------------------------------

function num(v, d) {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}

/** Half extent of a primitive along world axis 0/1/2 after its rotation (row a of R = inv[a], inv[a+3], inv[a+6]). */
function halfExtent(p, inv, axis = 1) {
  const unit = [0, 0, 0];
  unit[axis] = 1;
  const ax = inv ? Math.abs(inv[axis]) : unit[0];
  const ay = inv ? Math.abs(inv[axis + 3]) : unit[1];
  const az = inv ? Math.abs(inv[axis + 6]) : unit[2];
  const side = Math.sqrt(ax * ax + az * az);
  switch (p.shape) {
    case "sphere":
      return p.r;
    case "cylinder":
    case "capsule":
      return ay * p.hh + side * p.r;
    case "cone":
      return ay * p.hh + side * Math.max(p.r, p.rTop);
    case "torus":
      return ay * p.t + side * (p.r + p.t);
    default:
      return ax * p.hx + ay * p.hy + az * p.hz;
  }
}

// Brick parts: "brick" / "plate" / "tile" with studs: [across, deep] become a body plus a grid of
// studs at minifig scale (pitch 0.32, a brick 0.384 tall, a plate a third of that; tiles are
// smooth on top). "height" stacks: 2 = a two-high brick.
export const BRICK_PITCH = 0.32;
const BRICK_SHAPES = new Set(["brick", "plate", "tile"]);
function expandBrickPart(def) {
  const raw = String(def.shape || "").toLowerCase();
  if (!BRICK_SHAPES.has(raw)) return def;
  const studs = Array.isArray(def.studs) ? def.studs : typeof def.studs === "string" ? def.studs.split(/[x×*]/) : [2, 4];
  const nx = clamp(Math.round(Number(studs[0]) || 2), 1, 16);
  const nz = clamp(Math.round(Number(studs[1] ?? studs[0]) || 2), 1, 16);
  const h = (raw === "brick" ? 0.384 : 0.128) * Math.max(0.25, num(def.height, 1));
  const material = def.material || "glossy";
  const look = { color: def.color, material, roughness: def.roughness, pattern: def.pattern, color2: def.color2, patternScale: def.patternScale, glow: def.glow, emissive: def.emissive };
  const parts = [{ ...look, shape: "box", size: [nx * BRICK_PITCH - 0.006, h, nz * BRICK_PITCH - 0.006], at: [0, h / 2, 0], bevel: 0.012 }];
  if (raw !== "tile" && nx * nz <= 64) {
    for (let i = 0; i < nx; i++) {
      for (let k = 0; k < nz; k++) {
        parts.push({ color: def.color, material, roughness: def.roughness, glow: def.glow, emissive: def.emissive, shape: "cylinder", radius: 0.094, height: 0.06, bevel: 0.01, at: [(i + 0.5 - nx / 2) * BRICK_PITCH, h + 0.03, (k + 0.5 - nz / 2) * BRICK_PITCH] });
      }
    }
  }
  const group = { parts, rotate: def.rotate || def.rot, scale: def.scale };
  const at = def.at || def.pos || def.offset;
  if (Array.isArray(at)) group.at = at;
  return group;
}

function compilePart(rawDef, library, depth) {
  const def = expandBrickPart(rawDef);
  const hasAt = Array.isArray(def.at || def.pos || def.offset);
  const at = vec3(def.at || def.pos || def.offset);
  const inv = inverseRotation(def.rotate || def.rot);
  const scale = Math.max(0.01, num(def.scale, 1));
  if (def.asset || def.parts) {
    const child = compileAsset(def.asset ? library[def.asset] ?? def.asset : def, library, depth + 1);
    if (!child) return null;
    const ext = hyp3(child.cx, child.cy, child.cz) + child.r;
    const b = child.box;
    const box = inv
      ? [at[0] - ext * scale, at[1] - ext * scale, at[2] - ext * scale, at[0] + ext * scale, at[1] + ext * scale, at[2] + ext * scale]
      : [at[0] + b[0] * scale, at[1] + b[1] * scale, at[2] + b[2] * scale, at[0] + b[3] * scale, at[1] + b[4] * scale, at[2] + b[5] * scale];
    return { group: child, tx: at[0], ty: at[1], tz: at[2], inv, scale, bound: hyp3(at[0], at[1], at[2]) + ext * scale, box };
  }
  const raw = String(def.shape || "box").toLowerCase();
  const shape = SHAPE_ALIASES[raw] || (SHAPES.includes(raw) && !BRICK_SHAPES.has(raw) ? raw : "box");
  const size = Array.isArray(def.size) ? def.size.map((v) => Math.max(0.002, Math.abs(Number(v) || 0))) : null;
  const sz = (i, d) => (size && size[i] !== undefined ? size[i] : d);
  const color = parseColor(def.color, [226, 232, 240]);
  const material = String(def.material || "plastic").toLowerCase();
  const roughness = clamp(num(def.roughness, MATERIALS[material] ?? 0.32), 0, 1);
  const p = {
    shape,
    color,
    color2: def.color2 !== undefined ? parseColor(def.color2, color) : [Math.round(color[0] * 0.7), Math.round(color[1] * 0.7), Math.round(color[2] * 0.7)],
    pattern: ["stripes", "checker", "dots"].includes(def.pattern) ? def.pattern : null,
    patternScale: Math.max(0.01, num(def.patternScale, 0.08)),
    roughness: def.glow || def.emissive ? 0.04 : roughness,
    tx: at[0], ty: at[1], tz: at[2], inv, scale
  };
  let ext;
  if (shape === "sphere") {
    p.r = num(def.radius, sz(0, 0.2) / 2);
    ext = p.r;
  } else if (shape === "ellipsoid") {
    p.hx = sz(0, 0.3) / 2;
    p.hy = sz(1, sz(0, 0.3)) / 2;
    p.hz = sz(2, sz(0, 0.3)) / 2;
    p.minH = Math.min(p.hx, p.hy, p.hz);
    ext = Math.max(p.hx, p.hy, p.hz);
  } else if (shape === "cylinder" || shape === "capsule") {
    p.r = num(def.radius, sz(0, 0.2) / 2);
    p.hh = num(def.height, sz(1, 0.3)) / 2;
    p.bevel = clamp(num(def.bevel, Math.min(0.015, p.r * 0.3, p.hh * 0.3)), 0, Math.min(p.r, p.hh) * 0.95);
    p.seg = Math.max(0, p.hh - p.r);
    ext = hyp2(p.r, p.hh);
  } else if (shape === "cone") {
    p.r = num(def.radius, sz(0, 0.3) / 2);
    p.rTop = Math.max(0, num(def.radiusTop, 0));
    p.hh = num(def.height, sz(1, 0.4)) / 2;
    ext = hyp2(Math.max(p.r, p.rTop), p.hh);
  } else if (shape === "torus") {
    p.r = num(def.radius, sz(0, 0.3) / 2);
    p.t = num(def.thickness, sz(1, p.r * 0.5) / 2);
    ext = p.r + p.t;
  } else {
    p.hx = sz(0, 0.3) / 2;
    p.hy = sz(1, sz(0, 0.3)) / 2;
    p.hz = sz(2, sz(0, 0.3)) / 2;
    p.bevel = clamp(num(def.bevel, Math.min(0.02, Math.min(p.hx, p.hy, p.hz) * 0.25)), 0, Math.min(p.hx, p.hy, p.hz) * 0.95);
    if (shape === "wedge") p.wn = 1 / (hyp2(p.hy, p.hz) || 1);
    ext = hyp3(p.hx, p.hy, p.hz);
  }
  // A part without "at" rests on the asset's ground (its bottom at y = 0).
  const hx = halfExtent(p, inv, 0) * scale;
  const hy = halfExtent(p, inv, 1) * scale;
  const hz = halfExtent(p, inv, 2) * scale;
  if (!hasAt) p.ty = at[1] = hy;
  p.box = [p.tx - hx, p.ty - hy, p.tz - hz, p.tx + hx, p.ty + hy, p.tz + hz];
  p.bound = hyp3(at[0], at[1], at[2]) + ext * scale;
  return p;
}

const COMPILED = new WeakMap();

/**
 * Compile an asset definition (library name, { parts }, an array of parts or one part) into a
 * flat structure with a bounding sphere. Returns null when nothing renderable is found.
 */
export function compileAsset(def, library = {}, depth = 0) {
  if (depth > 6 || def === null || def === undefined) return null;
  if (typeof def === "string") return library && library[def] ? compileAsset(library[def], library, depth + 1) : null;
  if (typeof def !== "object") return null;
  if (COMPILED.has(def) && depth === 0) return COMPILED.get(def);
  const list = Array.isArray(def) ? def : Array.isArray(def.parts) ? def.parts : def.shape ? [def] : [];
  const parts = list.map((pd) => (pd && typeof pd === "object" ? compilePart(pd, library, depth) : null)).filter(Boolean);
  if (parts.length === 0) return null;
  // Bounding sphere around the origin-centred part bounds (cheap and conservative).
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const p of parts) {
    const e = p.bound - hyp3(p.tx, p.ty, p.tz);
    minX = Math.min(minX, p.tx - e); maxX = Math.max(maxX, p.tx + e);
    minY = Math.min(minY, p.ty - e); maxY = Math.max(maxY, p.ty + e);
    minZ = Math.min(minZ, p.tz - e); maxZ = Math.max(maxZ, p.tz + e);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
  let r = 0;
  for (const p of parts) r = Math.max(r, hyp3(p.tx - cx, p.ty - cy, p.tz - cz) + p.bound - hyp3(p.tx, p.ty, p.tz));
  // box = tight [minX, minY, minZ, maxX, maxY, maxZ]; height = its top (seats, table tops, stacking).
  const box = [0, 1, 2].map((i) => Math.min(...parts.map((p) => p.box[i]))).concat([3, 4, 5].map((i) => Math.max(...parts.map((p) => p.box[i]))));
  const out = { parts, cx, cy, cz, r: r + 0.01, box, height: box[4], bottom: box[1], description: def.description || def.descriptionEn || "", descriptionZh: def.descriptionZh || "" };
  if (depth === 0 && !Array.isArray(def)) COMPILED.set(def, out);
  return out;
}

/**
 * Height of the surface someone sits on (asset space): the top of the widest slab at sitting
 * height, plus a cushion lying on it. The top of the whole prop is the backrest of a chair or
 * the arm of a sofa, so "seat=true" on those put the sitter above the furniture.
 */
export function seatSurfaceHeight(asset) {
  if (!asset || !Array.isArray(asset.parts) || asset.parts.length === 0) return null;
  const area = (b) => Math.max(0, b[3] - b[0]) * Math.max(0, b[5] - b[2]);
  let slab = null;
  for (const p of asset.parts) {
    const b = p.box;
    if (!b || b[4] < 0.15 || b[4] > 0.85) continue;
    if (!slab || area(b) > area(slab) + 1e-6 || (Math.abs(area(b) - area(slab)) <= 1e-6 && b[4] > slab[4])) slab = b;
  }
  if (!slab) return asset.height;
  const cx = (slab[0] + slab[3]) / 2;
  const cz = (slab[2] + slab[5]) / 2;
  let top = slab[4];
  for (const p of asset.parts) {
    const b = p.box;
    if (b && b[0] <= cx && b[3] >= cx && b[2] <= cz && b[5] >= cz && b[4] > top && b[4] <= slab[4] + 0.2) top = b[4];
  }
  return top;
}

const MISS_COLOR = [0, 0, 0];
const SINGLE_PART = new WeakMap();

/** The asset a placement / attachment refers to (library name, inline parts or one inline part). */
function placementAsset(pl, library = {}) {
  if (pl.asset) return compileAsset(typeof pl.asset === "string" ? library[pl.asset] ?? pl.asset : pl.asset, library);
  if (typeof pl.type === "string" && library && library[pl.type]) return compileAsset(library[pl.type], library);
  if (Array.isArray(pl.parts)) return compileAsset(pl, library);
  if (pl.shape) {
    // A single inline part: its pos / rotate / scale belong to the placement, not the part.
    let c = SINGLE_PART.get(pl);
    if (!c) {
      const { pos, at, offset, rotate, rot, scale, scaleTo, turn, turnTo, spin, bob, moveTo, id, attach, ...part } = pl;
      c = compileAsset({ parts: [part], description: pl.description, descriptionZh: pl.descriptionZh }, library);
      SINGLE_PART.set(pl, c);
    }
    return c;
  }
  return null;
}

/**
 * Add a compiled asset to a SceneHit-like accumulator ({ d, add(d, color, roughness, id) }).
 * (x, y, z) is the sample in the asset's local space; `s` scales distances back to world.
 */
export function evalAsset(hit, x, y, z, asset, id = 96, s = 1) {
  const dB = (hyp3(x - asset.cx, y - asset.cy, z - asset.cz) - asset.r) * s;
  if (dB > hit.d) return;
  if (dB > 0.25) {
    // Far away: the bound is a safe step and avoids evaluating every part.
    hit.add(dB, MISS_COLOR, 0.5, 0);
    return;
  }
  for (const p of asset.parts) {
    let lx = x - p.tx, ly = y - p.ty, lz = z - p.tz;
    if (p.inv) {
      const m = p.inv;
      const nx = m[0] * lx + m[1] * ly + m[2] * lz;
      const ny = m[3] * lx + m[4] * ly + m[5] * lz;
      const nz = m[6] * lx + m[7] * ly + m[8] * lz;
      lx = nx; ly = ny; lz = nz;
    }
    if (p.scale !== 1) {
      lx /= p.scale; ly /= p.scale; lz /= p.scale;
    }
    const ps = s * p.scale;
    if (p.group) {
      evalAsset(hit, lx, ly, lz, p.group, id, ps);
      continue;
    }
    const d = partDistance(p, lx, ly, lz) * ps;
    if (d < hit.d) hit.add(d, patternColor(p, lx, ly, lz), p.roughness, id);
  }
}

// ---------------------------------------------------------------------------------------
// Placements (world props / set dressing) and attachments (accessories / hand props)
// ---------------------------------------------------------------------------------------

/** True when a placement references a free-form asset rather than a built-in prop type. */
export function isAssetPlacement(pl, library = {}) {
  if (!pl || typeof pl !== "object") return false;
  if (pl.asset || Array.isArray(pl.parts) || pl.shape) return true;
  return typeof pl.type === "string" && !!library && Object.prototype.hasOwnProperty.call(library, pl.type);
}

/**
 * Resolve a placement at one moment of a shot. Returns an instance for evalInstance(), or null
 * when the prop is hidden. floorY = world floor height.
 */
export function placeInstance(pl, library = {}, { phase = 0.5, tSec = 0, floorY = FLOOR_Y, id = 96 } = {}) {
  if (!pl || pl.visible === false) return null;
  if (Array.isArray(pl.visiblePhase) && pl.visiblePhase.length >= 2 && (phase < Number(pl.visiblePhase[0]) || phase > Number(pl.visiblePhase[1]))) return null;
  const asset = placementAsset(pl, library);
  if (!asset) return null;
  const win = Array.isArray(pl.moveWindow) ? pl.moveWindow : [0, 1];
  const u = smooth01((phase - Number(win[0] || 0)) / Math.max(0.05, Number(win[1] ?? 1) - Number(win[0] || 0)));
  const p0 = vec3(pl.pos);
  const p1 = pl.moveTo ? vec3(pl.moveTo, p0) : p0;
  const s0 = Math.max(0.01, num(pl.scale, 1));
  const s1 = pl.scaleTo !== undefined ? Math.max(0.01, num(pl.scaleTo, s0)) : s0;
  const scale = mix(s0, s1, u);
  const rot = vec3(pl.rotate || pl.rot);
  rot[1] += num(pl.turn, 0) + num(pl.spin, 0) * tSec + (pl.turnTo !== undefined ? (num(pl.turnTo, 0) - num(pl.turn, 0)) * u : 0);
  const bob = num(pl.bob, 0) ? Math.sin(2 * Math.PI * tSec * num(pl.bobHz, 1)) * num(pl.bob, 0) : 0;
  const worldY = pl.absoluteY ? 0 : floorY;
  return {
    asset,
    id,
    tx: mix(p0[0], p1[0], u),
    ty: mix(p0[1], p1[1], u) + worldY + bob,
    tz: mix(p0[2], p1[2], u),
    inv: inverseRotation(rot),
    scale
  };
}

/** Evaluate a placed instance at world point (px, py, pz). */
export function evalInstance(hit, px, py, pz, inst) {
  let lx = px - inst.tx, ly = py - inst.ty, lz = pz - inst.tz;
  if (inst.inv) {
    const m = inst.inv;
    const nx = m[0] * lx + m[1] * ly + m[2] * lz;
    const ny = m[3] * lx + m[4] * ly + m[5] * lz;
    const nz = m[6] * lx + m[7] * ly + m[8] * lz;
    lx = nx; ly = ny; lz = nz;
  }
  const s = inst.scale;
  if (s !== 1) {
    lx /= s; ly /= s; lz /= s;
  }
  if (inst.recenter) {
    lx += inst.asset.cx; ly += inst.asset.cy; lz += inst.asset.cz;
  }
  evalAsset(hit, lx, ly, lz, inst.asset, inst.id, s);
}

/**
 * Where cameras and eyes should look at an instance: furniture-height pieces (tables,
 * counters, shelves) are looked at on their top surface, everything else at its centre.
 */
export function instanceFocus(inst) {
  const c = instanceCenter(inst);
  const box = inst.asset && inst.asset.box;
  if (!box || inst.inv) return c;
  const h = (box[4] - box[1]) * inst.scale;
  if (h < 0.5 || h > 1.3) return c;
  return [c[0], inst.ty + box[4] * inst.scale - 0.04, c[2]];
}

/** World-space centre of an instance (for gaze / camera subjects / inserts). */
export function instanceCenter(inst) {
  const a = inst.asset;
  let cx = a.cx * inst.scale, cy = a.cy * inst.scale, cz = a.cz * inst.scale;
  if (inst.inv) {
    // inverse of inv (transpose) maps local -> world
    const m = inst.inv;
    const wx = m[0] * cx + m[3] * cy + m[6] * cz;
    const wy = m[1] * cx + m[4] * cy + m[7] * cz;
    const wz = m[2] * cx + m[5] * cy + m[8] * cz;
    cx = wx; cy = wy; cz = wz;
  }
  return [inst.tx + cx, inst.ty + cy, inst.tz + cz];
}

export const ATTACH_POINTS = {
  head: { at: [0, 0, 0], id: 5 },
  hat: { at: [0, 0.21, 0], id: 5 },
  // Eye line of the classic face decal (v = 0.42 on the 0.2125 head), just proud of the face.
  face: { at: [0, 0.09, 0.225], id: 5, recenter: true },
  torso: { at: [0, 0, 0.17], id: 3, recenter: true },
  chest: { at: [0, 0, 0.17], id: 3, recenter: true },
  back: { at: [0, 0, -0.17], id: 3, recenter: true },
  hand_l: { at: [0, -0.46, 0.2], id: 8, recenter: true },
  hand_r: { at: [0, -0.46, 0.2], id: 8, recenter: true }
};
const ATTACH_ALIASES = { handl: "hand_l", left_hand: "hand_l", lefthand: "hand_l", handr: "hand_r", right_hand: "hand_r", righthand: "hand_r", hand: "hand_r", body: "torso" };

/**
 * Compile an accessory / held item for an actor. Returns { point: "head"|"torso"|"hand_l"|"hand_r",
 * inst } where inst is evaluated in that body part's local frame (see ATTACH_POINTS).
 */
export function compileAttachment(def, library = {}, defaultPoint = "hand_r") {
  if (!def) return null;
  const obj = typeof def === "string" ? { asset: def } : def;
  const rawPoint = String(obj.attach || defaultPoint).toLowerCase().replace(/[\s-]/g, "_");
  const pointKey = ATTACH_POINTS[rawPoint] ? rawPoint : ATTACH_ALIASES[rawPoint.replace(/_/g, "")] || ATTACH_ALIASES[rawPoint] || defaultPoint;
  const point = ATTACH_POINTS[pointKey] || ATTACH_POINTS.hand_r;
  const asset = placementAsset(obj, library);
  if (!asset) return null;
  const at = vec3(obj.at, [0, 0, 0]);
  const scale = Math.max(0.01, num(obj.scale, 1));
  const frame = pointKey === "hat" || pointKey === "face" ? "head" : pointKey === "chest" || pointKey === "back" ? "torso" : pointKey;
  return {
    point: frame,
    inst: {
      asset,
      id: point.id,
      tx: point.at[0] + at[0],
      ty: point.at[1] + at[1],
      tz: point.at[2] + at[2],
      inv: inverseRotation(obj.rotate || obj.rot),
      scale,
      recenter: obj.recenter !== undefined ? Boolean(obj.recenter) : Boolean(point.recenter),
      // Held items stay upright (world up) unless "upright": false makes them follow the arm.
      upright: frame === "hand_l" || frame === "hand_r" ? obj.upright !== false : false
    },
    reach: hyp3(point.at[0] + at[0], point.at[1] + at[1], point.at[2] + at[2]) + (hyp3(asset.cx, asset.cy, asset.cz) + asset.r) * scale
  };
}

// ---------------------------------------------------------------------------------------
// Custom sets (backdrops) and character palettes
// ---------------------------------------------------------------------------------------

// Every floor of a brick set is a baseplate of some kind.
export const FLOOR_STYLES = ["studded_baseplate", "workbench_plate", "wood_tile_bricks", "checker_tile_bricks", "space_crater_plate", "lava_studs", "smooth_tile_floor"];
// Friendly names for the floor styles ("floor=grass", "floor=木地板:#c69260").
const FLOOR_ALIASES = {
  baseplate: "studded_baseplate", studs: "studded_baseplate", studio: "studded_baseplate", grid: "studded_baseplate", grass: "studded_baseplate",
  lawn: "studded_baseplate", sand: "studded_baseplate", beach: "studded_baseplate", street: "smooth_tile_floor", road: "smooth_tile_floor",
  smooth: "smooth_tile_floor", tiles_smooth: "smooth_tile_floor", plaza: "smooth_tile_floor", stone: "smooth_tile_floor", workbench: "workbench_plate",
  table: "workbench_plate", desk: "workbench_plate", wood: "wood_tile_bricks", planks: "wood_tile_bricks", parquet: "wood_tile_bricks",
  tile: "checker_tile_bricks", tiles: "checker_tile_bricks", checker: "checker_tile_bricks", kitchen: "checker_tile_bricks", moon: "space_crater_plate",
  space: "space_crater_plate", crater: "space_crater_plate", lava: "lava_studs",
  studio_grid: "studded_baseplate", wood_planks: "wood_tile_bricks", checker_tile: "checker_tile_bricks", plaza_pavers: "smooth_tile_floor",
  asphalt_street: "smooth_tile_floor", hotel_carpet: "smooth_tile_floor", plain_carpet: "smooth_tile_floor", grass_lawn: "studded_baseplate",
  sand_court: "studded_baseplate", runway_gloss: "smooth_tile_floor", molten_lava: "lava_studs",
  底板: "studded_baseplate", 积木底板: "studded_baseplate", 草地: "studded_baseplate", 沙地: "studded_baseplate", 沙滩: "studded_baseplate",
  工作台: "workbench_plate", 桌面: "workbench_plate", 木地板: "wood_tile_bricks", 地板: "wood_tile_bricks", 瓷砖: "checker_tile_bricks",
  地砖: "checker_tile_bricks", 月球: "space_crater_plate", 太空: "space_crater_plate", 岩浆: "lava_studs", 马路: "smooth_tile_floor", 光面: "smooth_tile_floor"
};

/** The floor style a name refers to ("grass" -> "grass_lawn"), or null if it is not one. */
export function floorStyleName(name) {
  if (name === undefined || name === null || name === "") return null;
  const k = String(name).trim();
  const low = k.toLowerCase();
  if (FLOOR_STYLES.includes(low)) return low;
  return FLOOR_ALIASES[low] || FLOOR_ALIASES[k] || FLOOR_STYLES.find((f) => f.startsWith(`${low}_`) || f.endsWith(`_${low}`)) || null;
}

const BACKDROP_FIELDS = ["base", "sky", "floor", "wall", "parts", "landmarks", "seats"];

/** A custom set definition from spec.backdrops[name] (or a director set carrying set fields). */
export function resolveCustomBackdrop(name, spec = {}) {
  const lib = spec.backdrops && typeof spec.backdrops === "object" ? spec.backdrops : null;
  const def = lib && lib[name];
  if (!def || typeof def !== "object" || !BACKDROP_FIELDS.some((k) => def[k] !== undefined)) return null;
  return def;
}

/** Camera environment overrides (sky gradient, floor) for a custom set. */
export function customBackdropEnv(def) {
  const env = {};
  if (def.sky !== undefined) {
    const sky = Array.isArray(def.sky) && (typeof def.sky[0] === "string" || Array.isArray(def.sky[0])) ? def.sky : [def.sky, def.sky];
    env.bgTop = parseColor(sky[0], [147, 197, 253]);
    env.bgBot = parseColor(sky[1] ?? sky[0], env.bgTop);
  }
  if (def.floor === "none" || def.floor === false) env.floorY = null;
  else if (def.floor !== undefined) {
    const f =
      typeof def.floor === "object" && !Array.isArray(def.floor)
        ? def.floor
        : floorStyleName(def.floor)
        ? { style: floorStyleName(def.floor) }
        : { colors: [def.floor] };
    if (f.style) env.floorStyle = floorStyleName(f.style) || String(f.style);
    const cols = Array.isArray(f.colors) ? f.colors : f.color !== undefined ? [f.color] : [];
    if (cols.length) {
      env.floorColor1 = parseColor(cols[0], [182, 194, 210]);
      env.floorColor2 = parseColor(cols[1] ?? cols[0], env.floorColor1.map((v) => Math.round(v * 0.92)));
    }
    // A floor given only colours is a studded baseplate in those colours.
    if (!f.style && cols.length) env.floorStyle = "studded_baseplate";
    if (cols.length) env.studColor = env.floorColor1;
  }
  return env;
}

/** Placements making up a custom set: an optional back wall plus its parts. */
export function customBackdropPlacements(def) {
  const out = [];
  if (def.wall !== undefined && def.wall !== false && def.wall !== "none") {
    const w = typeof def.wall === "object" && !Array.isArray(def.wall) ? def.wall : { color: def.wall };
    const z = num(w.z, -1.18);
    const height = num(w.height, 3.0);
    const width = num(w.width, 5.6);
    out.push({ id: "__wall", parts: [{ shape: "box", size: [width, height, 0.12], at: [0, height / 2, 0], color: w.color, material: w.material || "matte", pattern: w.pattern, color2: w.color2, patternScale: w.patternScale }], pos: [0, 0, z] });
  }
  for (const p of Array.isArray(def.parts) ? def.parts : []) if (p && typeof p === "object") out.push(p);
  return out;
}

const PALETTE_COLOR_KEYS = { top: "top", shirt: "top", torso: "top", hoodie: "top", jacket: "top", pants: "pants", legs: "pants", skin: "skin", head: "skin", shoes: "shoes", trim: "trim", accent: "accent", hairColor: "hairColor" };

/**
 * Normalize a character colour override ({ shirt: "#ff0", pants: "navy", hair: "brown" | "messy",
 * hat: "crown", sleeves: "short", details: ["star_gold"] }) into the renderer's palette shape.
 */
export function normalizePalette(raw) {
  if (!raw || typeof raw !== "object") return null;
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (PALETTE_COLOR_KEYS[k]) {
      if (v === null || v === "none") out[PALETTE_COLOR_KEYS[k]] = null;
      else {
        const c = parseColor(v, null);
        if (c) out[PALETTE_COLOR_KEYS[k]] = c;
      }
    } else if (k === "hair") {
      const c = parseColor(v, null);
      if (c) out.hairColor = c;
      else if (typeof v === "string") out.hairStyle = v;
    } else if (k === "details") {
      out.details = Array.isArray(v) ? v.map(String) : typeof v === "string" ? v.split(/[,\s]+/).filter(Boolean) : [];
    } else {
      out[k] = v;
    }
  }
  return out;
}

const ZH_COLOR_NAMES = {
  white: "白", black: "黑", gray: "灰", darkgray: "深灰", lightgray: "浅灰", silver: "银", red: "红", darkred: "暗红", crimson: "深红",
  orange: "橙", amber: "琥珀", yellow: "黄", gold: "金", lime: "青柠绿", green: "绿", darkgreen: "墨绿", olive: "橄榄绿", mint: "薄荷绿",
  teal: "青绿", cyan: "青", sky: "天蓝", skyblue: "浅天蓝", blue: "蓝", navy: "藏青", indigo: "靛蓝", purple: "紫", violet: "紫罗兰",
  lavender: "淡紫", pink: "粉", hotpink: "亮粉", rose: "玫红", magenta: "洋红", brown: "棕", chocolate: "深棕", tan: "棕褐", beige: "米",
  cream: "奶油", wood: "木", darkwood: "深木", peach: "桃", skin: "肤"
};
const ENGLISH_COLOR_NAMES = Object.keys(NAMED_COLORS).filter((k) => /^[a-z]+$/.test(k) && k !== "grey");

/** Nearest colour name for prompts ("#14b8a6" -> "teal"). */
export function colorName(c, lang = "en") {
  if (typeof c === "string" && NAMED_COLORS[c.trim().toLowerCase()]) {
    const k = c.trim().toLowerCase();
    return lang === "zh" ? ZH_COLOR_NAMES[k] || k : k;
  }
  const rgb = parseColor(c, null);
  if (!rgb) return String(c || "");
  let best = "gray";
  let bestD = Infinity;
  for (const k of ENGLISH_COLOR_NAMES) {
    const v = NAMED_COLORS[k];
    const d = (v[0] - rgb[0]) ** 2 * 0.3 + (v[1] - rgb[1]) ** 2 * 0.59 + (v[2] - rgb[2]) ** 2 * 0.11;
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  return lang === "zh" ? ZH_COLOR_NAMES[best] || best : best;
}

const ZH_SHAPES = { box: "方块", sphere: "球", ellipsoid: "椭球", cylinder: "圆柱", capsule: "胶囊柱", cone: "圆锥", torus: "圆环", wedge: "斜楔" };
const ZH_MATERIALS = { metal: "金属", chrome: "镀铬", glossy: "亮面", glass: "玻璃", neon: "霓虹发光", glow: "发光", light: "发光", wood: "木质", fabric: "布料", stone: "石材", matte: "哑光", rubber: "橡胶", ice: "冰", screen: "屏幕" };

/** One-line human description of an asset for prompts and shot lists. */
export function describeAsset(def, library = {}, lang = "en") {
  const d = typeof def === "string" ? library[def] : def;
  if (!d || typeof d !== "object") return typeof def === "string" ? def.replace(/_/g, " ") : "";
  if (lang === "zh" && d.descriptionZh) return d.descriptionZh;
  if (d.description && lang !== "zh") return d.description;
  if (d.description && lang === "zh") return d.description;
  if (d.asset) return describeAsset(library[d.asset] || d.asset, library, lang);
  const parts = Array.isArray(d.parts) ? d.parts : d.shape ? [d] : [];
  const words = parts.slice(0, 4).map((p) => {
    if (p.asset) return describeAsset(library[p.asset] || p.asset, library, lang);
    const shape = SHAPE_ALIASES[String(p.shape || "box").toLowerCase()] || String(p.shape || "box").toLowerCase();
    const col = p.color !== undefined ? colorName(p.color, lang) : "";
    const mat = p.material && p.material !== "plastic" ? String(p.material) : "";
    return lang === "zh" ? `${col}${ZH_MATERIALS[mat] || ""}${ZH_SHAPES[shape] || shape}` : [col, mat, shape].filter(Boolean).join(" ");
  });
  return lang === "zh" ? `方块风${words.join("+")}${parts.length > 4 ? "等" : ""}组合道具` : `blocky ${words.join(" + ")}${parts.length > 4 ? " …" : ""} prop`;
}

/** Custom colours / accessories / held items of a cast member, for prompts. */
export function describeOutfit(cast = {}, library = {}, lang = "en") {
  const vis = cast.visualDNA && typeof cast.visualDNA === "object" ? cast.visualDNA : {};
  const pal = normalizePalette({ ...(vis.customPalette || cast.customPalette || {}), ...(vis.colors || {}), ...(cast.colors || cast.palette || {}) }) || {};
  const zh = lang === "zh";
  const bits = [];
  const label = { top: zh ? "上衣" : "shirt", pants: zh ? "裤子" : "pants", shoes: zh ? "鞋" : "shoes", skin: zh ? "肤色/头部" : "skin", hairColor: zh ? "头发" : "hair" };
  for (const k of ["top", "pants", "shoes", "hairColor", "skin"]) {
    if (Array.isArray(pal[k])) bits.push(zh ? `${colorName(pal[k], "zh")}色${label[k]}` : `${colorName(pal[k])} ${label[k]}`);
  }
  if (typeof pal.hat === "string" && pal.hat) bits.push(zh ? `戴${describeAsset(pal.hat, library, "zh")}` : `wearing ${describeAsset(pal.hat, library, "en")}`);
  const accs = [...(Array.isArray(vis.accessories) ? vis.accessories : []), ...(Array.isArray(cast.accessories) ? cast.accessories : [])];
  for (const a of accs) {
    const desc = describeAsset(typeof a === "string" ? a : a.asset || a, library, lang);
    const where = typeof a === "object" && a.attach ? String(a.attach) : "";
    bits.push(zh ? `佩戴${desc}${where ? `（${where}）` : ""}` : `wearing ${desc}${where ? ` (${where})` : ""}`);
  }
  const holds = cast.holds || cast.hold || vis.holds;
  if (holds) {
    const list = typeof holds === "object" && !Array.isArray(holds) && !holds.parts && !holds.asset && !holds.shape ? [holds.left, holds.right].filter(Boolean) : [holds];
    for (const h of list) bits.push(zh ? `手持${describeAsset(h, library, "zh")}` : `holding ${describeAsset(h, library, "en")}`);
  }
  if (!bits.length) return "";
  return zh ? `自定义造型（覆盖上面的预设配色与配饰）：${bits.join("，")}` : `Custom look (overrides the preset colours and accessories above): ${bits.join(", ")}`;
}

/** The custom set (and its dressing) of a shot, for prompts. */
export function describeSet(spec = {}, backdropName = "", lang = "en") {
  const def = resolveCustomBackdrop(backdropName, spec);
  if (!def) return "";
  const lib = spec.assets || {};
  const zh = lang === "zh";
  const bits = [];
  if (def.description || def.descriptionZh) bits.push(zh ? def.descriptionZh || def.description : def.description || def.descriptionZh);
  if (def.wall !== undefined && def.wall !== "none" && def.wall !== false) {
    const wc = typeof def.wall === "object" && !Array.isArray(def.wall) ? def.wall.color : def.wall;
    bits.push(zh ? `${colorName(wc, "zh")}色背景墙` : `${colorName(wc)} back wall`);
  }
  if (def.floor !== undefined && def.floor !== "none") {
    const f = typeof def.floor === "object" && !Array.isArray(def.floor) ? def.floor : floorStyleName(def.floor) ? { style: floorStyleName(def.floor) } : { colors: [def.floor] };
    const style = f.style ? String(floorStyleName(f.style) || f.style).replace(/_/g, " ") : "";
    const col = Array.isArray(f.colors) && f.colors.length ? colorName(f.colors[0], lang) : "";
    bits.push(zh ? `${col}${style ? `（${style}）` : ""}地面` : `${[col, style].filter(Boolean).join(" ")} floor`);
  }
  const parts = (Array.isArray(def.parts) ? def.parts : []).slice(0, 6).map((p) => describeAsset(p.asset ? lib[p.asset] || p.asset : p, lib, lang));
  if (parts.length) bits.push(zh ? `布景：${parts.join("、")}` : `set dressing: ${parts.join(", ")}`);
  return zh ? `自定义场景「${backdropName}」：${bits.join("，")}` : `Custom set "${backdropName}": ${bits.join(", ")}`;
}
