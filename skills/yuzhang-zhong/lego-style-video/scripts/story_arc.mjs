#!/usr/bin/env node
/**
 * Story arc: how a directed episode rises and falls, and where attention may drop.
 *
 * Reads an episode spec (the output of director.mjs) and estimates, shot by shot:
 *   - tension: how charged the moment is (conflict, action, strong feeling);
 *   - fortune: whether things are going well or badly for the hero;
 *   - news: what the viewer gets that is new (a turn, a new place or person, an action,
 *     an outburst, a question, a change of feeling).
 * From these it reports a late start, flat stretches, scenes that end on nothing, turns nobody
 * reacts to, a hero whose fortune never changes, a strongest moment that comes too early and
 * an ending that runs on.
 *
 * Everything here is an estimate from the beats, emotions and faces in the spec. It cannot
 * read the meaning of a line. Treat the notes as places to look again, not as a verdict:
 * they never block a render and never change the spec.
 *
 *   node scripts/story_arc.mjs --spec episode.json [--out arc.md] [--svg arc.svg] [--lang zh|en] [--json]
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round = (v, n = 2) => Number(Number(v).toFixed(n));
const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/**
 * When a note is printed. These are first values, chosen by reading directed stories: they
 * have not been calibrated against retention data, and the story may be right to break them.
 */
export const ARC_LIMITS = {
  newsGapSec: 6, // longest stretch with nothing new at all
  strongGapSec: 14, // longest stretch with no turn, arrival, action, outburst or new place
  turnsPerMinute: 1.5, // fewer than this plays as a straight line
  troubleBySec: 10, // the first trouble should arrive before the later of these two
  troubleByShare: 0.18,
  sceneEndSec: 6, // the end of a scene should hold a reason to watch the next one
  tailSec: 8, // film left after the last turn: the later of these two
  tailShare: 0.15,
  flatRange: 0.25, // tension range under this is one level
  minSwings: 2,
  peakEarlyShare: 0.5, // strongest moment before this share of the film ...
  peakDrop: 0.1, // ... and a second half that stays this far under it
  highRunSec: 14,
  lowRunSec: 9,
  afterPromiseSec: 12, // wait for something new after the opening's promise is paid
  openingTravel: 0.35, // body heights a performer covers in the first second ...
  openingLimb: 0.6 // ... or radians a joint swings, for the opening to count as moving
};

// Camera moves that put motion on screen from the first frame. A slow push on a still
// performer does not.
const LIVELY_CAMERA = new Set(["zoom_punch", "crash_zoom", "dolly_zoom", "truck_left", "truck_right", "orbit_left", "orbit_right", "follow", "whip_in", "whip_out", "handheld", "shake"]);

// How charged a beat is on its own, before the feeling in it is read.
const BEAT_TENSION = {
  establish: 0.2, title: 0.15, time_skip: 0.15, insert: 0.4, realize: 0.65, standoff: 0.85,
  action: 0.6, chase: 0.9, gag: 0.8, reveal: 0.75, celebrate: 0.55, enter: 0.45, exit: 0.35,
  move: 0.35, give: 0.45, drop: 0.4, button: 0.5, cta: 0.25
};
// Arousal: how strongly a feeling is felt, whatever its sign.
const AROUSAL = {
  furious: 0.95, panic: 0.9, scared: 0.85, afraid: 0.85, angry: 0.8, mad: 0.8, shocked: 0.8,
  cry: 0.7, surprised: 0.7, excited: 0.65, hurt: 0.6, annoyed: 0.55, laugh: 0.55, smug: 0.55,
  sad: 0.5, sly: 0.5, teasing: 0.5, confident: 0.5, proud: 0.5, joy: 0.5, confused: 0.5,
  dizzy: 0.5, cocky: 0.5, happy: 0.45, suave: 0.4, satisfied: 0.35, kind: 0.3, warm: 0.3,
  deadpan: 0.3, cold: 0.3, cool: 0.3, content: 0.3, calm: 0.25, neutral: 0.25, unbothered: 0.25,
  relaxed: 0.25, chill: 0.25, bored: 0.2, sleepy: 0.15, tired: 0.15
};
const FACE_AROUSAL = { shocked: 0.8, angry: 0.8, tears: 0.65, dizzy: 0.5, grin: 0.5, smirk: 0.5, man_face: 0.4, deadpan: 0.35, smile: 0.25, chill: 0.25, sleepy: 0.15 };
// Valence: is this good or bad for the character. Anger and surprise stay near the middle:
// they say the character is engaged, not that they are winning or losing.
const VALENCE = {
  joy: 0.8, laugh: 0.8, happy: 0.7, excited: 0.7, proud: 0.7, smug: 0.5, confident: 0.5,
  satisfied: 0.5, cocky: 0.5, sly: 0.4, teasing: 0.4, warm: 0.4, content: 0.4, suave: 0.4,
  kind: 0.3, cool: 0.3, relaxed: 0.3, chill: 0.3, calm: 0.2, unbothered: 0.1, neutral: 0,
  deadpan: 0, bored: -0.1, cold: -0.1, sleepy: -0.1, tired: -0.2, annoyed: -0.2, angry: -0.2,
  mad: -0.2, surprised: -0.2, furious: -0.3, confused: -0.3, shocked: -0.35, dizzy: -0.6,
  scared: -0.7, afraid: -0.7, panic: -0.7, sad: -0.7, hurt: -0.7, cry: -0.8
};
const FACE_VALENCE = { grin: 0.7, smirk: 0.5, man_face: 0.4, smile: 0.3, chill: 0.3, deadpan: 0, sleepy: -0.1, angry: -0.2, shocked: -0.35, dizzy: -0.7, tears: -0.8 };
const POSE_VALENCE = { faceplant: -0.8, fall: -0.8, trip: -0.8, slip: -0.8, cheer: 0.7, celebrate: 0.7, dance: 0.7, jump: 0.5 };

const TURN_BEATS = new Set(["realize", "reveal", "gag", "button"]);
const ACTION_BEATS = new Set(["action", "chase", "standoff", "celebrate", "give", "drop", "exit"]);
const FORTUNE_BEATS = new Set(["reaction", "gag", "reveal", "button", "celebrate", "action"]);
const SWING = 0.3; // a fortune beyond this, on either side, counts as up or down

const NEWS_LABEL = {
  promise: ["a look ahead", "预告"], place: ["new place", "新场景"], time: ["time jump", "时间跳转"],
  enter: ["someone arrives", "新人物"], turn: ["turn", "转折"], reversal: ["fortune flips", "处境反转"],
  action: ["action", "动作"], outburst: ["outburst", "情绪爆发"], detail: ["detail", "细节"],
  question: ["question", "提问"], feeling: ["feeling changes", "情绪变化"], voice: ["new voice", "新角色开口"],
  ask: ["asks the viewer", "问观众"]
};
const STRONG_NEWS = new Set(["promise", "place", "time", "enter", "turn", "reversal", "action", "outburst"]);
const TROUBLE_NEWS = ["turn", "reversal", "action", "outburst"];
const SCENE_HOOK_NEWS = ["turn", "reversal", "action", "outburst", "question", "enter"];

const isTeaser = (shot) => /cold open teaser/i.test(String(shot.role || ""));
const lineText = (d) => String((d && (d.zh || d.en || d.text)) || "");
const subjectsOf = (shot) => {
  const s = shot.camera && shot.camera.subject;
  if (Array.isArray(s)) return s;
  if (typeof s === "string" && s) return [s];
  return (shot.actors || []).map((a) => a.castId);
};

function shotTimes(spec) {
  const shots = Array.isArray(spec.shots) ? spec.shots : [];
  let durs = shots.map((s) => Math.max(0.2, Number(s.durationSec) || 2));
  const sum = durs.reduce((a, b) => a + b, 0);
  const target = Number(spec.durationSeconds);
  // The renderer rescales shots to durationSeconds: the analysis reads the same clock.
  if (target > 0 && sum > 0 && Math.abs(target - sum) > 0.05) durs = durs.map((d) => (d * target) / sum);
  const starts = [];
  let t = 0;
  for (const d of durs) {
    starts.push(t);
    t += d;
  }
  return { durs, starts, total: t };
}

function shotTension(shot) {
  const beat = String(shot.beat || "");
  const lines = Array.isArray(shot.dialogue) ? shot.dialogue : [];
  let v;
  if (isTeaser(shot)) v = 0.85;
  else if (lines.length) {
    const a = Math.max(...lines.map((d) => AROUSAL[String(d.emotion || "").toLowerCase()] ?? 0.4));
    v = 0.25 + 0.6 * a;
    if (lines.some((d) => /[!！]/.test(lineText(d)))) v += 0.05;
  } else if (beat === "reaction") {
    const who = new Set(subjectsOf(shot));
    const faces = (shot.actors || []).filter((a) => who.has(a.castId)).map((a) => FACE_AROUSAL[a.expressionTo || a.expression] ?? 0.4);
    v = 0.3 + 0.45 * (faces.length ? Math.max(...faces) : 0.4);
  } else v = BEAT_TENSION[beat] ?? 0.4;
  const cam = shot.camera || {};
  if (cam.size === "ecu" || cam.size === "cu") v += 0.04;
  if (cam.shake) v += 0.05;
  if (shot.music && shot.music.cue === "hit") v += 0.05;
  return clamp(v, 0.05, 1);
}

/** A character's fortune in this shot, or null when the shot says nothing about it. */
function fortuneSample(shot, who) {
  if (isTeaser(shot)) return null;
  const beat = String(shot.beat || "");
  // A realization is information: the surprised face in it is not a loss.
  const soften = (v) => (beat === "realize" && v < 0 && v > -0.5 ? 0 : v);
  const line = (shot.dialogue || []).find((d) => d.speaker === who);
  if (line) {
    const e = String(line.emotion || "").toLowerCase();
    if (e in VALENCE) return soften(VALENCE[e]);
  }
  const actor = (shot.actors || []).find((a) => a.castId === who);
  if (!actor || !subjectsOf(shot).includes(who)) return null;
  if (actor.pose in POSE_VALENCE) return POSE_VALENCE[actor.pose];
  if (!FORTUNE_BEATS.has(beat) && beat !== "realize") return null;
  const face = actor.expressionTo || actor.expression;
  return face in FACE_VALENCE ? soften(FACE_VALENCE[face]) : null;
}

function pickLeads(spec, shots, durs) {
  const weight = new Map();
  shots.forEach((s, i) => {
    for (const d of s.dialogue || []) if (d.speaker) weight.set(d.speaker, (weight.get(d.speaker) || 0) + durs[i]);
    const subj = s.camera && s.camera.subject;
    if (typeof subj === "string") weight.set(subj, (weight.get(subj) || 0) + durs[i] * 0.6);
  });
  const cast = (Array.isArray(spec.cast) ? spec.cast : []).map((c) => c.id || c.castId).filter(Boolean);
  // The first cast member is the hero unless somebody else clearly carries the film.
  let hero = cast[0] || [...weight.keys()][0] || null;
  for (const [id, w] of weight) if (w > (weight.get(hero) || 0) * 1.5 + 1e-9) hero = id;
  const second = [...weight.entries()].filter(([id]) => id !== hero).sort((a, b) => b[1] - a[1])[0];
  return { hero, rival: second ? second[0] : null };
}

const smooth = (values, win) => values.map((_, i) => {
  let acc = 0;
  let n = 0;
  for (let k = Math.max(0, i - win); k <= Math.min(values.length - 1, i + win); k++) {
    acc += values[k];
    n += 1;
  }
  return acc / n;
});

/**
 * Returns { applicable, status, checks: [{ name, status: "PASS" | "INFO", en, zh, shots }],
 * shots: [{ id, start, dur, beat, tension, fortune, news }], curve, fortune, rivalFortune,
 * turns, reversals, gaps, strongGaps, hook, opening }.
 *
 * opts.opening: what moves in the first second, as measured from the poses the renderer draws
 * (measureOpeningMotion in render_preview.mjs). Without it the opening's motion is not judged.
 */
export function analyzeStoryArc(spec = {}, opts = {}) {
  const shots = Array.isArray(spec.shots) ? spec.shots : [];
  const { durs, starts, total } = shotTimes(spec);
  // Only specs that carry the director's beats can be read.
  const applicable = shots.length > 0 && shots.filter((s) => typeof s.beat === "string" && s.beat).length >= shots.length / 2;
  const idOf = (i) => String(shots[i].id || `shot_${String(i + 1).padStart(2, "0")}`);
  const nameOf = (id) => {
    const c = (Array.isArray(spec.cast) ? spec.cast : []).find((x) => (x.id || x.castId) === id);
    return (c && (c.name || c.displayName)) || id || "";
  };
  const { hero, rival } = pickLeads(spec, shots, durs);
  const LIM = ARC_LIMITS;

  // ---- Per shot: tension, fortune, news -------------------------------------------------
  const rows = [];
  const lastEmotion = new Map();
  const spoken = new Set();
  const seenInScene = new Set();
  let fortuneState = 0;
  let prevScene = null;
  let segment = 0;
  const fortune = [];
  shots.forEach((shot, i) => {
    const beat = String(shot.beat || "");
    const teaser = isTeaser(shot);
    const news = [];
    const sceneKey = `${shot.scene ?? ""}|${shot.backdrop ?? ""}`;
    const newScene = prevScene !== null && sceneKey !== prevScene;
    if (teaser) news.push("promise");
    // The first real shot shows where we are and who is there.
    if (!teaser && rows.every((r) => r.teaser)) news.push("place");
    if (newScene) {
      news.push("place");
      seenInScene.clear();
      segment += 1;
    }
    if (beat === "time_skip") news.push("time");
    const present = (shot.actors || []).map((a) => a.castId);
    if (!teaser) {
      if (beat === "enter" || (prevScene !== null && !newScene && seenInScene.size && present.some((id) => !seenInScene.has(id)))) news.push("enter");
      present.forEach((id) => seenInScene.add(id));
    }
    if (!teaser && TURN_BEATS.has(beat)) news.push("turn");
    const prevBeat = i > 0 ? String(shots[i - 1].beat || "") : "";
    if (!teaser && ACTION_BEATS.has(beat) && prevBeat !== beat) news.push("action");
    if (beat === "insert") news.push("detail");
    if (beat === "cta") news.push("ask");
    for (const d of shot.dialogue || []) {
      if (!d.speaker) continue;
      const e = String(d.emotion || "").toLowerCase();
      const before = lastEmotion.get(d.speaker);
      if (!spoken.has(d.speaker)) {
        spoken.add(d.speaker);
        news.push("voice");
        // Somebody whose first words are already shouted.
        if ((AROUSAL[e] ?? 0) >= 0.8) news.push("outburst");
      } else if (e && before && before !== e) {
        news.push("feeling");
        // Somebody who was calm blows up: the scene changes gear.
        if ((AROUSAL[e] ?? 0) >= 0.8 && (AROUSAL[before] ?? 0.4) < 0.7) news.push("outburst");
      }
      if (e) lastEmotion.set(d.speaker, e);
      if (/[?？]/.test(lineText(d))) news.push("question");
    }
    if (beat === "reaction" && !(shot.dialogue || []).length) {
      const who = new Set(subjectsOf(shot));
      if ((shot.actors || []).some((a) => who.has(a.castId) && a.expressionTo && a.expressionTo !== a.expression)) news.push("feeling");
    }
    const f = hero ? fortuneSample(shot, hero) : null;
    if (f !== null) {
      fortune.push({ shot: i, t: round(starts[i] + durs[i] / 2), value: f });
      const state = f >= SWING ? 1 : f <= -SWING ? -1 : 0;
      if (state && fortuneState && state !== fortuneState) news.push("reversal");
      if (state) fortuneState = state;
    }
    // The moment the hero's luck turns is a high point whatever the faces show.
    const tension = clamp(shotTension(shot) + (news.includes("reversal") ? 0.15 : 0), 0.05, 1);
    rows.push({ index: i, id: idOf(i), start: round(starts[i]), dur: round(durs[i]), scene: shot.scene ?? null, segment, beat, role: String(shot.role || beat), teaser, tension: round(tension), news: [...new Set(news)], fortune: f });
    prevScene = sceneKey;
  });
  // The second lead's fortune, for the chart: two lines that cross are a reversal you can see.
  const rivalFortune = [];
  if (rival) {
    shots.forEach((shot, i) => {
      const f = fortuneSample(shot, rival);
      if (f !== null) rivalFortune.push({ shot: i, t: round(starts[i] + durs[i] / 2), value: f });
    });
  }

  // ---- Curves ----------------------------------------------------------------------------
  const STEP = 0.25;
  const n = Math.max(1, Math.ceil(total / STEP));
  const raw = [];
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) * STEP;
    let i = starts.findIndex((s, j) => t >= s && t < s + durs[j]);
    if (i < 0) i = shots.length - 1;
    raw.push(rows[i] ? rows[i].tension : 0);
  }
  const curve = smooth(raw, 5); // about 2.75 s: one or two shots
  const bodyFrom = Math.min(total * 0.1, 6); // after the hook
  let peakT = 0;
  let peakV = -1;
  curve.forEach((v, k) => {
    const t = (k + 0.5) * STEP;
    if (t >= bodyFrom && v > peakV) {
      peakV = v;
      peakT = t;
    }
  });
  const body = curve.filter((_, k) => (k + 0.5) * STEP >= bodyFrom);
  const lo = body.length ? Math.min(...body) : 0;
  const hi = body.length ? Math.max(...body) : 0;
  const maxIn = (from, to) => Math.max(0, ...curve.filter((_, k) => (k + 0.5) * STEP >= from && (k + 0.5) * STEP < to));
  const firstHalf = maxIn(bodyFrom, total / 2);
  const secondHalf = maxIn(total / 2, total);
  // Swings: how often the curve crosses its own middle, with a little hysteresis.
  const mid = (lo + hi) / 2;
  let side = 0;
  let swings = 0;
  for (const v of body) {
    const s = v > mid + 0.06 ? 1 : v < mid - 0.06 ? -1 : 0;
    if (s && side && s !== side) swings += 1;
    if (s) side = s;
  }
  // Long stretches that stay high (no breath) or low (sag).
  const stretches = (test) => {
    const out = [];
    let from = null;
    curve.forEach((v, k) => {
      const t = k * STEP;
      if (t < bodyFrom) return;
      if (test(v)) {
        if (from === null) from = t;
      } else if (from !== null) {
        out.push([from, t]);
        from = null;
      }
    });
    if (from !== null) out.push([from, total]);
    return out;
  };
  const highRuns = stretches((v) => v >= 0.7).filter(([a, b]) => b - a > LIM.highRunSec);
  const lowRuns = stretches((v) => v < 0.42).filter(([a, b]) => b - a > LIM.lowRunSec && a < total * 0.9);

  // ---- Attention: time between things that are new ------------------------------------------
  const shotsIn = (a, b) => rows.filter((r) => r.start < b - 0.01 && r.start + r.dur > a + 0.01).map((r) => r.id);
  const gapsBetween = (times, limit) => {
    const out = [];
    let prev = 0;
    for (const t of [...times, total]) {
      if (t - prev > limit) out.push({ from: round(prev), to: round(t), sec: round(t - prev, 1), shots: shotsIn(prev, t) });
      prev = t;
    }
    return out;
  };
  const gaps = gapsBetween(rows.filter((r) => r.news.length).map((r) => r.start), LIM.newsGapSec);
  const strongGaps = gapsBetween(rows.filter((r) => r.news.some((x) => STRONG_NEWS.has(x))).map((r) => r.start), LIM.strongGapSec);

  // ---- Turns: a reaction after ------------------------------------------------------------------
  const turnRows = rows.filter((r) => !r.teaser && (r.news.includes("turn") || r.news.includes("reversal")));
  const turns = turnRows.map((r, k) => {
    const sceneStart = rows.find((x) => x.segment === r.segment && !x.teaser);
    const prevTurn = k > 0 && turnRows[k - 1].segment === r.segment ? turnRows[k - 1] : null;
    const since = r.start - (prevTurn ? prevTurn.start + prevTurn.dur : sceneStart ? sceneStart.start : 0);
    const next = rows[r.index + 1];
    const cutsAway = Boolean(next) && next.segment !== r.segment;
    // Anything that plays on in the same scene answers the turn; a cut away leaves it hanging.
    const answered = Boolean(next) && !cutsAway && !["establish", "title", "time_skip"].includes(next.beat);
    // A reaction shot or a button is its own answer, and so is the last shot of the film.
    const self = r.beat === "reaction" || r.beat === "button" || !next;
    return { id: r.id, index: r.index, t: r.start, share: round(r.start / (total || 1)), beat: r.beat, kind: r.news.includes("reversal") ? "reversal" : "turn", setupSec: round(Math.max(0, since), 1), crowded: false, reaction: answered || self };
  });
  // A turn and its topper play as a pair. Three in four seconds leave no time to take any in.
  turns.forEach((t, k) => {
    if (k >= 2 && t.t - turns[k - 2].t < 4) t.crowded = true;
  });

  // ---- Hook: what the opening promises and where it is paid -----------------------------------
  const hookText = spec.hookText && typeof spec.hookText === "object" ? spec.hookText : { zh: spec.hookText || "", en: spec.hookText || "" };
  const openingLines = shots.filter((s, i) => starts[i] < 3.2).flatMap((s) => s.dialogue || []);
  const hookIsQuestion = /[?？]/.test(`${hookText.zh || ""}${hookText.en || ""}`) || openingLines.some((d) => /[?？]/.test(lineText(d)));
  const teaserRow = rows.find((r) => r.teaser);
  let paidAt = null;
  if (teaserRow) {
    const key = String(shots[teaserRow.index].actionEn || "").replace(/^flash-forward teaser:\s*/i, "").trim().toLowerCase();
    const hit = rows.find((r) => !r.teaser && key && String(shots[r.index].actionEn || "").toLowerCase().startsWith(key.slice(0, 40)));
    if (hit) paidAt = { id: hit.id, t: hit.start, share: round(hit.start / (total || 1)) };
  }
  let afterPayoff = null;
  if (paidAt) {
    const nextOpen = rows.find((r) => r.start > paidAt.t + 0.01 && r.news.some((x) => ["place", "time", "enter", "question", "turn", "reversal"].includes(x)));
    afterPayoff = nextOpen ? { id: nextOpen.id, t: nextOpen.start, wait: round(nextOpen.start - paidAt.t, 1) } : null;
  }

  // ---- Start, scene endings, tail -------------------------------------------------------------
  const firstTrouble = rows.find((r) => !r.teaser && r.news.some((x) => TROUBLE_NEWS.includes(x))) || null;
  const troubleLimit = Math.max(LIM.troubleBySec, total * LIM.troubleByShare);
  const segments = [];
  for (const r of rows) {
    if (r.teaser) continue;
    const last = segments[segments.length - 1];
    if (last && last.segment === r.segment) last.rows.push(r);
    else segments.push({ segment: r.segment, scene: r.scene, rows: [r] });
  }
  const flatEndings = segments.slice(0, -1).filter((sg) => {
    const end = sg.rows[sg.rows.length - 1].start + sg.rows[sg.rows.length - 1].dur;
    return !sg.rows.some((r) => r.start + r.dur > end - LIM.sceneEndSec && r.news.some((x) => SCENE_HOOK_NEWS.includes(x)));
  });
  const lastTurn = turns[turns.length - 1] || null;
  const tailSec = lastTurn ? total - (rows[lastTurn.index].start + rows[lastTurn.index].dur) : 0;
  const tailLimit = Math.max(LIM.tailSec, total * LIM.tailShare);

  // ---- Fortune reversals -------------------------------------------------------------------------
  const reversals = rows.filter((r) => r.news.includes("reversal")).map((r) => ({ id: r.id, t: r.start, to: r.fortune >= SWING ? "up" : "down" }));
  const fortuneRange = fortune.length ? [Math.min(...fortune.map((f) => f.value)), Math.max(...fortune.map((f) => f.value))] : [0, 0];

  // ---- Notes ---------------------------------------------------------------------------------------
  const checks = [];
  const add = (name, status, en, zh, ids = []) => checks.push({ name, status, en, zh, shots: ids });
  const sec = (t) => `${round(t, 1)}s`;
  const pct = (x) => `${Math.round(x * 100)}%`;
  const heroName = nameOf(hero);
  const perMin = total > 0 ? turns.length / (total / 60) : 0;
  const long = total >= 25; // shape checks need room to have a shape

  if (applicable) {
    if (teaserRow || hookIsQuestion) {
      add("Opening question / 开头的问题", "PASS",
        teaserRow ? `The opening shows a moment from later${hookIsQuestion ? " and asks a question" : ""}: the viewer stays to see how it happens.` : "The opening asks a question the viewer wants answered.",
        teaserRow ? `开头先给了后面的一幕${hookIsQuestion ? "，并抛出一个问题" : ""}：观众会留下来看它是怎么发生的。` : "开头抛出了一个观众想知道答案的问题。");
    } else {
      add("Opening question / 开头的问题", "INFO",
        "No question and no look ahead in the first three seconds. Open on a question, a threat, a goal or a moment from later. If the hook text is a statement, check that it leaves something the viewer wants to find out.",
        "开头三秒里没有提问，也没有预告后面的一幕。用一个疑问、一个威胁、一个目标或后面的一幕开场。如果钩子文字是一句陈述，请确认它留下了观众想知道的东西。", rows.slice(0, 1).map((r) => r.id));
    }
    const om = opts.opening && typeof opts.opening === "object" ? opts.opening : null;
    if (om) {
      const moved = [];
      const movedZh = [];
      const who = nameOf(om.mover) || "someone";
      if (Number(om.travel) >= LIM.openingTravel) {
        moved.push(`${who} covers ${round(om.travel, 1)} body heights`);
        movedZh.push(`${nameOf(om.mover) || "有人"}移动了 ${round(om.travel, 1)} 个身高`);
      }
      if (Number(om.limb) >= LIM.openingLimb) {
        moved.push(`${who}'s body swings ${Math.round((om.limb * 180) / Math.PI)}°`);
        movedZh.push(`${nameOf(om.mover) || "有人"}的肢体摆动了 ${Math.round((om.limb * 180) / Math.PI)}°`);
      }
      if (LIVELY_CAMERA.has(String(om.cameraMove))) {
        moved.push(`the camera moves (${om.cameraMove})`);
        movedZh.push(`镜头在动（${om.cameraMove}）`);
      }
      if (Number(om.cuts) > 0) {
        moved.push(plural(om.cuts, "cut"));
        movedZh.push(`有 ${om.cuts} 次切镜`);
      }
      if (moved.length) {
        add("Opening motion / 开头动不动", "PASS", `In the first second ${moved.join(", ")}.`, `第一秒里${movedZh.join("，")}。`);
      } else {
        add("Opening motion / 开头动不动", "INFO",
          `In the first second nobody covers more than ${round(Number(om.travel) || 0, 2)} body heights or swings a joint more than ${Math.round(((Number(om.limb) || 0) * 180) / Math.PI)}°, and the camera holds or drifts: on a feed it looks like a still picture. Open in the middle of the film's own action, at its peak (a fall, a grab, an arrival, a crowd), not on the moment before it.`,
          `第一秒里没有人移动超过 ${round(Number(om.travel) || 0, 2)} 个身高，肢体摆动不超过 ${Math.round(((Number(om.limb) || 0) * 180) / Math.PI)}°，镜头也只是静止或缓推：在信息流里看起来像一张静止的图。请从这个故事自己的动作中段、最强的那一刻开场（摔倒、抢夺、闯入、人群），不要从动作发生前的那一刻开场。`, rows.slice(0, 1).map((r) => r.id));
      }
    }
    if (paidAt) {
      const early = paidAt.share < 0.55;
      if (early && (!afterPayoff || afterPayoff.wait > LIM.afterPromiseSec)) {
        add("After the promise / 承诺兑现之后", "INFO",
          `The moment promised in the opening arrives at ${sec(paidAt.t)} (${pct(paidAt.share)}). After that the viewer has their answer${afterPayoff ? ` and waits ${afterPayoff.wait}s for the story to open anything new` : " and nothing new is opened"}. Raise a second question right after it.`,
          `开头预告的那一幕在 ${sec(paidAt.t)}（${pct(paidAt.share)}）就出现了。之后观众已经拿到答案${afterPayoff ? `，要等 ${afterPayoff.wait} 秒故事才开出新的局面` : "，后面没有再开新的悬念"}。请在它之后马上抛出第二个问题。`, [paidAt.id]);
      } else {
        add("After the promise / 承诺兑现之后", "PASS",
          `The promised moment arrives at ${sec(paidAt.t)} (${pct(paidAt.share)})${afterPayoff ? `, and ${afterPayoff.wait}s later the story opens something new (${afterPayoff.id})` : ""}.`,
          `预告的那一幕在 ${sec(paidAt.t)}（${pct(paidAt.share)}）兑现${afterPayoff ? `，${afterPayoff.wait} 秒后故事又开了新的局面（${afterPayoff.id}）` : ""}。`);
      }
    }
    if (long && firstTrouble) {
      if (firstTrouble.start > troubleLimit) {
        add("First trouble / 麻烦来得早不早", "INFO",
          `Nothing goes wrong until ${sec(firstTrouble.start)} (${pct(firstTrouble.start / total)}). Until then the viewer is watching a situation, not a story. Bring the first problem inside the first ${Math.round(troubleLimit)} seconds, or open on it.`,
          `直到 ${sec(firstTrouble.start)}（${pct(firstTrouble.start / total)}）才出第一个状况。在那之前观众看到的是一个场面，还不是故事。把第一个麻烦提到前 ${Math.round(troubleLimit)} 秒内，或者直接从它开场。`, [firstTrouble.id]);
      } else {
        add("First trouble / 麻烦来得早不早", "PASS", `The first trouble arrives at ${sec(firstTrouble.start)} (${pct(firstTrouble.start / total)}).`, `第一个状况在 ${sec(firstTrouble.start)}（${pct(firstTrouble.start / total)}）出现。`);
      }
    }
    if (gaps.length || strongGaps.length) {
      const g = [...gaps].sort((a, b) => b.sec - a.sec)[0];
      const s = [...strongGaps].sort((a, b) => b.sec - a.sec)[0];
      const en = [g ? `${plural(gaps.length, "stretch", "stretches")} with nothing new at all, the longest ${g.sec}s (${sec(g.from)}–${sec(g.to)})` : "", s ? `${plural(strongGaps.length, "stretch", "stretches")} with no turn, arrival, action, outburst or new place, the longest ${s.sec}s (${sec(s.from)}–${sec(s.to)})` : ""].filter(Boolean).join("; ");
      const zh = [g ? `${gaps.length} 段完全没有新东西，最长 ${g.sec} 秒（${sec(g.from)}–${sec(g.to)}）` : "", s ? `${strongGaps.length} 段没有转折、新人物、动作、情绪爆发或新场景，最长 ${s.sec} 秒（${sec(s.from)}–${sec(s.to)}）` : ""].filter(Boolean).join("；");
      add("Attention gaps / 注意力空档", "INFO", `${en.replace(/^./, (c) => c.toUpperCase())}. Give the viewer something new there: a turn, an arrival, a detail that changes the meaning, or cut the stretch.`, `${zh}。在这些地方给观众一点新东西：一个转折、一个人进来、一个改变意思的细节，或者直接剪短。`, [...new Set([...(g ? g.shots : []), ...(s ? s.shots : [])])]);
    } else {
      add("Attention gaps / 注意力空档", "PASS", `Something new arrives at least every ${LIM.newsGapSec} seconds, and something big at least every ${LIM.strongGapSec}.`, `至少每 ${LIM.newsGapSec} 秒有新东西，至少每 ${LIM.strongGapSec} 秒有一次大的变化。`);
    }
    if (long && perMin < LIM.turnsPerMinute) {
      add("Turns / 转折", "INFO", `${turns.length ? plural(turns.length, "turn") : "No turns"} in ${Math.round(total)}s. The story runs in a straight line: the viewer can guess the end from the start. Add a moment where what they expect does not happen.`, `${Math.round(total)} 秒里${turns.length ? `只有 ${turns.length} 次转折` : "没有转折"}。故事是一条直线，观众从开头就能猜到结尾。加一个“以为会这样，结果不是”的时刻。`);
    } else if (turns.length) {
      add("Turns / 转折", "PASS", `${plural(turns.length, "turn")}, about ${round(perMin, 1)} a minute.`, `${turns.length} 次转折，约每分钟 ${round(perMin, 1)} 次。`);
    }
    const crowded = turns.filter((t) => t.crowded);
    const unanswered = turns.filter((t) => !t.reaction);
    if (crowded.length || unanswered.length) {
      const en = [crowded.length ? `the third turn inside four seconds, with no time to take any of them in: ${crowded.map((t) => t.id).join(", ")}` : "", unanswered.length ? `the story cuts away before anyone reacts: ${unanswered.map((t) => t.id).join(", ")}` : ""].filter(Boolean).join("; ");
      const zh = [crowded.length ? `四秒内的第三个转折，观众来不及消化：${crowded.map((t) => t.id).join("、")}` : "", unanswered.length ? `还没有人反应，故事就切走了：${unanswered.map((t) => t.id).join("、")}` : ""].filter(Boolean).join("；");
      add("Room around turns / 转折后的反应", "INFO", `${en.replace(/^./, (c) => c.toUpperCase())}. A turn lands on the face that takes it in: hold for a reaction before moving on.`, `${zh}。转折是落在接住它的那张脸上的：先给一个反应，再往下走。`, [...crowded, ...unanswered].map((t) => t.id));
    } else if (turns.length) {
      add("Room around turns / 转折后的反应", "PASS", "Somebody reacts to every turn before the story moves on.", "每个转折之后都有人反应，故事才往下走。");
    }
    if (hero && fortune.length >= 2) {
      if (reversals.length) {
        add("Hero's fortune / 主角的起落", "PASS",
          `${heroName}'s fortune flips ${reversals.length === 1 ? "once" : `${reversals.length} times`}: ${reversals.map((r) => `${r.to} at ${sec(r.t)}`).join(", ")}.`,
          `${heroName} 的处境反转 ${reversals.length} 次：${reversals.map((r) => `${sec(r.t)} ${r.to === "up" ? "转好" : "转坏"}`).join("，")}。`);
      } else if (long) {
        // A single gag has no room for a reversal: only films with a shape are asked for one.
        const flatSide = fortuneRange[1] < SWING ? "down" : fortuneRange[0] > -SWING ? "up" : "";
        add("Hero's fortune / 主角的起落", "INFO",
          `${heroName} never goes from winning to losing or back${flatSide ? ` (things only go ${flatSide === "up" ? "well" : "badly"})` : ""}. Let them get what they want and lose it, or lose and then find a way.`,
          `${heroName} 从头到尾没有从得意到失意、或从失意到得意的变化${flatSide ? `（一路${flatSide === "up" ? "顺" : "背"}）` : ""}。让主角先得到再失去，或者先失去再找到办法。`);
      }
    }
    if (hi - lo < LIM.flatRange) {
      if (long) {
        add("Rise and fall / 张力起伏", "INFO",
          `Tension stays between ${round(lo)} and ${round(hi)}: the film plays at one level. Put a quiet beat before the strongest moments and let scenes end higher than they start.`,
          `张力一直在 ${round(lo)} 到 ${round(hi)} 之间，全片在一个音量上。在最强的时刻前放一拍安静，让每场戏结束时比开始时更紧。`);
      }
    } else if (swings < LIM.minSwings) {
      if (long) {
        add("Rise and fall / 张力起伏", "INFO",
          `Tension runs from ${round(lo)} to ${round(hi)} but changes direction ${swings ? "only once" : "at no point"}: one long slope, with no quieter beat to set off the strong ones. Drop to a quiet beat before the strongest moments.`,
          `张力从 ${round(lo)} 到 ${round(hi)}，但${swings ? "只换了一次方向" : "没有换过方向"}：一路往上或一路往下，没有安静的一拍来衬托强的时刻。在最强的时刻前先落到一拍安静。`);
      }
    } else {
      add("Rise and fall / 张力起伏", "PASS", `Tension moves between ${round(lo)} and ${round(hi)} and changes direction ${plural(swings, "time")}.`, `张力在 ${round(lo)} 到 ${round(hi)} 之间起伏，换了 ${swings} 次方向。`);
    }
    if (long) {
      const share = peakT / total;
      if (share < LIM.peakEarlyShare && secondHalf < firstHalf - LIM.peakDrop) {
        add("Strongest moment / 最强的一刻", "INFO",
          `The strongest moment is at ${sec(peakT)} (${pct(share)}), and the second half never reaches it (${round(secondHalf)} against ${round(firstHalf)}). What follows plays as an afterthought. Move it later, or give the second half something bigger.`,
          `最强的一刻在 ${sec(peakT)}（${pct(share)}），后半段再没有到过这个强度（${round(secondHalf)} 对 ${round(firstHalf)}）。后面的戏会像是余波。把它往后挪，或者给后半段一个更大的东西。`, shotsIn(peakT - 0.5, peakT + 0.5));
      } else {
        add("Strongest moment / 最强的一刻", "PASS", `The strongest moment is at ${sec(peakT)} (${pct(share)}); the second half peaks at ${round(secondHalf)}, the first at ${round(firstHalf)}.`, `最强的一刻在 ${sec(peakT)}（${pct(share)}）；后半段最高 ${round(secondHalf)}，前半段最高 ${round(firstHalf)}。`);
      }
    }
    if (highRuns.length) {
      const [a, b] = highRuns[0];
      add("Breathing room / 喘息", "INFO", `Tension stays high for ${round(b - a, 1)}s (${sec(a)}–${sec(b)}) with no rest. A peak that never lets go stops feeling like one: drop to a quiet beat, then hit again.`, `张力连续 ${round(b - a, 1)} 秒（${sec(a)}–${sec(b)}）居高不下。一直紧着，观众就不觉得紧了：先落到一拍安静，再打一次。`, shotsIn(a, b));
    }
    if (lowRuns.length) {
      const [a, b] = lowRuns[0];
      add("Sag / 塌下去的一段", "INFO", `Tension stays low for ${round(b - a, 1)}s (${sec(a)}–${sec(b)}). Shorten it, or put a small problem inside it.`, `张力连续 ${round(b - a, 1)} 秒（${sec(a)}–${sec(b)}）很低。剪短它，或者在里面放一个小麻烦。`, shotsIn(a, b));
    }
    if (segments.length > 1) {
      if (flatEndings.length) {
        const names = flatEndings.map((sg) => sg.scene ?? sg.segment + 1);
        add("Scene endings / 每场戏的结尾", "INFO",
          `Scene ${names.join(", ")} ends with nothing open: no turn, no question, nobody arriving in its last ${LIM.sceneEndSec} seconds. A scene change is where viewers leave. End the scene on the thing that makes the next one necessary.`,
          `第 ${names.join("、")} 场结束时没有留下任何悬着的东西：最后 ${LIM.sceneEndSec} 秒里没有转折、没有提问、也没有人进来。换场是观众最容易划走的地方。让这场戏停在“下一场非看不可”的那个点上。`, flatEndings.map((sg) => sg.rows[sg.rows.length - 1].id));
      } else {
        add("Scene endings / 每场戏的结尾", "PASS", "Every scene ends on something open: a turn, a question or an arrival.", "每场戏都停在一个悬着的点上：转折、提问或有人进来。");
      }
    }
    if (long && lastTurn) {
      if (tailSec > tailLimit) {
        add("Tail / 结尾拖不拖", "INFO",
          `The last turn lands at ${sec(lastTurn.t)} and the film runs ${round(tailSec, 1)}s more. Once the last turn has landed there is no reason left to stay: get out within a few seconds, or save a last small turn for the end.`,
          `最后一个转折落在 ${sec(lastTurn.t)}，之后片子还有 ${round(tailSec, 1)} 秒。最后一个转折落地之后，观众就没有留下来的理由了：几秒内收掉，或者把一个小转折留到最后。`, shotsIn(rows[lastTurn.index].start + rows[lastTurn.index].dur, total));
      } else {
        add("Tail / 结尾拖不拖", "PASS", `The film ends ${round(tailSec, 1)}s after its last turn.`, `最后一个转折之后 ${round(tailSec, 1)} 秒收尾。`);
      }
    }
  }

  return {
    applicable,
    status: !applicable ? "N/A" : checks.some((c) => c.status === "INFO") ? "INFO" : "PASS",
    durationSec: round(total),
    hero, heroName, rival, rivalName: nameOf(rival),
    shots: rows,
    curve: { step: STEP, values: curve.map((v) => round(v, 3)), low: round(lo), high: round(hi), swings, peak: { t: round(peakT, 1), share: round(peakT / (total || 1)), value: round(peakV) }, firstHalfPeak: round(firstHalf), secondHalfPeak: round(secondHalf) },
    fortune, rivalFortune, reversals, turns, gaps, strongGaps,
    hook: { teaser: Boolean(teaserRow), question: hookIsQuestion, paidAt, afterPayoff },
    opening: opts.opening && typeof opts.opening === "object" ? opts.opening : null,
    firstTrouble: firstTrouble ? { id: firstTrouble.id, t: firstTrouble.start } : null,
    tailSec: round(tailSec, 1),
    checks
  };
}

const pickLang = (pair, lang) => (lang === "en" ? pair[0] : pair[1]);
const roleText = (role, lang) => {
  const parts = String(role || "").split("/").map((s) => s.trim());
  return lang === "en" ? parts[0] : parts[1] || parts[0];
};
const checkName = (c, zh) => {
  const parts = c.name.split("/").map((s) => s.trim());
  return zh ? parts[1] || parts[0] : parts[0];
};

/** One line for a header or a console: the shape of the story in numbers. */
export function storyArcSummary(arc, lang = "zh") {
  const zh = lang !== "en";
  const notes = arc.checks.filter((c) => c.status === "INFO").length;
  return zh
    ? `转折 ${arc.turns.length} 次 · 主角处境反转 ${arc.reversals.length} 次 · 最强的一刻在 ${Math.round(arc.curve.peak.share * 100)}% · ${notes ? `${notes} 处值得回头再看` : "没有需要回看的地方"}`
    : `${plural(arc.turns.length, "turn")} · ${plural(arc.reversals.length, "fortune flip")} · strongest moment at ${Math.round(arc.curve.peak.share * 100)}% · ${notes ? `${plural(notes, "note")} to look at again` : "nothing to look at again"}`;
}

/** The story arc as a markdown section. opts.image is a relative path to the chart, if written. */
export function formatStoryArc(arc, lang = "zh", opts = {}) {
  const zh = lang !== "en";
  const out = [];
  out.push(zh ? "## 故事起伏与注意力" : "## Story arc and attention", "");
  if (!arc.applicable) {
    out.push(zh ? "这份分镜没有导演节拍信息，无法估算故事起伏。" : "This spec carries no director beats, so the story arc cannot be estimated.");
    return out.join("\n");
  }
  out.push(zh
    ? `时长 ${arc.durationSec}s · 主角 ${arc.heroName || "未识别"} · 转折 ${arc.turns.length} 次 · 处境反转 ${arc.reversals.length} 次 · 最强的一刻在 ${arc.curve.peak.t}s（${Math.round(arc.curve.peak.share * 100)}%）`
    : `${arc.durationSec}s · hero ${arc.heroName || "unknown"} · ${plural(arc.turns.length, "turn")} · ${plural(arc.reversals.length, "fortune flip")} · strongest moment at ${arc.curve.peak.t}s (${Math.round(arc.curve.peak.share * 100)}%)`, "");
  if (opts.image) out.push(`![${zh ? "故事起伏" : "Story arc"}](${opts.image})`, "");
  out.push(zh
    ? "> 张力和处境是根据节拍、情绪和表情估出来的，读不懂台词的意思。下面的提示是让你回头再看一眼的地方，不是结论；要改就改剧本，再导一遍。"
    : "> Tension and fortune are estimated from beats, emotions and faces; the meaning of a line is not read. The notes are places to look again, not a verdict; fix them in the script and direct again.", "");
  out.push(zh ? "### 提示" : "### Notes", "");
  out.push(zh ? "| 项目 | 结果 | 说明 |" : "| Check | Result | Note |", "| --- | --- | --- |");
  for (const c of arc.checks) out.push(`| ${checkName(c, zh)} | ${c.status === "PASS" ? (zh ? "好" : "ok") : zh ? "再看看" : "look again"} | ${(zh ? c.zh : c.en).replace(/\|/g, "/")} |`);
  out.push("", zh ? "### 逐镜头" : "### Shot by shot", "");
  out.push(zh ? "张力条每格 0.1；主角处境：▲ 顺 ▼ 背 · 平；箭头后面是这个镜头带来的新东西。" : "One block of the bar is 0.1 of tension; the hero's fortune: ▲ up, ▼ down, · level; after the arrow, what the shot brings that is new.", "");
  out.push("```text");
  let segment = null;
  for (const r of arc.shots) {
    if (!r.teaser && segment !== null && r.segment !== segment) out.push(zh ? `   ── 第 ${r.scene ?? r.segment + 1} 场 ──` : `   ── scene ${r.scene ?? r.segment + 1} ──`);
    if (!r.teaser) segment = r.segment;
    const bar = "█".repeat(Math.round(r.tension * 10)).padEnd(10, "░");
    const f = r.fortune === null ? " " : r.fortune >= SWING ? "▲" : r.fortune <= -SWING ? "▼" : "·";
    const news = r.news.map((x) => pickLang(NEWS_LABEL[x] || [x, x], lang)).join(zh ? "、" : ", ");
    out.push(`${String(r.index + 1).padStart(2, "0")} ${r.start.toFixed(1).padStart(5)}s ${bar} ${r.tension.toFixed(2)} ${f} ${roleText(r.role, lang)}${news ? `  ← ${news}` : ""}`);
  }
  out.push("```", "");
  if (arc.turns.length) {
    out.push(zh ? "### 转折" : "### Turns", "");
    out.push(zh ? "| # | 镜头 | 时间 | 类型 | 距上一个转折 | 之后有人反应 |" : "| # | Shot | Time | Kind | Since the last turn | Reaction after |", "| --- | --- | --- | --- | --- | --- |");
    arc.turns.forEach((t, k) => {
      out.push(`| ${k + 1} | ${t.id} | ${round(t.t, 1)}s (${Math.round(t.share * 100)}%) | ${t.kind === "reversal" ? (zh ? "处境反转" : "fortune flips") : zh ? "转折" : "turn"} | ${t.setupSec}s${t.crowded ? (zh ? "（太挤）" : " (crowded)") : ""} | ${t.reaction ? (zh ? "有" : "yes") : zh ? "没有" : "no"} |`);
    });
    out.push("");
  }
  return out.join("\n");
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A chart of the tension curve, the leads' fortunes, scene changes, turns and attention gaps. */
export function storyArcSvg(arc, lang = "zh", title = "") {
  const zh = lang !== "en";
  const W = 1200;
  const H = 560;
  const m = { l: 64, r: 28, t: 64, b: 150 };
  const pw = W - m.l - m.r;
  const ph = H - m.t - m.b;
  const T = arc.durationSec || 1;
  const x = (t) => m.l + (t / T) * pw;
  const y = (v) => m.t + (1 - v) * ph;
  const p = [];
  p.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="'Microsoft YaHei','PingFang SC','Noto Sans CJK SC','Segoe UI',sans-serif">`);
  p.push(`<rect width="${W}" height="${H}" fill="#fbfaf7"/>`);
  p.push(`<text x="${m.l}" y="30" font-size="20" font-weight="700" fill="#1f2328">${esc(title || (zh ? "故事起伏与注意力" : "Story arc and attention"))}</text>`);
  p.push(`<text x="${m.l}" y="50" font-size="12.5" fill="#6b7280">${esc(zh ? `主角 ${arc.heroName} · 转折 ${arc.turns.length} 次 · 处境反转 ${arc.reversals.length} 次 · 估算值，用来回头再看` : `hero ${arc.heroName} · ${plural(arc.turns.length, "turn")} · ${plural(arc.reversals.length, "fortune flip")} · estimates, for a second look`)}</text>`);
  // Attention gaps first, under everything.
  for (const g of arc.gaps) p.push(`<rect x="${x(g.from).toFixed(1)}" y="${m.t}" width="${(x(g.to) - x(g.from)).toFixed(1)}" height="${ph}" fill="#f59e0b" opacity="0.16"/>`);
  for (const v of [0, 0.25, 0.5, 0.75, 1]) {
    p.push(`<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="#e5e2da" stroke-width="1"/>`);
    p.push(`<text x="${m.l - 8}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#8a8f98">${v}</text>`);
  }
  for (let t = 0; t <= T; t += T > 60 ? 10 : 5) p.push(`<text x="${x(t).toFixed(1)}" y="${m.t + ph + 16}" font-size="11" text-anchor="middle" fill="#8a8f98">${t}s</text>`);
  // Scene changes.
  let lastSegment = null;
  for (const r of arc.shots) {
    if (r.teaser) continue;
    if (lastSegment !== null && r.segment !== lastSegment) {
      p.push(`<line x1="${x(r.start).toFixed(1)}" x2="${x(r.start).toFixed(1)}" y1="${m.t - 6}" y2="${m.t + ph}" stroke="#9ca3af" stroke-width="1" stroke-dasharray="4 4"/>`);
      p.push(`<text x="${(x(r.start) + 4).toFixed(1)}" y="${m.t - 8}" font-size="11" fill="#6b7280">${esc(zh ? `第 ${r.scene ?? r.segment + 1} 场` : `scene ${r.scene ?? r.segment + 1}`)}</text>`);
    }
    lastSegment = r.segment;
  }
  // Tension: area and line.
  const pts = arc.curve.values.map((v, k) => `${x(Math.min(T, (k + 0.5) * arc.curve.step)).toFixed(1)},${y(v).toFixed(1)}`);
  p.push(`<polygon points="${x(0)},${y(0)} ${pts.join(" ")} ${x(T)},${y(0)}" fill="#ef4444" opacity="0.12"/>`);
  p.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="#dc2626" stroke-width="2.5" stroke-linejoin="round"/>`);
  // Fortune: -1..1 drawn on the same box, 0 at the middle.
  const fy = (v) => y(0.5 + v * 0.5);
  if (arc.fortune.length) {
    p.push(`<polyline points="${arc.fortune.map((f) => `${x(f.t).toFixed(1)},${fy(f.value).toFixed(1)}`).join(" ")}" fill="none" stroke="#2563eb" stroke-width="2" stroke-dasharray="7 5"/>`);
    for (const f of arc.fortune) p.push(`<circle cx="${x(f.t).toFixed(1)}" cy="${fy(f.value).toFixed(1)}" r="3.2" fill="#2563eb"/>`);
  }
  const showRival = (arc.rivalFortune || []).length >= 2;
  if (showRival) {
    p.push(`<polyline points="${arc.rivalFortune.map((f) => `${x(f.t).toFixed(1)},${fy(f.value).toFixed(1)}`).join(" ")}" fill="none" stroke="#059669" stroke-width="1.8" stroke-dasharray="2 5"/>`);
    for (const f of arc.rivalFortune) p.push(`<circle cx="${x(f.t).toFixed(1)}" cy="${fy(f.value).toFixed(1)}" r="2.6" fill="#059669"/>`);
  }
  // Turns, numbered as in the table.
  arc.turns.forEach((t, k) => {
    const cx = x(t.t);
    const cy = y(arc.shots[t.index].tension);
    p.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="6.5" fill="#fff" stroke="${t.kind === "reversal" ? "#2563eb" : "#111827"}" stroke-width="2.2"/>`);
    p.push(`<text x="${cx.toFixed(1)}" y="${(cy + 3.6).toFixed(1)}" font-size="9.5" font-weight="700" text-anchor="middle" fill="#111827">${k + 1}</text>`);
  });
  // Strongest moment.
  {
    const right = arc.curve.peak.t < T * 0.85;
    // Beside the point where the curve falls away; above the line when the peak is the ending.
    p.push(`<text x="${(x(arc.curve.peak.t) + (right ? 14 : -14)).toFixed(1)}" y="${(y(arc.curve.peak.value) + (right ? 4 : -9)).toFixed(1)}" font-size="11.5" font-weight="700" text-anchor="${right ? "start" : "end"}" fill="#b91c1c">${right ? "◀ " : ""}${zh ? "最强" : "peak"} ${Math.round(arc.curve.peak.share * 100)}%${right ? "" : " ▶"}</text>`);
  }
  // Legend.
  const ly = m.t + ph + 40;
  let lx = m.l;
  const legend = (mark, label, width) => {
    p.push(`${mark(lx)}<text x="${lx + 34}" y="${ly + 4}" font-size="12" fill="#374151">${esc(label)}</text>`);
    lx += width;
  };
  legend((x0) => `<line x1="${x0}" x2="${x0 + 28}" y1="${ly}" y2="${ly}" stroke="#dc2626" stroke-width="2.5"/>`, zh ? "张力" : "tension", zh ? 90 : 110);
  if (arc.fortune.length) legend((x0) => `<line x1="${x0}" x2="${x0 + 28}" y1="${ly}" y2="${ly}" stroke="#2563eb" stroke-width="2" stroke-dasharray="7 5"/>`, zh ? `${arc.heroName} 的处境（上顺下背）` : `${arc.heroName}'s fortune (up is good)`, zh ? 230 : 250);
  if (showRival) legend((x0) => `<line x1="${x0}" x2="${x0 + 28}" y1="${ly}" y2="${ly}" stroke="#059669" stroke-width="1.8" stroke-dasharray="2 5"/>`, zh ? `${arc.rivalName} 的处境` : `${arc.rivalName}'s fortune`, zh ? 150 : 170);
  legend((x0) => `<circle cx="${x0 + 14}" cy="${ly}" r="6" fill="#fff" stroke="#111827" stroke-width="2"/>`, zh ? "转折" : "turn", 90);
  legend((x0) => `<rect x="${x0 + 3}" y="${ly - 7}" width="22" height="14" fill="#f59e0b" opacity="0.3"/>`, zh ? `超过 ${ARC_LIMITS.newsGapSec} 秒没有新东西` : `over ${ARC_LIMITS.newsGapSec} s with nothing new`, 200);
  // The notes that ask for a second look.
  const notes = arc.checks.filter((c) => c.status === "INFO").slice(0, 4);
  notes.forEach((c, k) => {
    const text = (zh ? c.zh : c.en).replace(/\s+/g, " ");
    const max = zh ? 78 : 150;
    p.push(`<text x="${m.l}" y="${ly + 30 + k * 19}" font-size="12.5" fill="#92400e"><tspan font-weight="700">${esc(checkName(c, zh))}${zh ? "：" : ": "}</tspan>${esc(text.length > max ? `${text.slice(0, max)}…` : text)}</text>`);
  });
  if (!notes.length) p.push(`<text x="${m.l}" y="${ly + 30}" font-size="12.5" fill="#166534">${zh ? "没有需要回看的地方。" : "Nothing to look at again."}</text>`);
  p.push("</svg>");
  return p.join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const get = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const help = args.includes("--help") || args.includes("-h");
  if (help || !get("--spec")) {
    console.log(`Usage:
  node scripts/story_arc.mjs --spec <episode.json> [--out <arc.md>] [--svg <arc.svg>] [--lang zh|en] [--json]

Estimates the tension curve, the hero's fortune and the gaps in attention of a directed episode.
The notes are advisory: they never block a render and never change the spec.`);
    process.exit(help ? 0 : 1);
  }
  const spec = JSON.parse(fs.readFileSync(path.resolve(get("--spec")), "utf8").replace(/^\uFEFF/, ""));
  const lang = get("--lang") === "en" ? "en" : "zh";
  // The first second is measured from the renderer's poses when the renderer is next to this file.
  let opening = null;
  try {
    opening = (await import("./render_preview.mjs")).measureOpeningMotion(spec);
  } catch {
    opening = null;
  }
  const arc = analyzeStoryArc(spec, { opening });
  if (args.includes("--json")) {
    console.log(JSON.stringify(arc, null, 2));
    return;
  }
  const write = (file, text) => {
    const abs = path.resolve(file);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, text, "utf8");
    return abs;
  };
  let image = "";
  const title = (lang === "en" ? spec.titleEn || spec.titleZh : spec.titleZh || spec.titleEn) || "";
  if (get("--svg") && arc.applicable) {
    const abs = write(get("--svg"), storyArcSvg(arc, lang, title));
    console.log(`chart -> ${abs}`);
    if (get("--out")) image = path.relative(path.dirname(path.resolve(get("--out"))), abs).replace(/\\/g, "/");
  }
  // On its own the report gets the film's title; inside a shot list it is a section.
  const md = `${title ? `# ${lang === "en" ? "Story arc" : "故事起伏"}: ${title}\n\n` : ""}${formatStoryArc(arc, lang, { image })}`;
  if (get("--out")) console.log(`arc   -> ${write(get("--out"), `${md}\n`)}`);
  else console.log(md);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
