// Which moments to look at, and how to lay them out on sheets. Pure functions.

/** Pixels: no model shrinks a sheet this size on its long side, so small text in it stays readable. */
export const SHEET = { width: 1568, height: 1568, gap: 4, strip: 20 };
/** Frames an overview shows at most, and the closest together it puts them (seconds). */
export const OVERVIEW = { max: 72, every: 2 };

/** The last moment to look at: just before the picture track ends (the sound can run on longer). */
export const lastLook = ({ pictureEnd }) => Math.max(0, pictureEnd - 0.1);

const round = (x) => Math.round(x * 1000) / 1000;

/** When to look at a shot: shortly after it starts, past the change itself, but never beyond its middle. */
const entry = ({ start, end }) => start + Math.min(0.4, (end - start) / 2);

/** Extra moments that split the time from a to b into steps of at most `every`. */
const between = (a, b, every) => {
  const steps = Math.ceil((b - a) / every - 1e-6);
  return Array.from({ length: Math.max(0, steps - 1) }, (_, i) => a + ((b - a) * (i + 1)) / steps);
};

/** Drop moments closer than `gap` to the one kept before; the first and last always stay. */
const thin = (times, gap) => {
  const last = times.at(-1);
  const kept = times.slice(0, -1).reduce((out, t) => (out.length && t - out.at(-1) < gap ? out : [...out, t]), []);
  return kept.length > 1 && last - kept.at(-1) < gap ? [...kept.slice(0, -1), last] : [...kept, last];
};

/**
 * Moments to look at from `from` to `to`: the first, one frame early in every shot, one at least every
 * `every` seconds in between (so a film whose cuts were missed is still covered), and the last. When that passes `max`, the steps grow, and then shots that follow each other fastest
 * share a frame. Returns [{ t, shot, first }], `first` marking the first look at a shot that begins here.
 */
export const pickTimes = (shots, { from = 0, to, every = OVERVIEW.every, max = OVERVIEW.max }) => {
  const inside = shots.filter((s) => s.end > from && s.start < to);
  const base = [...new Set([from, ...inside.map((s) => round(entry({ start: Math.max(s.start, from), end: Math.min(s.end, to) }))).filter((t) => t > from + 0.45 && t < to), to])];
  const fill = (anchors, step) => anchors.flatMap((t, i) => [t, ...(i + 1 < anchors.length ? between(t, anchors[i + 1], step) : [])]);
  let [anchors, step] = [base, every];
  let times = fill(anchors, step);
  while (times.length > max) {
    step *= 1.15;
    anchors = thin(base, step / 3);
    times = fill(anchors, step);
  }
  const seen = new Set();
  return times.map((time) => {
    const t = round(time);
    const shot = inside.findLast((s) => s.start <= t) ?? inside[0];
    const first = !seen.has(shot.n) && shot.start >= from;
    seen.add(shot.n);
    return { t, shot: shot.n, first };
  });
};

/** Columns for an overview, a closer look and a single frame, by picture shape. */
const COLUMNS = { tall: [6, 4, 1], square: [5, 3, 1], wide: [4, 2, 1] };

const even = (x) => Math.max(2, Math.floor(x / 2) * 2);

/**
 * Columns, rows and cell size for a picture shape. `detail` 1 is the overview, 2 a closer look with
 * bigger frames, 3 one frame as large as a sheet allows.
 */
export const layout = ({ width, height }, { detail = 1 } = {}) => {
  const shape = width / height;
  const cols = COLUMNS[shape < 0.8 ? "tall" : shape < 1.2 ? "square" : "wide"][detail - 1];
  const { gap, strip } = SHEET;
  const widest = Math.floor((SHEET.width - (cols - 1) * gap) / cols);
  // A small video is never blown up past twice its size: that adds pixels, not detail.
  const w = even(Math.min(widest, (SHEET.height - strip) * shape, width * 2));
  const h = even(w / shape);
  const rows = Math.max(1, Math.floor((SHEET.height + gap) / (h + strip + gap)));
  return { cols, rows, w, h, perSheet: cols * rows };
};

/** Pixel size of a sheet holding `count` frames. */
export const sheetSize = ({ cols, w, h }, count) => {
  const across = Math.min(cols, count);
  const down = Math.ceil(count / cols);
  return { width: across * w + (across - 1) * SHEET.gap, height: down * (h + SHEET.strip) + (down - 1) * SHEET.gap };
};

/** Tokens Claude spends on a picture: one per 28 × 28 pixel patch (platform.claude.com, Vision, checked 2026-12-22). */
export const imageTokens = ({ width, height }) => Math.ceil(width / 28) * Math.ceil(height / 28);

/** Split the moments over sheets: [[{ t, shot, first, row, col }]]. */
export const paginate = (frames, { cols, perSheet }) =>
  Array.from({ length: Math.ceil(frames.length / perSheet) }, (_, p) => frames.slice(p * perSheet, (p + 1) * perSheet).map((f, i) => ({ ...f, row: Math.floor(i / cols) + 1, col: (i % cols) + 1 })));
