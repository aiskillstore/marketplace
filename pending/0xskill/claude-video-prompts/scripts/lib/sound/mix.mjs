// sound.mjs mix: music bed, effects and scene sound made in code (or the user's files), the music
// ducked under the voice, everything mastered to the loudness the platforms play at.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SR, bus, dbToGain, decode, loudness, run, writeWav } from "./audio.mjs";
import { makeAmbience, makeEffect } from "./effects.mjs";
import { chordUnder, lufsOf, renderMusic, silence } from "./music.mjs";
import { resolvePlan } from "./timeline.mjs";
import { writeCues } from "./voice.mjs";

/** 0…1 per sample: how much the voice is talking (10 ms peaks, held 250 ms, 40 ms in, 300 ms out). */
export const talkEnvelope = (voice) => {
  const hop = Math.round(SR * 0.01);
  const frames = Math.ceil(voice.length / hop);
  const active = new Float32Array(frames);
  for (let f = 0; f < frames; f += 1) {
    let p = 0;
    for (let i = f * hop; i < Math.min(voice.length, (f + 1) * hop); i += 1) p = Math.max(p, Math.abs(voice[i]));
    active[f] = p > 0.03 ? 1 : 0;
  }
  // Hold 250 ms after the voice and look 60 ms ahead, so the dip is under way before the first consonant.
  const held = active.map((_, f) => Math.max(...active.slice(Math.max(0, f - 25), f + 7)));
  const smooth = new Float32Array(frames);
  for (let f = 1; f < frames; f += 1) smooth[f] = smooth[f - 1] + (held[f] > smooth[f - 1] ? 0.25 : 0.033) * (held[f] - smooth[f - 1]);
  return Float32Array.from({ length: voice.length }, (_, i) => smooth[Math.floor(i / hop)]);
};

/** Two-pass EBU R128 normalisation to `lufs`, true peak at most `truePeak`, 16-bit 48 kHz stereo WAV. */
export const master = (input, output, { lufs, truePeak }) => {
  const target = `I=${lufs}:TP=${truePeak}:LRA=11`;
  const { stderr } = run("ffmpeg", ["-hide_banner", "-nostats", "-i", input, "-af", `loudnorm=${target}:print_format=json`, "-f", "null", "-"]);
  const text = String(stderr);
  const m = JSON.parse(text.slice(text.lastIndexOf("{"), text.lastIndexOf("}") + 1));
  const second = `loudnorm=${target}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  run("ffmpeg", ["-v", "error", "-y", "-i", input, "-af", second, "-ar", String(SR), "-ac", "2", "-c:a", "pcm_s16le", output]);
  return loudness(output);
};

export const makeMix = (config, { log = console.log } = {}) => {
  mkdirSync(config.work, { recursive: true });
  const cuesPath = join(config.projectDir, config.files.cues);
  const hasVoice = config.voice.lines.length > 0;
  if (hasVoice && !existsSync(join(config.work, "voice.wav"))) throw new Error("run `sound.mjs voice` first: the mix is built around the voice");
  const previous = existsSync(cuesPath) ? JSON.parse(readFileSync(cuesPath, "utf8")) : null;
  const lines = hasVoice ? previous.lines.map((l) => {
        const { captions, show, names } = config.voice.lines.find((c) => c.id === l.id) ?? {};
        return { ...l, captions, show, names };
      }) : [];
  const length = hasVoice ? previous.length : config.length;
  if (!(length > 0)) throw new Error('with no voice lines, sound.json needs "length" in seconds');
  const plan = resolvePlan(config, { length, lines });
  writeCues(config, lines, plan, previous?.engine ? { engine: previous.engine } : {});

  const n = Math.round(length * SR);
  const voice = hasVoice ? decode(join(config.work, "voice.wav"))[0].slice(0, n) : new Float32Array(n);
  const voiceLufs = hasVoice ? lufsOf([voice]) : -20;
  const talk = hasVoice ? talkEnvelope(voice) : new Float32Array(n);
  const out = bus(length);

  if (plan.music) {
    const render = (options) => renderMusic(plan.music, { length, quiet: plan.quiet, projectDir: config.projectDir, ...options });
    const [ml, mr] = render();
    // Weighed as written: a "soft" stretch then stays under the rest, also when the whole film is soft.
    const musicLufs = lufsOf(render({ soft: 1 }));
    const gain = Number.isFinite(musicLufs) ? dbToGain(voiceLufs - config.mix.musicBelowVoice - musicLufs + (plan.music.gain ?? 0)) : 0;
    for (let i = 0; i < n; i += 1) {
      const duck = gain * dbToGain(-config.mix.duck * talk[i]);
      out.l[i] += (ml[i] ?? 0) * duck;
      out.r[i] += (mr[i] ?? 0) * duck;
    }
  }
  for (const a of plan.ambience) {
    const seconds = Math.max(0.1, a.to - a.from);
    const [al, ar] = a.file ? decode(join(config.projectDir, a.file), 2) : makeAmbience(a.sound, seconds, 7, a.fade ?? 0.3);
    const g = 0.12 * dbToGain(a.gain ?? 0);
    const start = Math.round(a.from * SR);
    const stop = Math.min(n, start + Math.round(seconds * SR));
    const quiet = plan.quiet.filter((q) => !q.keep.includes("ambience"));
    const [ql, qr] = [new Float32Array(n), new Float32Array(n)];
    for (let i = start; i < stop; i += 1) {
      const duck = g * dbToGain((-config.mix.duck / 2) * talk[i]);
      ql[i] = (al[i - start] ?? 0) * duck;
      qr[i] = (ar[i - start] ?? 0) * duck;
    }
    silence([ql, qr], quiet);
    for (let i = start; i < stop; i += 1) {
      out.l[i] += ql[i];
      out.r[i] += qr[i];
    }
  }
  for (const e of plan.effects) {
    const seconds = e.until !== undefined ? e.until - e.at : undefined;
    const { sound, gain } = makeEffect(e.sound, e.seed, { seconds, chord: chordUnder(plan.music, e.at, length) });
    out.add(e.at, sound, gain * dbToGain(e.gain ?? 0), e.pan ?? 0);
  }
  for (let i = 0; i < n; i += 1) {
    out.l[i] += voice[i];
    out.r[i] += voice[i];
  }
  const premix = join(config.work, "premix.wav");
  writeWav(premix, [out.l, out.r]);
  const output = join(config.projectDir, config.files.soundtrack);
  const result = master(premix, output, config.mix);
  log(`mix: ${length} s, ${plan.effects.length} effects, music ${plan.music ? (plan.music.bed ?? plan.music.file) : "none"} → ${output}`);
  log(`     ${result.lufs} LUFS, true peak ${result.truePeak} dBTP (target ${config.mix.lufs} LUFS, ≤ ${config.mix.truePeak} dBTP)`);
  return { output, ...result };
};
