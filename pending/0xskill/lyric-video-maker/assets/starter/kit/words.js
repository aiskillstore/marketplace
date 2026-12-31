// Ways to make a word out of something. Every word object has text, start, end and `on`: `on` is the second it may be seen.
// Show a word by word.on and nothing else; take start for all that happens around it. check.mjs hides words one at a time through `on`.
import * as THREE from "three";
import { Font } from "three/addons/loaders/FontLoader.js";
import { TTFLoader } from "three/addons/loaders/TTFLoader.js";
import FILES from "../film/fonts.js";
import { FRAME, box, clamp, color, hit, mix, out, part, plain, rng, rod, span, spring } from "./base.js";

const bytes = (d) => d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength);
export const loadFonts = () => Promise.all(Object.entries(FILES).map(async ([name, data]) => document.fonts.add(await new FontFace(name, bytes(data)).load())));
const known = (name) => { if (!FILES[name]) throw new Error(`no font "${name}" in film/fonts.js (${Object.keys(FILES).join(", ")})`); return name; };
const solids = new Map();
const solid = (name) => solids.get(name) ?? solids.set(name, new Font(new TTFLoader().parse(bytes(FILES[known(name)])))).get(name);
/** The word without its punctuation. */
export const clean = (w) => w.replace(/[.,:;!?"“”()]/g, "");
/** Split words into rows that suit the picture: about 9 letters in 9:16, 13 in 1:1, 22 in 16:9. A long word gets its own row. */
export const rowsOf = (words, letters = FRAME.aspect < 0.8 ? 9 : FRAME.aspect < 1.3 ? 13 : 22) => words.reduce((rows, w) => { const row = rows.at(-1); if (row && row.map((x) => x.text).join(" ").length + 1 + w.text.length <= letters) return [...rows.slice(0, -1), [...row, w]]; return [...rows, [w]]; }, []);

/** Flat words for a surface, written stroke by stroke as they are sung: shape, soft shape and time of every point in one map.
 *  rows: [[word, …], …]; each row is fitted to `fit` of the width, never taller than `max` (in pixels of the map), and all rows together are made to fit the height. */
export const createWriting = ({ width = 1024, height = 1024, font, rows, upper = false, fit = 0.8, lead = 1.02, top = null, max = 400, soft = 14, align = "centre", shift = [], tilt = 0, ahead = 0.06, quick = 0.32, stroke = 0 }) => {
  known(font);
  const canvas = new OffscreenCanvas(width, height); const g = canvas.getContext("2d", { willReadFrequently: true });
  const rule = document.createElement("canvas").getContext("2d");
  const [when, seen] = [new Float32Array(width * height).fill(1e6), new Uint8ClampedArray(width * height)];
  const place = [];
  const say = (w) => (upper ? w.text.toUpperCase() : w.text);
  const wished = rows.map((row) => { rule.font = `100px ${font}`; return Math.min(max, (fit * width * 100) / rule.measureText(row.map(say).join(" ")).width); });
  const squeeze = Math.min(1, (height * 0.96 - (top ?? 0)) / wished.reduce((s, v) => s + v * lead, 0)); const sizes = wished.map((v) => v * squeeze); // all rows must fit
  let y = top ?? (height - sizes.reduce((s, v) => s + v * lead, 0)) / 2;
  rows.forEach((row, r) => {
    const size = sizes[r]; rule.font = `${size}px ${font}`;
    const wide = rule.measureText(row.map(say).join(" ")).width;
    let x = (align === "left" ? (width * (1 - fit)) / 2 : (width - wide) / 2) + (shift[r] ?? 0) * width;
    y += size * lead * 0.5;
    for (const word of row) {
      const w = rule.measureText(say(word)).width;
      const [from, last] = [word.on - ahead, word.on - ahead + Math.min(quick, Math.max(0.12, (word.end - word.start) * 0.8))];
      const [cx, cy] = [x + w / 2, y + Math.sin(tilt) * (x + w / 2 - width / 2)];
      g.clearRect(0, 0, width, height); g.save(); g.translate(cx, cy); g.rotate(tilt); g.font = `${size}px ${font}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = g.strokeStyle = "#fff"; g.lineWidth = stroke * size; g.lineJoin = "round"; if (stroke) g.strokeText(say(word), 0, 0); g.fillText(say(word), 0, 0); g.restore();
      const [x0, x1, y0, y1] = [Math.floor(cx - w / 2 - size * 0.2), Math.ceil(cx + w / 2 + size * 0.2), Math.floor(cy - size * 0.75), Math.ceil(cy + size * 0.75)].map((v, i) => clamp(v, 0, i < 2 ? width : height));
      if (x1 > x0 && y1 > y0) {
        const { data } = g.getImageData(x0, y0, x1 - x0, y1 - y0);
        for (let j = 0; j < y1 - y0; j += 1) for (let i = 0; i < x1 - x0; i += 1) {
          const a = data[(j * (x1 - x0) + i) * 4 + 3], at = (j + y0) * width + i + x0;
          if (a > seen[at]) seen[at] = a;
          const near = Math.abs(j + y0 - cy) < size * 0.5 && Math.abs(i + x0 - cx) < w / 2 + size * 0.08;
          if (a > 8 || (near && when[at] === 1e6)) when[at] = mix(from, last, clamp((i + x0 - (cx - w / 2)) / w + ((j + y0 - cy) / size) * 0.06));
        }
      }
      place.push({ word, x: (cx - w / 2) / width, wide: w / width, y: cy / height, size: size / height, from: word.start - ahead, last: word.start - ahead + last - from }); // for a hand that writes
      x += w + rule.measureText(" ").width;
    }
    y += size * lead * 0.5;
  });
  const image = g.createImageData(width, height);
  for (let i = 0; i < seen.length; i += 1) { image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = seen[i]; image.data[i * 4 + 3] = 255; }
  g.putImageData(image, 0, 0);
  const blur = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true }); blur.filter = `blur(${soft}px)`; blur.drawImage(canvas, 0, 0);
  const softened = blur.getImageData(0, 0, width, height).data;
  const data = new Float32Array(width * height * 4);
  for (let j = 0; j < height; j += 1) for (let i = 0; i < width; i += 1) { const [from, to] = [j * width + i, ((height - 1 - j) * width + i) * 4]; data[to] = seen[from] / 255; data[to + 1] = softened[from * 4] / 255; data[to + 2] = when[from]; data[to + 3] = 1; }
  const map = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  return { map, place };
};
/** Put a writing on any standard material that has uv 0-1. Combine: tint (paint of this colour), carve (depth, + in / - out), glow (light of this colour, power),
 *  wipe (true: the words are holes to look through; the material turns transparent), fresh (how much brighter a word is while it is new). Call set(t) every update. */
export const writeOn = (material, writing, { tint = null, cover = 1, carve = 0, glow = null, power = 2, wipe = false, fresh = 0.6, fade = 0.08 } = {}) => {
  const uniforms = { ink: { value: writing.map }, inkTime: { value: 0 } };
  const head = `uniform sampler2D ink; uniform float inkTime; varying vec2 vInk; vec4 inked(vec2 p){ vec4 w = texture2D(ink, p); float on = smoothstep(-0.001, ${fade.toFixed(3)}, inkTime - w.z); return vec4(smoothstep(0.35, 0.62, w.x) * on, w.y * on, on * exp(-max(inkTime - w.z, 0.0) * 5.0), w.x); }`;
  const vec = (hex, k = 1) => { const c = color(hex, k); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vInk;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvInk = uv;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${head}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\nvec4 inkNow = inked(vInk); ${tint ? `diffuseColor.rgb = mix(diffuseColor.rgb, ${vec(tint)}, inkNow.x * ${cover.toFixed(3)});` : ""} ${wipe ? `diffuseColor.a *= 1.0 - inkNow.x * ${cover.toFixed(3)};` : ""}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${carve ? `{ float h = -(inkNow.x * 0.5 + inkNow.y * 0.5) * ${carve.toFixed(4)}; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }` : ""}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${glow ? `totalEmissiveRadiance += ${vec(glow, power)} * inkNow.x * (1.0 + inkNow.z * ${fresh.toFixed(3)});` : ""}`);
  };
  if (wipe) material.transparent = true;
  material.customProgramCacheKey = () => JSON.stringify([tint, cover, carve, glow, power, wipe, fresh, fade]);
  return { set: (t) => { uniforms.inkTime.value = t; } };
};

/** Solid letters of one word, each its own mesh, feet at y = 0, centred, `size` tall. Wood, metal, ice, bread, foil balloons (depth .04, bevel .13, round 7). */
export const createLetters = (text, { font, size = 1, depth = 0.25, bevel = 0.03, round = 2, gap = 0.03, materials, curve = 8, mount = "board", drop, holder }) => {
  const f = solid(font); const group = new THREE.Group(); const letters = []; let x = 0;
  for (const char of text) {
    const glyph = f.data.glyphs[char]; if (!glyph && char !== " ") throw new Error(`font ${font} has no "${char}"`);
    const advance = ((glyph?.ha ?? f.data.glyphs.o.ha * 0.6) / f.data.resolution) * size;
    if (char !== " ") {
      const g = new THREE.ExtrudeGeometry(f.generateShapes(char, size), { depth: depth * size, curveSegments: curve, bevelEnabled: bevel > 0, bevelThickness: bevel * size, bevelSize: bevel * size * 0.8, bevelOffset: -bevel * size * 0.35, bevelSegments: round });
      g.translate(-advance / 2, 0, (-depth * size) / 2);
      const holder = new THREE.Group().add(part(g, materials)); holder.position.x = x + advance / 2; Object.assign(holder.userData, { char, size }); letters.push(holder); group.add(holder);
    }
    x += advance + gap * size;
  }
  letters.forEach((l) => { l.position.x -= (x - gap * size) / 2; l.userData.home = l.position.clone(); });
  hold(group, letters.map((l) => l.position.x), { mount, size, width: x - gap * size, back: (depth / 2 + bevel) * size, ink: [materials].flat()[0], drop, holder });
  return { group, letters, width: x - gap * size };
};
/** Solid words in rows, each row scaled to at most `wide`; the lowest row stands on y = 0. rows: [[word, …]] or left out (rowsOf). how: a way of `enter`, or (made, word, t) => … of your own. */
export const createRows = (words, { rows = rowsOf(words), wide = 6, size = 1.4, lead = 1.2, how = "pop", ...style }) => {
  const group = new THREE.Group(); let y = 0; const all = [];
  for (const row of [...rows].reverse()) {
    const own = row.map((word) => ({ word, made: createLetters(clean(word.text), { size, ...style }) })), space = size * 0.34; const long = own.reduce((sum, o) => sum + o.made.width, space * (own.length - 1)); const k = Math.min(1, wide / long); let x = (-long / 2) * k;
    for (const o of own) { o.made.group.scale.setScalar(k); o.made.group.position.set(x + (o.made.width * k) / 2, y, 0); x += (o.made.width + space) * k; group.add(o.made.group); }
    all.unshift(...own); y += size * k * lead;
  }
  return { group, words: all, tall: y, update: (t) => all.forEach(({ made, word }) => (typeof how === "function" ? how(made, word, t) : enter(made, word, t, how))) };
};
/** What holds a word up. It belongs to the place and is there before the word: "board" a panel behind it (light behind dark letters, dark behind light ones), "ledge" a shelf under it, "rail" two bars behind it, "posts" a stake from every letter `drop` down, "strings" a cord from every letter `drop` up. null: the word itself lies on, sticks to or leans against something of yours. */
const hold = (group, spots, { mount, size, width, back, ink, drop = size * 3, holder }) => {
  if (!mount) return; const thin = mount === "strings" || mount === "posts"; const bright = ink?.color ? 0.2126 * ink.color.r + 0.7152 * ink.color.g + 0.0722 * ink.color.b > 0.2 : true; const stuff = holder ?? plain(bright === thin ? "#f7efdf" : "#1d1a22", { roughness: 0.8 }); /* thin ones stand on the same ground as the letters */ const add = (geometry, at) => { const p = part(geometry, stuff, at); p.userData.holds = mount; group.add(p); };
  if (mount === "board") add(box(width + size * 0.4, size * 1.16, size * 0.09, size * 0.04), [0, size * 0.36, -back - size * 0.045]);
  else if (mount === "ledge") add(box(width + size * 0.4, size * 0.1, back * 2 + size * 0.3, size * 0.03), [0, size * -0.05, 0]);
  else if (mount === "rail") for (const y of [0.18, 0.55]) add(box(width + size * 0.2, size * 0.06, size * 0.06, size * 0.02), [0, size * y, -back - size * 0.03]);
  else if (mount === "posts") for (const x of spots) add(rod(size * 0.035, drop), [x, -drop / 2, 0]);
  else if (mount === "strings") for (const x of spots) add(rod(size * 0.022, drop), [x, size * 0.6 + drop / 2, -back]);
  else throw new Error(`mount "${mount}": board, ledge, rail, posts, strings or null`);
};
/** Move solid letters in, one after the other, on the word: "pop" (spring up), "drop" (fall from above), "rise" (out of the ground), "turn" (swing round). Returns 0-1 of the last one. */
export const enter = (made, word, t, how = "pop", { step = 0.03, lead = 0.05, far = 1.4 } = {}) => made.letters.map((l, i) => {
  const v = t - word.on + lead - i * step, s = spring(v, 15, 0.42), { home } = l.userData;
  l.visible = v > 0; l.position.copy(home); l.scale.setScalar(1); l.rotation.set(0, 0, 0);
  if (how === "pop") l.scale.setScalar(Math.max(0.001, s));
  if (how === "drop") { const fall = clamp(v / 0.11); l.position.y = home.y + far * (1 - fall * fall); const v2 = v - 0.11; if (v2 > 0) { const q = Math.exp(-v2 * 11) * Math.cos(v2 * 34); l.scale.set(1 + 0.16 * q, 1 - 0.2 * q, 1); } }
  if (how === "rise") l.position.y = home.y - far * (1 - s);
  if (how === "turn") l.rotation.y = (1 - s) * Math.PI * 0.75;
  return span(v, 0, 0.3);
}).at(-1);

const cache = new Map();
/** Points inside a text, for bulbs, sparks, birds, leaves. Units: the font is 1 tall, the middle is 0,0, capitals stand on y = `feet`. step: spacing (smaller = more points). */
export const sampleText = (text, { font, step = 9, jitter = 0.5 }) => {
  const key = [text, font, step, jitter].join(); if (cache.has(key)) return cache.get(key);
  const c = new OffscreenCanvas(1400, 320).getContext("2d", { willReadFrequently: true }); c.font = `220px ${known(font)}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff";
  const feet = -c.measureText("H").actualBoundingBoxDescent / 220; const wide = c.measureText(text).width, squeeze = Math.min(1, 1360 / wide); c.translate(700, 160); c.scale(squeeze, 1); c.fillText(text, 0, 0);
  const { data } = c.getImageData(0, 0, 1400, 320); const next = rng(text.length * 31 + (text.charCodeAt(0) || 1)); const points = [];
  for (let y = 4; y < 316; y += step) for (let x = 4; x < 1396; x += step) { const [px, py] = [x + (next() - 0.5) * step * jitter, y + (next() - 0.5) * step * jitter]; if (data[(Math.round(clamp(py, 0, 319)) * 1400 + Math.round(clamp(px, 0, 1399))) * 4 + 3] > 128) points.push([(px - 700) / 220, (160 - py) / 220]); }
  const made = { points, feet, wide: (wide * squeeze) / 220 }; cache.set(key, made); return made;
};
/** Light bulbs on the faces of solid letters: marquee signs. sign: [{ made, word }]; update(t, dim) chases and flashes. */
export const createBulbs = (group, signs, { font, step = 27, size = 0.034, tone = [1.6, 1.12, 0.5], front = 0.15, rest = 0.55 }) => {
  const bulbs = signs.flatMap(({ made, word }) => made.letters.flatMap((l) => { const { char, size: tall } = l.userData; const { points, feet } = sampleText(char, { font, step }); return points.map(([x, y]) => ({ l, tall, at: [x * tall, (y - feet) * tall, front * tall], word })); }));
  const glass = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 10, 8), new THREE.MeshBasicMaterial(), bulbs.length); glass.frustumCulled = false; group.add(glass);
  const [at, m, hue, s] = [new THREE.Vector3(), new THREE.Matrix4(), new THREE.Color(), new THREE.Vector3()];
  return { mesh: glass, update: (t, power = 1) => { group.updateMatrixWorld(true); const back = new THREE.Matrix4().copy(group.matrixWorld).invert(); bulbs.forEach((b, i) => { b.l.getWorldScale(s); at.set(...b.at).applyMatrix4(b.l.matrixWorld).applyMatrix4(back); const on = clamp((t - b.word.on + 0.05) / 0.05); const f = power * on * (rest + 0.4 + 1.2 * rest * (0.5 + 0.5 * Math.sin(i * 0.9 - t * 19)) + 2.2 * hit(t, b.word.on)); glass.setMatrixAt(i, m.makeScale(s.x * b.tall, s.x * b.tall, s.x * b.tall).setPosition(at)); glass.setColorAt(i, hue.setRGB(0.12 + tone[0] * f, 0.1 + tone[1] * f, 0.085 + tone[2] * f)); }); glass.instanceMatrix.needsUpdate = glass.instanceColor.needsUpdate = true; } };
};

const arc = (cx, cy, rx, ry, a, b, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const u = ((a + ((b - a) * i) / n) * Math.PI) / 180; return [cx + rx * Math.cos(u), cy + ry * Math.sin(u)]; });
// one-line letters, 1 tall: [width, stroke, stroke, …]. A tube, a rope or a line of icing has no outline to fill.
const LINES = {
  A: [0.7, [[0, 0], [0.35, 1], [0.7, 0]], [[0.13, 0.34], [0.57, 0.34]]], B: [0.6, [[0, 0.52], [0, 1], ...arc(0.32, 0.76, 0.25, 0.24, 90, -90, 12), [0, 0.52], [0, 0], ...arc(0.32, 0.26, 0.28, 0.26, -90, 90, 12)]], C: [0.7, arc(0.37, 0.5, 0.37, 0.5, 48, 312, 26)], D: [0.68, [[0, 0], [0, 1], ...arc(0.26, 0.5, 0.42, 0.5, 90, -90, 18), [0, 0]]],
  E: [0.56, [[0.56, 1], [0, 1], [0, 0], [0.56, 0]], [[0, 0.52], [0.46, 0.52]]], F: [0.54, [[0.54, 1], [0, 1], [0, 0]], [[0, 0.52], [0.44, 0.52]]], G: [0.72, [...arc(0.37, 0.5, 0.37, 0.5, 48, 360, 26).slice(0, -2), [0.72, 0.46], [0.42, 0.46]]], H: [0.64, [[0, 0], [0, 1]], [[0.64, 0], [0.64, 1]], [[0, 0.52], [0.64, 0.52]]], I: [0.06, [[0.03, 0], [0.03, 1]]],
  J: [0.5, [[0.5, 1], [0.5, 0.25], ...arc(0.25, 0.25, 0.25, 0.25, 0, -160, 14)]], K: [0.62, [[0, 0], [0, 1]], [[0.6, 1], [0, 0.42]], [[0.2, 0.6], [0.62, 0]]], L: [0.52, [[0, 1], [0, 0], [0.52, 0]]], M: [0.82, [[0, 0], [0.04, 1], [0.41, 0.3], [0.78, 1], [0.82, 0]]], N: [0.66, [[0, 0], [0, 1], [0.66, 0], [0.66, 1]]], O: [0.76, arc(0.38, 0.5, 0.38, 0.5, 96, 452, 34)],
  P: [0.6, [[0, 0], [0, 1], ...arc(0.32, 0.73, 0.28, 0.27, 90, -90, 12), [0, 0.46]]], Q: [0.76, arc(0.38, 0.5, 0.38, 0.5, 96, 452, 34), [[0.48, 0.24], [0.76, -0.06]]], R: [0.62, [[0, 0], [0, 1], ...arc(0.34, 0.73, 0.28, 0.27, 90, -90, 12), [0, 0.46]], [[0.3, 0.46], [0.62, 0]]], S: [0.58, [...arc(0.3, 0.745, 0.27, 0.255, 38, 265, 16), ...arc(0.29, 0.255, 0.29, 0.255, 88, -142, 16)]], T: [0.68, [[0, 1], [0.68, 1]], [[0.34, 1], [0.34, 0]]],
  U: [0.66, [[0, 1], [0, 0.33], ...arc(0.33, 0.33, 0.33, 0.33, 180, 360, 16), [0.66, 1]]], V: [0.68, [[0, 1], [0.34, 0], [0.68, 1]]], W: [0.96, [[0, 1], [0.24, 0], [0.48, 0.8], [0.72, 0], [0.96, 1]]], X: [0.64, [[0, 1], [0.64, 0]], [[0.64, 1], [0, 0]]], Y: [0.68, [[0, 1], [0.34, 0.48], [0.68, 1]], [[0.34, 0.48], [0.34, 0]]], Z: [0.6, [[0, 1], [0.6, 1], [0, 0], [0.6, 0]]],
  0: [0.66, arc(0.33, 0.5, 0.33, 0.5, 96, 452, 34)], 1: [0.24, [[0, 0.78], [0.2, 1], [0.2, 0]]], 2: [0.58, [...arc(0.29, 0.71, 0.29, 0.29, 165, -20, 16), [0, 0], [0.6, 0]]], 3: [0.58, [...arc(0.28, 0.76, 0.26, 0.24, 150, -80, 14), ...arc(0.28, 0.26, 0.3, 0.26, 80, -150, 16)]], 4: [0.62, [[0.46, 0], [0.46, 1], [0, 0.3], [0.62, 0.3]]], 5: [0.58, [[0.52, 1], [0.08, 1], [0.04, 0.58], ...arc(0.28, 0.33, 0.3, 0.32, 110, -145, 18)]], 6: [0.6, [[0.46, 1], [0.08, 0.52], ...arc(0.3, 0.3, 0.3, 0.3, 160, -200, 26)]], 7: [0.58, [[0, 1], [0.58, 1], [0.2, 0]]], 8: [0.58, arc(0.29, 0.76, 0.24, 0.24, -90, 270, 24), arc(0.29, 0.26, 0.29, 0.26, 90, 450, 26)], 9: [0.6, [...arc(0.3, 0.7, 0.3, 0.3, -20, 340, 26), [0.14, 0]]],
  "'": [0.08, [[0.05, 1], [0.02, 0.8]]], "-": [0.4, [[0, 0.5], [0.4, 0.5]]], "&": [0.74, [[0.74, 0], [0.16, 0.7], ...arc(0.33, 0.8, 0.18, 0.2, 200, -40, 14), [0.06, 0.36], ...arc(0.28, 0.24, 0.26, 0.24, 160, 330, 12), [0.72, 0.46]]], " ": [0.34],
};
class Bend extends THREE.Curve { // straight runs with rounded corners
  constructor(points, bend) { super(); this.path = new THREE.CurvePath(); const p = points.map(([x, y]) => new THREE.Vector3(x, y, 0)); let from = p[0]; for (let i = 1; i < p.length - 1; i += 1) { const [a, b] = [p[i].distanceTo(p[i - 1]), p[i].distanceTo(p[i + 1])]; const r = Math.min(bend, a * 0.45, b * 0.45); const [c, d] = [p[i].clone().lerp(p[i - 1], r / a), p[i].clone().lerp(p[i + 1], r / b)]; this.path.add(new THREE.LineCurve3(from, c)); this.path.add(new THREE.QuadraticBezierCurve3(c, p[i], d)); from = d; } this.path.add(new THREE.LineCurve3(from, p.at(-1))); }
  getPoint(u, target = new THREE.Vector3()) { return target.copy(this.path.getPoint(Math.min(0.99999, u))); }
}
/** A word bent from one line (A-Z 0-9 ' & -): neon, rope, wire, icing, toothpaste, a plane's smoke. Feet at y = 0, centred, 1 tall × size. grow(0-1) draws it along its strokes. */
export const createTubes = (text, { material, radius = 0.042, gap = 0.2, size = 1, bend = 0.09, ends = null }) => {
  const group = new THREE.Group(), inner = new THREE.Group(); let x = 0; const strokes = [];
  for (const ch of text.toUpperCase()) { if (!LINES[ch]) throw new Error(`no one-line letter "${ch}"`); const [w, ...lines] = LINES[ch]; lines.forEach((l) => strokes.push(l.map(([a, b]) => [a + x, b]))); x += w + gap; }
  const wide = x - gap;
  const tubes = strokes.map((s) => { const g = new THREE.TubeGeometry(new Bend(s, bend), Math.max(24, s.length * 5), radius, 10); const m = part(g, material); m.castShadow = true; inner.add(m); if (ends) for (const [ex, ey] of [s[0], s.at(-1)]) inner.add(part(new THREE.CylinderGeometry(radius * 1.35, radius * 1.35, 0.09, 10), ends, [ex, ey, 0])); return g; });
  inner.position.x = (-wide / 2) * size; inner.scale.setScalar(size); group.add(inner);
  return { group, width: wide * size, grow: (k) => tubes.forEach((g, i) => { const n = Math.round((g.index.count / 60) * clamp(k * tubes.length - i)) * 60; g.setDrawRange(0, n); }) };
};
/** A neon sign that catches as its word is sung: createTubes with glowing glass and a lamp. update(t); glow 0-1 for your own pattern. */
export const createNeon = (text, word, { tint, size = 1, power = 2.9, radius = 0.042, reach = 9, mount = "rail", drop, holder = plain("#8a90a2", { roughness: 0.5, metalness: 0.3 }) }) => {
  const glass = new THREE.MeshBasicMaterial({ color: 0 }); const made = createTubes(text, { material: glass, size, radius, ends: plain("#0d0e16", { roughness: 0.4, metalness: 0.5 }) }); made.group.traverse((o) => { if (o.material === glass) o.castShadow = o.receiveShadow = false; });
  hold(made.group, [], { mount, size, width: made.width, back: radius * size, drop, holder });
  const lamp = new THREE.PointLight(tint, 0, reach, 1.7); lamp.position.set(0, size * 0.5, 0.7); made.group.add(lamp);
  const [off, full] = [new THREE.Color("#23202e").multiplyScalar(0.5), new THREE.Color(tint).lerp(new THREE.Color("#ffffff"), 0.35).multiplyScalar(power)];
  const glow = (on) => { glass.color.copy(off).lerp(full, on); lamp.intensity = on * 3 * size; return on; };
  return { ...made, lamp, glow, update: (t) => { const v = t - word.on + 0.05; return glow(v < 0 ? 0 : v < 0.035 ? 1 : v < 0.06 ? 0.25 : v < 0.1 ? 1.15 : 1 + 0.35 * Math.exp(-v * 5)); } };
};

/** Small things that gather into words: sparks, birds, petals, fireflies, coins. plan: [{ word, text, font, at: [x, y, z], wide, tones, step }].
 *  from(point, next) says where one comes from; `over` is how far they burst past their place first; things: { geometry, material } for solid ones instead of dots. */
export const createSwarm = (plan, { from = (p) => [p[0] * 0.05, p[1], p[2]], over = 0, size = 0.08, take = 0.18, power = 2.4, twinkle = 0.28, additive = true, things = null, turn = 1, seed = 3, stay = 1e6 } = {}) => {
  const next = rng(seed);
  const bits = plan.flatMap(({ word, text, font, at, wide, tones, step = 9 }) => { const { points, wide: w } = sampleText(text, { font, step }); const s = wide / w; return points.map(([x, y]) => { const to = [at[0] + x * s, at[1] + y * s, at[2] ?? 0]; const a = next() * 6.28, r = over * (0.6 + next() * 0.8); return { word, to, from: from(to, next), past: [at[0] + Math.cos(a) * r * 1.2, at[1] + Math.sin(a) * r, (at[2] ?? 0) + (next() - 0.5) * over], hue: color(tones[Math.floor(next() * tones.length)], things ? 1 : power), k: 0.8 + next() * 0.45, p: next() * 6.28, late: next() * 0.05 }; }); });
  const dots = things ? null : createDots(bits.length, { additive, hard: 0.35 });
  const mesh = things ? new THREE.InstancedMesh(things.geometry, things.material, bits.length) : null;
  if (mesh) { mesh.frustumCulled = false; mesh.castShadow = true; bits.forEach((b, i) => mesh.setColorAt(i, b.hue)); }
  const [m, q, e, p, s] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Vector3(), new THREE.Vector3()];
  return { object: things ? mesh : dots.points, count: bits.length, update: (t) => {
    bits.forEach((b, i) => {
      const v = t - b.word.on + take * 0.6 - b.late; const live = v > 0 && v < stay;
      const [a, c] = over ? [out(v / (take * 0.6)), out((v - take * 0.1) / take)] : [0, out(v / take)];
      const at = b.to.map((to, n) => mix(over ? mix(b.from[n], b.past[n], a) : b.from[n], to, c));
      if (dots) { const w = 1 - twinkle + twinkle * Math.sin(t * 17 + b.p) + 1.4 * Math.exp(-Math.max(0, v) * 11); dots.set(i, ...at, live ? size * b.k * (1 + 0.6 * Math.exp(-v * 9)) : 0, b.hue.r * w, b.hue.g * w, b.hue.b * w, 1); }
      else { const spin = (1 - c) * 9 + turn * 0.25 * Math.sin(t * 2.3 + b.p); mesh.setMatrixAt(i, m.compose(p.set(...at), q.setFromEuler(e.set(spin + b.p * turn * 0.1, spin * 0.7, spin * 0.5 + b.p * turn * 0.12)), s.setScalar(live ? size * b.k : 0))); }
    });
    if (dots) dots.done(); else mesh.instanceMatrix.needsUpdate = true;
  } };
};
/** Soft dots: snow, sparks, dust, fireflies. set(i, x, y, z, size, r, g, b, a), then done(). */
export const createDots = (count, { additive = false, hard = 0 } = {}) => {
  const g = new THREE.BufferGeometry(); const [at, tone] = [new Float32Array(count * 4), new Float32Array(count * 4)];
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute("at", new THREE.BufferAttribute(at, 4)); g.setAttribute("tone", new THREE.BufferAttribute(tone, 4));
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { tall: FRAME, hard: { value: hard } }, vertexShader: "attribute vec4 at; attribute vec4 tone; varying vec4 vTone; uniform float tall; void main(){ vTone = tone; vec4 p = modelViewMatrix * vec4(at.xyz, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = at.w > 0.0 ? max(1.0, at.w * tall * projectionMatrix[1][1] / gl_Position.w) : 0.0; }", fragmentShader: "varying vec4 vTone; uniform float hard; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, hard, d) * vTone.a; if (a < 0.004) discard; gl_FragColor = vec4(vTone.rgb, a); }" });
  const points = new THREE.Points(g, material); points.frustumCulled = false;
  return { points, count, set: (i, x, y, z, size, r, gr, b, a = 1) => { at.set([x, y, z, size], i * 4); tone.set([r, gr, b, a], i * 4); }, done: () => { g.attributes.at.needsUpdate = g.attributes.tone.needsUpdate = true; } };
};
