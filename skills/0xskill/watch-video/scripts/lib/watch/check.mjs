// Checks a finished report against what the scripts measured: every time lies inside the video, and every
// line the report says was heard is in the transcript near the time it gives. Pure functions.
import { formatTime, parseTime } from "../video/timecode.mjs";

const TIME = /(?<![\d:.])(?:\d+:)?\d{1,2}:\d{2}(?:\.\d+)?(?![\d:])/g;
const QUOTE = /“([^”]+)”|"([^"]+)"|「([^」]+)」|『([^』]+)』|«([^»]+)»/g;
const HEARD = /\b(?:heard|said|speech|voice)\b|听到|聽到|旁白|聞こえ|音声|들린|들은|음성|\b(?:oído|escuchado|entendu|gehört|ouvido|sentito)\b/i;
const OTHER = /\b(?:seen|inferred|on.?screen)\b|看到|推断|推斷|画面|見え|推測|화면|본 것|추론|\b(?:visto|inferido|vu|déduit|gesehen|gefolgert)\b/i;
/** How far from its time a quote may be found, and how much of it must be there. */
const NEAR = 4;
const ENOUGH = 0.8;

const quotesIn = (text) => [...text.matchAll(QUOTE)].map((m) => m.slice(1).find(Boolean));
/** Times outside quotes: a clock on screen ("10:42") is not a time in the video, nor is the shape 9:16. */
const timesIn = (text) => (text.replace(QUOTE, " ").match(TIME) ?? []).filter((t) => t !== "9:16");
const letters = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const pairs = (text) => Array.from({ length: Math.max(0, text.length - 1) }, (_, i) => text.slice(i, i + 2));

/** How much of a quote a stretch of transcript holds, 0 to 1: small corrections of misheard words pass. */
export const overlap = (quote, transcript) => {
  const wanted = pairs(letters(quote));
  if (!wanted.length) return 1;
  const has = new Set(pairs(letters(transcript)));
  return wanted.filter((p) => has.has(p)).length / wanted.length;
};

/** The part of a line that speaks about sound: after "heard", up to the next "seen" or "inferred". */
const heardPart = (line) => {
  const at = line.search(HEARD);
  if (at < 0) return "";
  const rest = line.slice(at);
  const stop = rest.replace(QUOTE, (q) => " ".repeat(q.length)).search(OTHER);
  return stop < 0 ? rest : rest.slice(0, stop);
};

const cellsOf = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

/** Lines of the report as { number, line, heard }, `heard` being the text claimed to be spoken there. Block quotes are text from the screen. */
const claims = (report) => {
  let column = -1;
  return report.split("\n").map((line, i) => {
    if (line.trim().startsWith(">")) return { number: i + 1, line: "", heard: "" };
    if (!line.trim().startsWith("|")) {
      column = -1;
      return { number: i + 1, line, heard: heardPart(line) };
    }
    const cells = cellsOf(line);
    if (column < 0) {
      column = cells.findIndex((c) => HEARD.test(c));
      return { number: i + 1, line: "", heard: "" };
    }
    return { number: i + 1, line, heard: cells[column] ?? "" };
  });
};

/** Problems in a report: [] when it holds up. `segments` are the transcript's { start, end, text }. */
export const checkReport = (report, { duration, segments }) => {
  const lines = claims(report);
  if (!lines.some(({ line }) => timesIn(line).length)) return ["The report gives no times. Put the time in front of every statement, like [0:12.5]."];
  return lines.flatMap(({ number, line, heard }) => {
    const times = timesIn(line).map(parseTime);
    const beyond = times.filter((t) => t > duration + 0.5).map((t) => `Line ${number}: ${formatTime(t)} is after the end of the video (${formatTime(duration)}).`);
    const quotes = quotesIn(heard).flatMap((q) => q.split(/…|\.\.\./)).filter((q) => letters(q).length > 3);
    if (!quotes.length) return beyond;
    if (!segments.length) return [...beyond, `Line ${number}: quotes speech, but no speech was transcribed.`];
    if (!times.length) return [...beyond, `Line ${number}: quotes speech without a time.`];
    const around = segments.filter((s) => s.end >= Math.min(...times) - NEAR && s.start <= Math.max(...times) + NEAR).map((s) => s.text).join(" ");
    const missing = quotes.filter((q) => overlap(q, around) < ENOUGH).map((q) => `Line ${number}: "${q.trim()}" is not in the transcript near ${formatTime(times[0])}. Quote what transcript.md says, or fix the time.`);
    return [...beyond, ...missing];
  });
};
