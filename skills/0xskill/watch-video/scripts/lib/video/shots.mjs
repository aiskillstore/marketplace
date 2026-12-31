// Finding the cuts. Every frame is shrunk to a small colour grid and compared with the one before; the
// score is how much the busiest third of the picture changed, leaving out its busiest part: a cut that
// fills only part of the frame counts in full, a caption popping up does not count. What counts as a cut adapts twice: to how different this film's pictures are from each
// other, and to how much is moving around that moment. FFmpeg's own `scene` score does neither.
import { run } from "./tools.mjs";

const LONG_SIDE = 32;
/** The share of the picture that is compared (the busiest), and the share of captions and stickers left out. */
const BUSIEST = 1 / 3;
const LEFT_OUT = 0.08;
const MIN_FLOOR = 0.035;
const MAX_FLOOR = 0.09;
/** From this share of the floor a change is worth a look: a reframing inside a scene, or an animation. */
const DOUBTFUL = 0.55;
/** A change must stand this many times above the movement around it. */
const STAND_OUT = 3.5;
/** Two changes closer than this are one: the bigger is kept. */
const MIN_SHOT = 0.25;

const median = (values) => {
  const sorted = Float32Array.from(values).sort();
  return sorted.length ? sorted[sorted.length >> 1] : 0;
};

/** The small grid a picture of this shape is shrunk to. */
export const gridSize = ({ width, height }) => {
  const scale = LONG_SIDE / Math.max(width, height);
  return { w: Math.max(4, Math.round(width * scale)), h: Math.max(4, Math.round(height * scale)) };
};

/** Frames compared per second: every frame up to 30 fps, fewer in films over half an hour. */
export const analysisFps = ({ fps, duration }) => Math.min(fps, duration > 1800 ? 10 : 30);

/** Decode a video to { fps, w, h, count, data } with `data` holding count × w × h × 3 bytes. */
export const readGrid = async (file, info, { threads = 4 } = {}) => {
  const { w, h } = gridSize(info);
  const fps = analysisFps(info);
  const chunks = [];
  const big = info.width * info.height > 2_500_000;
  await run("ffmpeg", ["-v", "error", ...(big ? ["-hwaccel", "auto"] : []), "-threads", String(threads), "-i", file, "-an", "-sn", "-vf", `fps=${fps},scale=${w}:${h}:flags=area,format=rgb24`, "-f", "rawvideo", "-"], { onData: (chunk) => chunks.push(chunk) });
  const data = Buffer.concat(chunks);
  return { fps, w, h, count: Math.floor(data.length / (w * h * 3)), data };
};

/** How different two frames of a grid are, 0 to 1: the mean colour change over its busiest third, less the captions. */
export const distance = ({ w, h, data }, a, b) => {
  const cells = w * h;
  const counts = new Uint32Array(766);
  const [from, to] = [a * cells * 3, b * cells * 3];
  for (let k = 0; k < cells * 3; k += 3) counts[Math.abs(data[from + k] - data[to + k]) + Math.abs(data[from + k + 1] - data[to + k + 1]) + Math.abs(data[from + k + 2] - data[to + k + 2])] += 1;
  let skip = Math.ceil(cells * LEFT_OUT);
  const compared = Math.ceil(cells * BUSIEST) - skip;
  let left = compared;
  let sum = 0;
  for (let change = 765; change > 0 && left > 0; change -= 1) {
    const skipped = Math.min(skip, counts[change]);
    const taken = Math.min(left, counts[change] - skipped);
    sum += taken * change;
    skip -= skipped;
    left -= taken;
  }
  return sum / (compared * 765);
};

/** The smallest change that can be a cut in this film: a share of how far apart its pictures usually are. */
export const cutFloor = (grid) => {
  const step = Math.max(1, Math.round(Math.min(5 * grid.fps, grid.count / 4)));
  const pairs = Math.min(400, grid.count - step);
  if (pairs <= 0) return MIN_FLOOR;
  const far = Array.from({ length: pairs }, (_, i) => Math.floor((i * (grid.count - step)) / pairs)).map((i) => distance(grid, i, i + step));
  return Math.min(MAX_FLOOR, Math.max(MIN_FLOOR, median(far) * 0.5));
};

/** Frames whose score passes the floor and stands out from the second around it, as [first, last] runs. */
export const standOuts = (scores, { fps, floor }) => {
  const reach = Math.max(3, Math.round(fps));
  const runs = [];
  for (let i = 1; i < scores.length; i += 1) {
    if (scores[i] < floor) continue;
    const around = median([...scores.subarray(Math.max(1, i - reach), i), ...scores.subarray(i + 1, i + 1 + reach)]);
    if (scores[i] < STAND_OUT * (around + 0.005)) continue;
    const last = runs.at(-1);
    if (last && i - last[1] <= 2) last[1] = i;
    else runs.push([i, i]);
  }
  return runs;
};

/**
 * Slow changes the frame-to-frame score cannot see (dissolves, fades up to about a second): the picture
 * holds still on both sides of a moment and differs across it. A pan fails the test: it never holds still.
 */
export const findFades = (grid, floor) => {
  const half = Math.max(2, Math.round(grid.fps * 0.5));
  const step = Math.max(1, Math.round(grid.fps / 10));
  const found = [];
  for (let i = 2 * half; i < grid.count - 2 * half; i += step) {
    const across = distance(grid, i - half, i + half);
    if (across < floor) continue;
    const moving = Math.max(distance(grid, i - 2 * half, i - half), distance(grid, i + half, i + 2 * half));
    if (across < STAND_OUT * (moving + 0.005)) continue;
    const last = found.at(-1);
    if (!last || i - last.i > 2 * half) found.push({ i, across });
    else if (across > last.across) Object.assign(last, { i, across });
  }
  return found.map(({ i, across }) => ({ at: (i + half) / grid.fps, from: (i - half) / grid.fps, kind: "fade", score: across }));
};

/** Changes closer together than MIN_SHOT are one: the biggest is kept. */
const merge = (changes) =>
  changes
    .filter((change) => change.at >= MIN_SHOT)
    .sort((a, b) => a.at - b.at)
    .reduce((kept, change) => {
      const last = kept.at(-1);
      if (!last || change.at - last.at >= MIN_SHOT) return [...kept, change];
      return change.score > last.score ? [...kept.slice(0, -1), change] : kept;
    }, []);

const near = (a, b) => a.at > b.from - MIN_SHOT && a.from < b.at + MIN_SHOT;

/**
 * Changes of picture: { changes, jumps }, each [{ at, from, kind, score }] in seconds. For a cut, `at` is
 * the first frame of the new picture; for a wipe, a slide or a fade, about when it has settled, with `from`
 * where it began. A flash that returns to the same picture is not a change. `jumps` are sudden changes too
 * small to be sure of in this film.
 */
export const findChanges = (grid) => {
  const floor = cutFloor(grid);
  const scores = Float32Array.from({ length: grid.count }, (_, i) => (i ? distance(grid, i, i - 1) : 0));
  const settle = Math.max(1, Math.round(grid.fps * 0.15));
  /** The picture a moment later matches the one before the change, or the one before a flash that ends here. */
  const returns = ([a, b], least) => [a - 1, Math.max(0, a - 1 - settle)].some((before) => distance(grid, before, Math.min(grid.count - 1, b + settle)) < least);
  const sudden = (least) =>
    standOuts(scores, { fps: grid.fps, floor: least })
      .filter((run) => !returns(run, least))
      .map(([a, b]) => ({ at: (b - a > 2 ? b : a) / grid.fps, from: (a - 1) / grid.fps, kind: b - a > 2 ? "transition" : "cut", score: scores.subarray(a, b + 1).reduce((m, s) => Math.max(m, s), 0) }));
  const clear = sudden(floor);
  const changes = merge([...clear, ...findFades(grid, floor).filter((fade) => !clear.some((c) => near(c, fade)))]);
  const jumps = merge(sudden(floor * DOUBTFUL)).filter((jump) => jump.kind === "cut" && !changes.some((c) => near(jump, c)));
  return { changes, jumps };
};

/** Shots between the changes: [{ n, start, end, kind }], `kind` saying how the shot begins. A change in the last moment starts none. */
export const toShots = (changes, duration) => {
  const starts = [{ at: 0, kind: "start" }, ...changes.filter((c) => c.at <= duration - MIN_SHOT)];
  return starts.map(({ at, kind }, i) => ({ n: i + 1, start: at, end: starts[i + 1]?.at ?? duration, kind }));
};

/** The shots of a video file, and the smaller jumps that may or may not be cuts: { shots, jumps }. */
export const findShots = async (file, info, options) => {
  const { changes, jumps } = findChanges(await readGrid(file, info, options));
  return { shots: toShots(changes, info.duration), jumps };
};
