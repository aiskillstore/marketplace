// The texts `look` writes for Claude to read: overview.md, transcript.md. Pure functions.
import { joinWords } from "../video/captions.mjs";
import { imageTokens, sheetSize } from "../video/plan.mjs";
import { formatTime } from "../video/timecode.mjs";

const LISTED_SHOTS = 60;
const LISTED_STARTS = 600;
const LISTED_JUMPS = 10;
const PAUSE = 1;
/** Fewer words or characters a minute than this is hardly speech. */
const SLOWEST = 50;
const SPACELESS = /[\u3040-\u30ff\u3400-\u9fff]/;

const span = ({ start, end }, digits) => `${formatTime(start, digits)}–${formatTime(end, digits)}`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const languageName = (code) => {
  try {
    return `${new Intl.DisplayNames(["en"], { type: "language" }).of(code)} (${code})`;
  } catch {
    return code;
  }
};

/** Silent gaps between spoken segments, the head and the tail included. */
export const pauses = (segments, duration, min = PAUSE) =>
  [{ end: 0 }, ...segments].map((s, i) => ({ start: s.end, end: segments[i]?.start ?? duration })).filter((g) => g.end - g.start >= min);

/** How fast the voice goes while it speaks, in words a minute (characters in Japanese and Chinese). */
export const pace = (segments) => {
  const minutes = segments.reduce((sum, s) => sum + (s.end - s.start), 0) / 60;
  const text = segments.map((s) => s.text).join(" ");
  const spaceless = SPACELESS.test(text);
  const count = spaceless ? text.replace(/[^\p{L}\p{N}]/gu, "").length : text.split(/\s+/).filter(Boolean).length;
  return { count, unit: spaceless ? "characters" : "words", perMinute: minutes ? Math.round(count / minutes) : 0 };
};

const speechLines = ({ speech, segments, info }) => {
  if (speech.missing) return [`- Speech: not transcribed. ${speech.missing}`];
  if (!segments.length) return [`- Speech: none heard${info.audio ? " (music, effects or silence)" : ", the file has no sound"}. Answer from the picture.`];
  const { count, unit, perMinute } = pace(segments);
  const source = speech.captions ? `from ${speech.captions}` : `${languageName(speech.language)}, heard by ${speech.engine}`;
  const sparse = !speech.captions && (perMinute < SLOWEST || (count < 12 && info.duration > 20)) ? [" - So few words can be the recogniser guessing at music or noise: quote them only if the picture agrees."] : [];
  const gaps = pauses(segments, info.duration);
  const longest = [...gaps].sort((a, b) => b.end - b.start - (a.end - a.start)).slice(0, 12).sort((a, b) => a.start - b.start);
  return [
    `- Speech: ${source}; ${count} ${unit}, about ${perMinute} ${unit} a minute while speaking. Text in transcript.md.`,
    ...sparse,
    `- Without speech for ${PAUSE} s or more: ${gaps.length ? `${longest.map((g) => span(g)).join(", ")}${gaps.length > longest.length ? ` and ${gaps.length - longest.length} shorter` : ""}` : "never"}.`,
  ];
};

const shotFacts = (shots) => {
  const lengths = shots.map((s) => s.end - s.start);
  const kinds = ["cut", "transition", "fade"].map((kind) => [kind, shots.filter((s) => s.kind === kind).length]).filter(([, n]) => n);
  const found = kinds.length ? kinds.map(([kind, n]) => plural(n, kind)).join(", ") : "no change of picture found";
  const sizes = shots.length > 1 ? `; ${(lengths.reduce((a, b) => a + b, 0) / shots.length).toFixed(1)} s on average, ${Math.min(...lengths).toFixed(1)} to ${Math.max(...lengths).toFixed(1)} s` : "";
  return `- Picture: ${plural(shots.length, "shot")} (${found})${sizes}.`;
};

/** Smaller jumps, the strongest ten: cuts inside one scene hide among them, and so do animations. */
const jumpLines = (jumps) => {
  if (!jumps.length) return [];
  const strongest = [...jumps].sort((a, b) => b.score - a.score).slice(0, LISTED_JUMPS).sort((a, b) => a.at - b.at);
  return [`- Smaller jumps, not counted as shots (a reframing inside a scene, or something popping in; zoom before you call one a cut): ${strongest.map((j) => formatTime(j.at, 2)).join(", ")}${jumps.length > LISTED_JUMPS ? ` and ${jumps.length - LISTED_JUMPS} weaker` : ""}.`];
};

/** Where every frame sits: one line per row of a sheet, left to right. */
export const rowLines = (page, digits) =>
  [...new Set(page.map((f) => f.row))].map((row) => {
    const frames = page.filter((f) => f.row === row).map((f) => `${formatTime(f.t, digits)} #${f.shot}`);
    return `  row ${row}: ${frames.join(" | ")}`;
  });

export const sheetLines = (page, name, grid) => [`${name} (${plural(page.length, "frame")}, ${formatTime(page[0].t)} to ${formatTime(page.at(-1).t)}, about ${imageTokens(sheetSize(grid, page.length))} tokens)`, ...rowLines(page, grid.digits)];

const shotLines = (shots, duration) => {
  if (shots.length <= LISTED_SHOTS) return shots.map((s) => `#${s.n} ${span(s, 2)} (${(s.end - s.start).toFixed(1)} s)${s.n > 1 ? ` ${s.kind}` : ""}`);
  const minutes = Array.from({ length: Math.ceil(duration / 60) }, (_, m) => shots.filter((s) => s.n > 1 && Math.floor(s.start / 60) === m));
  const starts = shots.length <= LISTED_STARTS;
  return [
    `New shots in each minute${starts ? ", with the seconds they start at" : "; their times are in data.json"}:`,
    ...minutes.map((began, m) => `${formatTime(m * 60, 0)} ${began.length}${starts && began.length ? `: ${began.map((s) => (s.start % 60).toFixed(1)).join(" ")}` : ""}`),
  ];
};

/** overview.md: what the file is, where every frame of the sheets comes from, the shots. */
export const overviewText = ({ name, info, shots, jumps, segments, speech, pages, grid }) =>
  [
    `# Overview: ${name}`,
    "",
    `- File: ${formatTime(info.duration)} long, ${info.width}×${info.height}, ${Number(info.fps.toFixed(2))} fps, ${info.codec}, ${info.audio ? `sound ${info.audio.codec}` : "no sound"}.`,
    ...(info.hdr ? ["- HDR video: the sheets look flatter and greyer than the video does. Do not judge its colours from them."] : []),
    ...(info.duration - info.pictureEnd > 0.5 ? [`- The picture ends at ${formatTime(info.pictureEnd)}; only sound runs on after that.`] : []),
    shotFacts(shots),
    ...jumpLines(jumps),
    ...speechLines({ speech, segments, info }),
    "",
    "## Sheets",
    "",
    "Above every frame: its time, then its shot number. A yellow strip marks the first frame of a shot. Between two",
    "frames things can appear and go again; for a moment that matters, use `zoom`.",
    "",
    ...pages.flatMap((page, i) => [...sheetLines(page, `sheets/overview-${i + 1}.jpg`, grid), ""]),
    "## Shots",
    "",
    "Found by measuring how much of the picture changes. A cut's time is its first new frame, to the frame. A slow",
    "or small change can be missing, and a big animation can count as one: check the count against the sheets.",
    "",
    ...shotLines(shots, info.duration),
    "",
  ].join("\n");

/** transcript.md: one line per sentence with its times. */
export const transcriptText = ({ name, segments, speech }) =>
  [
    `# Transcript: ${name}`,
    "",
    speech.captions ? `From the caption file ${speech.captions}.` : `Heard by ${speech.engine} in ${languageName(speech.language)}. Names, numbers and rare words can be misheard: check them against text in the picture.`,
    "",
    ...segments.map((s) => `[${span(s)}] ${s.text}`),
    "",
  ].join("\n");

/** What is said between two times, with a time for every few words when they are known. */
export const saidBetween = ({ words, segments }, from, to) => {
  if (!words?.length) return segments.filter((s) => s.end > from && s.start < to).map((s) => `[${span(s)}] ${s.text}`);
  const inside = words.filter((w) => w.end > from && w.start < to);
  return Array.from({ length: Math.ceil(inside.length / 5) }, (_, i) => inside.slice(i * 5, i * 5 + 5)).map((five) => `[${formatTime(five[0].start)}] ${joinWords(five)}`);
};
