// Does a word touch anything? The scene is built twice, once without the word: what differs between the two is the word.
import * as THREE from "three";

const REACH = 0.25; // of a letter's height: what is nearer than this holds it
const MOST = 60000; // triangles; larger things are taken as their box
const same = (a, b) => a.elements.every((v, i) => Math.abs(v - b.elements[i]) < 1e-4);
export const solid = (o) => (o.isMesh || o.isLine) && !o.userData.air && [o.material].flat().every((m) => m.depthWrite && m.blending !== THREE.AdditiveBlending && !(m.transparent && m.opacity < 0.35));
export const letterOf = (o) => { for (let p = o; p; p = p.parent) if (p.userData.char) return p; return null; };

/** World triangles of a mesh, or the boxes of its copies. */
const hull = (o) => {
  const box = new THREE.Box3(), at = o.geometry.getAttribute("position"), index = o.geometry.index; o.geometry.computeBoundingBox();
  if (o.isInstancedMesh) { const m = new THREE.Matrix4(); return { box: null, boxes: Array.from({ length: o.count }, (_, i) => { o.getMatrixAt(i, m); return o.geometry.boundingBox.clone().applyMatrix4(m).applyMatrix4(o.matrixWorld); }) }; }
  box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); const count = index?.count ?? at.count;
  if (o.isLine || count / 3 > MOST) return { box, boxes: [box] };
  let points = null; const corner = (i) => { points ??= Array.from({ length: at.count }, (_, k) => new THREE.Vector3().fromBufferAttribute(at, k).applyMatrix4(o.matrixWorld)); return points[index ? index.getX(i) : i]; };
  return { box, hits: (zone) => { const t = new THREE.Triangle(); for (let i = 0; i + 2 < count; i += 3) if (zone.intersectsTriangle(t.set(corner(i), corner(i + 1), corner(i + 2)))) return true; return false; } };
};
const meets = (zone, thing) => (thing.boxes ? thing.boxes.some((b) => zone.intersectsBox(b)) : zone.intersectsBox(thing.box) && thing.hits(zone));

/** The things that differ between a scene and the same scene without one word: [parts of the word, everything else]. */
const split = (full, bare) => {
  const own = [], rest = [];
  const walk = (a, b, mine) => { if (!a.visible) return; const is = mine || !b?.visible || !same(a.matrix, b.matrix); if (a.geometry) (is ? own : rest).push(a); a.children.forEach((c, k) => walk(c, b?.children[k], is)); };
  full.children.forEach((c, k) => walk(c, bare.children[k], false)); return [own, rest];
};
/** The parts that make the word itself: its letters if the kit made them, or else the pieces it is laid with. Not what moves or lights up along with it. */
export const ownParts = (full, bare) => { const own = split(full, bare)[0], letters = own.filter(letterOf); return letters.length ? letters : own.filter((o) => o.isInstancedMesh); };

/** { letters, held }: how many solid letters the word has, and how many of them rest on, hang from or stick to something. Words that are painted, lit or made of many small things have none. */
export const touching = (full, bare) => {
  const [own, rest] = split(full, bare).map((list) => list.filter(solid));
  if (own.some((o) => o.isInstancedMesh)) return { letters: 0, held: 0 };
  const zone = (o) => { const box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3()); return box.expandByScalar(Math.max(size.y, Math.min(size.x, size.z)) * REACH); };
  const things = rest.map(hull); const helpers = own.filter((o) => !letterOf(o)).map((o) => ({ zone: zone(o), hull: hull(o), held: false }));
  for (let grew = true; grew;) { grew = false; for (const h of helpers) if (!h.held && (things.some((x) => meets(h.zone, x)) || helpers.some((x) => x.held && meets(h.zone, x.hull)))) { h.held = true; grew = true; } } // a cord that came with the word holds it, if something holds the cord
  const letters = [...new Set(own.map(letterOf).filter(Boolean))].map(zone); const holding = [...things, ...helpers.filter((h) => h.held).map((h) => h.hull)];
  return letters.length ? { letters: letters.length, held: letters.filter((z) => holding.some((x) => meets(z, x))).length } : { letters: helpers.length, held: helpers.filter((h) => h.held).length };
};
