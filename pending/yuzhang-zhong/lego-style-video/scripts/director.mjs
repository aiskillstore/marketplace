#!/usr/bin/env node
/**
 * director.mjs
 * Script -> shot list for brickfilms. Turns a screenplay (plain-text script or story JSON with
 * beats) into a fully blocked, covered and paced episode spec for render_preview.mjs / shot_compiler.mjs,
 * plus a director's shot list (Markdown) explaining every camera decision.
 *
 * What it decides for you:
 * - Coverage per beat (establishing, two-shot, shot/reverse-shot singles, over-the-shoulder,
 *   reaction cutaways, inserts, follow shots for movement, wide shots for physical comedy).
 * - Shot size, angle, lens and a motivated camera move for every shot.
 * - Blocking: marks, facing (cheated to camera), gaze targets, entrances / exits, expressions
 *   that carry over between shots (emotional continuity).
 * - Rhythm: reading-time based dialogue shots, act-based pacing curve (hook / setup / rising /
 *   climax / resolution), anti jump-cut rules, fit to a 60-120 s target duration.
 * - Hook strategy (cold open or question overlay), scene transitions, title cards,
 *   music energy / cues and SFX.
 * - Tabletop devices: a scene heading becomes a small time / place slate in the corner (not a
 *   full-screen card), wide shots frame through a soft foreground brick, the film's title lands
 *   over the last picture (endTitle), and stop motion runs on twos.
 *
 * Usage:
 *   node scripts/director.mjs --story story.json --out ./ep/episode.json --notes ./ep/shotlist.md
 *   node scripts/director.mjs --script script.txt --target 90 --out ./ep/episode.json
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CAMERA_MOVES, SHOT_SIZES, SHOT_SIZE_ORDER, TRANSITIONS, describeCamera, hash01 } from "./cinema_rig.mjs";
import { readingSeconds, stripEmphasis } from "./edit_pipeline.mjs";
import { GESTURES } from "./acting.mjs";
import { FLOOR_STYLES, MATERIALS, SHAPES, compileAsset, floorStyleName, parseColor, seatSurfaceHeight } from "./scene_kit.mjs";
import { analyzeStoryArc, formatStoryArc, storyArcSummary, storyArcSvg } from "./story_arc.mjs";
import { describeEpisodeLooks, measureOpeningMotion } from "./render_preview.mjs";

/** The story arc of a spec, with the first second measured from the poses the renderer draws. */
export function readStoryArc(spec) {
  let opening = null;
  try {
    opening = measureOpeningMotion(spec);
  } catch {
    opening = null;
  }
  return analyzeStoryArc(spec, { opening });
}

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export const BACKDROPS = ["build_table", "bedroom", "kitchen", "space_crater", "castle_bridge", "studio"];

export const MARKS = {
  center: [0, 0, 0.1],
  left: [-0.62, 0, 0.08],
  right: [0.62, 0, 0.0],
  far_left: [-1.2, 0, -0.05],
  far_right: [1.2, 0, -0.1],
  back: [0, 0, -0.55],
  back_left: [-0.7, 0, -0.5],
  back_right: [0.7, 0, -0.5],
  front: [0, 0, 0.55],
  offscreen_left: [-2.5, 0, 0.1],
  offscreen_right: [2.5, 0, 0.05]
};

/** Backdrop landmarks (mirrors drift_check.mjs BUILTIN_STAGE_TARGETS) and where to sit on them. */
/** Work surfaces standing in front of the performers: a faceplant there lands on the top. */
export const DESKS = { build_table: { halfX: 1.38, back: 0.02 } };

export const LANDMARKS = {
  build_table: { last_brick: [0.02, -0.21, 0.48], micro_rocket: [-0.76, -0.02, 0.46], brick_duck: [0.58, -0.16, 0.46] },
  bedroom: { red_brick: [0.18, -0.78, 0.24] },
  kitchen: { cutting_board: [0, -0.25, 0.46] }
};
export const SIT_SPOTS = {};

// Free-form sets register their landmarks / seats here while a story is being directed.
let CUSTOM_WORLD = { landmarks: {}, seats: {}, surfaces: {}, fronts: {} };
const landmarksOf = (backdrop) => ({ ...(LANDMARKS[backdrop] || {}), ...(CUSTOM_WORLD.landmarks[backdrop] || {}) });
const seatsOf = (backdrop) => {
  const all = { ...(SIT_SPOTS[backdrop] || {}), ...(CUSTOM_WORLD.seats[backdrop] || {}) };
  return Object.keys(all).length ? all : null;
};
const SET_FIELDS = ["base", "sky", "floor", "wall", "parts", "landmarks", "seats"];
const SHAPE_WORDS = new Set([...SHAPES, "cube", "block", "panel", "slab", "plank", "ball", "orb", "egg", "tube", "can", "disc", "disk", "pill", "rod", "stick", "ring", "donut", "ramp", "pyramid"]);

/**
 * The side a single is shot from: the side its subject faces. Bodies are cheated toward their
 * partner (and the head turns a little further), so a camera on the far side of the pair sees
 * the back of a cheek; from the partner's side it sees the face.
 */
const faceSide = (x, partnerX = 0) => (x <= partnerX ? "right" : "left");

/** "cylinder 0.18x0.24 gold metal @0,0.2,0 rot=0,0,90 stripes color2=white" -> part object. */
export function parsePartSpec(str = "") {
  const part = {};
  for (const t of String(str).trim().split(/\s+/).filter(Boolean)) {
    const low = t.toLowerCase();
    let mm;
    if (!part.shape && !part.asset && SHAPE_WORDS.has(low)) part.shape = low;
    else if ((mm = t.match(/^@(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)$/))) part.at = [Number(mm[1]), Number(mm[2]), Number(mm[3])];
    else if (/^-?[\d.]+(x-?[\d.]+){0,2}$/.test(t)) part.size = t.split("x").map(Number);
    else if ((mm = t.match(/^(\w+)=(.+)$/))) {
      const k = mm[1].toLowerCase();
      const v = mm[2];
      const nums = v.split(",").map(Number);
      if (k === "r" || k === "radius") part.radius = Number(v);
      else if (k === "h" || k === "height") part.height = Number(v);
      else if (k === "top" || k === "radiustop") part.radiusTop = Number(v);
      else if (k === "t" || k === "thickness") part.thickness = Number(v);
      else if (k === "rot" || k === "rotate") part.rotate = [nums[0] || 0, nums[1] || 0, nums[2] || 0];
      else if (k === "at" || k === "pos") part.at = [nums[0] || 0, nums[1] || 0, nums[2] || 0];
      else if (k === "scale" || k === "bevel" || k === "roughness" || k === "patternscale") part[k === "patternscale" ? "patternScale" : k] = Number(v);
      else part[k === "color2" ? "color2" : k] = v;
    } else if (MATERIALS[low] !== undefined) part.material = low;
    else if (["stripes", "checker", "dots"].includes(low)) part.pattern = low;
    else if (low === "glow") part.glow = true;
    else if (parseColor(t, null)) {
      if (!part.color) part.color = t;
      else part.color2 = t;
    } else if (!part.shape && !part.asset) part.asset = t;
  }
  return part.shape || part.asset ? part : null;
}

/** "base=none sky=#fde68a,#fff7ed floor=wood_planks:#c69260,#b6824f wall=#fef3c7" -> set fields. */
export function parseSetSpec(str = "") {
  const set = { parts: [] };
  for (const t of String(str).trim().split(/\s+/).filter(Boolean)) {
    const mm = t.match(/^(\w+)=(.+)$/);
    if (!mm) continue;
    const k = mm[1].toLowerCase();
    const v = mm[2];
    if (k === "base" || k === "backdrop") set.base = v;
    else if (k === "sky") set.sky = v.split(",");
    else if (k === "floor") {
      if (v === "none") set.floor = "none";
      else {
        const [a, b] = v.split(":");
        if (b !== undefined) set.floor = { style: floorStyleName(a) || a, colors: b.split(",") };
        else if (floorStyleName(a)) set.floor = { style: floorStyleName(a) };
        else set.floor = { colors: a.split(",") };
      }
    } else if (k === "wall") {
      const cols = v.split(",");
      set.wall = v === "none" ? "none" : cols.length > 1 ? { color: cols[0], pattern: "stripes", color2: cols[1], patternScale: 0.3 } : cols[0];
    } else if (k === "grade") set.grade = v;
    else set[k] = v;
  }
  return set;
}

/** "plant @1.4,0,-0.8 id=plant1 turn=30 scale=1.2 seat=0.48 set=cafe" or "plant back_left". */
export function parsePlacement(str = "") {
  const toks = String(str).trim().split(/\s+/).filter(Boolean);
  const pl = { asset: toks.shift() };
  for (const t of toks) {
    let mm;
    if ((mm = t.match(/^@(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)$/))) pl.pos = [Number(mm[1]), Number(mm[2]), Number(mm[3])];
    else if ((mm = t.match(/^(\w+)=(.+)$/))) {
      const k = mm[1];
      const v = mm[2];
      if (["turn", "scale", "spin", "bob", "scaleTo", "turnTo"].includes(k)) pl[k] = Number(v);
      else if (k === "seat") pl.seat = v === "true" ? true : Number(v);
      else if (k === "rot" || k === "rotate") pl.rotate = v.split(",").map(Number);
      else if (k === "moveTo") pl.moveTo = v.split(",").map(Number);
      else pl[k] = v;
    } else pl.mark = t;
  }
  return pl;
}

const EMOTION_FACE = {
  angry: "angry", mad: "angry", furious: "angry", annoyed: "angry",
  happy: "grin", joy: "grin", excited: "grin", proud: "grin", laugh: "grin",
  smug: "smirk", sly: "smirk", confident: "smirk", teasing: "smirk",
  shocked: "shocked", surprised: "shocked", scared: "shocked", panic: "shocked", afraid: "shocked",
  sad: "tears", cry: "tears", hurt: "tears",
  deadpan: "deadpan", bored: "deadpan", unbothered: "deadpan", cold: "deadpan",
  sleepy: "sleepy", tired: "sleepy",
  dizzy: "dizzy", confused: "dizzy",
  calm: "smile", neutral: "smile", kind: "smile", warm: "smile",
  cool: "smirk", chill: "smile", relaxed: "smile", content: "smile", satisfied: "smile",
  suave: "smirk", cocky: "smirk", flirty: "smirk", smooth: "smirk",
  suspicious: "suspicious", doubtful: "suspicious", wary: "suspicious", 怀疑: "suspicious"
};
const EMOTION_BROWS = { angry: "furrowed", mad: "furrowed", furious: "furrowed", scared: "worried", sad: "worried", panic: "worried", smug: "left-up-right-down", sly: "left-up-right-down", shocked: "raised", surprised: "raised", confused: "right-up-left-down" };
/** Body language that carries a line on screen (I2V prompts describe it; the line itself goes to captions/voice). */
const GESTURE = {
  angry: { en: "leans forward and jabs a yellow C-claw hand toward", zh: "身体前倾，用C型爪手指向" },
  furious: { en: "stomps and jabs a yellow C-claw hand toward", zh: "跺脚并用C型爪手猛指" },
  excited: { en: "bounces on the spot, arms lifting, eyes locked on", zh: "原地小跳、双臂抬起，紧盯" },
  happy: { en: "gives a warm little nod toward", zh: "朝对方开心地点头，看向" },
  smug: { en: "folds arms and tilts the head toward", zh: "双臂交叉、歪头看向" },
  sad: { en: "slumps the shoulders and looks pleadingly at", zh: "肩膀垮下，可怜巴巴地看着" },
  panic: { en: "flails both rigid minifig arms, turning to", zh: "两只人仔手臂乱挥，转向" },
  shocked: { en: "hops back half a stud, staring at", zh: "往后跳开半颗凸粒，瞪着" },
  deadpan: { en: "stays perfectly still, eyes flat, facing", zh: "纹丝不动、面无表情地对着" },
  calm: { en: "makes a small open-hand gesture toward", zh: "朝对方做了个平静的摊手动作，面向" },
  sleepy: { en: "sways drowsily, half-facing", zh: "迷迷糊糊地晃着，半侧向" }
};
const AUDIENCE_READ = {
  establish: { en: () => "Where we are and who is here", zh: () => "交代地点与在场人物" },
  line: { en: (who, l) => `${who} is ${(l && l.emotion) || "talking"}${l && l.emotion ? "" : ""}`, zh: (who, l) => `${who}${l && l.emotion ? `（${l.emotion}）` : ""}在说话` },
  reaction: { en: (who) => `How that landed on ${who}`, zh: (who) => `${who}对此的反应` },
  action: { en: (who) => `${who} makes a move`, zh: (who) => `${who}采取行动` },
  gag: { en: (who) => `${who} fails, hard`, zh: (who) => `${who}出糗了` },
  insert: { en: () => "This object matters next", zh: () => "这个东西接下来很关键" },
  realize: { en: (who) => `${who} just figured it out`, zh: (who) => `${who}突然明白了` },
  reveal: { en: () => "The twist is revealed", zh: () => "反转揭晓" },
  standoff: { en: () => "Neither one will back down", zh: () => "谁都不肯让步" },
  chase: { en: () => "The chase is on", zh: () => "追逐开始" },
  celebrate: { en: (who) => `${who} won`, zh: (who) => `${who}赢了` },
  button: { en: () => "The final punchline lands", zh: () => "最后的笑点落地" },
  cta: { en: () => "Your turn: answer in the comments", zh: () => "轮到你：评论区回答" },
  enter: { en: (who) => `${who} arrives`, zh: (who) => `${who}登场` },
  exit: { en: (who) => `${who} leaves`, zh: (who) => `${who}离场` },
  move: { en: (who) => `${who} changes position`, zh: (who) => `${who}换位置` },
  default: { en: (who) => `${who} in the moment`, zh: (who) => `${who}的瞬间` }
};
const INTENSE = new Set(["angry", "furious", "shocked", "panic", "scared", "excited", "cry"]);
const FACES = new Set(["smile", "deadpan", "sleepy", "smirk", "grin", "shocked", "tears", "angry", "dizzy", "slam", "suspicious"]);

export const POSE_SEC = {
  idle: 1.6, walk: 2.2, run: 1.8, sprint: 1.6, jump: 1.4, hop: 1.2, cheer: 1.8, wave: 1.5, swat: 1.2, slam: 1.4, pour: 1.8,
  recoil: 1.2, sit: 1.6, push_cart: 2.0, zombie_walk: 2.2, hang: 1.8, fall_rigid: 1.8, faceplant: 1.9, headdesk: 1.9,
  plank_fall: 1.8, head_turn: 1.4, sword_slash: 1.4, waddle: 2.0, build: 1.8, snap: 1.2, reach: 1.4, slump: 1.6, present: 1.5,
  // Emote-style gestures performed by the acting layer (scripts/acting.mjs).
  ...GESTURES
};
/** Gesture a closing beat lands on, by the performer's face. */
const BUTTON_GESTURE = { tears: "cry", grin: "fist_pump", angry: "stomp", slam: "stomp", smirk: "hands_on_hips", dizzy: "shrug", sleepy: "stretch" };
const PERSISTENT_POSES = new Set(["sit", "hang", "slump"]);
const WIDE_BEATS = new Set(["gag", "action", "enter", "exit", "move", "reveal", "establish", "chase", "celebrate", "cta"]);
const TRAVEL_POSES = new Set(["walk", "run", "sprint", "push_cart", "zombie_walk", "waddle"]);

const TONE_DEFAULTS = {
  comedy: { sceneTransition: "whip_right", grade: "pop", mood: "comedy" },
  cozy: { sceneTransition: "dissolve", grade: "warm", mood: "cozy" },
  drama: { sceneTransition: "dip_black", grade: "cool", mood: "drama" },
  tension: { sceneTransition: "dip_black", grade: "cool", mood: "tension" },
  action: { sceneTransition: "zoom_through", grade: "pop", mood: "action" },
  horror: { sceneTransition: "dip_black", grade: "horror", mood: "horror" },
  // Trailer tone: the epic score (drone, ostinato, taiko) and, in the cinematic style, the
  // blockbuster film look (film_finish.mjs picks it from the tone).
  epic: { sceneTransition: "dip_black", grade: "cool", mood: "epic" }
};

// ---------------------------------------------------------------------------------------
// Plain-text screenplay parser
// ---------------------------------------------------------------------------------------

/**
 * Compact screenplay format (one statement per line, # comments):
 *
 *   TITLE: 最后一块砖 / The Last Brick
 *   TONE: comedy            TARGET: 45        HOOK: cold_open
 *   STYLE: cinematic        PLATFORM: douyin, xiaohongshu
 *   HOOKTEXT: 只差一块，谁先拿到？ / One brick left. Who gets it?
 *   LOGLINE: 两个人仔抢最后一块积木 / Two minifigs, one brick
 *   COVER: 这块是*我的* / This brick is *mine*
 *   HASHTAGS: 积木, 定格动画, 搞笑        PART: 1
 *   CAST: bob=builder:Bob:smirk, sam=smiley:Sam:deadpan
 *   ## SCENE build_table | 周六 10:00 / Sat 10:00 | bob:left sam:right
 *   [establish]
 *   bob: 拼完只差这一块！ / One brick to go! (excited)
 *   [reaction sam deadpan]
 *   [action bob reach -> last_brick sfx=brick_click]
 *   [insert last_brick]   [realize bob shocked]   [gag bob faceplant]
 *   [reveal sam snap smirk]   [time_skip 三小时后 / 3 hours later]   [button sam smirk]
 *   [cta 你会让出最后一块吗？/ Would you give it up?]
 *   (The scene heading shows as a small slate chip in the corner of the scene's first shot.)
 */
export function parseScreenplay(text = "") {
  const story = { cast: [], scenes: [] };
  let scene = null;
  const newScene = (set, heading, blocking) => {
    scene = { set, heading, blocking, beats: [] };
    story.scenes.push(scene);
  };
  const splitBi = (s) => {
    // "中文 / English"; the space before "/" may be missing after CJK text ("吗？/ Would you").
    const parts = String(s).split(/(?:\s+|(?<=[　-ヿ一-鿿＀-￯]))\/\s+/);
    return parts.length >= 2 ? { zh: parts[0].trim(), en: parts.slice(1).join(" / ").trim() } : { zh: s.trim(), en: "" };
  };
  for (const raw of String(text).split(/\r?\n/)) {
    // "# comment" (a hex colour like #fde68a is not a comment)
    const line = raw.replace(/\s+#(?!#)(?!(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?:[\s,|:)]|$)).*$/, "").trim();
    if (!line || line.startsWith("#") && !line.startsWith("##")) continue;
    let m;
    if ((m = line.match(/^TITLE:\s*(.+)$/i))) {
      const t = splitBi(m[1]);
      story.titleZh = t.zh;
      story.titleEn = t.en || t.zh;
    } else if ((m = line.match(/^(TONE|TARGET|HOOK|SLUG|QUALITY|CAPTIONS|PACING|FPS|STYLE|PLATFORM):\s*(.+)$/i))) {
      for (const kv of line.split(/\s{2,}|\t/)) {
        const mm = kv.match(/^(\w+):\s*(.+)$/);
        if (!mm) continue;
        const key = mm[1].toLowerCase();
        const val = mm[2].trim();
        if (key === "target") story.targetSec = Number(val);
        else if (key === "fps") story.fps = Number(val);
        else story[key] = val;
      }
    } else if ((m = line.match(/^HOOKTEXT:\s*(.+)$/i))) {
      story.hookText = splitBi(m[1]);
    } else if ((m = line.match(/^LOGLINE:\s*(.+)$/i))) {
      story.logline = splitBi(m[1]);
    } else if ((m = line.match(/^COVER:\s*(.+)$/i))) {
      const pub = (story.publish = story.publish || {});
      pub.cover = { ...(pub.cover || {}), title: splitBi(m[1]) };
    } else if ((m = line.match(/^(?:HASHTAGS|TAGS):\s*(.+)$/i))) {
      (story.publish = story.publish || {}).hashtags = m[1].split(/[\s,，、]+/).map((t) => t.replace(/^#+/, "").trim()).filter(Boolean);
    } else if ((m = line.match(/^PART:\s*(.+)$/i))) {
      (story.publish = story.publish || {}).part = /^\d+$/.test(m[1].trim()) ? Number(m[1].trim()) : m[1].trim();
    } else if ((m = line.match(/^CAST:\s*(.+)$/i))) {
      // id=theme3d:Name:face[:shirt=#hex][:pants=navy][:hair=brown][:hat=crown][:hold=asset][:wear=asset@face+asset@back]
      for (const item of m[1].split(",")) {
        const t = item.trim();
        const eq = t.indexOf("=");
        if (eq <= 0) continue;
        const id = t.slice(0, eq).trim();
        const [theme3d, name, ...segs] = t.slice(eq + 1).split(":");
        const c = { id, theme3d: (theme3d || "builder").trim(), name: (name || id).trim(), face: "smile" };
        for (const seg of segs) {
          const k = seg.indexOf("=");
          if (k <= 0) {
            if (seg.trim()) c.face = seg.trim();
            continue;
          }
          const key = seg.slice(0, k).trim().toLowerCase();
          const val = seg.slice(k + 1).trim();
          if (key === "hold" || key === "holds") c.holds = val;
          else if (key === "look") c.look = val.replace(/\+/g, ", ");
          else if (key === "variant") c.variant = Number(val) || 0;
          else if (key === "wear" || key === "wears") {
            c.accessories = val.split("+").map((w) => {
              const [asset, at] = w.split("@");
              return at ? { asset, attach: at } : { asset };
            });
          } else (c.colors = c.colors || {})[key] = val;
        }
        story.cast.push(c);
      }
    } else if ((m = line.match(/^LOOK\s+([\w-]+)\s*:\s*(.+)$/i))) {
      // LOOK mo: red hoodie, blue jeans, curly black hair, glasses   (any words, English or Chinese)
      (story.looks = story.looks || {})[m[1]] = m[2].trim();
    } else if ((m = line.match(/^LOOKSEED:\s*(.+)$/i))) {
      story.lookSeed = m[1].trim();
    } else if ((m = line.match(/^PROP\s+([\w-]+)\s*(?:"([^"]*)")?\s*:\s*(.+)$/i))) {
      story.assets = story.assets || {};
      const desc = m[2] ? splitBi(m[2]) : null;
      story.assets[m[1]] = {
        ...(desc ? { description: desc.en || desc.zh, descriptionZh: desc.zh } : {}),
        parts: m[3].split(/\s*\|\s*/).map(parsePartSpec).filter(Boolean)
      };
    } else if ((m = line.match(/^SET\s+([\w-]+)\s*:\s*(.+)$/i))) {
      story.sets = story.sets || {};
      const prev = story.sets[m[1]] || {};
      const next = parseSetSpec(m[2]);
      story.sets[m[1]] = { ...prev, ...next, parts: [...(prev.parts || []), ...(next.parts || [])] };
    } else if ((m = line.match(/^PLACE\s+(.+)$/i))) {
      const pl = parsePlacement(m[1]);
      if (pl.set) {
        story.sets = story.sets || {};
        const target = (story.sets[pl.set] = story.sets[pl.set] || { parts: [] });
        target.parts = target.parts || [];
        const { set: _s, ...rest } = pl;
        target.parts.push(rest);
      } else if (scene) {
        scene.props = scene.props || [];
        scene.props.push(pl);
      } else {
        story.dressing = story.dressing || [];
        story.dressing.push(pl);
      }
    } else if ((m = line.match(/^##\s*SCENE\s+(.+)$/i))) {
      const [setRaw = "studio", headingRaw = "", blockRaw = ""] = m[1].split("|").map((s) => s.trim());
      const blocking = {};
      for (const tok of blockRaw.split(/\s+/).filter(Boolean)) {
        const [who, mark, pose] = tok.split(":");
        if (who && mark) blocking[who] = pose ? `${mark}:${pose}` : mark;
      }
      newScene(setRaw.split(/\s+/)[0], headingRaw ? splitBi(headingRaw) : null, blocking);
    } else if ((m = line.match(/^\[(\w+)\s*(.*)\]$/))) {
      if (!scene) newScene("studio", null, {});
      const type = m[1].toLowerCase();
      const args = m[2].trim();
      const beat = { type };
      const kv = {};
      const words = [];
      for (const tok of args.split(/\s+/).filter(Boolean)) {
        const eq = tok.match(/^(\w+)=(.+)$/);
        if (eq) kv[eq[1]] = eq[2];
        else words.push(tok);
      }
      Object.assign(beat, kv);
      if (type === "time_skip" || type === "cta" || type === "title") {
        const t = splitBi(args.replace(/\b\w+=\S+/g, "").trim());
        beat.zh = t.zh;
        beat.en = t.en;
      } else if (type === "establish") {
        if (words[0] && !Number.isNaN(Number(words[0]))) beat.sec = Number(words[0]);
      } else if (type === "standoff" || type === "chase") {
        beat.actors = words.filter((w) => !w.includes("->"));
      } else {
        beat.actor = words[0];
        const rest = words.slice(1);
        const arrow = rest.findIndex((w) => w === "->" || w.includes("->"));
        if (arrow >= 0) {
          const w = rest[arrow];
          if (w === "->") {
            beat.target = rest[arrow + 1];
            rest.splice(arrow, 2);
          } else {
            const [from, to] = w.split("->");
            if (from) beat.from = from;
            if (to) beat.to = to;
            rest.splice(arrow, 1);
          }
        }
        for (const w of rest) {
          const isFace = FACES.has(w) || EMOTION_FACE[w];
          // "angry" / "laugh" / "cry" are both a gesture and a face: a face, except in [action].
          if (POSE_SEC[w] && (!isFace || type === "action")) beat.pose = w;
          else if (isFace) beat.expression = w;
          else if (!beat.target && type !== "enter" && type !== "exit") beat.target = w;
        }
        if (type === "insert" || type === "reveal") {
          if (!beat.target) beat.target = beat.actor;
        }
      }
      scene.beats.push(beat);
    } else if ((m = line.match(/^([\w-]+)\s*(?:\(([^)]*)\))?\s*[:：]\s*(.+)$/))) {
      if (!scene) newScene("studio", null, {});
      let body = m[3].trim();
      let emotion = m[2] || "";
      const em = body.match(/\(([^)]*)\)\s*$/);
      if (em) {
        emotion = emotion || em[1];
        body = body.slice(0, em.index).trim();
      }
      const t = splitBi(body);
      const speaker = m[1];
      const beat = { type: "line", speaker, zh: t.zh, en: t.en, emotion: emotion.trim() };
      const toMatch = emotion.match(/->\s*(\w+)/);
      if (toMatch) {
        beat.to = toMatch[1];
        beat.emotion = emotion.replace(/->\s*\w+/, "").trim();
      }
      scene.beats.push(beat);
    }
  }
  if (story.looks) {
    for (const c of story.cast) if (story.looks[c.id]) c.look = c.look ? `${c.look}, ${story.looks[c.id]}` : story.looks[c.id];
    delete story.looks;
  }
  return story;
}

// ---------------------------------------------------------------------------------------
// Director
// ---------------------------------------------------------------------------------------

function markPos(mark, set, backdrop = "") {
  if (Array.isArray(mark) && mark.length === 3) return mark.map(Number);
  const custom = set && set.marks && set.marks[mark];
  if (Array.isArray(custom)) return custom.map(Number);
  const seat = (seatsOf(backdrop) || {})[mark];
  if (seat) return seat.slice();
  const lm = landmarksOf(backdrop)[mark];
  if (lm) return [lm[0], 0, lm[2] + 0.55];
  return (MARKS[mark] || MARKS.center).slice();
}

/** Ground point in front of a landmark / actor, approached from `from`. */
function approachPoint(target, from, backdrop, stateMap) {
  let p = null;
  const front = CUSTOM_WORLD.fronts[backdrop] && CUSTOM_WORLD.fronts[backdrop][target];
  if (front && !(stateMap && stateMap.has(target))) {
    // A free-form prop / set piece: walk up to its front, on the side the actor comes from.
    const side = Math.sign(front.x - from[0]) || 1;
    return [Number((front.x - side * Math.min(0.35, front.halfW * 0.5)).toFixed(2)), 0, Number(front.z.toFixed(2))];
  }
  if (stateMap && stateMap.has(target)) p = stateMap.get(target).pos;
  else if (landmarksOf(backdrop)[target]) p = landmarksOf(backdrop)[target];
  else if (MARKS[target]) return MARKS[target].slice();
  if (!p) return null;
  const side = Math.sign(p[0] - from[0]) || 1;
  return [Number((p[0] - side * 0.55).toFixed(2)), 0, from[2]];
}

function nearestSeat(backdrop, pos) {
  const seats = seatsOf(backdrop);
  if (!seats) return null;
  let best = null;
  for (const [id, p] of Object.entries(seats)) {
    const d = Math.abs(p[0] - pos[0]) + Math.abs(p[2] - pos[2]);
    if (!best || d < best.d) best = { id, p, d };
  }
  return best ? best.p.slice() : null;
}

function faceFor(emotion, fallback) {
  const e = String(emotion || "").toLowerCase();
  if (FACES.has(e)) return e;
  return EMOTION_FACE[e] || fallback;
}

function sizeStep(size, delta) {
  const i = SHOT_SIZE_ORDER.indexOf(size);
  if (i < 0) return size;
  return SHOT_SIZE_ORDER[clamp(i + delta, 0, SHOT_SIZE_ORDER.length - 1)];
}

function bilingual(zh, en) {
  return { zh: zh || en || "", en: en || zh || "" };
}

/**
 * Direct a story into an episode spec.
 * @returns { spec, notes, stats, warnings }
 */
export function directStory(story = {}, options = {}) {
  const warnings = [];
  const tone = String(options.tone || story.tone || "comedy").toLowerCase();
  const toneDef = TONE_DEFAULTS[tone] || TONE_DEFAULTS.comedy;
  const targetSec = clamp(Number(options.targetSec || story.targetSec) || 0, 0, 600);
  const pacing = { punchy: 0.86, standard: 1, slow: 1.18 }[String(story.pacing || options.pacing || "standard").toLowerCase()] || 1;
  const cast = Array.isArray(story.cast) ? story.cast : [];
  if (cast.length === 0) throw new Error("story.cast[] must list at least one character");
  const castIds = cast.map((c) => c.id);
  const nm = (id, lang = "en") => {
    const c = cast.find((x) => x.id === id);
    if (c) return c.displayName || c.name || id;
    const asset = story.assets && story.assets[id];
    if (asset && (asset.description || asset.descriptionZh)) return lang === "zh" ? asset.descriptionZh || asset.description : asset.description || asset.descriptionZh;
    return String(id || "").replace(/_/g, " ");
  };
  const defaultFace = new Map(cast.map((c) => [c.id, c.face || (c.visualDNA && c.visualDNA.face) || "smile"]));
  const sets = story.sets || {};
  const assets = { ...(story.assets || {}) };
  // Free-form sets: story.backdrops entries, or story.sets entries that carry set fields.
  const customBackdrops = { ...(story.backdrops || {}) };
  for (const [k, st] of Object.entries(sets)) {
    if (st && typeof st === "object" && SET_FIELDS.some((f) => st[f] !== undefined && !(f === "parts" && Array.isArray(st[f]) && st[f].length === 0 && !st.sky && !st.floor && !st.wall && !st.base))) {
      const def = { base: st.base || st.backdrop || "none" };
      for (const f of ["sky", "floor", "wall", "parts", "landmarks", "seats", "description", "descriptionZh"]) if (st[f] !== undefined) def[f] = st[f];
      customBackdrops[k] = def;
    }
  }
  CUSTOM_WORLD = { landmarks: {}, seats: {}, surfaces: {}, fronts: {} };
  // Placed parts with an id become blocking landmarks ("[action mo run -> counter]"), parts
  // with "seat" become sit spots and every id'd part is a surface other props can be put on.
  const registerPlacements = (key, list) => {
    const lm = (CUSTOM_WORLD.landmarks[key] = CUSTOM_WORLD.landmarks[key] || {});
    const seats = (CUSTOM_WORLD.seats[key] = CUSTOM_WORLD.seats[key] || {});
    const surfaces = (CUSTOM_WORLD.surfaces[key] = CUSTOM_WORLD.surfaces[key] || {});
    const fronts = (CUSTOM_WORLD.fronts[key] = CUSTOM_WORLD.fronts[key] || {});
    for (const pl of list || []) {
      if (!pl || !pl.id || !Array.isArray(pl.pos)) continue;
      const x = Number(pl.pos[0]) || 0;
      const y = Number(pl.pos[1]) || 0;
      const z = Number(pl.pos[2]) || 0;
      const compiled = compileAsset(pl.asset ? assets[pl.asset] || pl.asset : pl.parts ? pl : { parts: [{ ...pl, pos: undefined, at: undefined }] }, assets);
      const top = y + ((compiled && compiled.height) || 0.45) * (Number(pl.scale) || 1);
      lm[pl.id] = [x, y - 0.56, z];
      surfaces[pl.id] = [x, Number(top.toFixed(3)), z];
      // Where an actor stands to use it: in front of its footprint (turned parts use the wider side).
      const sc = Number(pl.scale) || 1;
      const box = (compiled && compiled.box) || [-0.25, 0, -0.25, 0.25, 0.5, 0.25];
      const turned = Math.abs(Number(pl.turn) || 0) % 180 > 20;
      const halfW = (turned ? Math.max(box[3] - box[0], box[5] - box[2]) : box[3] - box[0]) * sc * 0.5;
      const frontZ = z + (turned ? Math.max(box[3], box[5]) : box[5]) * sc + 0.32;
      fronts[pl.id] = { x: x + (turned ? 0 : ((box[0] + box[3]) / 2) * sc), halfW, z: Math.max(-0.9, Math.min(0.6, frontZ)) };
      if (pl.seat !== undefined && pl.seat !== false) {
        // seat=true: the seat slab, not the top of the prop (that is a chair's backrest).
        const h = typeof pl.seat === "number" ? y + pl.seat : y + (seatSurfaceHeight(compiled) ?? ((compiled && compiled.height) || 0.45)) * (Number(pl.scale) || 1);
        seats[pl.id] = [x, Number((h - 0.52).toFixed(3)), z + 0.14];
      }
    }
  };
  for (const [k, def] of Object.entries(customBackdrops)) {
    CUSTOM_WORLD.landmarks[k] = { ...(LANDMARKS[def.base] || {}) };
    CUSTOM_WORLD.seats[k] = { ...(SIT_SPOTS[def.base] || {}) };
    for (const [id, arr] of Object.entries(def.landmarks || {})) if (Array.isArray(arr)) CUSTOM_WORLD.landmarks[k][id] = [Number(arr[0]) || 0, (Number(arr[1]) || 0) - 0.86, Number(arr[2]) || 0];
    for (const [id, arr] of Object.entries(def.seats || {})) if (Array.isArray(arr)) CUSTOM_WORLD.seats[k][id] = [Number(arr[0]) || 0, (Number(arr[1]) || 0.48) - 0.52, (Number(arr[2]) || 0) + 0.14];
    registerPlacements(k, def.parts);
  }
  // Catch typos up front: an unknown shape / asset name would otherwise make that part vanish.
  const checkParts = (owner, parts, depth = 0) => {
    for (const p of Array.isArray(parts) ? parts : []) {
      if (!p || typeof p !== "object" || depth > 6) continue;
      if (typeof p.asset === "string" && !assets[p.asset]) warnings.push(`PROP ${owner}: "${p.asset}" is neither a shape (${SHAPES.join(", ")}) nor a PROP defined in this script, so that part is skipped.`);
      if (Array.isArray(p.parts)) checkParts(owner, p.parts, depth + 1);
    }
  };
  for (const [name, def] of Object.entries(assets)) {
    if (!def || typeof def !== "object") continue;
    checkParts(name, Array.isArray(def) ? def : def.parts);
    if (!compileAsset(def, assets)) warnings.push(`PROP ${name} has no drawable parts (shapes: ${SHAPES.join(", ")}).`);
  }
  for (const [k, def] of Object.entries(customBackdrops)) {
    const style = def.floor && typeof def.floor === "object" ? def.floor.style : undefined;
    if (style && !floorStyleName(style)) warnings.push(`SET ${k}: unknown floor style "${style}" (plain floor used). Styles: ${FLOOR_STYLES.join(", ")}.`);
  }
  const placed = [
    ...Object.values(customBackdrops).flatMap((d) => (Array.isArray(d.parts) ? d.parts : [])),
    ...Object.values(sets).flatMap((st) => (st && Array.isArray(st.props) ? st.props : [])),
    ...(Array.isArray(story.scenes) ? story.scenes : []).flatMap((sc) => (sc && Array.isArray(sc.props) ? sc.props : [])),
    ...(Array.isArray(story.dressing) ? story.dressing : [])
  ];
  const missing = [...new Set(placed.filter((pl) => pl && typeof pl.asset === "string" && !assets[pl.asset]).map((pl) => pl.asset))];
  for (const a of missing) warnings.push(`PLACE ${a}: no PROP named "${a}" in this script, so it is not drawn. Define it first: PROP ${a} "描述 / description": box 0.5x0.5x0.5 red`);
  const dialogueStyle = String(story.dialogueStyle || "caption").toLowerCase();
  const scenes = Array.isArray(story.scenes) ? story.scenes : [];
  if (scenes.length === 0) throw new Error("story.scenes[] is empty");

  const shots = [];
  const notes = [];
  const sceneOf = [];
  let lastEvent = { en: "the scene opens", zh: "场景开场" };
  const short = (t, n = 46) => (String(t).length > n ? `${String(t).slice(0, n - 1)}…` : String(t));

  scenes.forEach((scene, sceneIdx) => {
    const setKey = scene.set || scene.backdrop || "studio";
    const set = sets[setKey] || {};
    const backdrop = customBackdrops[setKey] ? setKey : set.backdrop || (BACKDROPS.includes(setKey) ? setKey : scene.backdrop || "studio");
    if (!BACKDROPS.includes(backdrop) && !customBackdrops[backdrop]) warnings.push(`Scene ${sceneIdx + 1}: unknown backdrop "${backdrop}" (renders as studio). Define it under sets / backdrops (SET ${backdrop}: ...) to build it freely.`);
    const grade = scene.grade || set.grade || story.grade || toneDef.grade;
    // Scene props: set props + PLACE lines (a mark name instead of coordinates puts the prop
    // just behind that blocking mark).
    // "PLACE cake counter": on top of the placed part "counter"; "PLACE box left": on the floor
    // just behind the blocking mark.
    const surfaces = CUSTOM_WORLD.surfaces[backdrop] || {};
    let props = [...(Array.isArray(set.props) ? set.props : []), ...(Array.isArray(scene.props) ? scene.props : [])].map((pl) => {
      if (!pl || Array.isArray(pl.pos) || !pl.mark) return pl;
      const { mark, ...rest } = pl;
      if (surfaces[mark]) return { ...rest, pos: surfaces[mark].slice() };
      const mp = markPos(mark, set, backdrop);
      return { ...rest, pos: [mp[0], 0, Number((mp[2] - 0.35).toFixed(2))] };
    });
    registerPlacements(backdrop, props);
    const sceneMood = String(scene.mood || tone).toLowerCase();

    // Actor state for continuity inside the scene.
    const state = new Map();
    const blocking = scene.blocking || {};
    const present = new Set();
    const autoMarks = ["left", "right", "center", "far_left", "far_right"];
    let autoIdx = 0;
    for (const id of castIds) {
      const mark = blocking[id];
      if (mark === "absent" || mark === "offscreen") continue;
      if (!mark && Object.keys(blocking).length > 0) continue;
      present.add(id);
      const [markName, markPose] = String(mark || autoMarks[autoIdx++ % autoMarks.length]).split(":");
      const pose0 = markPose || ((seatsOf(backdrop) || {})[markName] ? "sit" : "idle");
      state.set(id, { pos: markPos(markName, set, backdrop), pose: pose0, expression: defaultFace.get(id), brows: "", yaw: pose0 === "sit" ? 0 : undefined });
    }
    const ensureActor = (id) => {
      if (!id || !castIds.includes(id)) return;
      if (!state.has(id)) state.set(id, { pos: markPos("center", set, backdrop), pose: "idle", expression: defaultFace.get(id), brows: "" });
      present.add(id);
    };
    // Keep performers from clipping into each other: a minifig with its arms out is ~0.8 wide, so
    // whoever moves sidesteps anyone nearer than ~0.9 across (less at different depths).
    // `exempt` is the partner of a contact beat (push, hug, hand-off), who may stay close.
    const GAP_X = 0.9;
    const GAP_Z = 0.45;
    const STAGE_X = 1.75;
    const clearSpot = (actor, to, exempt, among = null) => {
      if (!Array.isArray(to) || Math.abs(to[0]) > STAGE_X + 0.2) return to;
      const others = (among || [...present])
        .filter((o) => o !== actor && o !== exempt && state.get(o))
        .map((o) => state.get(o).pos)
        .filter((p) => Math.abs(p[0]) <= STAGE_X + 0.2);
      // Standing directly behind (or in front of) someone hides one of the two from the lens:
      // a minifig entering upstage of another must not vanish behind them.
      const MASK_X = 0.5;
      const clash = (p) => others.find((o) => ((p[0] - o[0]) / GAP_X) ** 2 + ((p[2] - o[2]) / GAP_Z) ** 2 < 0.999 || (Math.abs(p[0] - o[0]) < MASK_X && Math.abs(p[2] - o[2]) < 1.4));
      const overlap = (p) => Math.max(0, ...others.map((o) => 1 - ((p[0] - o[0]) / GAP_X) ** 2 - ((p[2] - o[2]) / GAP_Z) ** 2));
      if (!clash(to)) return to;
      // 1) sidestep along the line; 2) no room across -> step downstage / upstage instead.
      let p = to.slice();
      for (let i = 0; i < 4 && clash(p); i++) {
        const o = clash(p);
        const reach = Math.max(GAP_X * Math.sqrt(Math.max(0, 1 - ((p[2] - o[2]) / GAP_Z) ** 2)), MASK_X) + 0.02;
        const pref = Math.sign(p[0] - o[0]) || (p[0] <= 0 ? -1 : 1);
        const cands = [pref, -pref].map((s) => [Number((o[0] + s * reach).toFixed(2)), p[1], p[2]]).filter((c) => Math.abs(c[0]) <= STAGE_X);
        if (!cands.length) break;
        p = cands.find((c) => !clash(c)) || cands[0];
      }
      if (!clash(p)) return p;
      const near = others.slice().sort((a, b) => Math.abs(a[0] - to[0]) - Math.abs(b[0] - to[0])).slice(0, 2);
      const xs = [to[0], p[0], ...(near.length === 2 && Math.sign(near[0][0] - to[0]) !== Math.sign(near[1][0] - to[0]) ? [(near[0][0] + near[1][0]) / 2] : [])];
      const depth = [];
      for (const x of xs) for (const dz of [0.25, 0.35, 0.45, 0.55, -0.35, -0.5]) depth.push([Number(x.toFixed(2)), to[1], Number(Math.max(-0.85, Math.min(0.6, to[2] + dz)).toFixed(2))]);
      // Cheapest spot: no clipping first, then the smallest step, then not hiding / hidden by anyone.
      const masks = (c) => others.reduce((s, o) => s + Math.max(0, 1 - Math.abs(c[0] - o[0]) / GAP_X), 0);
      const cost = (c) => overlap(c) * 10 + Math.hypot(c[0] - to[0], c[2] - to[2]) + masks(c) * 0.6;
      return [p, ...depth].sort((a, b) => cost(a) - cost(b))[0];
    };
    // Opening blocking: later actors make room for the ones already on their marks.
    {
      const placedIds = [];
      for (const id of [...present]) {
        const st = state.get(id);
        if (st.pose !== "sit") st.pos = clearSpot(id, st.pos, null, placedIds);
        placedIds.push(id);
      }
    }

    const partnerOf = (id) => [...present].filter((o) => o !== id).sort((a, b) => Math.abs(state.get(a).pos[0] - state.get(id).pos[0]) - Math.abs(state.get(b).pos[0] - state.get(id).pos[0]))[0];
    const yawToward = (id, targetId) => {
      const me = state.get(id);
      const other = targetId && state.get(targetId);
      if (!me || !other) return me && me.pos[0] < 0 ? 0.15 : -0.15;
      return Math.sign(other.pos[0] - me.pos[0] || 1) * 0.42;
    };

    const establishedPairs = new Set();
    let lastSpeaker = "";

    let lineCount = 0;
    let pendingTransition = sceneIdx === 0 ? null : scene.transitionIn || toneDef.sceneTransition;
    // A scene heading is a time / place slate chip in the corner of the scene's first shot, as
    // brickfilms do it; time skips and calls to action keep their centred cards.
    let pendingSlate = scene.heading && scene.showHeading !== false ? scene.heading : null;
    let pendingTitle = null;

    /** Snapshot every present actor into an actors[] array, applying per-shot overrides. */
    const snapshot = (over = {}) => {
      const out = [];
      for (const id of present) {
        const st = state.get(id);
        const o = over[id] || {};
        const partner = o.lookAt || partnerOf(id);
        const a = {
          castId: id,
          pos: (o.pos || st.pos).slice(),
          yaw: o.yaw ?? (st.yaw !== undefined && (o.pose || st.pose) === st.pose ? st.yaw : yawToward(id, partner)),
          pose: o.pose || st.pose,
          expression: o.expression || st.expression
        };
        if (o.fromPos) {
          a.fromPos = o.fromPos.slice();
          a.toPos = (o.toPos || st.pos).slice();
          delete a.pos;
          // A walk that would pass through (or right behind) someone standing on the set curves
          // downstage of them: the walker stays in view and nobody walks through anybody.
          const p0 = a.fromPos;
          const p1 = a.toPos;
          const abx = p1[0] - p0[0];
          const abz = p1[2] - p0[2];
          const len2 = abx * abx + abz * abz;
          let via = null;
          let best = 0.55;
          for (const oid of present) {
            if (oid === id || len2 < 0.04 || (over[oid] && over[oid].fromPos)) continue;
            const q = (over[oid] && over[oid].pos) || state.get(oid).pos;
            const t = ((q[0] - p0[0]) * abx + (q[2] - p0[2]) * abz) / len2;
            if (t < 0.1 || t > 0.9) continue;
            const d = Math.hypot(p0[0] + abx * t - q[0], p0[2] + abz * t - q[2]);
            if (d < best) {
              best = d;
              via = [Number(q[0].toFixed(2)), 0, Number(Math.min(1, q[2] + 0.62).toFixed(2))];
            }
          }
          if (via) a.viaPos = via;
        }
        if (o.expressionTo) {
          a.expressionTo = o.expressionTo;
          a.expressionAt = o.expressionAt ?? 0.4;
        }
        const brows = o.brows || st.brows;
        if (brows) a.brows = brows;
        if (partner || o.gaze) a.gaze = { targetId: o.gaze || partner };
        if (o.handPropR) a.handPropR = o.handPropR;
        else if (st.held !== undefined) a.handPropR = st.held || null;
        if (o.handPropL) a.handPropL = o.handPropL;
        out.push(a);
      }
      return out;
    };

    /** A gesture for an actor who is free to perform it (standing, hands empty). */
    const gestureFor = (id, g) => {
      const st = id ? state.get(id) : null;
      return st && g && st.pose === "idle" && !st.held ? { pose: g } : {};
    };

    const addShot = (beat, shot, why) => {
      const full = {
        scene: sceneIdx + 1,
        beat: beat.type,
        role: shot.role || `${beat.type}`,
        backdrop,
        grade,
        props: props.length ? props : undefined,
        ...shot
      };
      // Anyone still carrying an object keeps a readable "carry" arm unless the shot's own
      // interaction is about them.
      if (Array.isArray(full.actors)) {
        for (const a of full.actors) {
          const item = a.handPropR || a.handPropL;
          if (!item || a.interaction || (full.interaction && full.interaction.actorId === a.castId)) continue;
          a.interaction = { hand: a.handPropR ? "right" : "left", propId: item, intent: "hold", contact: "grip", visibility: "camera-facing" };
        }
      }
      // A beat can ask for its own way in: [gag brick faceplant transition=smash_cut sfx=impact].
      if (beat.transition && TRANSITIONS[beat.transition] && !full.transitionIn) full.transitionIn = beat.transition;
      if (pendingTransition && !full.transitionIn) full.transitionIn = pendingTransition;
      pendingTransition = null;
      if (pendingTitle && !full.titleCard) full.titleCard = pendingTitle;
      pendingTitle = null;
      if (pendingSlate && !full.slate) full.slate = { zh: pendingSlate.zh, en: pendingSlate.en };
      pendingSlate = null;
      if (beat.sfx && !full.sfx) full.sfx = [{ cue: beat.sfx, at: Number(beat.sfxAt) || 0.05 }];
      if (beat.music && !full.music) full.music = typeof beat.music === "object" ? beat.music : { cue: beat.music };
      full.cameraEn = describeCamera(full.camera, "en");
      full.cameraZh = describeCamera(full.camera, "zh");
      // Acting grammar (what the beat is for, what the audience must read, who looks where, why).
      const subj = full.camera && full.camera.subject;
      const leadId = typeof subj === "string" ? subj : Array.isArray(subj) ? subj[0] : full.actors && full.actors[0] && full.actors[0].castId;
      const leadActor = (full.actors || []).find((a) => a.castId === leadId) || (full.actors || [])[0];
      const gazeTarget = (leadActor && leadActor.gaze && leadActor.gaze.targetId) || "camera";
      const line = Array.isArray(full.dialogue) && full.dialogue[0];
      if (!full.beatIntent) {
        full.beatIntent = line ? `${nm(line.speaker)} says "${short(line.en || line.zh)}"${line.emotion ? ` (${line.emotion})` : ""}` : full.actionEn;
        full.beatIntentZh = line ? `${nm(line.speaker)}说「${short(line.zh || line.en, 24)}」` : full.actionZh;
      }
      if (!full.audienceRead) {
        const r = AUDIENCE_READ[beat.type] || AUDIENCE_READ.default;
        full.audienceRead = r.en(nm(leadActor && leadActor.castId), line);
        full.audienceReadZh = r.zh(nm(leadActor && leadActor.castId), line);
      }
      full.performance = {
        gazeTarget,
        reactionCause: short(lastEvent.en, 70),
        reactionCauseZh: short(lastEvent.zh, 36),
        ...(full.performance || {})
      };
      lastEvent = { en: full.beatIntent, zh: full.beatIntentZh || full.beatIntent };
      shots.push(full);
      sceneOf.push(sceneIdx);
      notes.push(why);
    };

    for (const beatRaw of scene.beats || []) {
      const beat = { ...beatRaw, type: String(beatRaw.type || "line").toLowerCase() };
      const actor = beat.actor || beat.speaker;
      ensureActor(actor);
      if (beat.target && castIds.includes(beat.target)) ensureActor(beat.target);
      const presentList = [...present];
      const emotion = String(beat.emotion || beat.expression || "").toLowerCase();

      switch (beat.type) {
        case "establish": {
          const first = sceneIdx === 0;
          const move = beat.move || (first ? "crane_down" : sceneMood === "drama" || sceneMood === "tension" ? "push_in" : "truck_right");
          addShot(
            beat,
            {
              role: "Establish / 建立镜头",
              durationSec: Number(beat.sec) || 2.6,
              // A soft brick close to the lens gives the tabletop its depth (and parallax on the move).
              camera: { size: beat.size || "ws", move, lens: 24, intensity: 0.8, ...(beat.foreground === false ? {} : { foreground: beat.foreground || "auto" }) },
              actors: snapshot(),
              actionEn: beat.note || `${backdrop.replace(/_/g, " ")}${scene.heading && scene.heading.en ? ` (${scene.heading.en})` : ""} is introduced with ${[...present].map(nm).join(", ")} in place`,
              actionZh: beat.noteZh || beat.note || `交代${scene.heading && scene.heading.zh ? `「${scene.heading.zh}」` : "场景"}与${[...present].map(nm).join("、")}的站位`,
              music: { energy: first ? 0.55 : 0.45 }
            },
            `Establish ${backdrop}: wide ${CAMERA_MOVES[move].en} orients the viewer before any coverage (new location = wide first).`
          );
          break;
        }
        case "enter":
        case "exit":
        case "move": {
          const st = state.get(actor);
          if (!st) break;
          const off = st.pos[0] <= 0 ? "offscreen_left" : "offscreen_right";
          const blockMark = String(blocking[actor] || "center").split(":")[0];
          const from = beat.type === "enter" ? markPos(beat.from || off, set, backdrop) : st.pos.slice();
          const rawTo =
            beat.type === "enter"
              ? markPos(beat.to || blockMark, set, backdrop)
              : beat.type === "exit"
              ? markPos(beat.to || off, set, backdrop)
              : approachPoint(beat.to || beat.target, from, backdrop, state) || markPos(beat.to || beat.target || "center", set, backdrop);
          const goal = beat.to || beat.target;
          const to = beat.type === "exit" ? rawTo : clearSpot(actor, rawTo, castIds.includes(goal) ? goal : null);
          const pose = TRAVEL_POSES.has(beat.pose) ? beat.pose : "walk";
          const dir = to[0] >= from[0] ? "right" : "left";
          addShot(
            beat,
            {
              role: beat.type === "enter" ? "Entrance / 入场" : beat.type === "exit" ? "Exit / 离场" : "Move / 走位",
              durationSec: pose === "walk" ? 2.4 : 1.8,
              // Entrances walk into a frame that waits for them (composed on where everyone ends
              // up, with the nearest onlooker in it); exits walk out of one; moves within the set
              // truck along.
              camera:
                beat.type === "move"
                  ? { size: "fs", subject: actor, move: dir === "right" ? "truck_right" : "truck_left", lens: 28, handheld: pose === "walk" ? 0.1 : 0.3 }
                  : (() => {
                      const spot = beat.type === "enter" ? to : from;
                      const near = [...present].filter((o) => o !== actor && state.get(o)).sort((a, b) => Math.abs(state.get(a).pos[0] - spot[0]) - Math.abs(state.get(b).pos[0] - spot[0]))[0];
                      const withNear = near && Math.abs(state.get(near).pos[0] - spot[0]) < 1.6;
                      return { size: "fs", subject: withNear ? [actor, near] : actor, move: "static", hold: beat.type === "enter" ? "end" : "start", lens: 28, handheld: 0.12 };
                    })(),
              actors: snapshot({ [actor]: { fromPos: from, toPos: to, pose, yaw: dir === "right" ? 0.9 : -0.9 } }),
              actionEn: beat.type === "move" ? `${nm(actor)} ${pose}s to a new mark` : `${nm(actor)} ${pose}s ${beat.type === "enter" ? "into" : "out of"} frame`,
              actionZh: beat.type === "move" ? `${nm(actor)}走位（${pose}）` : `${nm(actor)}${beat.type === "enter" ? "入场" : "离场"}（${pose}）`
            },
            `${beat.type === "enter" ? "Entrance" : beat.type === "exit" ? "Exit" : "Blocking move"}: full shot trucking ${dir} with the move keeps screen direction consistent.`
          );
          st.pos = to;
          st.pose = "idle";
          st.yaw = undefined;
          if (beat.type === "exit") present.delete(actor);
          break;
        }
        case "line": {
          const speaker = actor;
          if (!state.has(speaker)) {
            warnings.push(`Line by unknown speaker "${speaker}" was skipped.`);
            break;
          }
          // Listener: explicit "(emotion -> who)", else whoever spoke last (turn-taking), else nearest.
          const listener =
            beat.to && state.has(beat.to) ? beat.to : lastSpeaker && lastSpeaker !== speaker && present.has(lastSpeaker) ? lastSpeaker : partnerOf(speaker);
          lastSpeaker = speaker;
          const st = state.get(speaker);
          const face = faceFor(emotion, st.expression);
          st.expression = face;
          if (EMOTION_BROWS[emotion]) st.brows = EMOTION_BROWS[emotion];
          const text = beat.zh || beat.en || "";
          const read = readingSeconds(text);
          const pair = [speaker, listener].sort().join("|");
          // A pair gets one two-shot per scene; after that coverage is singles / OTS.
          const firstOfExchange = !establishedPairs.has(pair) && !INTENSE.has(emotion);
          establishedPairs.add(pair);
          lineCount++;
          const intense = INTENSE.has(emotion);
          const isShort = (beat.zh && beat.zh.length <= 8) || (!beat.zh && String(beat.en || "").split(/\s+/).length <= 4);
          const bubble = dialogueStyle === "bubble" || (dialogueStyle === "auto" && isShort);
          const line = { speaker, ...bilingual(beat.zh, beat.en), emotion, bubble: bubble || undefined, audio: beat.audio };
          const facing = faceSide(st.pos[0], listener ? state.get(listener).pos[0] : 0);
          let camera;
          let why;
          if (firstOfExchange && listener) {
            camera = { size: "ms", subject: [speaker, listener], move: read > 3 ? "push_in" : "static", intensity: 0.5, handheld: 0.08 };
            why = `Line opens a new exchange: medium two-shot shows who talks to whom before cutting into singles.`;
          } else if (listener && lineCount % 3 === 0 && !intense && st.pose !== "sit" && state.get(listener).pose !== "sit") {
            camera = { size: "mcu", subject: speaker, ots: listener, move: "static", handheld: 0.1 };
            why = `Shot/reverse-shot over ${listener}'s shoulder keeps both characters in the geography of the argument.`;
          } else {
            const size = intense ? "cu" : "mcu";
            camera = { size, subject: speaker, side: facing, move: intense ? "zoom_punch" : read > 3.2 ? "push_in" : "static", intensity: intense ? 0.7 : 0.5, handheld: 0.12 };
            if (intense && (emotion === "angry" || emotion === "furious")) Object.assign(camera, { shake: 0.35, shakeAt: 0.1 });
            why = intense
              ? `${emotion} line: tighter ${SHOT_SIZES[size].en} with a snap zoom sells the outburst.`
              : `Single on ${speaker} from the side they face (face to the lens, 180° rule respected); ${read > 3.2 ? "slow push-in for a longer line" : "locked-off so the line lands"}.`;
          }
          // Long lines are split across speaker + listener reaction (classic L-cut coverage).
          if (read > 3.7 && listener) {
            const zhParts = splitLine(beat.zh);
            const enParts = splitLine(beat.en);
            addShot(
              beat,
              {
                role: "Dialogue / 台词",
                durationSec: readingSeconds(zhParts[0] || enParts[0]) + 0.35,
                camera,
                actors: snapshot({ [listener]: { gaze: speaker } }),
                dialogue: [{ ...line, ...bilingual(zhParts[0], enParts[0]) }],
                actionEn: `${nm(speaker)} starts the line "${short(enParts[0] || zhParts[0], 30)}"`,
                actionZh: `${nm(speaker)}说出前半句「${short(zhParts[0] || enParts[0], 16)}」`
              },
              why
            );
            addShot(
              { type: "reaction" },
              {
                role: "Listener reaction / 听者反应",
                durationSec: readingSeconds(zhParts[1] || enParts[1]) + 0.35,
                camera: { size: "mcu", subject: listener, side: faceSide(state.get(listener).pos[0], st.pos[0]), move: "push_in", intensity: 0.4, handheld: 0.1 },
                actors: snapshot({ [listener]: { gaze: speaker } }),
                dialogue: [{ ...line, ...bilingual(zhParts[1], enParts[1]) }],
                actionEn: `${nm(listener)} listens and reacts while ${nm(speaker)} finishes the line "${short(enParts[1] || zhParts[1], 30)}"`,
                actionZh: `${nm(speaker)}继续说「${short(zhParts[1] || enParts[1], 16)}」，镜头给到${nm(listener)}的反应`
              },
              `Long line continues over ${listener}'s reaction (L-cut): the audience reads how it lands.`
            );
          } else {
            addShot(
              beat,
              {
                role: "Dialogue / 台词",
                durationSec: Math.max(read + 0.35, 1.3),
                camera,
                actors: snapshot({ [listener]: { gaze: speaker } }),
                dialogue: [line],
                actionEn: `${GESTURE[emotion] && listener ? `${nm(speaker)} ${GESTURE[emotion].en} ${nm(listener)}` : `${nm(speaker)} faces ${listener ? nm(listener) : "the camera"}${emotion ? ` (${emotion})` : ""}`}, delivering "${short(beat.en || beat.zh, 30)}"`,
                actionZh: `${GESTURE[emotion] && listener ? `${nm(speaker)}${GESTURE[emotion].zh}${nm(listener)}` : `${nm(speaker)}面向${listener ? nm(listener) : "镜头"}`}，说出「${short(beat.zh || beat.en, 16)}」`,
                beatIntent: beat.intent || "",
                audienceRead: beat.read || ""
              },
              why
            );
          }
          break;
        }
        case "reaction": {
          const st = state.get(actor);
          if (!st) break;
          const prev = st.expression;
          const face = faceFor(emotion || beat.expression, "shocked");
          st.expression = face;
          if (EMOTION_BROWS[emotion]) st.brows = EMOTION_BROWS[emotion];
          const comedic = tone === "comedy" && (face === "shocked" || face === "deadpan" || face === "smirk");
          const cause = beat.target || partnerOf(actor);
          addShot(
            beat,
            {
              role: "Reaction / 反应",
              durationSec: comedic ? 1.2 : 1.6,
              camera: { size: "cu", subject: actor, side: faceSide(st.pos[0]), move: comedic && face !== "deadpan" ? "zoom_punch" : face === "deadpan" ? "static" : "push_in", intensity: 0.6 },
              actors: snapshot({ [actor]: { expression: prev, expressionTo: face, expressionAt: 0.25, gaze: cause } }),
              actionEn: `${nm(actor)}'s face turns ${face} in response to ${short(lastEvent.en, 40)}`,
              actionZh: `${nm(actor)}听到/看到「${short(lastEvent.zh, 18)}」，表情变为${face}`,
              music: face === "deadpan" && tone === "comedy" ? { cue: "stop" } : undefined
            },
            face === "deadpan"
              ? `Deadpan reaction: locked-off close-up and a music drop-out; stillness is the joke.`
              : `Reaction close-up: the expression change happens on camera (cause -> effect).`
          );
          break;
        }
        case "action":
        case "gag": {
          const st = state.get(actor);
          if (!st) break;
          const pose = beat.pose || (beat.type === "gag" ? "faceplant" : "slam");
          const target = beat.target;
          const targetIsActor = target && castIds.includes(target);
          // Targets may be cast ids, prop ids, stage targets or backdrop landmarks (empty_seat,
          // counter_top...); the camera solver ignores ids it cannot resolve.
          // A seat sits under the performer: frame the performer (a full shot keeps the seat in view).
          const subject = target && pose !== "sit" ? [actor, target] : actor;
          const isGag = beat.type === "gag" || ["faceplant", "fall_rigid", "plank_fall"].includes(pose);
          const travelGoal = TRAVEL_POSES.has(pose) ? (beat.to ? markPos(beat.to, set, backdrop) : target ? approachPoint(target, st.pos, backdrop, state) : null) : null;
          const travelTo = travelGoal && clearSpot(actor, travelGoal, targetIsActor ? target : null);
          const travel = !!travelTo;
          const over = { pose, expression: faceFor(emotion, isGag ? "dizzy" : st.expression) };
          // A faceplant never falls into the lens: the body goes down across the frame (profile)
          // or diagonally away from the camera, onto free floor inside the set, clear of everyone
          // still standing there and not hidden behind them (the camera may swing to the
          // faller's side to see past an onlooker).
          let fallAz = 0;
          // Behind a work table the gag is a head-desk: face-first onto the bricks, in full view.
          const desk = pose === "faceplant" ? DESKS[backdrop] : null;
          const atDesk = !!desk && Math.abs(st.pos[0]) < desk.halfX - 0.1 && st.pos[2] <= desk.back + 0.12 && st.pos[2] > desk.back - 0.6;
          if (atDesk) {
            over.pose = "headdesk";
            over.yaw = 0;
          }
          if (pose === "faceplant" && !atDesk) {
            const L = 1.6;
            const others = [...present].filter((o) => o !== actor).map((o) => state.get(o).pos);
            const out = st.pos[0] >= 0 ? 1 : -1;
            const segDist = (q, a, b) => {
              const abx = b[0] - a[0];
              const abz = b[2] - a[2];
              const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * abx + (q[2] - a[2]) * abz) / (abx * abx + abz * abz || 1)));
              return Math.hypot(a[0] + abx * t - q[0], a[2] + abz * t - q[2]);
            };
            const fits = (yw, azDeg) => {
              const head = [st.pos[0] + Math.sin(yw) * L, 0, st.pos[2] + Math.cos(yw) * L];
              if (Math.abs(head[0]) > STAGE_X + 0.15 || head[2] < -1.45 || head[2] > 1.3) return false;
              if (!others.every((q) => segDist(q, st.pos, head) > 0.5)) return false;
              const cx = Math.sin((azDeg * Math.PI) / 180);
              const cz = Math.cos((azDeg * Math.PI) / 180);
              for (const t of [0.4, 0.7, 1]) {
                const bx = st.pos[0] + (head[0] - st.pos[0]) * t;
                const bz = st.pos[2] + (head[2] - st.pos[2]) * t;
                for (const q of others) {
                  const rx = q[0] - bx;
                  const rz = q[2] - bz;
                  if (rx * cx + rz * cz > 0.15 && Math.abs(rx * cz - rz * cx) < 0.45) return false;
                }
              }
              return true;
            };
            let pick = null;
            for (const yw of [out * 1.35, -out * 1.35, out * 2.35, -out * 2.35, out * 0.85, -out * 0.85, Math.PI]) {
              const az = [0, out * 25, out * 40, -out * 25, -out * 40].find((a) => fits(yw, a));
              if (az !== undefined) {
                pick = [yw, az];
                break;
              }
            }
            [over.yaw, fallAz] = pick || [Math.PI, 0];
          }
          if (travel) {
            over.fromPos = st.pos.slice();
            over.toPos = travelTo;
          }
          if (pose === "sit") {
            const seat = (target && (seatsOf(backdrop) || {})[target]) || nearestSeat(backdrop, st.pos);
            if (seat) {
              over.pos = seat.slice();
              over.yaw = 0;
              st.pos = seat.slice();
              st.yaw = 0;
            }
          }
          if (beat.prop) over.handPropR = beat.prop;
          // A gag lands harder with its witness in frame: keep the nearest onlooker in the full shot.
          const onlooker = isGag
            ? [...present].filter((o) => o !== actor && Math.abs(state.get(o).pos[0]) <= STAGE_X && Math.abs(state.get(o).pos[0] - st.pos[0]) < 1.9).sort((a, b) => Math.abs(state.get(a).pos[0] - st.pos[0]) - Math.abs(state.get(b).pos[0] - st.pos[0]))[0]
            : null;
          const camera = isGag
            ? { size: "fs", subject: onlooker ? [actor, onlooker] : actor, move: "static", lens: 28, shake: 0.55, shakeAt: 0.55, ...(fallAz ? { azimuth: fallAz } : {}), ...(pose === "faceplant" && !atDesk ? { angle: "high" } : {}) }
            : travel
            ? { size: "fs", subject: actor, move: "follow", lens: 28, handheld: 0.35 }
            : { size: pose === "sit" ? "fs" : Array.isArray(subject) ? "mws" : "ms", subject, move: pose === "slam" ? "push_in" : "static", intensity: 0.5, shake: pose === "slam" ? 0.45 : 0, shakeAt: 0.6, handheld: 0.12 };
          addShot(
            beat,
            {
              role: isGag ? "Gag / 笑点" : "Action / 动作",
              durationSec: POSE_SEC[pose] || 1.6,
              camera,
              actors: snapshot({ [actor]: over }),
              interaction: target && !targetIsActor && !travel ? { actorId: actor, hand: "right", propId: target, intent: beat.intent || (pose === "slam" ? "slam" : "point"), contact: "flush-flat", visibility: "camera-facing" } : undefined,
              actionEn: beat.note || `${nm(actor)} performs ${pose}${target ? ` toward ${nm(target)}` : ""}`,
              actionZh: beat.noteZh || beat.note || `${nm(actor)}做出${pose}${target ? `（对${nm(target)}）` : ""}`,
              sfx: beat.sfx ? undefined : isGag ? [{ cue: "impact", at: (POSE_SEC[pose] || 1.6) * 0.55 }] : pose === "slam" ? [{ cue: "clack", at: 0.8 }] : undefined,
              music: isGag ? { cue: "hit" } : undefined
            },
            isGag
              ? `Physical comedy plays wide and locked-off (full body readable) with an impact shake on the hit.`
              : travel
              ? `Movement beat: follow shot with handheld energy keeps momentum.`
              : `Action framed ${Array.isArray(subject) ? "with its target in the same frame (cause and effect readable)" : "on the performer"}.`
          );
          if (travel) st.pos = over.toPos;
          st.pose = PERSISTENT_POSES.has(pose) ? pose : "idle";
          if (isGag) st.expression = over.expression;
          // A gag earns a reaction cutaway from the nearest witness.
          const witness = partnerOf(actor);
          if (isGag && witness && beat.reaction !== false) {
            const w = state.get(witness);
            const wFace = beat.witnessFace || (tone === "comedy" ? "smirk" : "shocked");
            addShot(
              { type: "reaction" },
              {
                role: "Witness reaction / 旁观反应",
                durationSec: 1.1,
                camera: { size: "cu", subject: witness, move: tone === "comedy" ? "zoom_punch" : "push_in", intensity: 0.5, side: faceSide(w.pos[0]) },
                actors: snapshot({ [witness]: { expression: w.expression, expressionTo: wFace, expressionAt: 0.2, gaze: actor }, [actor]: { pose: "idle" } }),
                actionEn: `${nm(witness)} watches ${nm(actor)}'s ${pose} and reacts`,
                actionZh: `${nm(witness)}看着${nm(actor)}${pose}后的反应`
              },
              `Reaction cutaway after the gag: the laugh is doubled by someone watching it.`
            );
            w.expression = wFace;
          }
          break;
        }
        case "give":
        case "hold": {
          // The actor holds an object from now on (built-in prop or any free-form asset).
          const st = state.get(actor);
          const item = beat.target || beat.prop || beat.item;
          if (!st || !item) break;
          st.held = item;
          // Picking up a placed prop (by id or asset name) takes it out of the set from now on.
          const taken = props.findIndex((pl) => pl && (pl.id === item || pl.asset === item));
          st.heldFrom = taken >= 0 ? props[taken] : null;
          if (taken >= 0) {
            if (props[taken].asset) st.held = props[taken].asset;
            props = props.filter((_, i) => i !== taken);
          }
          const itemName = (assets[item] && (assets[item].description || assets[item].descriptionZh)) || String(item).replace(/_/g, " ");
          const itemNameZh = (assets[item] && (assets[item].descriptionZh || assets[item].description)) || itemName;
          addShot(
            beat,
            {
              role: "Prop / 道具",
              durationSec: 1.5,
              // Frame the performer AND the hand so the object is never cut by the frame edge.
              camera: { size: "ms", subject: [actor, `${actor}:hand_r`], move: "push_in", intensity: 0.45, handheld: 0.08 },
              actors: snapshot({ [actor]: { expression: faceFor(emotion, st.expression), yaw: 0 } }),
              interaction: { actorId: actor, hand: "right", propId: st.held, intent: "present", contact: "flush-flat", visibility: "camera-facing" },
              actionEn: beat.note || `${nm(actor)} holds up the ${itemName}`,
              actionZh: beat.noteZh || beat.note || `${nm(actor)}亮出${itemNameZh}`
            },
            `Prop beat: a medium push-in so the new object reads in the performer's hand.`
          );
          break;
        }
        case "drop": {
          // Put the held free-form object down at the actor's feet (built-in hand props just vanish).
          const st = state.get(actor);
          if (!st) break;
          if (st.held && (st.heldFrom || assets[st.held])) {
            const base = st.heldFrom || { asset: st.held };
            props = [...props, { ...base, pos: [Number((st.pos[0] + 0.28).toFixed(2)), 0, Number((st.pos[2] + 0.18).toFixed(2))] }];
          }
          st.held = "";
          st.heldFrom = null;
          break;
        }
        case "insert": {
          let target = beat.target || actor;
          // Inserting a set piece that has a prop on it (PLACE cake counter) shows the prop.
          const surf = surfaces[target];
          const onTop = surf ? props.find((pl) => pl && Array.isArray(pl.pos) && Math.abs(pl.pos[0] - surf[0]) < 0.05 && Math.abs(pl.pos[1] - surf[1]) < 0.05 && Math.abs(pl.pos[2] - surf[2]) < 0.05) : null;
          if (onTop && (onTop.id || typeof onTop.asset === "string")) target = onTop.id || onTop.asset;
          addShot(
            beat,
            {
              role: "Insert / 道具特写",
              durationSec: 1.2,
              camera: { size: "insert", subject: target, move: "push_in", intensity: 0.4, lens: 55 },
              actors: snapshot(),
              actionEn: beat.note || `detail of ${nm(target)}`,
              actionZh: beat.noteZh || beat.note || `${nm(target, "zh")}细节特写`
            },
            `Insert on ${target}: shows the audience the object the next beat depends on.`
          );
          break;
        }
        case "realize": {
          const st = state.get(actor);
          if (!st) break;
          const prev = st.expression;
          const face = faceFor(emotion || beat.expression, "shocked");
          st.expression = face;
          const dramatic = tone === "drama" || tone === "tension" || tone === "horror" || tone === "epic";
          addShot(
            beat,
            {
              role: "Realization / 意识到",
              durationSec: dramatic ? 2.4 : 1.9,
              camera: { size: "cu", subject: actor, move: dramatic && beat.vertigo !== false ? "dolly_zoom" : "push_in", intensity: dramatic ? 0.8 : 0.7, side: faceSide(st.pos[0]) },
              actors: snapshot({ [actor]: { expression: prev, expressionTo: face, expressionAt: 0.45, brows: "raised" } }),
              actionEn: `${nm(actor)} freezes, realizing what ${short(lastEvent.en, 36)} means`,
              actionZh: `${nm(actor)}愣住，意识到「${short(lastEvent.zh, 18)}」意味着什么`,
              music: { cue: tone === "comedy" ? "stop" : "drop" }
            },
            dramatic ? `Realization: dolly zoom distorts the world around the character.` : `Realization: slow push-in plus music drop-out; the beat breathes before the punchline.`
          );
          break;
        }
        case "reveal": {
          const target = beat.target || actor;
          const tActor = castIds.includes(target) ? target : null;
          if (tActor) ensureActor(tActor);
          const over = {};
          if (tActor) {
            const st = state.get(tActor);
            if (beat.pose) {
              over[tActor] = { pose: beat.pose };
              st.pose = PERSISTENT_POSES.has(beat.pose) ? beat.pose : "idle";
              const seat = beat.pose === "sit" ? nearestSeat(backdrop, st.pos) : null;
              if (seat) {
                st.pos = seat;
                st.yaw = 0;
                over[tActor] = { pose: "sit", pos: seat.slice(), yaw: 0 };
              }
            }
            if (beat.expression || emotion) {
              st.expression = faceFor(emotion || beat.expression, st.expression);
              over[tActor] = { ...(over[tActor] || {}), expression: st.expression };
            }
          }
          addShot(
            beat,
            {
              role: "Reveal / 揭示",
              durationSec: 2.2,
              camera: { size: "ws", subject: tActor ? [...present] : target, move: "pull_out", intensity: 0.9, lens: 28 },
              actors: snapshot(over),
              actionEn: beat.note || `the camera pulls back to reveal ${nm(target)}`,
              actionZh: beat.noteZh || beat.note || `镜头拉远揭示${nm(target)}`,
              music: { cue: "hit", energy: 0.8 }
            },
            `Reveal: pull-back widens from detail to context so the twist lands as new information.`
          );
          break;
        }
        case "standoff": {
          const [a, b] = (beat.actors && beat.actors.length >= 2 ? beat.actors : presentList).slice(0, 2);
          if (!a || !b) break;
          ensureActor(a);
          ensureActor(b);
          for (const who of [a, b]) {
            const st = state.get(who);
            st.expression = faceFor(beat.expression || "angry", st.expression);
            st.brows = "furrowed";
            addShot(
              beat,
              {
                role: "Standoff / 对峙",
                durationSec: 1.0,
                camera: { size: "ecu", subject: who, angle: "low", move: "push_in", intensity: 0.6, side: faceSide(st.pos[0], state.get(who === a ? b : a).pos[0]) },
                actors: snapshot({ [who]: { gaze: who === a ? b : a } }),
                actionEn: `${nm(who)} glares at ${nm(who === a ? b : a)}`,
                actionZh: `${nm(who)}怒视${nm(who === a ? b : a)}`,
                music: { energy: 0.85 }
              },
              `Standoff: alternating low-angle extreme close-ups, cutting faster each time.`
            );
          }
          addShot(
            beat,
            {
              role: "Standoff wide / 对峙全景",
              durationSec: 1.4,
              camera: { size: "fs", subject: [a, b], angle: "low", dutch: 8, move: "push_in", intensity: 0.5 },
              actors: snapshot({ [a]: gestureFor(a, "arms_crossed"), [b]: gestureFor(b, "hands_on_hips") }),
              actionEn: `${nm(a)} and ${nm(b)} face off`,
              actionZh: `${nm(a)}与${nm(b)}正面对峙`,
              music: { energy: 0.9 }
            },
            `Dutch-tilted low two-shot resets geography at peak tension.`
          );
          break;
        }
        case "chase": {
          const ids = (beat.actors && beat.actors.length ? beat.actors : presentList).slice(0, 2);
          ids.forEach(ensureActor);
          const dirSign = beat.direction === "left" ? -1 : 1;
          const segs = [
            { size: "fs", move: "follow", angle: "eye", handheld: 0.45, lens: 24 },
            { size: "mws", move: dirSign > 0 ? "truck_right" : "truck_left", angle: "low", handheld: 0.3, lens: 28 },
            { size: "ws", move: "pull_out", angle: "high", handheld: 0.2, lens: 24 }
          ];
          segs.forEach((cam, k) => {
            const over = {};
            ids.forEach((id, j) => {
              const st = state.get(id);
              const from = [st.pos[0] - dirSign * 0.9, 0, st.pos[2]];
              const to = [st.pos[0] + dirSign * 0.9, 0, st.pos[2]];
              over[id] = { pose: "run", fromPos: from, toPos: to, yaw: dirSign * 1.0, expression: j === 0 ? "shocked" : "angry" };
            });
            addShot(
              beat,
              {
                role: "Chase / 追逐",
                durationSec: 1.4,
                camera: { ...cam, subject: ids },
                actors: snapshot(over),
                actionEn: `${ids.map(nm).join(" and ")} run (${k + 1}/3)`,
                actionZh: `${ids.map(nm).join("与")}奔跑追逐（${k + 1}/3）`,
                music: { energy: 1 },
                transitionIn: k > 0 ? "cut" : undefined
              },
              `Chase coverage ${k + 1}/3: varied sizes and angles with consistent screen direction (${dirSign > 0 ? "left-to-right" : "right-to-left"}).`
            );
          });
          break;
        }
        case "celebrate": {
          const st = state.get(actor);
          if (!st) break;
          st.expression = "grin";
          addShot(
            beat,
            {
              role: "Celebrate / 庆祝",
              durationSec: 2.0,
              camera: { size: "mws", subject: actor, angle: "low", move: "orbit_right", intensity: 0.8, lens: 28 },
              actors: snapshot({ [actor]: { pose: "cheer", expression: "grin" } }),
              actionEn: `${nm(actor)} celebrates`,
              actionZh: `${nm(actor)}欢呼庆祝`,
              sfx: [{ cue: "win", at: 0.1 }],
              music: { energy: 1 }
            },
            `Triumph: low-angle orbit makes the win feel heroic.`
          );
          break;
        }
        case "time_skip": {
          pendingTransition = "dip_black";
          pendingTitle = { ...bilingual(beat.zh, beat.en), position: "center", sec: 1.6 };
          notes.push(null);
          break;
        }
        case "button":
        case "cta": {
          const who = actor && state.has(actor) ? actor : presentList[0];
          const st = who ? state.get(who) : null;
          if (st && (beat.expression || emotion)) st.expression = faceFor(emotion || beat.expression, st.expression);
          const isCta = beat.type === "cta";
          const lineText = beat.type === "button" && (beat.zh || beat.en) ? [{ speaker: who, ...bilingual(beat.zh, beat.en), emotion }] : undefined;
          // The ending is performed: the CTA lead shrugs at a question (everyone else waves),
          // a button lands on a gesture that matches the face.
          const endOver = {};
          if (isCta) {
            const question = /[?？]/.test(`${beat.zh || ""}${beat.en || ""}`);
            for (const id of presentList) Object.assign((endOver[id] = {}), gestureFor(id, id === who && question ? "shrug" : "wave"));
          } else if (who && st) endOver[who] = gestureFor(who, BUTTON_GESTURE[st.expression]);
          addShot(
            beat,
            {
              role: isCta ? "CTA / 结尾互动" : "Button / 收尾梗",
              durationSec: isCta ? 2.4 : Math.max(2.0, lineText ? readingSeconds(beat.zh || beat.en) + 0.6 : 2.0),
              camera: isCta ? { size: "ws", subject: presentList, move: "crane_up", intensity: 0.6 } : { size: "ms", subject: who, move: "static", handheld: 0.05 },
              actors: snapshot(endOver),
              dialogue: lineText,
              titleCard: isCta ? { ...bilingual(beat.zh, beat.en), position: "center", sec: 2.4 } : undefined,
              actionEn: isCta ? "closing question to the audience" : `${nm(who)} lands the final beat`,
              actionZh: isCta ? "结尾向观众抛出问题" : `${nm(who)}抛出最后的梗`,
              music: { energy: isCta ? 0.5 : 0.3, cue: isCta ? "" : "stop" },
              sfx: isCta ? undefined : [{ cue: "pop", at: 0.15 }]
            },
            isCta ? `CTA: crane up and out, leaving room for the question card.` : `Button: hold the frame still; silence before the last laugh.`
          );
          break;
        }
        case "title": {
          pendingTitle = { ...bilingual(beat.zh, beat.en), position: "center", sec: Number(beat.sec) || 2 };
          notes.push(null);
          break;
        }
        default:
          warnings.push(`Unknown beat type "${beat.type}" skipped.`);
      }
    }
  });
  const directorNotes = notes.filter((n) => n !== null);

  // A picture the story comes back to (the same insert twice, a second face-off) says so, so
  // prompts and the duplicate-shot check read it as a callback and not as a copied shot.
  const timesSeen = new Map();
  for (const s of shots) {
    const key = String(s.actionEn || "").trim().toLowerCase();
    if (!key) continue;
    const n = (timesSeen.get(key) || 0) + 1;
    timesSeen.set(key, n);
    if (n > 1) {
      s.actionEn = `${s.actionEn} (seen again${n > 2 ? `, time ${n}` : ""})`;
      if (s.actionZh) s.actionZh = `${s.actionZh}（${n > 2 ? `第 ${n} 次出现` : "再次出现"}）`;
    }
  }

  // ---- Global passes -------------------------------------------------------------------

  // 1. Anti jump-cut: consecutive shots on the same subject must change size by >= 2 steps
  //    or change side/angle; otherwise the cut feels like a glitch.
  for (let i = 1; i < shots.length; i++) {
    const a = shots[i - 1].camera;
    const b = shots[i].camera;
    if (shots[i].transitionIn && shots[i].transitionIn !== "cut") continue;
    const sa = JSON.stringify(a.subject ?? "all");
    const sb = JSON.stringify(b.subject ?? "all");
    if (sa !== sb || a.ots || b.ots) continue;
    const da = SHOT_SIZE_ORDER.indexOf(a.size);
    const db = SHOT_SIZE_ORDER.indexOf(b.size);
    const sameSide = (a.side || "") === (b.side || "") && (a.angle || "eye") === (b.angle || "eye");
    if (da >= 0 && db >= 0 && Math.abs(da - db) < 2 && sameSide) {
      const wideBeat = WIDE_BEATS.has(shots[i].beat);
      b.side = b.side === "left" ? "right" : b.side === "right" ? "left" : da % 2 ? "left" : "right";
      if (wideBeat) {
        // Physical beats must stay wide enough to read the body: change the angle instead.
        b.angle = (a.angle || "eye") === "high" ? "low" : "high";
      } else {
        b.size = db >= 5 ? sizeStep(b.size, -2) : sizeStep(b.size, 2);
      }
      shots[i].cameraEn = describeCamera(b, "en");
      shots[i].cameraZh = describeCamera(b, "zh");
      directorNotes[i] = `${directorNotes[i]} (Adjusted to ${SHOT_SIZES[b.size].code}/${b.angle || "eye"}/${b.side} to avoid a jump cut.)`;
    }
  }

  // 2. Hook: the first 2-3 seconds must already be interesting.
  const hookMode = String(story.hook || "auto").toLowerCase();
  let spec;
  if (hookMode === "cold_open" || (hookMode === "auto" && targetSec >= 50)) {
    const peakIdx = shots.findIndex((s) => s.beat === "gag" || s.beat === "reveal") >= 0 ? shots.findIndex((s) => s.beat === "gag" || s.beat === "reveal") : shots.findIndex((s) => s.beat === "standoff");
    if (peakIdx > 1) {
      const teaser = JSON.parse(JSON.stringify(shots[peakIdx]));
      teaser.role = "Cold open teaser / 冷开场预告";
      teaser.actionEn = `Flash-forward teaser: ${teaser.actionEn}`;
      teaser.actionZh = `冷开场预告：${teaser.actionZh}`;
      teaser.beatIntent = `Promise the payoff: ${teaser.beatIntent || ""}`;
      teaser.durationSec = Math.min(1.8, teaser.durationSec);
      teaser.titleCard = undefined;
      teaser.dialogue = undefined;
      teaser.transitionIn = undefined;
      teaser.grade = teaser.grade || "pop";
      teaser.music = { energy: 0.9, cue: "hit" };
      shots.unshift(teaser);
      directorNotes.unshift("Cold open: flash-forward to the biggest moment so the first 2 seconds promise a payoff.");
      sceneOf.unshift(sceneOf[peakIdx]);
      const back = shots[1];
      back.transitionIn = "dip_white";
      back.titleCard = back.titleCard || { zh: story.flashbackZh || "事情要从几分钟前说起……", en: story.flashbackEn || "A few minutes earlier...", position: "center", sec: 1.6 };
    }
  }
  if (shots[0] && shots[0].durationSec > 2.6) shots[0].durationSec = 2.4;

  // 3. Pacing curve + fit to target duration.
  const total0 = shots.reduce((acc, s) => acc + s.durationSec, 0);
  let cum = 0;
  for (const s of shots) {
    const p = cum / Math.max(1, total0);
    cum += s.durationSec;
    const isDialogue = Array.isArray(s.dialogue) && s.dialogue.length > 0;
    const act = p < 0.08 ? 0.92 : p < 0.3 ? 1.04 : p < 0.75 ? 1.0 - (p - 0.3) * 0.4 : p < 0.9 ? 0.8 : 1.1;
    const emotional = s.beat === "realize" || s.beat === "button";
    const f = (emotional ? Math.max(1, act) : act) * pacing;
    const minDur = isDialogue ? s.durationSec : 0.8;
    s.durationSec = Math.max(minDur, s.durationSec * f);
  }
  let total = shots.reduce((acc, s) => acc + s.durationSec, 0);
  if (targetSec > 0) {
    const flexible = shots.filter((s) => !(Array.isArray(s.dialogue) && s.dialogue.length));
    const flexSum = flexible.reduce((acc, s) => acc + s.durationSec, 0);
    const gap = targetSec - total;
    if (flexSum > 0 && Math.abs(gap) > targetSec * 0.03) {
      const k = clamp((flexSum + gap) / flexSum, 0.72, 1.45);
      for (const s of flexible) s.durationSec = clamp(s.durationSec * k, 0.7, 5.5);
      // Dialogue shots get breathing room too when the story is short.
      if (gap > 0 && k >= 1.45) {
        for (const s of shots) if (s.dialogue && s.dialogue.length) s.durationSec = Math.min(s.durationSec * 1.15, s.durationSec + 0.8);
      }
    }
    total = shots.reduce((acc, s) => acc + s.durationSec, 0);
    if (total < targetSec * 0.85) warnings.push(`Story is short for ${targetSec}s (${total.toFixed(1)}s after pacing). Add beats (reactions, inserts, a second scene) rather than stretching shots.`);
    if (total > targetSec * 1.15) warnings.push(`Story runs long for ${targetSec}s (${total.toFixed(1)}s). Cut lines or beats; dialogue shots are never compressed below reading speed.`);
  }
  // The hook must land inside 3 s even after the fit stretched the opening shot.
  if (shots[0] && !(Array.isArray(shots[0].dialogue) && shots[0].dialogue.length) && shots[0].durationSec > 2.9) shots[0].durationSec = 2.9;
  for (const s of shots) s.durationSec = Number(s.durationSec.toFixed(2));
  total = shots.reduce((acc, s) => acc + s.durationSec, 0);

  // 4. Music energy defaults by position (the soundtrack follows the story arc).
  cum = 0;
  for (const s of shots) {
    const p = cum / total;
    cum += s.durationSec;
    s.music = s.music || {};
    if (s.music.energy === undefined) s.music.energy = Number((p < 0.06 ? 0.75 : p < 0.3 ? 0.45 : p < 0.78 ? 0.5 + (p - 0.3) * 0.8 : p < 0.92 ? 0.95 : 0.45).toFixed(2));
  }

  const title = bilingual(story.titleZh || (story.title && story.title.zh) || story.title, story.titleEn || (story.title && story.title.en));
  spec = {
    slug: story.slug || slugify(title.en || title.zh || "episode"),
    titleZh: title.zh,
    titleEn: title.en,
    tone,
    quality: story.quality || "standard",
    fps: story.fps || 24,
    style: story.style || undefined,
    platform: story.platform || story.platforms || undefined,
    captions: story.captions || "zh+en",
    hookText: story.hookText || undefined,
    logline: story.logline || undefined,
    publish: story.publish || undefined,
    look: { grade: toneDef.grade, vignette: 0.16, stopMotion: 12, ...(story.look || {}) },
    endTitle: story.endTitle !== undefined ? story.endTitle || undefined : title.zh || title.en ? { zh: title.zh, en: title.en } : undefined,
    audio: { mood: toneDef.mood, ...(story.audio || {}) },
    durationSeconds: Number(total.toFixed(2)),
    rig: story.rig || "classic-minifig",
    lookSeed: story.lookSeed ?? undefined,
    backdrop: shots[0] ? shots[0].backdrop : "studio",
    cast,
    assets: Object.keys(assets).length ? assets : undefined,
    backdrops: Object.keys(customBackdrops).length ? customBackdrops : undefined,
    dressing: Array.isArray(story.dressing) && story.dressing.length ? story.dressing : undefined,
    stageTargets: Object.values(sets).flatMap((s) => s.stageTargets || []),
    shots: shots.map((s, i) => ({ id: `shot_${String(i + 1).padStart(2, "0")}`, ...s }))
  };
  // How the story rises and falls and where attention may drop: advice for the writer, read
  // from the finished shots. It never changes the spec.
  const arc = readStoryArc(spec);
  const notesMd = formatShotList(spec, directorNotes, warnings, options.lang || story.lang || "zh", { arc, arcImage: options.arcImage });
  return { spec, notes: notesMd, warnings, stats: shotStats(spec), arc };
}

function splitLine(text = "") {
  const s = String(text || "");
  if (!s) return ["", ""];
  const mid = s.length / 2;
  const breaks = [...s.matchAll(/[，,。.!！?？；;、]\s*/g)].map((m) => m.index + m[0].length);
  let best = -1;
  for (const b of breaks) if (best < 0 || Math.abs(b - mid) < Math.abs(best - mid)) best = b;
  if (best <= 0 || best >= s.length) {
    const words = s.split(/\s+/);
    if (words.length > 3) return [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")];
    return [s.slice(0, Math.ceil(mid)), s.slice(Math.ceil(mid))];
  }
  return [s.slice(0, best).trim(), s.slice(best).trim()];
}

function slugify(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 48) || "episode";
}

export function shotStats(spec) {
  const shots = spec.shots || [];
  const total = shots.reduce((acc, s) => acc + (Number(s.durationSec) || 0), 0);
  const sizes = {};
  const moves = {};
  for (const s of shots) {
    const c = s.camera || {};
    sizes[c.size || "preset"] = (sizes[c.size || "preset"] || 0) + 1;
    moves[c.move || "static"] = (moves[c.move || "static"] || 0) + 1;
  }
  const scenes = new Set(shots.map((s) => s.scene)).size;
  return { totalSec: Number(total.toFixed(2)), shots: shots.length, scenes, avgShotSec: Number((total / Math.max(1, shots.length)).toFixed(2)), sizes, moves };
}

/**
 * Wall-clock estimate for the local renderer. Calibrated on an 8-thread laptop CPU running
 * 7 workers (an 80 s, 3-actor draft took 7.5 min of plates); scales with logical cores.
 */
export function estimateRenderMinutes(spec, quality = "standard", logicalCores = os.cpus().length || 8) {
  // Measured wall-seconds per plate on an 8-thread laptop (4 cores, 7 workers). Plates follow
  // the stop-motion rate (12 pictures a second by default), not the delivery fps.
  const wallPerPlate = { draft: 1.2, standard: 2.4, high: 6.0, ultra: 11 }[quality] || 2.4;
  const look = spec.look || {};
  const sm = look.stopMotion === false || look.stopMotion === "off" || look.stopMotion === "smooth" ? 0 : Number(look.stopMotion) || 12;
  const fps = sm > 0 ? Math.min(sm, Number(spec.fps) || 24) : Number(spec.fps) || 24;
  const total = shotStats(spec).totalSec;
  const plates = total * fps * 1.03;
  const encode = total * (quality === "draft" ? 0.35 : 0.8);
  return Number(((plates * wallPerPlate * (8 / Math.max(2, logicalCores)) + encode) / 60).toFixed(1));
}

export function formatShotList(spec, notes = [], warnings = [], lang = "zh", opts = {}) {
  const zh = lang === "zh" || lang === "zh-en";
  const st = shotStats(spec);
  const arc = opts.arc || readStoryArc(spec);
  const lines = [];
  lines.push(`# ${zh ? "导演分镜表" : "Director's Shot List"}: ${spec.titleZh || spec.titleEn}`);
  lines.push("");
  lines.push(
    zh
      ? `- 时长 **${st.totalSec}s** · ${st.shots} 个镜头 · ${st.scenes} 场 · 平均镜头 ${st.avgShotSec}s · 基调 \`${spec.tone}\``
      : `- Duration **${st.totalSec}s** · ${st.shots} shots · ${st.scenes} scenes · ASL ${st.avgShotSec}s · tone \`${spec.tone}\``
  );
  lines.push(`- ${zh ? "景别分布" : "Shot sizes"}: ${Object.entries(st.sizes).map(([k, v]) => `${(SHOT_SIZES[k] || { code: k }).code} ×${v}`).join(" · ")}`);
  lines.push(`- ${zh ? "运镜分布" : "Camera moves"}: ${Object.entries(st.moves).map(([k, v]) => `${k} ×${v}`).join(" · ")}`);
  lines.push(
    `- ${zh ? `本地渲染预估（${os.cpus().length} 线程）` : `Local render estimate (${os.cpus().length} threads)`}: draft ≈ ${estimateRenderMinutes(spec, "draft")} min · standard ≈ ${estimateRenderMinutes(spec, "standard")} min · high ≈ ${estimateRenderMinutes(spec, "high")} min`
  );
  if (arc.applicable) lines.push(`- ${zh ? "故事起伏" : "Story arc"}: ${storyArcSummary(arc, zh ? "zh" : "en")}${zh ? "（见文末）" : " (see the end of this list)"}`);
  const looks = describeEpisodeLooks(spec, zh ? "zh" : "en");
  if (looks.length) lines.push(`- ${zh ? "角色造型" : "Cast looks"}: ${looks.join(" · ")}`);
  if (warnings.length) {
    lines.push("");
    lines.push(`> ⚠️ ${warnings.join("\n> ⚠️ ")}`);
  }
  lines.push("");
  lines.push(zh ? "| # | 时间 | 场 | 节拍 | 镜头（景别 / 角度 / 焦段 / 运镜） | 时长 | 转场 | 台词 | 导演意图 |" : "| # | Time | Sc | Beat | Camera (size / angle / lens / move) | Dur | Transition | Line | Why |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  let t = 0;
  spec.shots.forEach((s, i) => {
    const trans = s.transitionIn ? (TRANSITIONS[s.transitionIn] ? (zh ? TRANSITIONS[s.transitionIn].zh : TRANSITIONS[s.transitionIn].en) : s.transitionIn) : zh ? "切" : "cut";
    const line = (s.dialogue || []).map((d) => `${d.speaker}: ${stripEmphasis(zh ? d.zh || d.en : d.en || d.zh)}`).join(" / ") || (s.titleCard ? `【${s.titleCard.zh || s.titleCard.en}】` : "");
    lines.push(
      `| ${String(i + 1).padStart(2, "0")} | ${t.toFixed(1)}s | ${s.scene ?? ""} | ${s.role} | ${zh ? s.cameraZh : s.cameraEn} | ${s.durationSec}s | ${trans} | ${line.replace(/\|/g, "/")} | ${(notes[i] || "").replace(/\|/g, "/")} |`
    );
    t += s.durationSec;
  });
  lines.push("");
  lines.push(
    zh
      ? "> 规则：新场景先给全景；对话先双人后单人正反打并遵守 180° 轴线；同一主体连续切镜至少跨两级景别或换角度（防跳切）；笑点用全景固定+震屏，再接旁观反应；对白镜头时长不低于阅读时长；整体按 钩子→铺垫→升级→高潮→收尾 的节奏曲线分配时长。"
      : "> Rules: wide first in every new location; dialogue goes two-shot then singles with the 180° rule; same-subject cuts change size by two steps or change angle (no jump cuts); gags play wide with an impact shake, then a witness reaction; dialogue shots never run shorter than reading time; durations follow the hook -> setup -> escalation -> climax -> resolution curve."
  );
  if (arc.applicable) {
    lines.push("");
    lines.push(formatStoryArc(arc, zh ? "zh" : "en", { image: opts.arcImage }));
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------------------

function printHelp() {
  console.log(`Usage:
  node scripts/director.mjs --story <story.json> --out <episode.json> [--notes <shotlist.md>]
  node scripts/director.mjs --script <script.txt> --out <episode.json> [--notes <shotlist.md>]

Options:
  --target <sec>   target duration (60-120 s typical); overrides story.targetSec
  --tone <t>       comedy | cozy | drama | tension | action | horror | epic
  --quality <q>    draft | standard | high | ultra (written into the episode spec)
  --lang <l>       zh | en  (shot-list language, default zh)
  --arc <file>     where to write the story arc chart (default: story_arc.svg next to the notes)
  --no-arc         do not write the chart (the shot list still ends with the story arc notes)
  --json           print { spec, stats, warnings, arc } to stdout instead of writing files`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const argv = process.argv.slice(2);
  const get = (f) => {
    const i = argv.indexOf(f);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : null;
  };
  if (argv.includes("--help") || argv.includes("-h") || (!get("--story") && !get("--script"))) {
    printHelp();
    process.exit(argv.includes("--help") || argv.includes("-h") ? 0 : 1);
  }
  try {
    let story;
    if (get("--story")) story = JSON.parse(fs.readFileSync(path.resolve(get("--story")), "utf8").replace(/^﻿/, ""));
    else story = parseScreenplay(fs.readFileSync(path.resolve(get("--script")), "utf8").replace(/^﻿/, ""));
    if (get("--quality")) story.quality = get("--quality");
    const asJson = argv.includes("--json");
    const out = path.resolve(get("--out") || "episode.json");
    const notesPath = path.resolve(get("--notes") || path.join(path.dirname(out), "shotlist.md"));
    const arcPath = asJson || argv.includes("--no-arc") ? "" : path.resolve(get("--arc") || path.join(path.dirname(notesPath), "story_arc.svg"));
    const lang = get("--lang") || undefined;
    const result = directStory(story, {
      targetSec: get("--target") ? Number(get("--target")) : undefined,
      tone: get("--tone") || undefined,
      lang,
      arcImage: arcPath ? path.relative(path.dirname(notesPath), arcPath).replace(/\\/g, "/") : undefined
    });
    if (asJson) {
      console.log(JSON.stringify({ spec: result.spec, stats: result.stats, warnings: result.warnings, arc: result.arc }, null, 2));
    } else {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, `${JSON.stringify(result.spec, null, 2)}\n`, "utf8");
      fs.mkdirSync(path.dirname(notesPath), { recursive: true });
      fs.writeFileSync(notesPath, `${result.notes}\n`, "utf8");
      console.log(`Directed ${result.stats.shots} shots / ${result.stats.totalSec}s (${result.stats.scenes} scenes, ASL ${result.stats.avgShotSec}s)`);
      console.log(`  spec  -> ${out}`);
      console.log(`  notes -> ${notesPath}`);
      const arcLang = (lang || story.lang || "zh") === "en" ? "en" : "zh";
      if (result.arc.applicable) {
        if (arcPath) {
          fs.mkdirSync(path.dirname(arcPath), { recursive: true });
          fs.writeFileSync(arcPath, storyArcSvg(result.arc, arcLang, (arcLang === "en" ? result.spec.titleEn || result.spec.titleZh : result.spec.titleZh || result.spec.titleEn) || ""), "utf8");
          console.log(`  arc   -> ${arcPath}`);
        }
        console.log(`  story: ${storyArcSummary(result.arc, arcLang)}`);
        // Story notes are advice for the script, not warnings about the render.
        for (const c of result.arc.checks.filter((x) => x.status === "INFO")) {
          const name = c.name.split("/").map((s) => s.trim());
          console.log(`  NOTE: ${arcLang === "en" ? name[0] : name[1] || name[0]}${arcLang === "en" ? ": " : "："}${arcLang === "en" ? c.en : c.zh}`);
        }
      }
      for (const w of result.warnings) console.log(`  WARN: ${w}`);
    }
  } catch (err) {
    console.error(`ERROR: ${err.message}`);
    process.exit(1);
  }
}
