// Words on things people build: cells that light up or flip, split-flap boards, strings of flags, cloth in the wind.
import * as THREE from "three";
import { clamp, color, hit, mix, part, plain, rng, spring } from "./base.js";
import { clean } from "./words.js";

// 5 × 7 letters, one base-32 digit per row
const CELLS = { A: "ehhvhhh", B: "uhhuhhu", C: "ehggghe", D: "uhhhhhu", E: "vgguggv", F: "vgguggg", G: "ehgnhhf", H: "hhhvhhh", I: "e44444e", J: "1111hhe", K: "hikokih", L: "ggggggv", M: "hrllhhh", N: "hhpljhh", O: "ehhhhhe", P: "uhhuggg", Q: "ehhhlid", R: "uhhukih", S: "fgge11u", T: "v444444", U: "hhhhhhe", V: "hhhhha4", W: "hhhllrh", X: "hha4ahh", Y: "hha4444", Z: "v1248gv", 0: "ehjlphe", 1: "4c4444e", 2: "eh1248v", 3: "v2421he", 4: "26aiv22", 5: "vgu11he", 6: "68guhhe", 7: "v124888", 8: "ehhehhe", 9: "ehhf12c", "'": "4480000", "!": "4444404", "?": "eh12404", "-": "000v000", "&": "cik8lid" };
const bits = (ch, tall) => {
  if (!CELLS[ch]) throw new Error(`no cell letter "${ch}"`);
  const rows = [...CELLS[ch]].map((d) => parseInt(d, 32).toString(2).padStart(5, "0")); const used = [0, 1, 2, 3, 4].filter((x) => rows.some((r) => r[x] === "1"));
  return rows.flatMap((r) => Array(tall).fill(r.slice(used[0], used.at(-1) + 1).replace(/./g, (b) => b.repeat(tall))));
};
/** A wall of equal cells that spells words: lit windows, LEDs, stadium cards, tiles, stitches, seats. lines: [{ words, row (from the top), tone, tall (1 = 7 cells high, 2 = 14), text }].
 *  rest(i, next) is the colour of an unlit cell; lift moves a lit cell forward; a word that does not fit is an error. The group's middle is 0,0. */
export const createCells = ({ cols, rows, pitch = [0.25, 0.3], geometry, material = new THREE.MeshBasicMaterial(), lines, rest = () => color("#1a2340", 0.5), sweep = 0.004, lift = 0, flash = 0.9, seed = 1, shadow = false }) => {
  const next = rng(seed); const total = cols * rows; const cells = Array.from({ length: total }, (_, i) => ({ word: null, tone: null, late: 0, rest: rest(i, next) }));
  for (const { words, row, tone, tall = 1, text = (w) => clean(w.text).toUpperCase() } of lines) {
    const shapes = words.map((w) => { const g = [...text(w)].map((ch) => bits(ch, tall)); return g[0].map((_, r) => g.map((x) => x[r]).join("0".repeat(tall))); });
    const wide = shapes.reduce((s, x) => s + x[0].length, 0) + (words.length - 1) * 3 * tall;
    if (wide > cols || row + 7 * tall > rows) throw new Error(`"${words.map(text).join(" ")}" needs ${wide} × ${7 * tall} cells from row ${row}; the wall has ${cols} × ${rows}`);
    let x = Math.floor((cols - wide) / 2);
    shapes.forEach((shape, k) => { shape.forEach((r, j) => [...r].forEach((b, i) => { if (b === "1") Object.assign(cells[(row + j) * cols + x + i], { word: words[k], tone: color(tone, 1), late: i * sweep }); })); x += shape[0].length + 3 * tall; });
  }
  const mesh = new THREE.InstancedMesh(geometry ?? new THREE.PlaneGeometry(pitch[0] * 0.72, pitch[1] * 0.72), material, total); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = shadow;
  const m = new THREE.Matrix4(), hue = new THREE.Color(); const at = (i) => [((i % cols) - (cols - 1) / 2) * pitch[0], ((rows - 1) / 2 - Math.floor(i / cols)) * pitch[1]];
  cells.forEach((c, i) => { mesh.setMatrixAt(i, m.makeTranslation(...at(i), 0)); mesh.setColorAt(i, c.rest); });
  return { mesh, wide: cols * pitch[0], tall: rows * pitch[1], rowAt: (row) => ((rows - 1) / 2 - row) * pitch[1], update: (t) => { cells.forEach((c, i) => { if (!c.word) return; const v = t - c.word.on - c.late + 0.05; const k = clamp(v / 0.06); mesh.setColorAt(i, hue.copy(c.rest).lerp(c.tone, k).multiplyScalar(k ? 1 + flash * hit(v, 0) : 1)); if (lift) mesh.setMatrixAt(i, m.makeTranslation(...at(i), lift * spring(v, 16, 0.4))); }); mesh.instanceColor.needsUpdate = true; if (lift) mesh.instanceMatrix.needsUpdate = true; } };
};

const GLYPHS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ'0123456789!?&-";
const [FW, FH, GX, GY, FLIP] = [0.64, 1, 0.05, 0.09, 0.062];
/** A split-flap board. lines: [{ words, row, tone }], centred; every flap rattles through a few letters and lands on the word. The board is `wide` × `tall` around 0,0; build your own frame round it. */
export const createFlaps = ({ cols, rows, font, lines, ink = "#ffe6b8", base = "#0b0b10", seed = 4, light = [-0.25, 0.75, 0.75] }) => {
  const next = rng(seed); const c = new OffscreenCanvas(1024, 1200).getContext("2d"); c.fillStyle = "#000"; c.fillRect(0, 0, 1024, 1200); c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `168px ${font}`; [...GLYPHS].forEach((ch, i) => c.fillText(ch, (i % 8) * 128 + 64, Math.floor(i / 8) * 200 + 106));
  const map = new THREE.CanvasTexture(c.canvas); map.anisotropy = 8;
  const cells = Array.from({ length: cols * rows }, () => ({ target: 0, word: null, late: 0, tone: color(ink), noise: Array.from({ length: 40 }, () => 1 + Math.floor(next() * 26)), idle: 1 + next() * 9 }));
  for (const { words, row, tone = ink } of lines) { const text = words.map((w) => clean(w.text).toUpperCase()); const wide = text.join(" ").length; if (wide > cols) throw new Error(`"${text.join(" ")}" is longer than ${cols} flaps`); let x = Math.floor((cols - wide) / 2); text.forEach((w, k) => { [...w].forEach((ch, j) => Object.assign(cells[row * cols + x + j], { target: Math.max(0, GLYPHS.indexOf(ch)), word: words[k], late: 0.05 + j * 0.012, tone: color(tone) })); x += w.length + 1; }); }
  const n = cells.length * 4; const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const [place, state, hue] = [4, 4, 3].map((k) => new Float32Array(n * k)); Object.entries({ place: [place, 4], state: [state, 4], hue: [hue, 3] }).forEach(([name, [data, k]]) => g.setAttribute(name, new THREE.InstancedBufferAttribute(data, k)));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: map }, sweep: { value: 0 }, base: { value: color(base) }, from: { value: new THREE.Vector3(...light).normalize() } }, // state: kind (0 upper, 1 lower, 2 falling front, 3 falling back), glyph, fall 0-1
    vertexShader: `attribute vec4 place; attribute vec4 state; attribute vec3 hue; uniform vec3 from; varying vec2 vUv; varying vec4 vState; varying float vLight; varying vec3 vAt; varying vec3 vHue; void main(){ float kind = state.x; vec2 p = vec2(position.x * ${FW.toFixed(2)}, position.y * 0.488 + 0.012); float a = kind < 0.5 ? 0.0 : kind < 1.5 ? 3.14159265 : state.z * 3.14159265;
      vec3 q = vec3(p.x, p.y * cos(a), p.y * sin(a) + (kind > 1.5 ? 0.012 : 0.0)); vec3 nrm = vec3(0.0, -sin(a), cos(a)) * (kind > 2.5 || (kind > 0.5 && kind < 1.5) ? -1.0 : 1.0); vUv = (kind > 2.5 || (kind > 0.5 && kind < 1.5)) ? vec2(position.x, 0.5 - position.y * 0.488 - 0.012) : vec2(position.x, 0.512 + position.y * 0.488);
      vState = state; vHue = hue; vLight = max(dot(nrm, from), 0.0); vAt = q + place.xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.0); }`,
    fragmentShader: `uniform sampler2D map; uniform float sweep; uniform vec3 base; varying vec2 vUv; varying vec4 vState; varying float vLight; varying vec3 vAt; varying vec3 vHue; void main(){ if (vState.x > 1.5 && ((vState.x < 2.5) != (vState.z < 0.5))) discard; vec2 e = abs(vUv - 0.5) * vec2(${FW.toFixed(2)}, 1.0); vec2 c = max(e - vec2(${(FW / 2 - 0.05).toFixed(3)}, 0.45), 0.0); if (length(c) > 0.05) discard;
      vec2 cell = vec2(mod(vState.y, 8.0), floor(vState.y / 8.0)); vec2 uv = vec2((cell.x + 0.5 + (vUv.x - 0.5) * 0.98) / 8.0, 1.0 - (cell.y + 1.0 - vUv.y) / 6.0); float inked = smoothstep(0.35, 0.65, texture2D(map, uv).r); float fold = smoothstep(0.0, 0.03, abs(vUv.y - 0.5)); float shadow = vState.x > 0.5 && vState.x < 1.5 ? mix(1.0, 0.35, sin(3.14159 * clamp(vState.z, 0.0, 1.0)) * smoothstep(0.1, 0.5, vUv.y)) : 1.0;
      float glow = exp(-pow((vAt.x + vAt.y * 0.35 - sweep) * 0.55, 2.0)); vec3 col = (base * (0.5 + vUv.y) * 2.0 + inked * vHue * 0.95) * (0.42 + 0.95 * vLight + 0.55 * glow) * fold * shadow + pow(vLight, 14.0) * 0.5 * vec3(0.10, 0.075, 0.05); gl_FragColor = vec4(col, 1.0); }` }));
  mesh.frustumCulled = false; const wide = cols * (FW + GX), tall = rows * (FH + GY);
  cells.forEach((x, i) => { for (let k = 0; k < 4; k += 1) { place.set([(i % cols) * (FW + GX) - wide / 2 + GX / 2, ((rows - 1) / 2 - Math.floor(i / cols)) * (FH + GY), 0, 0], (i * 4 + k) * 4); hue.set(x.tone.toArray(), (i * 4 + k) * 3); } });
  return { mesh, wide, tall, rowAt: (row) => ((rows - 1) / 2 - row) * (FH + GY), update: (t) => {
    cells.forEach((x, i) => { const at = x.word ? x.word.on + x.late : x.idle, flips = x.word ? 5 : 3, target = x.word ? x.target : 0; const p = (t - at) / FLIP + (x.word ? flips : 0); const s = Math.floor(p);
      const [now, after, fall] = p < 0 ? [0, 0, 1] : p >= flips ? [target, target, 1] : [s ? x.noise[s - 1] : 0, s === flips - 1 ? target : x.noise[s], p - s]; const drop = fall * fall * 0.35 + fall * 0.65; state.set([0, after, drop, 0, 1, now, drop, 0, 2, now, drop, 0, 3, after, drop, 0], i * 16); });
    g.attributes.state.needsUpdate = true; mesh.material.uniforms.sweep.value = mix(-wide, wide, (t * 0.33) % 1);
  } };
};

/** One paper or cloth flag per letter on a sagging string from a to b. tones: flag colours; ink(hex) picks the letter colour (default: dark or cream, whichever reads better). shape: "point", "swallow" or "square". */
export const createFlags = (word, { from: a, to: b, sag = 0.3, wide = 0.8, font, tones, ink = (hex) => { const c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > 0.19 ? "#1d1030" : "#fffaf0"; }, shape = "point", glow = 0.24, first = 0, string = "#6b4a3a", over = 0.72 }) => {
  const group = new THREE.Group(); const at = (u) => new THREE.Vector3(mix(a[0], b[0], u), mix(a[1], b[1], u) - Math.sin(u * Math.PI) * sag, mix(a[2], b[2], u)); const text = [...clean(word.text).toUpperCase()]; const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const h = wide * 1.32;
  group.add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 14 }, (_, i) => at(i / 13))), 40, 0.018, 6), plain(string)));
  const outline = { point: [[-0.5, 0], [0.5, 0], [0.5, -0.8], [0, -1], [-0.5, -0.8]], swallow: [[-0.5, 0], [0.5, 0], [0.5, -1], [0, -0.82], [-0.5, -1]], square: [[-0.5, 0], [0.5, 0], [0.5, -1], [-0.5, -1]] }[shape];
  const flags = text.map((ch, i) => { const hex = tones[(i + first) % tones.length]; const c = document.createElement("canvas"); c.width = 256; c.height = 338; const g = c.getContext("2d"); g.fillStyle = hex; g.fillRect(0, 0, 256, 338); g.fillStyle = "rgba(255,255,255,.08)"; for (let k = 0; k < 40; k += 1) g.fillRect(0, k * 9, 256, 1); g.fillStyle = ink(hex); g.textAlign = "center"; g.textBaseline = "middle"; g.font = `214px ${font}`; const m = g.measureText(ch); g.fillText(ch, 128, 142 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, 226); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x * wide, y * h))), { depth: 0.02, bevelEnabled: false }); const { uv, position: p } = geo.attributes; for (let k = 0; k < uv.count; k += 1) uv.setXY(k, p.getX(k) / wide + 0.5, 1 + p.getY(k) / h);
    const pivot = new THREE.Group(); pivot.position.copy(at(0.5 + ((i - (text.length - 1) / 2) * wide * 1.13) / long)); pivot.add(part(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: glow }))); group.add(pivot); return { pivot, late: (i / text.length) * Math.min(1, (word.end - word.start) * over), p: i * 0.8 + first }; });
  return { group, flags, update: (t, wind = 1) => flags.forEach(({ pivot, late, p }) => { const v = t - word.on - late + 0.05; const s = spring(v, 13, 0.32); pivot.visible = v > 0; pivot.rotation.set(mix(-2.5, 0, s) + Math.sin(t * 1.8 + p) * 0.13 * wind, Math.sin(t * 1.1 + p) * 0.06 * wind, Math.sin(t * 1.4 + p * 1.7) * 0.035 * wind); }) };
};
/** A sheet of cloth in the wind, uv 0-1, for writeOn or a painted map: flags, sails, laundry, a banner behind a plane. pinned: "left", "top" or "ends". */
export const createCloth = ({ wide, tall, material, pinned = "left", wave = 0.18, speed = 5, cells = [48, 20] }) => {
  material.side = THREE.DoubleSide; const g = new THREE.PlaneGeometry(wide, tall, ...cells); const p = g.attributes.position; const home = Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i)]);
  const free = { left: (u) => u, top: (_, v) => 1 - v, ends: (u) => Math.sin(u * Math.PI) }[pinned];
  return { mesh: part(g, material), update: (t) => { home.forEach(([x, y], i) => { const [u, v] = [x / wide + 0.5, y / tall + 0.5]; const k = wave * free(u, v); const a = u * 7 - t * speed; p.setXYZ(i, x, y + Math.sin(a * 0.7 + 1) * k * 0.4, (Math.sin(a) + 0.4 * Math.sin(a * 2.1 + v * 2)) * k); }); p.needsUpdate = true; g.computeVertexNormals(); } };
};
/** Paper that falls, turns and flashes. from: the second it starts to fall (it hangs still before that). */
export const createConfetti = (count, [w, h, d], { size = 0.09, fall = 1.1, seed = 4, tones = ["#ffd34d", "#ff5d7a", "#6fd8ff", "#ffffff"], geometry = new THREE.PlaneGeometry(1, 0.62), shine = 0.35 } = {}) => {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.35, metalness: shine }), count); mesh.frustumCulled = false; mesh.userData.air = true; const next = rng(seed);
  const all = Array.from({ length: count }, (_, i) => { mesh.setColorAt(i, new THREE.Color(tones[i % tones.length])); return { x: next() * w, y: next() * h, z: (next() - 0.5) * d, k: 0.6 + next() * 0.8, a: next() * 6, s: 3 + next() * 6 }; });
  const [m, q, e, one, at] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Vector3(), new THREE.Vector3()];
  return { mesh, update: (t, from = -99) => { all.forEach((b, i) => { const y = (((b.y - Math.max(0, t - from) * fall * b.k) % h) + h) % h; e.set(b.a + t * b.s, b.a * 2 + t * b.s * 0.7, t * 2 + b.a); m.compose(at.set(b.x - w / 2 + Math.sin(t * 1.7 + b.a) * 0.22, y, b.z), q.setFromEuler(e), one.setScalar(size * (0.7 + 0.6 * ((b.a * 7) % 1)))); mesh.setMatrixAt(i, m); }); mesh.instanceMatrix.needsUpdate = true; } };
};
