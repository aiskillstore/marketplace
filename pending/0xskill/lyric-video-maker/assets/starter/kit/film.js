// Which place is on screen when, and one frame of it. __FILM__.frame(t, samples) knows nothing of the clock on the wall.
import * as THREE from "three";
import film from "../film/film.js";
import data from "../song/words.json";
import curves from "../film/clarity.json";
import { AIR, FRAME, clamp, mix, ramp, span } from "./base.js";
import { covering } from "./cover.js";
import { SPOTS, createLens } from "./lens.js";
import { apart, compare, greys, pullApart, thumb } from "./measure.js";
import { touching } from "./touch.js";
import { loadFonts } from "./words.js";

const FPS = 30, NEVER = 1e5, KEEP = 3, TITLE = -1;
/** What stays free of an app's buttons and captions: left, right, top, bottom. */
const SAFE = { "9:16": [0.05, 0.12, 0.10, 0.18], "16:9": [0.05, 0.05, 0.07, 0.09], "1:1": [0.06, 0.06, 0.07, 0.09] }[film.aspect];
const LEAST = { "9:16": 0.032, "16:9": 0.04, "1:1": 0.036 }[film.aspect]; // lowest word, as a part of the picture height
const CLEAR = 5.4; // contrast that a local curve aims at
const SIZES = { "9:16": 1920, "16:9": 1080, "1:1": 1080 }; // height of the finished film
window.__FILM__ = {};

const song = { duration: data.duration, beat: data.beat, first: data.first,
  /** 0-1: how loud the song is at t. */
  level: (t) => { const x = clamp(t / 0.05, 0, data.level.length - 1), i = Math.floor(x); return mix(data.level[i], data.level[Math.min(i + 1, data.level.length - 1)], x - i); },
  /** 1 on every beat (or every n-th), falling off until the next. */
  pulse: (t, every = 1, speed = 7) => { const b = data.beat * every; return Math.exp(-((((t - data.first) % b) + b) % b) * speed); } };
const words = data.words.map((w) => ({ ...w, text: w.w, on: w.start }));

/** The name of the song, for the first shot: words like the others, there from the start. */
const title = (film.title ?? "").split(/\s+/).filter(Boolean).map((text) => ({ i: TITLE, w: text, text, line: TITLE, start: 0, end: words[0].start, on: 0 }));

const plan = () => {
  if (!film.shots?.length) throw new Error("film/film.js has no shots yet");
  const shots = film.shots.map((s, i) => { const own = words.filter((w) => (s.lines ? s.lines.includes(w.line) : s.words ? w.i >= s.words[0] && w.i <= s.words[1] : false)); if (typeof s.scene !== "function") throw new Error(`shot "${s.name}" has no scene function`); if ((s.lines || s.words) && !own.length) throw new Error(`shot "${s.name}": no such words`); if (!own.length && s.from === undefined && i) throw new Error(`shot "${s.name}" has neither words nor from`); return { ...s, words: own, from: i ? s.from ?? own[0].start - (s.early ?? 0.1) : 0 }; });
  const seen = shots.flatMap((s) => s.words.map((w) => w.i)); const lost = words.filter((w) => !seen.includes(w.i));
  if (lost.length) throw new Error(`these words are in no shot: ${lost.map((w) => `${w.i} ${w.w}`).slice(0, 12).join(", ")}`);
  if (new Set(seen).size !== seen.length) throw new Error("a word is in two shots");
  if (new Set(shots.map((s) => s.name)).size !== shots.length) throw new Error("two shots have the same name");
  return shots.map((s, i) => { const to = shots[i + 1]?.from ?? data.duration; if (to - s.from < 0.2) throw new Error(`shot "${s.name}" lasts ${(to - s.from).toFixed(2)} s; are the shots in the order of the song?`); return { ...s, to }; });
};
const drop = (group) => group.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material ?? []].flat()) { for (const v of [...Object.values(m), ...Object.values(m.uniforms ?? {}).map((u) => u.value)]) if (v?.isTexture) v.dispose(); m.dispose(); } o.shadow?.dispose?.(); });

const build = async () => {
  const canvas = document.getElementById("film"); const [w, h] = [canvas.width, canvas.height];
  Object.assign(FRAME, { value: h / 2, aspect: w / h, wide: 1 - SAFE[0] - SAFE[1], tall: 1 - SAFE[2] - SAFE[3] });
  const middle = [(SAFE[0] - SAFE[1]) / 2, (SAFE[3] - SAFE[2]) / 2];
  await loadFonts();
  const shots = plan();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
  Object.assign(renderer, { toneMapping: THREE.NoToneMapping, outputColorSpace: THREE.LinearSRGBColorSpace }); renderer.setPixelRatio(1); renderer.setSize(w, h, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 400), lens = createLens(renderer, scene, camera, AIR.drift.value);
  const create = (s, hidden) => { const less = (list) => list.map((x) => (x.i === hidden ? { ...x, on: NEVER } : x)); const own = less(s.words); const lines = [...new Set(own.map((x) => x.line))].map((n) => own.filter((x) => x.line === n)); const made = s.scene({ words: own, lines, from: s.from, to: s.to, song, renderer, take: s.take ?? 1, title: s === shots[0] ? less(title) : [] }); if (!made?.group || !made.update) throw new Error(`the scene of shot "${s.name}" must return { group, update }`); scene.add(made.group); return made; };
  const live = new Map();
  const get = (s) => { if (!live.has(s)) { live.set(s, create(s)); if (live.size > KEEP) { const old = [...live.keys()][0]; const m = live.get(old); live.delete(old); scene.remove(m.group); drop(m.group); } } return live.get(s); };
  const shotAt = (t) => shots.findLast((s) => t >= s.from - 1e-4) ?? shots[0];
  /** Words that are hard to read have a local curve: `clarity` holds where the word is at two moments, and the curve. check.mjs finds them; film/clarity.json keeps them. */
  const clarity = { ...curves };
  const curvesAt = (t, shot) => [...(shot === shots[0] ? title.slice(0, 1) : []), ...shot.words].flatMap((w) => { const c = clarity[w.i]; if (!c) return []; const k = span(t, c.at[0], c.at[1]); const weight = ramp(t, w.start - 0.3, w.start - 0.02) * (1 - ramp(t, c.at[1] + 0.2, c.at[1] + 0.7)); return weight > 0 ? [{ box: c.boxes[0].map((v, n) => mix(v, c.boxes[1][n], k)), pivot: c.pivot, power: c.power, weight }] : []; }).slice(-SPOTS);
  const draw = (t, samples, shot, made) => {
    for (const o of scene.children) o.visible = o === made.group;
    lens.frame((k, rays) => { const set = made.update(Math.min(Math.max(t + ((k - 0.5) * 0.5) / FPS, shot.from), shot.to), rays, camera); if (!(set?.focus > 0)) throw new Error(`shot "${shot.name}": update must return { focus, aperture, grade }`); camera.getWorldDirection(AIR.forward.value); const [zoom, dx, dy] = shot.frame ?? [1, 0, 0]; return { ...set, frame: [zoom, middle[0] + dx, middle[1] + dy] }; }, samples, Math.round(t * FPS) % 97, curvesAt(t, shot));
  };
  const frame = (t, samples) => { const s = shotAt(t); draw(t, samples, s, get(s)); };
  const gl = renderer.getContext();
  const pixels = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); const p = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  /** One word, found by drawing the picture with and without it: when it shows, where, how large, how clear. */
  const word = (i, samples = 4) => {
    const named = i === TITLE, s = named ? shots[0] : shots.find((x) => x.words.some((q) => q.i === i)), me = named ? { ...title[0], w: film.title } : words[i]; const [full, bare] = [get(s), create(s, i)];
    const at = (t) => { draw(t, samples, s, full); const a = pixels(); draw(t, samples, s, bare); return compare(a, pixels(), w, h, h / SIZES[film.aspect]); };
    delete clarity[i];
    const soon = me.start + (named ? 0.7 : 0.12), late = named ? 0.9 : Math.max(Math.min(s.to - 0.08, Math.max(me.start + 0.17, Math.min(me.end, me.start + 0.35))), me.start + 0.02);
    let best; const [before, first] = [me.start - 0.3 > s.from ? at(me.start - 0.3) : null, at(Math.min(soon, s.to - 0.03))]; best = at(late);
    const touch = best.box ? touching(full.group, bare.group) : null, raw = best.contrast;
    const last = s.words.findLast((x) => x.line === me.line), over = last && Math.min(last.start + 0.25, s.to - 0.05); const then = over > late + 0.1 ? at(over) : best, rest = then.box; // is it still there when its line is over?
    const hiding = (time, seen) => { if (!seen.box) return { share: 0 }; draw(time, 1, s, full); return covering({ renderer, scene, camera, full: full.group, bare: bare.group, mask: seen.mask, field: seen.field, w, h }); };
    const [now, later] = [hiding(late, best), then === best ? null : hiding(over, then)]; const cover = later && later.share > now.share ? { ...later, at: over } : { ...now, at: late };
    const leaves = best.box && last && last.i !== i && (!rest || rest.some((v, n) => (n < 2 ? v < 0.004 : v > 0.996))) ? { whole: !rest, word: last.w } : null;
    if (best.box && best.contrast < CLEAR) { // draw it clearer: a local curve, tried on the picture itself
      const later = Math.max(Math.min(s.to - 0.05, me.start + 1.4), late + 0.01); const boxes = [best.box, at(later).box ?? best.box]; const { letter, ground } = best;
      for (const goal of [CLEAR, 6.4, 7.6]) { const curve = pullApart(letter, ground, goal); if (!curve) break; clarity[i] = { boxes, at: [late, later], pivot: curve[0], power: curve[1] }; best = at(late); if (best.contrast >= CLEAR) break; }
      if (!clarity[i] || best.contrast < raw) { delete clarity[i]; best = at(late); }
    }
    scene.remove(bare.group); drop(bare.group);
    const same = first.box && best.box ? Math.min(...[[0, 2], [1, 3]].map(([p, q]) => { const [a, b] = [first.box, best.box].map((x) => x[q] - x[p]); return Math.min(a / b, b / a); })) : 0; // still scattered, or not all there yet
    return { i, w: me.w, line: me.line, shot: s.name, start: me.start, seen: Math.max(0, s.to - me.start), before: before && best.area ? before.area / best.area : 0, first: best.area ? first.area / best.area : 0, same, area: best.area, box: best.box, contrast: best.contrast, raw, letter: best.letter, ground: best.ground, touch, cover, leaves, at: late };
  };
  /** What holds the solid words of a shot, seen as a word is seen: drawn with it and without it. */
  const holders = (name) => {
    const s = shots.find((x) => x.name === name), made = get(s), all = []; made.group.traverse((o) => { if (o.userData.holds) all.push(o); }); if (!all.length || !s.words.length) return null;
    const t = Math.min(s.words.at(-1).start + 0.35, s.to - 0.05); draw(t, 4, s, made); const a = pixels(); all.forEach((o) => { o.layers.mask = 0; }); draw(t, 4, s, made); const seen = compare(a, pixels(), w, h, h / SIZES[film.aspect]); all.forEach((o) => { o.layers.mask = 1; });
    return { mount: all[0].userData.holds, seen: seen.box ? seen.contrast : 1 };
  };
  /** Light, movement (a tenth of a second) and composition at t; `cut`: how much the picture changes from the frame before a shot to its first. */
  const scan = (t) => { frame(t, 3); const now = greys(canvas), look = thumb(canvas); frame(Math.min(t + 0.1, shotAt(t).to - 0.01), 3); return { t, light: now.reduce((a, b) => a + b, 0) / now.length, change: apart(greys(canvas), now), look }; };
  const cut = (t) => { frame(t - 0.03, 3); const a = greys(canvas); frame(t + 0.03, 3); return apart(greys(canvas), a); };
  const label = document.getElementById("label");
  window.__FILM__ = { frame, word, holders, scan, cut, title: film.title ?? "", clarity: () => clarity, total: data.duration, plan: () => shots.map(({ name, from, to, part, words: own }) => ({ name, from, to, part: part ?? "", words: own.map((x) => x.i) })), label: (text, bad) => { label.textContent = text ?? ""; label.style.color = bad ? "#ff5a4a" : "#fff"; }, safe: SAFE, least: LEAST };
};
window.__READY__ = build().then(() => true);
