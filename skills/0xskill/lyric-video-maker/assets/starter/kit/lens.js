// One frame is the average of many renders, each from a slightly different point of the lens, moment, sun and sky.
// That gives real depth of field, motion blur, soft shadows and shaded corners: a scene that looks photographed.
import * as THREE from "three";

const VERTEX = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const DITHER = "float dither(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }";
const LEVELS = 6;
/** Local curves at work at the same time (see `clarity` in film.js). */
export const SPOTS = 8;
const van = (i, base) => { let [f, r, n] = [1, 0, i + 1]; while (n > 0) { f /= base; r += f * (n % base); n = Math.floor(n / base); } return r; };

export const createLens = (renderer, scene, camera, drift) => {
  const page = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  page.frustumCulled = false;
  const paper = new THREE.Scene().add(page);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (fragmentShader, names, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms: Object.fromEntries(names.map((name) => [name, { value: null }])), depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  const add = pass("uniform sampler2D map; uniform float share; varying vec2 vUv; void main(){ vec3 c = texture2D(map, vUv).rgb; float m = max(max(c.r, c.g), c.b); if (!(m < 60000.0)) { c = vec3(0.0); m = 0.0; } gl_FragColor = vec4(c * min(1.0, 14.0 / max(m, 0.001)) * share, 1.0); }", ["map", "share"], { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  const down = pass("uniform sampler2D map; uniform vec2 texel; uniform float cut; varying vec2 vUv; vec3 tap(vec2 o){ return texture2D(map, vUv + o * texel).rgb; } void main(){ vec3 c = tap(vec2(0.0)) * 0.25 + (tap(vec2(-1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0))) * 0.1875; float p = max(max(c.r, c.g), c.b); if (cut > 0.0) c *= max(p - cut, 0.0) / max(p, 0.0001); gl_FragColor = vec4(c, 1.0); }", ["map", "texel", "cut"]);
  const up = pass("uniform sampler2D map; uniform sampler2D under; uniform vec2 texel; varying vec2 vUv; void main(){ vec3 c = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture2D(map, vUv + vec2(x, y) * texel).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) / 16.0; gl_FragColor = vec4(texture2D(under, vUv).rgb + c, 1.0); }", ["map", "under", "texel"]);
  const finish = pass(`uniform sampler2D map; uniform sampler2D bloom; uniform float glow; uniform float exposure; uniform float contrast; uniform float colour; uniform float edge; uniform float grain; uniform float seed; uniform vec3 shadows; uniform vec3 lights; uniform float flash; uniform vec4 spots[${SPOTS}]; uniform vec3 bends[${SPOTS}]; uniform float wide; varying vec2 vUv; ${DITHER}
    vec3 curve(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main(){
      vec3 c = (texture2D(map, vUv).rgb + texture2D(bloom, vUv).rgb * glow) * exposure;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, colour), 0.0);
      c *= mix(shadows, lights, smoothstep(0.02, 0.6, l));
      c = pow(c / 0.3, vec3(contrast)) * 0.3; c *= 1.0 - edge * smoothstep(0.35, 0.95, length((vUv - 0.5) * vec2(0.86, 1.0)) * 1.3);
      c = mix(curve(c * (1.0 + 7.0 * flash)), vec3(1.0, 0.985, 0.95), flash * flash);
      // what a photographer does by hand: around a word that is hard to read, light parts lighter and dark parts darker
      float seen = dot(c, vec3(0.2126, 0.7152, 0.0722)), push = 0.0;
      for (int i = 0; i < ${SPOTS}; i++) { if (bends[i].z <= 0.0) continue; vec2 d = max(abs(vUv - spots[i].xy) - spots[i].zw, 0.0) * vec2(wide, 1.0); float m = bends[i].z * (1.0 - smoothstep(0.0, 0.16, length(d))); float p = m * (bends[i].y - 1.0) * log(max(seen, 0.0005) / bends[i].x); if (abs(p) > abs(push)) push = p; }
      c = min(c * exp(push), 1.0);
      c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      gl_FragColor = vec4(c + (dither(gl_FragCoord.xy + seed * 61.0) - 0.5) * grain, 1.0);
    }`, ["map", "bloom", "glow", "exposure", "contrast", "colour", "edge", "grain", "seed", "shadows", "lights", "flash", "spots", "bends", "wide"]);
  Object.assign(finish.uniforms, { spots: { value: Array.from({ length: SPOTS }, () => new THREE.Vector4()) }, bends: { value: Array.from({ length: SPOTS }, () => new THREE.Vector3()) } });
  const target = (type, depth = false) => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: depth });
  const raw = target(THREE.HalfFloatType, true);
  const total = target(THREE.FloatType);
  const downs = Array.from({ length: LEVELS }, () => target(THREE.HalfFloatType));
  const ups = Array.from({ length: LEVELS - 1 }, () => target(THREE.HalfFloatType));
  renderer.getContext().getExtension("EXT_float_blend");
  const size = new THREE.Vector2();
  const fit = () => {
    renderer.getDrawingBufferSize(size);
    if (raw.width === size.x && raw.height === size.y) return;
    raw.setSize(size.x, size.y);
    total.setSize(size.x, size.y);
    downs.forEach((map, i) => map.setSize(size.x >> (i + 1), size.y >> (i + 1)));
    ups.forEach((map, i) => map.setSize(downs[i].width, downs[i].height));
  };
  const draw = (material, values, to) => {
    for (const [name, value] of Object.entries(values)) material.uniforms[name].value = value;
    page.material = material;
    renderer.setRenderTarget(to);
    renderer.render(paper, flat);
  };
  const texel = (map) => new THREE.Vector2(1 / map.width, 1 / map.height);
  const [right, above] = [new THREE.Vector3(), new THREE.Vector3()];

  /** pose(k, rays) sets the world up for moment k (0-1) of the frame and returns { focus, aperture, grade, frame }. curves: [{ box, pivot, power, weight }], boxes as parts of the picture from the top left. */
  const frame = (pose, samples, seed, curves = []) => {
    fit();
    finish.uniforms.wide.value = size.x / size.y;
    for (let i = 0; i < SPOTS; i += 1) { const c = curves[i]; finish.uniforms.bends.value[i].set(c?.pivot ?? 1, c?.power ?? 1, c?.weight ?? 0); if (c) { const [x0, y0, x1, y1] = c.box; finish.uniforms.spots.value[i].set((x0 + x1) / 2, 1 - (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2); } }
    renderer.setRenderTarget(total);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    let grade = null;
    for (let i = 0; i < samples; i += 1) {
      const pick = (a) => (i * a + 1) % samples;
      const [d, s] = [pick(7), pick(5)];
      const set = pose((i + 0.5) / samples, {
        dome: [Math.sqrt(1 - ((d + 0.5) / samples) ** 2) * Math.cos(d * 2.39996), (d + 0.5) / samples, Math.sqrt(1 - ((d + 0.5) / samples) ** 2) * Math.sin(d * 2.39996)],
        sun: [Math.sqrt((s + 0.5) / samples) * Math.cos(s * 2.39996), Math.sqrt((s + 0.5) / samples) * Math.sin(s * 2.39996)],
      });
      grade = set.grade ?? {};
      const lens = pick(11);
      const radius = (set.aperture ?? 0.08) * Math.sqrt((lens + 0.5) / samples);
      const [lx, ly] = [radius * Math.cos(lens * 2.39996), radius * Math.sin(lens * 2.39996)];
      camera.updateMatrixWorld();
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      above.setFromMatrixColumn(camera.matrixWorld, 1);
      drift.set(0, 0, 0).addScaledVector(right, lx / set.focus).addScaledVector(above, ly / set.focus);
      camera.position.addScaledVector(right, lx).addScaledVector(above, ly);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      const m = camera.projectionMatrix.elements; const [zoom, dx, dy] = set.frame; m[0] *= zoom; m[5] *= zoom; m[8] -= dx * 2; m[9] -= dy * 2; // the point looked at sits in the middle of the free part of the picture
      m[8] += (-m[0] * lx) / set.focus + ((van(i, 2) - 0.5) * 2) / size.x;
      m[9] += (-m[5] * ly) / set.focus + ((van(i, 3) - 0.5) * 2) / size.y;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.setRenderTarget(raw);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.autoClear = false;
      draw(add, { map: raw.texture, share: 1 / samples }, total);
      renderer.autoClear = true;
    }
    downs.forEach((map, i) => draw(down, { map: (i ? downs[i - 1] : total).texture, texel: texel(i ? downs[i - 1] : total), cut: i ? 0 : grade.cut ?? 0.85 }, map));
    for (let i = LEVELS - 2; i >= 0; i -= 1) { const from = i === LEVELS - 2 ? downs[LEVELS - 1] : ups[i + 1]; draw(up, { map: from.texture, under: downs[i].texture, texel: texel(from) }, ups[i]); }
    draw(finish, { map: total.texture, bloom: ups[0].texture, glow: 0.07, exposure: 1, contrast: 1.08, colour: 1.1, edge: 0.35, grain: 0.028, shadows: new THREE.Color(1, 1, 1), lights: new THREE.Color(1, 1, 1), flash: 0, seed, ...Object.fromEntries(Object.entries(grade).filter(([name]) => name !== "cut")) }, null);
  };
  return { frame };
};
