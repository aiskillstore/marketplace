// Does anything lie across a word? The scene is drawn once more in numbers: which thing is at every pixel, and how near it is.
import * as THREE from "three";
import { ownParts, solid } from "./touch.js";

const NEARER = 1.0015, FLAT = 1.0002; // nearer by this much is before the word; on a flat sheet a thin ring counts too
const vertexShader = "varying float vFar; void main(){ vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\nvec4 v = modelViewMatrix * p; vFar = -v.z; gl_Position = projectionMatrix * v; }";
const fragmentShader = "varying float vFar; uniform float id; void main(){ gl_FragColor = vec4(id, 1.0 / vFar, 0.0, 1.0); }";
const cutOut = (o) => o.geometry.isInstancedBufferGeometry || [o.material].flat().some((m) => m.transparent && (m.map || m.alphaMap || m.isShaderMaterial)); // its shape is in a picture, not in its geometry

/** [id, 1 / distance] of every pixel, from the bottom row up. ids: Map(object → number); others are not drawn. */
const numbers = (renderer, scene, camera, group, ids, w, h) => {
  const before = new Map(), target = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  group.traverse((o) => { if (!o.isMesh && !o.isLine && !o.isPoints) return; before.set(o, [o.material, o.layers.mask]); const id = ids.get(o); if (id) o.material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { id: { value: id } }, side: THREE.DoubleSide }); else o.layers.mask = 0; });
  renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera);
  const data = new Float32Array(w * h * 4); renderer.readRenderTargetPixels(target, 0, 0, w, h, data); renderer.setRenderTarget(null); target.dispose();
  for (const [o, [material, mask]] of before) { if (o.material !== material) o.material.dispose(); o.material = material; o.layers.mask = mask; }
  return data;
};
/** Is a pixel in the thick of the word? Loose pieces that fly about it do not count. */
const thick = (data, w, h) => {
  const r = Math.round(h * 0.012), sum = new Float32Array((w + 1) * (h + 1)); for (let y = 0; y < h; y += 1) for (let x = 0, row = 0; x < w; x += 1) { row += data[(y * w + x) * 4] ? 1 : 0; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; }
  return (i) => { const x = i % w, y = Math.floor(i / w), [a, b, c, d] = [Math.max(0, x - r), Math.min(w, x + r + 1), Math.max(0, y - r) * (w + 1), Math.min(h, y + r + 1) * (w + 1)]; return sum[d + b] - sum[d + a] - sum[c + b] + sum[c + a] > (2 * r + 1) ** 2 * 0.3; };
};
/** The plane 1 / distance = a + b x + c y through some pixels: flat things are flat in this measure. */
const plane = (pixels, data, w) => {
  const s = new Float64Array(9); for (const i of pixels) { const [x, y, z] = [i % w, Math.floor(i / w), data[i * 4 + 1]]; [1, x, y, x * x, x * y, y * y, z, x * z, y * z].forEach((v, k) => { s[k] += v; }); }
  const m = new THREE.Matrix3().set(s[0], s[1], s[2], s[1], s[3], s[4], s[2], s[4], s[5]); if (Math.abs(m.determinant()) < 1e-6) return () => s[6] / s[0];
  const v = new THREE.Vector3(s[6], s[7], s[8]).applyMatrix3(m.invert()); return (i) => v.x + v.y * (i % w) + v.z * Math.floor(i / w);
};
/** { share, x, y, what }: the part of a word that something else hides, and where. The camera stands as it was for the last picture. mask, field: the word's pixels, and the same with its gaps filled (measure.js). */
export const covering = ({ renderer, scene, camera, full, bare, mask, field, w, h }) => {
  const own = ownParts(full, bare), things = []; full.traverseVisible((o) => { if (solid(o) && !cutOut(o)) things.push(o); });
  const ids = new Map(things.map((o, k) => [o, k + 1])), mine = new Set(own.map((o) => ids.get(o)).filter(Boolean));
  if (own.length && !mine.size) return { share: 0 }; // glows: nothing to stand before
  const all = numbers(renderer, scene, camera, full, ids, w, h); let hidden = [], total = 0;
  if (mine.size) { // solid letters: drawn alone they show what should be seen
    const alone = numbers(renderer, scene, camera, full, new Map([...ids].filter(([, id]) => mine.has(id))), w, h), inside = own.some((o) => o.isInstancedMesh) ? thick(alone, w, h) : () => true;
    for (let i = 0; i < w * h; i += 1) if (alone[i * 4] && inside(i)) { total += 1; if (!mine.has(all[i * 4]) && all[i * 4 + 1] > alone[i * 4 + 1] * NEARER) hidden.push(i); }
  } else { // written on a surface: what is nearer than the surface, inside the outline of the word
    const count = new Map(); let sum = 0; for (let i = 0; i < mask.length; i += 1) if (mask[i]) { count.set(all[i * 4], (count.get(all[i * 4]) ?? 0) + 1); sum += 1; }
    const carrier = [...count].filter(([id]) => id).sort((a, b) => b[1] - a[1])[0]; if (!carrier || carrier[1] < sum * 0.4) return { share: 0 };
    const on = []; for (let i = 0; i < mask.length; i += 1) if (field[i] && all[i * 4] === carrier[0]) on.push(i);
    const near = plane(on, all, w); total = sum; const off = on.map((i) => Math.abs(all[i * 4 + 1] / near(i) - 1)).sort((a, b) => a - b)[Math.floor(on.length * 0.95)] ?? 0; const nearer = Math.max(FLAT, 1 + off * 3);
    for (let i = 0; i < mask.length; i += 1) if (field[i] && !mask[i] && all[i * 4] && all[i * 4] !== carrier[0] && all[i * 4 + 1] > near(i) * nearer) hidden.push(i);
  }
  if (!hidden.length) return { share: 0 };
  const main = [...hidden.reduce((m, i) => m.set(all[i * 4], (m.get(all[i * 4]) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0][0]; hidden = hidden.filter((i) => all[i * 4] === main); const thing = things[main - 1];
  const middle = (f) => hidden.reduce((s, i) => s + f(i), 0) / hidden.length;
  return { share: hidden.length / total, x: middle((i) => i % w) / w, y: 1 - middle((i) => Math.floor(i / w)) / h, what: `${thing.name || thing.geometry.type.replace("Geometry", "").toLowerCase()}${thing.material.color ? ` #${thing.material.color.getHexString()}` : ""}` };
};
