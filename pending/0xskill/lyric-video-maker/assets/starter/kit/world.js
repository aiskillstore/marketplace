// What stands around the words: weather, lamps, people, trees, a town.
import * as THREE from "three";
import { clamp, color, createMany, lit, mix, part, plain, rng } from "./base.js";
import { createDots } from "./words.js";

/** Snow, dust, pollen, embers (fall < 0 rises). A box of [w, h, d] standing on y = 0. */
export const createSnow = (count, [w, h, d], { size = 0.03, fall = 1.2, drift = 0.4, tint = "#ffffff", power = 1, seed = 1, additive = false } = {}) => {
  const dots = createDots(count, { additive }); const next = rng(seed); const flakes = Array.from({ length: count }, () => [next() * w, next() * h, next() * d, 0.5 + next(), next() * 6.28]); const c = color(tint, power);
  return { points: dots.points, update: (t) => { flakes.forEach(([x, y, z, k, p], i) => { const fy = (((y - t * fall * k) % h) + h) % h, fx = (((x + t * drift * k + Math.sin(t * 1.4 + p) * 0.18) % w) + w) % w; dots.set(i, fx - w / 2, fy, z - d / 2, size * (0.6 + 0.8 * k), c.r, c.g, c.b, 0.9 * clamp(fy * 2) * clamp((h - fy) * 2)); }); dots.done(); } };
};
/** Rain as thin streaks, slanting with `wind`. */
export const createRain = (count, [w, h, d], { fall = 11, wind = 1.2, long = 0.5, thick = 0.008, tint = "#b9d4ff", power = 0.9, seed = 2 } = {}) => {
  const next = rng(seed); const drops = Array.from({ length: count }, () => [next() * w, next() * h, (next() - 0.5) * d, 0.8 + next() * 0.4]); const tilt = Math.atan2(wind, fall);
  const many = createMany(new THREE.BoxGeometry(thick, long, thick), new THREE.MeshBasicMaterial({ color: color(tint, power), transparent: true, opacity: 0.45, depthWrite: false }), drops.map(() => ({ at: [0, 0, 0] }))); many.mesh.castShadow = false;
  return { mesh: many.mesh, update: (t) => { drops.forEach(([x, y, z, k], i) => { const v = t * fall * k; many.set(i, [((((x + t * wind * k) % w) + w) % w) - w / 2, (((y - v) % h) + h) % h, z], [0, 0, tilt]); }); many.done(); } };
};
/** A cord of small lamps between two points. */
export const createCord = (a, b, sag, count, { tones = ["#ffcf7a"], power = 4, size = 0.05, cord = "#15161f" } = {}) => {
  const group = new THREE.Group(); const at = (u) => new THREE.Vector3(mix(a[0], b[0], u), mix(a[1], b[1], u) - Math.sin(u * Math.PI) * sag, mix(a[2], b[2], u));
  group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => at(i / 15))), 48, size * 0.18, 6), plain(cord)));
  const lamps = Array.from({ length: count }, (_, i) => { const lamp = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 10), lit(tones[i % tones.length], power)); lamp.position.copy(at((i + 0.5) / count)); lamp.position.y -= size * 1.1; group.add(lamp); return lamp; });
  return { group, lamps, at };
};

const HATS = {
  beanie: (hex) => { const m = plain(hex, { roughness: 1 }); return [part(new THREE.SphereGeometry(0.158, 28, 18, 0, 6.3, 0, 1.45), m, [0, 0.025, -0.008], [-0.18, 0, 0]), part(new THREE.TorusGeometry(0.15, 0.03, 10, 28), m, [0, 0.045, -0.008], [Math.PI / 2 - 0.18, 0, 0])]; },
  cap: (hex) => { const m = plain(hex); return [part(new THREE.SphereGeometry(0.157, 28, 18, 0, 6.3, 0, 1.4), m, [0, 0.03, -0.008], [-0.1, 0, 0]), part(new THREE.CylinderGeometry(0.115, 0.125, 0.016, 24, 1, false, -1.3, 2.6), m, [0, 0.062, 0.075], [0.16, 0, 0], [1, 1, 1.35])]; },
  brim: (hex) => { const m = plain(hex, { roughness: 0.95 }); return [part(new THREE.CylinderGeometry(0.105, 0.14, 0.13, 24), m, [0, 0.155, -0.01], [-0.08, 0, 0]), part(new THREE.CylinderGeometry(0.26, 0.27, 0.014, 32), m, [0, 0.095, -0.005], [-0.08, 0, 0])]; },
  crown: (hex) => { const m = plain(hex, { metalness: 0.7, roughness: 0.3 }); return [part(new THREE.CylinderGeometry(0.115, 0.1, 0.07, 20, 1, true), Object.assign(m, { side: THREE.DoubleSide }), [0, 0.15, 0]), ...Array.from({ length: 5 }, (_, i) => part(new THREE.ConeGeometry(0.03, 0.07, 8), m, [Math.cos(i * 1.257) * 0.1, 0.21, Math.sin(i * 1.257) * 0.1]))]; },
};
const HAIR = {
  short: (m) => [part(new THREE.SphereGeometry(0.152, 28, 22, 0, 6.3, 0, 1.75), m, [0, 0.004, -0.014], [-0.42, 0, 0])],
  long: (m) => [part(new THREE.SphereGeometry(0.154, 28, 22, 0, 6.3, 0, 1.75), m, [0, 0.006, -0.014], [-0.42, 0, 0]), part(new THREE.CapsuleGeometry(0.105, 0.17, 8, 18), m, [0, -0.11, -0.075], [0.08, 0, 0], [1.15, 1, 0.62])],
  curly: (m) => Array.from({ length: 22 }, (_, i) => { const u = 0.02 + (i / 21) * 0.98, a = i * 2.39996, r = Math.sqrt(1 - u * u); return part(new THREE.IcosahedronGeometry(0.062, 2), m, [Math.cos(a) * r * 0.135, u * 0.135 + 0.03, Math.sin(a) * r * 0.125 - 0.03]); }),
  bun: (m) => [part(new THREE.SphereGeometry(0.153, 28, 22, 0, 6.3, 0, 1.75), m, [0, 0.004, -0.014], [-0.42, 0, 0]), part(new THREE.SphereGeometry(0.066, 18, 14), m, [0, 0.17, -0.06])],
  none: () => [],
};
/** A figure 1 tall, feet at 0, facing +z. Dress it for the song: coat, skirt and hat are colours or null; hat: ["cap" | "beanie" | "brim" | "crown", colour]; hairStyle: short, long, curly, bun, none.
 *  Moves (each sets the whole pose): rest, walk(phase), cheer(t, 0-1), dance(t, beat), sit(t), hold(up): both arms forward. sing(0-1) opens the mouth. arms, legs, head can be turned afterwards. */
export const createPerson = ({ skin = "#e8b08c", hair = "#3a2418", hairStyle = "short", top = "#3f7fbf", sleeves = top, trousers = "#2b3350", skirt = null, coat = null, scarf = null, hat = null, shoes = "#2a2024" } = {}) => {
  const group = new THREE.Group(), body = new THREE.Group(); const [flesh, cloth, arm, leg, foot, curls] = [plain(skin, { roughness: 0.6 }), plain(coat ?? top, { roughness: 0.9 }), plain(coat ?? sleeves, { roughness: 0.9 }), plain(trousers), plain(shoes, { roughness: 0.6 }), plain(hair, { roughness: 0.8 })];
  const turned = (points) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 28);
  const legs = [-1, 1].map((side) => { const p = new THREE.Group(); p.position.set(side * 0.068, 0.28, 0); p.add(part(new THREE.CapsuleGeometry(0.05, 0.15, 6, 12), leg, [0, -0.09, 0]), part(new THREE.SphereGeometry(0.07, 16, 12), foot, [0, -0.225, 0.028], [0, 0, 0], [0.92, 0.7, 1.4])); return p; });
  if (coat) body.add(part(turned([[0, 0.2], [0.185, 0.2], [0.2, 0.225], [0.178, 0.34], [0.145, 0.48], [0.115, 0.575], [0.06, 0.62], [0, 0.625]]), cloth));
  else { body.add(part(turned([[0, 0.27], [0.118, 0.27], [0.128, 0.3], [0.122, 0.4], [0.135, 0.5], [0.115, 0.575], [0.055, 0.62], [0, 0.625]]), cloth)); if (!skirt) body.add(part(turned([[0, 0.24], [0.1, 0.24], [0.127, 0.28], [0.125, 0.33], [0, 0.33]]), leg)); }
  if (skirt) body.add(part(turned([[0.02, 0.19], [0.215, 0.17], [0.2, 0.2], [0.15, 0.31], [0.124, 0.37], [0, 0.38]]), plain(skirt, { roughness: 0.9, side: THREE.DoubleSide })));
  if (scarf) body.add(part(new THREE.TorusGeometry(0.098, 0.043, 10, 24), plain(scarf, { roughness: 1 }), [0, 0.615, 0.004], [Math.PI / 2, 0, 0])); else body.add(part(new THREE.CylinderGeometry(0.042, 0.05, 0.07, 14), flesh, [0, 0.63, 0]));
  const arms = [-1, 1].map((side) => { const p = new THREE.Group(); p.position.set(side * 0.13, 0.55, 0); p.add(part(new THREE.CapsuleGeometry(0.042, 0.18, 6, 12), arm, [0, -0.1, 0]), part(new THREE.SphereGeometry(0.046, 14, 10), flesh, [0, -0.232, 0])); return p; });
  const head = new THREE.Group(); head.position.y = 0.78; head.add(part(new THREE.SphereGeometry(0.145, 28, 22), flesh), ...HAIR[hairStyle](curls), ...(hat ? HATS[hat[0]](hat[1]) : []), part(new THREE.SphereGeometry(0.018, 10, 8), flesh, [0, -0.022, 0.148]));
  for (const side of [-1, 1]) head.add(part(new THREE.SphereGeometry(0.0155, 10, 8), plain("#1c1412", { roughness: 0.2 }), [side * 0.05, 0.005, 0.137]), part(new THREE.SphereGeometry(0.02, 10, 8), plain(new THREE.Color(skin).lerp(new THREE.Color("#e0483f"), 0.35)), [side * 0.085, -0.038, 0.114], [0, 0, 0], [1, 0.7, 0.4]));
  const mouth = part(new THREE.SphereGeometry(0.03, 16, 12), plain("#6d231f"), [0, -0.062, 0.128], [0, 0, 0], [1, 0.22, 0.4]); head.add(mouth); body.add(...arms, head); group.add(...legs, body);
  const rest = () => { legs.forEach((l, i) => { l.rotation.set(0, 0, 0); l.position.set((i ? 1 : -1) * 0.068, 0.28, 0); }); arms.forEach((a, i) => a.rotation.set(0, 0, (i ? 1 : -1) * 0.2)); body.rotation.set(0, 0, 0); body.position.set(0, 0, 0); head.rotation.set(0, 0, 0); };
  const lift = (y) => { body.position.y = y; legs.forEach((l) => { l.position.y = 0.28 + y; }); };
  rest();
  return { group, body, legs, arms, head, rest, sing: (open) => mouth.scale.set(1 - 0.3 * open, 0.22 + 0.9 * open, 0.4),
    walk: (phase, stride = 0.7) => { rest(); const s = Math.sin(phase); legs[0].rotation.x = s * stride; legs[1].rotation.x = -s * stride; arms[0].rotation.x = -s * stride * 0.9; arms[1].rotation.x = s * stride * 0.9; lift(Math.abs(Math.cos(phase)) * 0.022); body.rotation.set(0.05, 0, s * 0.035); },
    cheer: (t, up = 1) => { rest(); arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * mix(0.2, 2.6 + 0.25 * Math.sin(t * 13 + i), up); }); lift(Math.abs(Math.sin(t * 6.6)) * 0.12 * up); head.rotation.x = -0.25 * up; },
    dance: (t, beat = 0.5) => { rest(); const p = (t / beat) * Math.PI, s = Math.sin(p); body.rotation.set(0, s * 0.35, s * 0.1); lift(Math.abs(Math.sin(p)) * 0.05); arms[0].rotation.set(-1.2 - s * 0.7, 0, -0.5); arms[1].rotation.set(-1.2 + s * 0.7, 0, 0.5); legs[0].rotation.set(-Math.max(0, s) * 0.7, 0, -0.08); legs[1].rotation.set(-Math.max(0, -s) * 0.7, 0, 0.08); head.rotation.z = -s * 0.12; },
    sit: (t = 0) => { rest(); lift(-0.2); legs.forEach((l) => { l.rotation.x = -1.45; }); body.rotation.x = 0.04 + Math.sin(t * 1.2) * 0.015; },
    hold: (up = 1) => arms.forEach((a, i) => a.rotation.set(-1.35 * up, 0, (i ? -1 : 1) * 0.28 * up)) };
};
/** A crowd as dark or coloured figures, one draw call per body part. spots: [[x, y, z, scale], …]; update(t, beat, up 0-1): they bounce, `up` raises their arms. */
export const createCrowd = (spots, { tones = ["#0a0b1c"], skin = null, seed = 7 } = {}) => {
  const next = rng(seed); const folk = spots.map(([x, y, z, s = 1]) => ({ x, y, z, s, p: next() * 0.4, tone: tones[Math.floor(next() * tones.length)], arm: next() })); const m = () => new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const make = (g, tone) => createMany(g, m(), folk.map((f) => ({ at: [f.x, f.y, f.z], tone: tone(f) }))); const bodies = make(new THREE.CapsuleGeometry(0.15, 0.38, 6, 12), (f) => f.tone), heads = make(new THREE.SphereGeometry(0.13, 14, 10), (f) => skin?.[Math.floor(f.arm * skin.length)] ?? f.tone), arms = [-1, 1].map(() => make(new THREE.CapsuleGeometry(0.04, 0.3, 4, 8), (f) => f.tone)); const group = new THREE.Group().add(bodies.mesh, heads.mesh, ...arms.map((a) => a.mesh));
  return { group, update: (t, beat = 0.5, up = 0) => { folk.forEach(({ x, y, z, s, p, arm }, i) => { const h = Math.abs(Math.sin(((t + p * 0.3) / beat) * Math.PI * 0.5)) * 0.1 * (0.4 + up) * s, k = clamp(up * 1.6 - arm * 0.6), w = Math.sin((t / beat) * Math.PI + p) * 0.2 * k; bodies.set(i, [x, y + 0.38 * s + h, z], [0, 0, 0], s); heads.set(i, [x, y + 0.82 * s + h, z], [0, 0, 0], s); arms.forEach((a, n) => { const side = n ? 1 : -1, r = mix(0.25, 2.75, k) * side + w; a.set(i, [x + (side * 0.16 + Math.sin(r) * 0.17) * s, y + (0.58 - Math.cos(r) * 0.17) * s + h, z], [0, 0, r], s); }); }); [bodies, heads, ...arms].forEach((a) => a.done()); } };
};
/** Trees about 1 tall × scale. kind: round, pine, palm, bare. leaf: its colours. sway(t) moves them. */
export const createTree = (kind = "round", { leaf = ["#3f7f4a", "#58964d", "#2f6a48"], trunk = "#5a3b28", seed = 1 } = {}) => {
  const next = rng(seed); const group = new THREE.Group(), crown = new THREE.Group(); const wood = plain(trunk), green = leaf.map((hex) => plain(hex, { roughness: 0.95 })); group.add(crown);
  if (kind === "round") { group.add(part(new THREE.CylinderGeometry(0.035, 0.055, 0.5, 8), wood, [0, 0.25, 0])); for (let i = 0; i < 9; i += 1) { const a = i * 2.4, r = i ? 0.19 : 0; crown.add(part(new THREE.IcosahedronGeometry(0.17 + next() * 0.06, 2), green[i % green.length], [Math.cos(a) * r, 0.68 + (next() - 0.35) * 0.3, Math.sin(a) * r])); } }
  if (kind === "pine") { group.add(part(new THREE.CylinderGeometry(0.03, 0.045, 0.25, 8), wood, [0, 0.12, 0])); for (let i = 0; i < 4; i += 1) crown.add(part(new THREE.ConeGeometry(0.29 - i * 0.055, 0.34, 9), green[i % green.length], [0, 0.32 + i * 0.18, 0], [0, i, 0])); }
  if (kind === "palm") { group.add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0.06, 0.4, 0], [0.03, 0.85, 0]].map((p) => new THREE.Vector3(...p))), 12, 0.03, 8), wood)); for (let i = 0; i < 9; i += 1) { const a = (i / 9) * 6.28; const g = new THREE.PlaneGeometry(0.5, 0.11, 8, 1); const p = g.attributes.position; for (let k = 0; k < p.count; k += 1) { const u = p.getX(k) + 0.25; p.setXYZ(k, u, -u * u * 1.5 + u * 0.35, p.getY(k) * (1 - u * 1.3)); } g.computeVertexNormals(); const m = green[i % green.length]; m.side = THREE.DoubleSide; crown.add(part(g, m, [0.03, 0.85, 0], [0, a, 0])); } }
  if (kind === "bare") { const limb = (at, dir, long, r, deep) => { const to = at.clone().addScaledVector(dir, long); const m = part(new THREE.CylinderGeometry(r * 0.65, r, long, 7), wood); m.position.copy(at).lerp(to, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); crown.add(m); if (deep) for (let i = 0; i < 3; i += 1) limb(to, dir.clone().add(new THREE.Vector3(next() - 0.5, next() * 0.3, next() - 0.5).multiplyScalar(1.5)).normalize(), long * 0.68, r * 0.62, deep - 1); }; limb(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.36, 0.04, 3); }
  return { group, crown, sway: (t, wind = 1) => { crown.rotation.set(Math.sin(t * 1.1 + seed) * 0.02 * wind, 0, Math.sin(t * 1.6 + seed * 2) * 0.035 * wind); } };
};
/** Many houses with windows as a background. area: [x0, x1, z0, z1]; tall: [least, most]; lights 0-1: how many windows burn. Stands on y = 0; keeps `gap` free on both sides of x = 0. */
export const createTown = (count, { area, tall = [2, 9], wide = [0.9, 2.3], tones = ["#1a2150", "#232a4e"], lights = 0.6, tint = "#ffc677", power = 1.8, pane = [0.13, 0.17], gap = 0, seed = 6, rough = 0.85 } = {}) => {
  const next = rng(seed); const group = new THREE.Group(), blocks = [], panes = [];
  for (let i = 0; i < count; i += 1) { const [w, h, z] = [mix(...wide, next()), mix(...tall, next() ** 2), mix(area[2], area[3], next())]; let x = mix(area[0], area[1], next()); if (Math.abs(x) < gap + w / 2) x = Math.sign(x || 1) * (gap + w / 2 + next()); blocks.push({ at: [x, h / 2, z], scale: [w, h, w * 0.8], tone: tones[i % tones.length] }); const [nx, ny] = [Math.floor(w / (pane[0] * 2.1)), Math.floor(h / (pane[1] * 2.3))]; for (let a = 0; a < nx; a += 1) for (let b = 0; b < ny; b += 1) if (next() < lights) panes.push({ at: [x + ((a + 0.5) / nx - 0.5) * w * 0.86, (b + 0.6) * pane[1] * 2.3, z + w * 0.4 + 0.012] }); }
  group.add(createMany(new THREE.BoxGeometry(1, 1, 1), plain("#ffffff", { roughness: rough }), blocks).mesh); if (panes.length) { const p = createMany(new THREE.PlaneGeometry(...pane), lit(tint, power), panes).mesh; p.castShadow = p.receiveShadow = false; group.add(p); } return { group, blocks };
};
