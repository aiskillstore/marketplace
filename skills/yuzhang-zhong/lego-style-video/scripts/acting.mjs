/**
 * Acting layer: body language on top of an actor's base pose, so nobody stands like a statue.
 *
 * resolveActorMotion() in render_preview.mjs computes the base pose (walk cycle, sit, cheer ...).
 * perform() then adds what a performer does with that pose at this moment:
 *
 * - speaking: beat gestures, head nods and lip flap synced to the dialogue blips, styled by the
 *   line's emotion (excited bounces, angry jabs, scared recoils, sad slumps, smug hands-on-hips);
 * - listening: nods, a small lean toward the speaker, weight shifts;
 * - reaction takes: an expression change (`expressionTo`) lands with a body take;
 * - gestures as poses: `pose: "shrug"`, `"facepalm"`, `"point"`, `"dance"` ... (GESTURES);
 * - idle: weight shift and an occasional glance, so a held frame still breathes.
 *
 * Everything is a deterministic function of shot time and the actor's id, so renders resume
 * and shard exactly. `acting: false` on an actor turns the layer off (stillness as a choice);
 * `energy` (0-2, default 1) scales it.
 */

import { hash01 } from "./cinema_rig.mjs";
import { readingSeconds, stripEmphasis } from "./edit_pipeline.mjs";

const TAU = Math.PI * 2;
const CJK_RE = /[぀-ヿ㐀-鿿가-힯＀-￯]/;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
};
/** 0 outside [t0, t1], 1 inside, with soft attack / release. */
const windowEnv = (t, t0, t1, attack = 0.18, release = 0.28) => smooth(t0 - attack * 0.3, t0 + attack, t) * (1 - smooth(t1 - release * 0.2, t1 + release, t));
/** Short bump (0 -> 1 -> 0) starting at t0. */
const bump = (t, t0, len = 0.35) => (t < t0 || t > t0 + len ? 0 : Math.sin(((t - t0) / len) * Math.PI));
/** Smooth 1D value noise in [-1, 1]. */
function noise(x, seed) {
  const i = Math.floor(x);
  const f = x - i;
  const h = (n) => hash01(`${seed}:${n}`) * 2 - 1;
  const u = f * f * (3 - 2 * f);
  return h(i) * (1 - u) + h(i + 1) * u;
}

/**
 * Gesture strokes while talking: irregular pulses (~rate per second) with a per-stroke size and
 * hand. Returns { s: 0..1 stroke amount, hand: 0 left / 1 right, k: stroke index }.
 */
function strokes(t, rate, seed) {
  const warped = t * rate + 0.35 * Math.sin(t * 1.7 + seed * 9);
  const k = Math.floor(warped);
  const u = warped - k;
  const size = 0.55 + 0.45 * hash01(`${seed}:s${k}`);
  const active = hash01(`${seed}:a${k}`) > 0.18 ? 1 : 0.25;
  const s = smooth(0.0, 0.32, u) * (1 - smooth(0.58, 0.98, u)) * size * active;
  return { s, hand: hash01(`${seed}:h${k}`) > 0.42 ? 1 : 0, k };
}

/** Emotion words -> acting style. */
const EMOTION_STYLE = {
  happy: "warm", joy: "excited", excited: "excited", proud: "proud", laugh: "laugh", laughing: "laugh",
  smug: "smug", sly: "smug", confident: "smug", teasing: "smug", cocky: "smug",
  shocked: "shocked", surprised: "shocked", scared: "scared", afraid: "scared", panic: "panic", panicked: "panic",
  sad: "sad", hurt: "sad", cry: "cry", crying: "cry",
  angry: "angry", mad: "angry", furious: "furious", annoyed: "angry", shout: "furious",
  deadpan: "deadpan", bored: "deadpan", unbothered: "deadpan", cold: "deadpan",
  sleepy: "sleepy", tired: "sleepy",
  dizzy: "confused", confused: "confused", unsure: "confused",
  calm: "talk", neutral: "talk", kind: "warm", warm: "warm", nervous: "nervous", shy: "nervous"
};
/** Face decal -> style, when a line carries no emotion word. */
const FACE_STYLE = { grin: "excited", smile: "warm", smirk: "smug", shocked: "shocked", tears: "sad", angry: "angry", slam: "angry", deadpan: "deadpan", sleepy: "sleepy", dizzy: "confused" };

export function actingStyle(emotion, expression) {
  const e = String(emotion || "").toLowerCase();
  return EMOTION_STYLE[e] || FACE_STYLE[String(expression || "").toLowerCase()] || "talk";
}

/**
 * Gestures usable as `pose`. Value = typical beat length in seconds (the director uses it to
 * size action shots). Each is performed by GESTURE_FN below.
 */
export const GESTURES = {
  talk: 1.6, point: 1.3, shrug: 1.3, facepalm: 1.5, think: 1.6, hands_on_hips: 1.4, arms_crossed: 1.5,
  clap: 1.3, nod: 1.1, shake_head: 1.2, laugh: 1.5, cry: 1.8, scared: 1.4, panic: 1.6, angry: 1.4,
  dance: 2.0, bow: 1.5, fist_pump: 1.3, stomp: 1.3, beckon: 1.4, thumbs_up: 1.2, flex: 1.4,
  stretch: 1.8, look_around: 1.8, shiver: 1.4, celebrate: 1.6, plead: 1.5, wave_both: 1.4, tiptoe: 2.0
};

/** Syllable onsets of one line, matching the blip voice in edit_pipeline.mjs. */
function syllables(text, start, end) {
  const syll = [];
  for (const ch of String(text || "")) {
    if (CJK_RE.test(ch)) syll.push(1);
    else if (/[A-Za-z0-9]/.test(ch)) {
      if (!syll.length || syll[syll.length - 1] !== 2) syll.push(2);
    } else if (/[，。！？,.!?…]/.test(ch)) syll.push(0);
  }
  const count = Math.max(1, syll.length);
  const span = Math.max(0.3, end - start - 0.1);
  const step = clamp(span / count, 0.07, 0.17);
  return { syll, step };
}

/**
 * When each actor talks inside one shot (seconds from the shot start), sequential like the
 * captions: line.start / line.dur override, otherwise reading time.
 */
export function speakingWindows(shot = {}, shotDur = 3) {
  let lines = Array.isArray(shot.dialogue) ? shot.dialogue : shot.dialogue && typeof shot.dialogue === "object" ? [shot.dialogue] : [];
  if (!lines.length && (shot.chatZh || shot.chatEn)) {
    // Hand-written specs often carry the line only as a chat bubble: the speaker is shot.speaker,
    // else the first actor.
    const first = (Array.isArray(shot.actors) && shot.actors[0] && shot.actors[0].castId) || (Array.isArray(shot.castIds) && shot.castIds[0]) || "";
    const speaker = shot.speaker || shot.chatSpeaker || first;
    const emotion = shot.emotion || (shot.performance && shot.performance.primaryEmotion) || "";
    if (speaker) lines = [{ speaker, zh: shot.chatZh, en: shot.chatEn, emotion: String(emotion).split(/[-_ ]/)[0] }];
  }
  const out = [];
  let cursor = 0.15;
  for (const ln of lines) {
    if (!ln) continue;
    const text = stripEmphasis(ln.zh || ln.text || ln.en || "");
    const start = ln.start !== undefined ? Number(ln.start) : cursor;
    const dur = ln.dur !== undefined ? Number(ln.dur) : readingSeconds(text);
    const end = Math.min(shotDur + 0.6, start + dur);
    if (ln.speaker) out.push({ speaker: String(ln.speaker), start, end: Math.max(start + 0.4, end), emotion: ln.emotion || "", ...syllables(text, start, Math.max(start + 0.4, end)) });
    cursor = Math.max(cursor, start + dur + 0.12);
  }
  return out;
}

/**
 * Mouth decal at shot time t for one speaking window, on the dialogue blips. Brickfilms
 * animate talking by swapping printed mouths (replacement animation), so the value snaps between 0 (the expression's own
 * mouth), 0.5 (half-open decal) and 1 (open decal).
 */
function lipFlap(w, t) {
  const v = lipCurve(w, t);
  return v > 0.62 ? 1 : v > 0.24 ? 0.5 : 0;
}
function lipCurve(w, t) {
  if (t < w.start || t > w.end + 0.05) return 0;
  const j = Math.floor((t - w.start) / w.step);
  if (j < 0 || j >= w.syll.length) return 0;
  if (w.syll[j] === 0) return 0.05;
  const u = (t - w.start - j * w.step) / w.step;
  const open = smooth(0, 0.3, u) * (1 - smooth(0.55, 0.95, u));
  const loud = /angry|furious|shout|excited|panic|shock/.test(w.emotion) ? 1 : /sad|tired|sleepy|deadpan|bored/.test(w.emotion) ? 0.55 : 0.8;
  return clamp(open * loud * (0.75 + 0.25 * hash01(`lip${j}:${w.start}`)), 0, 1);
}

// ---------------------------------------------------------------------------------------
// Styles. Each adds offsets to the motion record m, scaled by e (0..1 how much it applies).
// m: armLPitch / armRPitch (forward swing, + = forward / up), armLRoll / armRRoll (+ = out to
// the side), waistPitch (+ = lean forward), headPitch (+ = look down), headYaw, headRoll,
// roll (whole-body sway), pos.y (bounce), legLPitch / legRPitch.
// ---------------------------------------------------------------------------------------

function talkStyle(style, m, t, e, seed, energy) {
  if (e <= 0) return;
  const st = strokes(t, style === "excited" || style === "panic" || style === "furious" ? 1.7 : style === "sad" || style === "sleepy" || style === "deadpan" ? 0.7 : 1.2, seed);
  const s = st.s * e * energy;
  const R = st.hand === 1;
  // The head performs too (close-ups only see this): nod on the stressed words, tilt and turn
  // a little between phrases.
  const headK = style === "deadpan" ? 0.35 : style === "sad" || style === "sleepy" ? 0.6 : 1;
  m.headPitch += s * 0.08 * headK;
  m.headRoll += e * headK * 0.07 * noise(t * 0.6, `${seed}hr`);
  m.headYaw += e * headK * 0.08 * noise(t * 0.45 + 7, `${seed}hy`);
  const lift = (L, r) => {
    m.armLPitch += L;
    m.armRPitch += r;
  };
  const spread = (L, r) => {
    m.armLRoll += L;
    m.armRRoll += r;
  };
  switch (style) {
    case "excited": {
      lift(e * (1.05 + 0.75 * Math.sin(t * 7.1 + seed)) * energy, e * (1.05 + 0.75 * Math.sin(t * 7.1 + seed + 2.2)) * energy);
      spread(e * 0.38, e * 0.38);
      m.pos.y += e * energy * 0.05 * Math.abs(Math.sin(TAU * 2.1 * t + seed * 5));
      m.headPitch -= e * 0.06;
      m.roll += e * 0.05 * Math.sin(TAU * 1.05 * t);
      break;
    }
    case "proud": {
      // Chest out, one hand on the hip, the other fist goes up on the stressed words.
      m.waistPitch -= e * 0.08;
      m.headPitch -= e * 0.1;
      m.armLPitch -= e * 0.3;
      m.armLRoll += e * 0.6;
      m.armRPitch += e * 0.2 + s * 1.9;
      m.armRRoll += e * 0.1;
      break;
    }
    case "laugh": {
      m.pos.y += e * energy * 0.035 * Math.abs(Math.sin(TAU * 3 * t));
      m.waistPitch += e * (-0.12 + 0.08 * Math.sin(TAU * 3 * t));
      m.headPitch -= e * 0.14;
      m.armLPitch += e * 0.7;
      m.armLRoll -= e * 0.25;
      m.armRPitch += e * (0.35 + 0.9 * st.s);
      break;
    }
    case "smug": {
      // Hands on hips; the right hand leaves the hip for a dismissive flick on some words.
      const flick = R ? st.s : 0;
      m.armLPitch -= e * 0.32;
      m.armRPitch -= e * 0.32 * (1 - flick) - flick * e * energy * 1.3;
      spread(e * 0.62, e * 0.62 * (1 - 0.8 * flick));
      m.headPitch -= e * 0.09;
      m.waistPitch -= e * 0.05;
      m.headRoll += e * 0.08;
      break;
    }
    case "shocked": {
      lift(e * (1.25 + 0.25 * st.s) * energy, e * (1.3 + 0.25 * st.s) * energy);
      spread(e * 0.55, e * 0.55);
      m.waistPitch -= e * 0.12;
      m.pos.y += e * 0.012 * Math.sin(TAU * 9 * t);
      break;
    }
    case "scared": {
      lift(e * 1.55, e * 1.45);
      spread(-e * 0.12, -e * 0.12);
      m.waistPitch -= e * 0.15;
      m.pos.y -= e * 0.035;
      m.roll += e * 0.025 * Math.sin(TAU * 8.5 * t);
      m.headPitch += e * 0.08;
      break;
    }
    case "panic": {
      lift(e * (1.4 + 0.95 * Math.sin(TAU * 2.6 * t)) * energy, e * (1.4 - 0.95 * Math.sin(TAU * 2.6 * t + 0.6)) * energy);
      spread(e * 0.55, e * 0.55);
      m.pos.y += e * 0.04 * Math.abs(Math.sin(TAU * 2.6 * t));
      m.headYaw += e * 0.18 * Math.sin(TAU * 3.1 * t);
      break;
    }
    case "sad":
    case "cry": {
      m.waistPitch += e * 0.13;
      m.headPitch += e * 0.24;
      m.armLPitch -= e * 0.05;
      m.armRPitch -= e * 0.05;
      spread(-e * 0.04, -e * 0.04);
      m.roll += e * 0.03 * Math.sin(TAU * 0.4 * t + seed);
      if (style === "cry") {
        m.armRPitch += e * 2.45;
        m.armRRoll -= e * 0.42;
        m.pos.y += e * 0.01 * Math.abs(Math.sin(TAU * 2.4 * t));
      } else if (R) {
        m.armRPitch += s * 0.85;
        m.armRRoll += s * 0.25;
      }
      break;
    }
    case "angry":
    case "furious": {
      const k = style === "furious" ? 1.25 : 1;
      m.waistPitch += e * 0.15 * k;
      m.headPitch += e * 0.07;
      m.armRPitch += e * (1.2 + 0.18 * Math.sin(TAU * 3.2 * t) * st.s) * k * energy;
      m.armRRoll += e * 0.05;
      m.armLPitch -= e * 0.18;
      m.armLRoll += e * 0.22;
      if (style === "furious") m.pos.y += e * 0.035 * bump(t % 0.9, 0.05, 0.22);
      break;
    }
    case "deadpan": {
      m.headYaw += s * 0.05;
      m.headRoll += e * 0.03;
      break;
    }
    case "confused": {
      lift(e * (0.4 + 0.3 * st.s), e * (0.4 + 0.3 * st.s));
      spread(e * (0.5 + 0.25 * st.s), e * (0.5 + 0.25 * st.s));
      m.headRoll += e * 0.16 * (st.k % 2 ? 1 : -1);
      m.pos.y += e * 0.015 * st.s;
      break;
    }
    case "sleepy": {
      m.roll += e * 0.05 * Math.sin(TAU * 0.3 * t + seed);
      m.headPitch += e * 0.16;
      m.headRoll += e * 0.08 * Math.sin(TAU * 0.25 * t);
      m.armLPitch -= e * 0.08;
      m.armRPitch -= e * 0.08;
      break;
    }
    case "nervous": {
      m.armLPitch += e * 0.6;
      m.armRPitch += e * 0.6;
      spread(-e * 0.7, -e * 0.7);
      m.headPitch += e * 0.08;
      m.roll += e * 0.035 * Math.sin(TAU * 1.4 * t);
      m.headYaw += s * 0.12;
      break;
    }
    case "warm":
    default: {
      // Beat gestures: one open hand rises on each stressed word, head nods with it.
      if (R) {
        m.armRPitch += e * 0.18 + s * 0.85;
        m.armRRoll += s * 0.28;
        m.armLPitch += e * 0.1;
      } else {
        m.armLPitch += e * 0.18 + s * 0.85;
        m.armLRoll += s * 0.28;
        m.armRPitch += e * 0.1;
      }
      m.headPitch += s * 0.07;
      m.waistPitch += e * 0.04;
      if (style === "warm") m.pos.y += e * 0.01 * Math.abs(Math.sin(TAU * 1.9 * t));
    }
  }
}

/** Listening: nods and a small lean toward the speaker. */
function listenStyle(m, t, e, seed) {
  if (e <= 0) return;
  const nodGate = hash01(`${seed}:n${Math.floor(t * 0.7)}`) > 0.45 ? 1 : 0;
  m.headPitch += e * nodGate * 0.07 * Math.max(0, Math.sin(TAU * 1.4 * t));
  m.waistPitch += e * 0.03;
  m.roll += e * 0.022 * Math.sin(TAU * 0.21 * t + seed * 6);
}

/**
 * A held emotion shows in the body even without a line: tears slump and sniffle, a grin
 * bounces, anger folds the arms or balls the fists, a smirk goes hands-on-hips. Deadpan and a
 * plain smile stay neutral (the idle life still runs).
 */
function moodStyle(face, m, t, e, seed) {
  if (e <= 0) return;
  switch (face) {
    case "grin":
      m.pos.y += e * 0.014 * Math.abs(Math.sin(TAU * 1.6 * t + seed * 4));
      m.armLRoll += e * 0.12;
      m.armRRoll += e * 0.12;
      m.armLPitch += e * 0.1 * Math.sin(TAU * 0.8 * t);
      m.armRPitch -= e * 0.1 * Math.sin(TAU * 0.8 * t);
      m.headRoll += e * 0.05 * Math.sin(TAU * 0.8 * t + 1);
      break;
    case "tears": {
      const sniff = hash01(`${seed}:f${Math.floor(t * 0.8)}`) > 0.5 ? Math.abs(Math.sin(TAU * 3.2 * t)) : 0;
      m.waistPitch += e * 0.11;
      m.headPitch += e * 0.22;
      m.armLRoll -= e * 0.06;
      m.armRRoll -= e * 0.06;
      m.pos.y += e * 0.01 * sniff;
      m.headPitch -= e * 0.04 * sniff;
      break;
    }
    case "shocked":
      m.armLPitch += e * 0.6;
      m.armRPitch += e * 0.6;
      m.armLRoll += e * 0.28;
      m.armRRoll += e * 0.28;
      m.waistPitch -= e * 0.07;
      m.roll += e * 0.012 * Math.sin(TAU * 7 * t);
      break;
    case "angry":
    case "slam":
      if (hash01(`${seed}:cross`) > 0.5) {
        m.armLPitch += e * 1.38;
        m.armRPitch += e * 1.3;
        m.armLRoll -= e * 0.98;
        m.armRRoll -= e * 0.9;
      } else {
        m.armLPitch -= e * 0.15;
        m.armRPitch -= e * 0.15;
        m.armLRoll += e * 0.26;
        m.armRRoll += e * 0.26;
        m.waistPitch += e * 0.08;
      }
      m.headPitch += e * 0.06;
      break;
    case "smirk":
      m.armLPitch -= e * 0.3;
      m.armRPitch -= e * 0.3;
      m.armLRoll += e * 0.58;
      m.armRRoll += e * 0.58;
      m.headRoll += e * 0.07;
      m.headPitch -= e * 0.05;
      break;
    case "sleepy":
      m.roll += e * 0.04 * Math.sin(TAU * 0.3 * t + seed);
      m.headPitch += e * 0.18;
      break;
    case "dizzy":
      m.roll += e * 0.05 * Math.sin(TAU * 0.7 * t);
      m.headRoll += e * 0.12 * Math.sin(TAU * 0.55 * t + 1);
      break;
    default:
      break;
  }
}

/** Body take when the face changes (expressionTo at expressionAt). */
function takeStyle(face, m, t, t0, energy) {
  const a = smooth(t0 - 0.02, t0 + 0.14, t) * (1 - 0.55 * smooth(t0 + 0.4, t0 + 1.3, t));
  if (a <= 0) return 0;
  const hop = bump(t, t0, 0.32);
  switch (face) {
    case "shocked":
      m.waistPitch -= a * 0.24;
      m.armLPitch += a * 1.35 * energy;
      m.armRPitch += a * 1.35 * energy;
      m.armLRoll += a * 0.5;
      m.armRRoll += a * 0.5;
      m.headPitch -= a * 0.06;
      m.pos.y += hop * 0.07;
      break;
    case "grin":
      m.armLPitch += a * 1.7 * energy;
      m.armRPitch += a * 1.7 * energy;
      m.armLRoll += a * 0.3;
      m.armRRoll += a * 0.3;
      m.pos.y += hop * 0.08 + a * 0.025 * Math.abs(Math.sin(TAU * 2.2 * t));
      break;
    case "angry":
    case "slam":
      m.waistPitch += a * 0.16;
      m.armLPitch -= a * 0.2;
      m.armRPitch -= a * 0.2;
      m.armLRoll += a * 0.28;
      m.armRRoll += a * 0.28;
      m.pos.y += hop * 0.04;
      break;
    case "tears":
      m.waistPitch += a * 0.16;
      m.headPitch += a * 0.26;
      m.armRPitch += a * 2.3;
      m.armRRoll -= a * 0.4;
      break;
    case "smirk":
      m.headPitch -= a * 0.1;
      m.headRoll += a * 0.09;
      m.armLRoll += a * 0.5;
      m.armLPitch -= a * 0.3;
      break;
    case "dizzy":
      m.roll += a * 0.09 * Math.sin(TAU * 1.5 * t);
      m.headRoll += a * 0.15 * Math.sin(TAU * 1.1 * t);
      break;
    case "sleepy":
      m.headPitch += a * 0.25;
      m.waistPitch += a * 0.08;
      break;
    case "deadpan":
      break;
    default:
      m.pos.y += hop * 0.03;
  }
  return a;
}

/** Gesture poses (pose: "shrug" ...). u = shot phase 0..1, t = seconds. */
function gesturePose(g, m, t, u, e, seed, style) {
  const inOut = smooth(0.04, 0.2, u) * (1 - smooth(0.86, 1.0, u));
  const k = e * inOut;
  switch (g) {
    case "talk":
      talkStyle(style, m, t, e, seed, 1);
      break;
    case "point":
      m.armRPitch += k * 1.55 + k * 0.1 * Math.sin(TAU * 2.4 * t) * smooth(0.2, 0.3, u);
      m.waistPitch += k * 0.06;
      break;
    case "shrug":
      m.armLPitch += k * 0.55;
      m.armRPitch += k * 0.55;
      m.armLRoll += k * 0.75;
      m.armRRoll += k * 0.75;
      m.headRoll += k * 0.16;
      m.pos.y += k * 0.02;
      break;
    case "facepalm":
      m.armRPitch += k * 2.6;
      m.armRRoll -= k * 0.5;
      m.headPitch += k * 0.22;
      m.waistPitch += k * 0.1;
      m.roll += k * 0.03 * Math.sin(TAU * 0.6 * t);
      break;
    case "think":
      m.armRPitch += k * 2.25;
      m.armRRoll -= k * 0.36;
      m.armLPitch += k * 0.9;
      m.armLRoll -= k * 0.45;
      m.headPitch -= k * 0.1;
      m.headRoll += k * 0.12;
      m.headYaw += k * 0.12 * Math.sin(TAU * 0.35 * t);
      break;
    case "hands_on_hips":
      m.armLPitch -= k * 0.32;
      m.armRPitch -= k * 0.32;
      m.armLRoll += k * 0.62;
      m.armRRoll += k * 0.62;
      m.headPitch -= k * 0.06;
      break;
    case "arms_crossed":
      m.armLPitch += k * 1.38;
      m.armRPitch += k * 1.3;
      m.armLRoll -= k * 0.98;
      m.armRRoll -= k * 0.9;
      m.headRoll += k * 0.05;
      m.waistPitch -= k * 0.04;
      break;
    case "clap": {
      const c = Math.sin(TAU * 3 * t);
      m.armLPitch += k * 1.3;
      m.armRPitch += k * 1.3;
      m.armLRoll += k * (-0.5 + 0.38 * c);
      m.armRRoll += k * (-0.5 + 0.38 * c);
      m.pos.y += k * 0.015 * Math.abs(c);
      break;
    }
    case "nod":
      m.headPitch += k * 0.16 * Math.max(0, Math.sin(TAU * 2 * t));
      break;
    case "shake_head":
      m.headYaw += k * 0.32 * Math.sin(TAU * 2.6 * t);
      m.headPitch += k * 0.05;
      break;
    case "laugh":
    case "cry":
    case "scared":
    case "panic":
    case "angry":
      talkStyle(g === "angry" ? "furious" : g, m, t, k, seed, 1.1);
      break;
    case "dance": {
      const b = Math.sin(TAU * 2 * t);
      m.armLPitch += k * (1.4 + 1.1 * b);
      m.armRPitch += k * (1.4 - 1.1 * b);
      m.armLRoll += k * 0.45;
      m.armRRoll += k * 0.45;
      m.roll += k * 0.1 * Math.sin(TAU * t);
      m.legLPitch += k * 0.35 * Math.max(0, b);
      m.legRPitch += k * 0.35 * Math.max(0, -b);
      m.pos.y += k * 0.04 * Math.abs(b);
      m.headRoll += k * 0.1 * Math.sin(TAU * t + 1);
      break;
    }
    case "bow": {
      const b = smooth(0.1, 0.4, u) * (1 - smooth(0.7, 0.95, u));
      m.waistPitch += e * b * 0.65;
      m.headPitch += e * b * 0.15;
      m.armLPitch += e * b * 0.3;
      m.armRPitch += e * b * 0.3;
      break;
    }
    case "fist_pump":
    case "celebrate": {
      const pump = Math.max(0, Math.sin(TAU * 2 * t));
      m.armRPitch += k * (2.0 + 0.55 * pump);
      if (g === "celebrate") {
        m.armLPitch += k * (2.0 + 0.55 * Math.max(0, Math.sin(TAU * 2 * t + 1.6)));
        m.armLRoll += k * 0.3;
        m.armRRoll += k * 0.3;
      }
      m.pos.y += k * 0.05 * pump;
      m.headPitch -= k * 0.08;
      break;
    }
    case "stomp": {
      const s = Math.sin(TAU * 2.2 * t);
      m.legLPitch += k * 0.55 * Math.max(0, s);
      m.legRPitch += k * 0.55 * Math.max(0, -s);
      m.armLPitch -= k * 0.2;
      m.armRPitch -= k * 0.2;
      m.armLRoll += k * 0.3;
      m.armRRoll += k * 0.3;
      m.waistPitch += k * 0.12;
      m.pos.y += k * 0.03 * Math.abs(s);
      break;
    }
    case "beckon":
      m.armRPitch += k * (1.25 + 0.35 * Math.sin(TAU * 1.6 * t));
      m.waistPitch -= k * 0.04;
      m.headRoll += k * 0.08;
      break;
    case "thumbs_up":
      m.armRPitch += k * 1.35;
      m.armRRoll += k * 0.15;
      m.headRoll += k * 0.08;
      m.pos.y += bump(u, 0.12, 0.2) * 0.04 * e;
      break;
    case "flex":
      m.armLRoll += k * 1.45;
      m.armRRoll += k * 1.45;
      m.armLPitch += k * 0.15 * Math.sin(TAU * 1.5 * t);
      m.armRPitch -= k * 0.15 * Math.sin(TAU * 1.5 * t);
      m.waistPitch -= k * 0.06;
      m.pos.y += k * 0.02 * Math.abs(Math.sin(TAU * 1.5 * t));
      break;
    case "stretch":
      m.armLPitch += k * 2.9;
      m.armRPitch += k * 2.9;
      m.armLRoll += k * 0.2;
      m.armRRoll += k * 0.2;
      m.waistPitch -= k * 0.1;
      m.headPitch -= k * 0.15;
      m.pos.y += k * 0.03;
      break;
    case "look_around":
      m.headYaw += k * 0.55 * Math.sin(TAU * 0.55 * t + seed);
      m.headPitch += k * 0.05 * Math.sin(TAU * 0.9 * t);
      m.waistPitch -= k * 0.02;
      break;
    case "shiver":
      m.armLPitch += k * 1.1;
      m.armRPitch += k * 1.1;
      m.armLRoll -= k * 0.75;
      m.armRRoll -= k * 0.75;
      m.roll += k * 0.03 * Math.sin(TAU * 9 * t);
      m.pos.y -= k * 0.02;
      break;
    case "plead":
      m.armLPitch += k * 1.25;
      m.armRPitch += k * 1.25;
      m.armLRoll -= k * 0.62;
      m.armRRoll -= k * 0.62;
      m.waistPitch += k * 0.12;
      m.headPitch -= k * 0.06;
      m.pos.y += k * 0.012 * Math.sin(TAU * 1.8 * t);
      break;
    case "wave_both":
      m.armLPitch += k * (2.5 + 0.25 * Math.sin(TAU * 1.8 * t));
      m.armRPitch += k * (2.5 + 0.25 * Math.sin(TAU * 1.8 * t + Math.PI));
      m.armLRoll += k * 0.35;
      m.armRRoll += k * 0.35;
      m.pos.y += k * 0.03 * Math.abs(Math.sin(TAU * 1.8 * t));
      break;
    case "tiptoe": {
      const s = Math.sin(TAU * 0.9 * t);
      m.legLPitch += k * 0.4 * s;
      m.legRPitch -= k * 0.4 * s;
      m.armLPitch += k * 0.9;
      m.armRPitch += k * 0.9;
      m.armLRoll += k * 0.25;
      m.armRRoll += k * 0.25;
      m.waistPitch += k * 0.15;
      m.pos.y += k * 0.025 * Math.abs(s);
      break;
    }
    default:
      break;
  }
}

/** Poses that hold the body (falls, rides): the acting layer leaves them alone. */
const HOLD_POSES = new Set(["faceplant", "headdesk", "plank_fall", "fall_rigid", "one_leg_freeze", "hang_strap", "ride_cart"]);
const TRAVEL_POSES = new Set(["walk", "run", "sprint", "push_cart", "zombie_walk"]);
/** Base poses whose arms are free for talking gestures. */
const FREE_ARMS = new Set(["idle", "sit", "talk", "head_turn"]);

/**
 * Add the acting layer to a resolved motion record (mutates m, returns it).
 *
 * actor: the shot's actor entry (castId, pose, expression, expressionTo / expressionAt,
 *        gesture, energy, acting).
 * ctx:   { t: seconds since shot start (after slow motion), tRaw: real seconds, phase,
 *          dur: shot seconds, speech: speakingWindows(shot, dur), seed }.
 */
export function perform(m, actor = {}, ctx = {}) {
  m.armLRoll = m.armLRoll || 0;
  m.armRRoll = m.armRRoll || 0;
  m.headRoll = m.headRoll || 0;
  m.mouth = 0;
  if (actor.acting === false) return m;
  const pose = String(actor.pose || "idle");
  if (HOLD_POSES.has(pose)) return m;
  const t = Number(ctx.t) || 0;
  const tRaw = ctx.tRaw ?? t;
  const seed = ctx.seed ?? hash01(actor.castId || actor.id || "actor");
  const energy = clamp(Number(actor.energy ?? 1) || 0, 0, 2);
  const id = String(actor.castId || actor.id || "");
  const speech = Array.isArray(ctx.speech) ? ctx.speech : [];
  const mine = speech.filter((w) => w.speaker === id);
  const others = speech.filter((w) => w.speaker !== id);
  const exprAt = clamp(Number(actor.expressionAt ?? 0.5), 0, 1);
  const face = actor.expressionTo && (Number(ctx.phase) || 0) >= exprAt ? actor.expressionTo : actor.expression || "smile";
  const travelling = TRAVEL_POSES.has(pose) || m.__moving;
  const armsFree = FREE_ARMS.has(pose) || GESTURES[pose] !== undefined;

  if (pose === "cheer") {
    // Pump the raised arms instead of freezing them overhead.
    m.armLPitch += -0.25 + 0.32 * Math.sin(TAU * 2.1 * t + seed * 3);
    m.armRPitch += -0.25 + 0.32 * Math.sin(TAU * 2.1 * t + seed * 3 + 1.3);
    m.armLRoll += 0.32;
    m.armRRoll += 0.32;
    m.headPitch -= 0.08;
  }

  // Lip flap whenever this actor has a line in the shot (even while walking).
  for (const w of mine) m.mouth = Math.max(m.mouth, lipFlap(w, tRaw));

  // Speaking gestures (envelope follows the line; arms only when the pose leaves them free).
  let talkE = 0;
  let talkStyleName = "talk";
  for (const w of mine) {
    const e = windowEnv(tRaw, w.start, w.end);
    if (e > talkE) {
      talkE = e;
      talkStyleName = actingStyle(w.emotion, face);
    }
  }
  const take = actor.expressionTo ? takeStyle(actor.expressionTo, m, t, clamp(Number(actor.expressionAt ?? 0.5), 0, 1) * (Number(ctx.dur) || 2), energy) : 0;
  if (GESTURES[pose] !== undefined) {
    gesturePose(pose, m, t, clamp(Number(ctx.phase) || 0, 0, 1), 1, seed, actingStyle(actor.emotion, face));
    if (pose !== "talk" && talkE > 0) {
      m.headPitch += talkE * 0.05 * strokes(t, 1.2, seed).s;
    }
  } else if (armsFree && !travelling && talkE > 0) {
    const sit = pose === "sit";
    const before = { y: m.pos.y, lL: m.legLPitch, lR: m.legRPitch };
    talkStyle(talkStyleName, m, t, talkE * (1 - take * 0.7), seed, energy);
    if (sit) {
      m.pos.y = before.y;
      m.legLPitch = before.lL;
      m.legRPitch = before.lR;
    }
  } else if (talkE > 0) {
    m.headPitch += talkE * 0.06 * strokes(t, 1.2, seed).s;
  }

  // Mood, listening and idle life when not talking.
  const stillFace = actor.expressionTo === "deadpan" && take > 0;
  const quiet = 1 - talkE;
  if (quiet > 0 && !travelling && !stillFace && armsFree && GESTURES[pose] === undefined) {
    const listening = others.some((w) => windowEnv(tRaw, w.start, w.end + 0.4) > 0.2);
    moodStyle(face, m, t, quiet * (1 - take * 0.8) * Math.min(1.2, energy) * 0.85, seed);
    if (listening) listenStyle(m, t, quiet * (1 - take * 0.6) * Math.min(1, energy + 0.3), seed);
    else if (actor.life !== false && face !== "deadpan") {
      // Weight shift and a glance every few seconds.
      m.roll += quiet * 0.028 * noise(t * 0.35, `${seed}r`);
      m.armLPitch += quiet * 0.06 * noise(t * 0.5, `${seed}aL`);
      m.armRPitch += quiet * 0.06 * noise(t * 0.5, `${seed}aR`);
      if (actor.headYaw === undefined) m.headYaw += quiet * 0.18 * noise(t * 0.3 + 3, `${seed}g`);
    }
  }
  return m;
}
