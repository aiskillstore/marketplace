// Time, chance, colour, plain parts, light and sky. Nothing here knows the clock: every movement is a function of t.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, k) => a + (b - a) * k;
/** 0 before a, 1 after b. A span squeezed to nothing by late words becomes a step, never a backwards ramp. */
export const span = (t, a, b) => (b - a > 1e-3 ? clamp((t - a) / (b - a)) : t < b ? 0 : 1);
export const smooth = (x) => x * x * (3 - 2 * x);
export const ramp = (t, a, b) => smooth(span(t, a, b));
export const out = (x) => 1 - (1 - clamp(x)) ** 3;
export const inOut = (x) => { const u = clamp(x); return u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2; };
/** 0 → 1 with a springy landing; u in seconds since it began. */
export const spring = (u, speed = 14, bounce = 0.35) => (u <= 0 ? 0 : 1 - Math.exp(-speed * bounce * u * 1.6) * Math.cos(speed * u));
/** 1 at the moment `at`, gone soon after; 0 before. For flashes, kicks and jumps on a word or a beat. */
export const hit = (t, at, speed = 7) => (t < at ? 0 : Math.exp(-(t - at) * speed));
/** The same random numbers every time. */
export const rng = (seed) => { let s = seed * 7919 + 17; return () => { s = (s + 0x6d2b79f5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
export const wobble = (t, seed = 0) => Math.sin(t * 1.3 + seed) * 0.5 + Math.sin(t * 2.17 + seed * 2.3) * 0.3 + Math.sin(t * 3.71 + seed * 5.1) * 0.2;
export const color = (hex, power = 1) => new THREE.Color(hex).multiplyScalar(power);

/** Filled in by film.js: picture height in pixels / 2, width / height, and the part of the picture that apps leave free. */
export const FRAME = { value: 960, aspect: 9 / 16, wide: 0.83, tall: 0.72 };
/** Distance at which something `wide` (and `tall`) units large just fits the free part of the picture, whatever its shape. */
export const away = (wide, fov, tall = 0) => { const half = Math.tan((fov * Math.PI) / 360); return Math.max(wide / (2 * half * FRAME.aspect * FRAME.wide), tall / (2 * half * FRAME.tall)); };
/** Move the camera along keys [{ t, at: [x,y,z], look: [x,y,z], fov, roll, ease }]; `shake` is a hand holding it. Returns the distance to the point looked at (use it as focus). */
export const fly = (camera, t, keys, shake = 0.04) => {
  const next = keys.findIndex((k) => t < k.t);
  const [a, b] = next === 0 ? [keys[0], keys[0]] : next < 0 ? [keys.at(-1), keys.at(-1)] : [keys[next - 1], keys[next]];
  const k = a === b ? 0 : (b.ease ?? inOut)(span(t, a.t, b.t));
  const at = a.at.map((v, i) => mix(v, b.at[i], k) + wobble(t, 3 + i * 7) * shake);
  const look = a.look.map((v, i) => mix(v, b.look[i], k));
  camera.fov = mix(a.fov ?? 38, b.fov ?? 38, k);
  camera.position.set(...at); camera.lookAt(...look); camera.rotateZ(mix(a.roll ?? 0, b.roll ?? 0, k));
  return Math.hypot(...at.map((v, i) => v - look[i]));
};

export const plain = (hex, over = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.75, metalness: 0, ...over });
/** Shines by itself; power above 1 blooms. */
export const lit = (hex, power = 3) => new THREE.MeshBasicMaterial({ color: color(hex, power) });
/** Shiny balloon foil, chrome, brass: give it createReflections(renderer). */
export const foil = (hex, env, over = {}) => new THREE.MeshStandardMaterial({ color: hex, metalness: 1, roughness: 0.17, envMap: env, envMapIntensity: 2.4, ...over });
/** A mesh with shadows in one line: part(geometry, material, position, rotation, scale). */
export const part = (geometry, material, [x, y, z] = [0, 0, 0], [a, b, c] = [0, 0, 0], s = 1) => { const m = new THREE.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; m.position.set(x, y, z); m.rotation.set(a, b, c); if (Array.isArray(s)) m.scale.set(...s); else m.scale.setScalar(s); return m; };
/** Round shapes for `part`: a box with soft edges, a rod along y, a ball. */
export const box = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const rod = (r, h, top = r) => new THREE.CylinderGeometry(top, r, h, 28);
export const ball = (r) => new THREE.SphereGeometry(r, 32, 20);
/** Many copies of one thing in one draw call. places: [{ at, turn, scale, tone }]; set(i, at, turn, scale) and paint(i, colour) move them later, then done(). */
export const createMany = (geometry, material, places) => {
  const mesh = new THREE.InstancedMesh(geometry, material, places.length); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
  const [m, q, e, p, s] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Vector3(), new THREE.Vector3()];
  const set = (i, at, turn = [0, 0, 0], scale = 1) => { if (Array.isArray(scale)) s.set(...scale); else s.setScalar(scale); mesh.setMatrixAt(i, m.compose(p.set(...at), q.setFromEuler(e.set(...turn)), s)); };
  const paint = (i, tone) => mesh.setColorAt(i, tone.isColor ? tone : new THREE.Color(tone));
  const done = () => { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; };
  places.forEach(({ at, turn, scale, tone }, i) => { set(i, at, turn, scale); if (tone) paint(i, tone); });
  return { mesh, set, paint, done, count: places.length };
};

/** One sun or lamp with a soft shadow that covers `area` around `at`. aim(rays) moves it a little for every exposure. */
export const createKey = (group, { tint = "#fff", power = 3, from = [1, 2, 1], at = [0, 0, 0], area = 4, soft = 0.06, size = 2048, far = 40 } = {}) => {
  const l = new THREE.DirectionalLight(tint, power); const dir = new THREE.Vector3(...from).normalize(); const middle = new THREE.Vector3(...at);
  l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.bias = -0.0008; l.shadow.normalBias = 0.02;
  Object.assign(l.shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: 0.1, far }); group.add(l, l.target);
  const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0.3, 0.9, 0.1)).normalize(), up = new THREE.Vector3().crossVectors(side, dir);
  return { light: l, aim: (rays, x = 0, y = 0, z = 0) => { l.target.position.copy(middle).add({ x, y, z }); l.position.copy(dir).addScaledVector(side, rays.sun[0] * soft).addScaledVector(up, rays.sun[1] * soft).normalize().multiplyScalar(far / 2).add(l.target.position); } };
};
const surface = (v) => (v.isMaterial ? v : plain(v));
/** The bare place in one call: floor at `y`, wall at z = `back` (colours or materials), one sun with shadow, weak light from sky and ground. Call aim(rays) in update. key: options of createKey. */
export const createPlace = (group, { floor, wall, y = 0, back = -3, size = 40, sky = "#dce8ff", ground = "#7a6552", fill = 0.7, key = {} } = {}) => {
  if (floor) group.add(part(new THREE.PlaneGeometry(size, size), surface(floor), [0, y, 0], [-Math.PI / 2, 0, 0]));
  if (wall) group.add(part(new THREE.PlaneGeometry(size, size), surface(wall), [0, y + size / 2 - 0.01, back]));
  group.add(new THREE.HemisphereLight(sky, ground, fill)); return createKey(group, { from: [-1, 2, 1.6], area: 7, ...key });
};
/** Sky light with real shading in corners: a wide, weak light that comes from another part of the sky for every exposure. */
export const createDome = (group, { tint = "#8fa5d8", power = 1, at = [0, 0, 0], area = 5, far = 40, size = 1024 } = {}) => {
  const l = new THREE.DirectionalLight(tint, power); l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.bias = -0.001; l.shadow.normalBias = 0.04; Object.assign(l.shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: 0.1, far }); group.add(l, l.target);
  return { light: l, aim: (rays, x = 0, y = 0, z = 0) => { l.target.position.set(at[0] + x, at[1] + y, at[2] + z); l.position.set(...rays.dome).multiplyScalar(far / 2).add(l.target.position); } };
};

/** Shared with the lens, so that stars stay points however far out of focus they are. */
export const AIR = { drift: { value: new THREE.Vector3() }, forward: { value: new THREE.Vector3(0, 0, -1) } };
const SKY = `varying vec3 vDir; uniform vec3 top; uniform vec3 middle; uniform vec3 bottom; uniform float spread; uniform float stars; uniform vec3 glow; uniform vec3 glowDir; uniform vec3 drift; uniform vec3 forward;
  float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  void main(){ vec3 d = normalize(vDir); float h = d.y / spread; vec3 c = h > 0.0 ? mix(middle, top, smoothstep(0.0, 1.0, h)) : mix(middle, bottom, smoothstep(0.0, 1.0, -h)); float s = max(dot(d, normalize(glowDir)), 0.0); c += glow * (0.5 * pow(s, 6.0) + 0.9 * pow(s, 60.0));
  d = normalize(vDir / dot(vDir, forward) + drift); vec3 cell = floor(d * 90.0); float r = hash(cell); c += vec3(0.9, 0.95, 1.2) * stars * step(0.975, r) * smoothstep(0.22, 0.02, length(fract(d * 90.0) - 0.5)) * (0.4 + 2.0 * fract(r * 917.0)); gl_FragColor = vec4(c, 1.0); }`;
/** Three colours from zenith to below the horizon, a glow in one direction, stars 0-1.5. Its material.uniforms can change over time. */
export const createSky = ({ top, middle, bottom, spread = 0.5, stars = 0, glow = "#000", power = 1, glowDir = [0, 0, -1] }) => {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }", fragmentShader: SKY, uniforms: { ...AIR, top: { value: color(top) }, middle: { value: color(middle) }, bottom: { value: color(bottom) }, spread: { value: spread }, stars: { value: stars }, glow: { value: color(glow, power) }, glowDir: { value: new THREE.Vector3(...glowDir) } } }));
  sky.frustumCulled = false; sky.renderOrder = -10;
  return sky;
};
/** What metal and glass reflect: a room of soft lamps, painted by hand. back: three colours top to bottom; lamps: their colours. */
export const createReflections = (renderer, { back = ["#6b4a7a", "#2a1c3f", "#3a1d22"], lamps = ["#fff4dc", "#ffe0b0", "#ffffff", "#ffc9a0", "#ff9a70", "#8fb8ff"], seed = 5 } = {}) => {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d"); const fill = g.createLinearGradient(0, 0, 0, 512); back.forEach((hex, i) => fill.addColorStop(i / (back.length - 1), hex)); g.fillStyle = fill; g.fillRect(0, 0, 1024, 512);
  const next = rng(seed); g.filter = "blur(7px)"; [[90, 60, 150, 190], [420, 40, 90, 240], [640, 90, 190, 120], [880, 50, 70, 260], [280, 330, 220, 60], [700, 360, 260, 70]].forEach(([x, y, w, h], i) => { g.fillStyle = lamps[i % lamps.length]; g.fillRect(x, y, w, h); });
  g.filter = "blur(1.5px)"; for (let i = 0; i < 70; i += 1) { g.fillStyle = lamps[i % lamps.length]; g.beginPath(); g.arc(next() * 1024, 80 + next() * 260, 3 + next() * 5, 0, 7); g.fill(); }
  const map = new THREE.CanvasTexture(c); map.mapping = THREE.EquirectangularReflectionMapping; map.colorSpace = THREE.SRGBColorSpace; const maker = new THREE.PMREMGenerator(renderer); const { texture } = maker.fromEquirectangular(map); maker.dispose(); return texture;
};
/** hash, noise and fbm of a vec2, for your own shaders. */
export const glsl = "float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y); } float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }";
/** A canvas painted by you as a texture: paint(g, width, height). repeat: [x, y] tiles it. */
export const createPaint = (width, height, paint, { repeat, data = false } = {}) => { const c = document.createElement("canvas"); c.width = width; c.height = height; paint(c.getContext("2d"), width, height); const map = new THREE.CanvasTexture(c); if (!data) map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; if (repeat) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(...repeat); } return map; };
