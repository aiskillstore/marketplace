// Timecodes: "1:02:03.5", "2:03", "03,250" and plain seconds, in and out. Pure functions.

const CLOCK = /^(?:(?:(\d+):)?(\d{1,3}):)?(\d{1,2})(?:[.,](\d+))?$/;
const SECONDS = /^\d+(?:\.\d+)?s?$/;

/** "1:02:03.5", "2:03", "75", "75.5s" → seconds. Throws on anything else, so a typo never becomes 0. */
export const parseTime = (value) => {
  const text = String(value ?? "").trim();
  if (SECONDS.test(text)) return Number.parseFloat(text);
  const match = CLOCK.exec(text);
  const [, h, m, s, fraction = "0"] = match ?? [];
  if (!match || Number(s) > 59 || (h !== undefined && Number(m) > 59)) throw new Error(`"${value}" is not a time. Write 12.5, 1:02 or 1:02:03.5.`);
  return Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s) + Number(`0.${fraction}`);
};

const pad = (n, width = 2) => String(n).padStart(width, "0");

/** Whole hours, minutes, seconds and the rest, rounded once so 59.96 never prints as "0:60.0". */
const parts = (seconds, digits) => {
  const scale = 10 ** digits;
  const units = Math.round(Math.max(0, seconds) * scale);
  const whole = Math.floor(units / scale);
  return { h: Math.floor(whole / 3600), m: Math.floor(whole / 60) % 60, s: whole % 60, rest: pad(units % scale, digits) };
};

/** Seconds → "0:12.5", "12:03.0", "1:02:03.5" (digits = decimals, 0 for none). */
export const formatTime = (seconds, digits = 1) => {
  const { h, m, s, rest } = parts(seconds, digits);
  return `${h ? `${h}:${pad(m)}` : m}:${pad(s)}${digits ? `.${rest}` : ""}`;
};

/** Seconds → "00:00:12,500", the form SRT files use. */
export const srtTime = (seconds) => {
  const { h, m, s, rest } = parts(seconds, 3);
  return `${pad(h)}:${pad(m)}:${pad(s)},${rest}`;
};
