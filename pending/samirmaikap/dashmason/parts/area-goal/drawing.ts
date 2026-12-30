/** Shapes and places in the drawing. No React in here. */

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const fix = (value: number) => Number(value.toFixed(2));

export type Spot = [x: number, y: number];

const largest = (values: number[]) => values.reduce((most, value) => Math.max(most, value), -Infinity);
const smallest = (values: number[]) => values.reduce((least, value) => Math.min(least, value), Infinity);
const between = (low: number, value: number, high: number) => Math.max(low, Math.min(high, value));
const sumOf = (values: number[]) => values.reduce((sum, value) => sum + value, 0);
const distance = (a: Spot, b: Spot) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** About how many pixels a text needs. It is known before the first drawing, also on a server. */
export function widthOf(text: string, size: number, isBold = false): number {
  const letters = [...text].reduce((sum, letter) => {
    if (/[\s.,:;'’|!ijlI]/.test(letter)) return sum + 0.27;
    if (letter > '\u2e7f') return sum + 1.05;
    if (/[mwMW%@]/.test(letter)) return sum + (letter === 'W' ? 1 : 0.86);
    if (/[-−()frt]/.test(letter)) return sum + 0.38;
    return sum + (/[A-Z€]/.test(letter) ? 0.68 : /\d/.test(letter) ? 0.6 : 0.56);
  }, 0);
  return letters * size * (isBold ? 1.05 : 1);
}

/** The size of large type: smaller where the text would not fit in `room`. */
export const sizeFor = (text: string, size: number, room: number) => Math.max(18, Math.min(size, Math.floor((size * room) / (widthOf(text, size, true) || 1))));

/**
 * Where every day and the goal lie, in hundredths of the height from the top. Soft stands on zero.
 * The others hang on the goal, and both sides of it have the same scale.
 */
export function places(values: (number | null)[], goal: number, isFromZero: boolean) {
  const known = values.filter((value) => value !== null);
  // Divided by the largest one first, so even the hugest amounts can be subtracted
  const unit = Math.max(Math.abs(goal), largest(known.map(Math.abs))) || 1;
  const line = goal / unit;
  const [high, low] = [largest(known) / unit, smallest(known) / unit];
  const [above, below] = [Math.max(0, high - line), Math.max(0, line - low)];
  const span = above + below || 1;
  const top = isFromZero ? Math.max(line, high, 0) * 1.06 || 1 : line + Math.max(above, span * 0.1) * 1.08;
  const floor = isFromZero ? 0 : line - Math.max(below, span * 0.1) * 1.08;
  const place = (value: number) => fix(between(0, ((top - value) / (top - floor)) * 100, 100));
  return { goal: place(line), days: values.map((value) => (value === null ? null : place(value / unit))) };
}

/** A round line through the days that never swings past one of them, closed along the floor. A day is 10 wide, and one without a number leaves a gap. */
export function body(days: (number | null)[], floor: number) {
  const runs: { from: number; row: number[] }[] = [];
  days.forEach((y, i) => {
    if (y === null) return;
    if (!i || days[i - 1] === null) runs.push({ from: i, row: [] });
    runs.at(-1)!.row.push(y);
  });
  return runs
    .map(({ from, row }) => {
      const rises = row.slice(1).map((y, i) => y - row[i]!);
      const slope = row.map((_, i) => {
        const [before, after] = [rises[i - 1], rises[i]];
        return before === undefined || after === undefined || before * after <= 0 ? 0 : (2 * before * after) / (before + after);
      });
      const x = (i: number) => (from + i) * 10;
      const line = rises.map((_, i) => `C${fix(x(i) + 8.33)} ${fix(row[i]! + slope[i]! / 3)} ${fix(x(i) + 11.67)} ${fix(row[i + 1]! - slope[i + 1]! / 3)} ${x(i) + 15} ${row[i + 1]}`);
      return `M${x(0)} ${floor}V${row[0]}H${x(0) + 5}${line.join('')}H${x(row.length)}V${floor}Z`;
    })
    .join('');
}

/** Sheet: a bar for each day, up or down from the goal. A day exactly on the goal shows as a thin one above it. */
export const bars = (days: { y: number | null; isOver: boolean }[], goal: number) =>
  days.map(({ y, isOver }, i) => (y === null ? '' : `M${i * 10 + 1} ${goal}V${isOver ? Math.min(y, goal - 1) : y}h8V${goal}Z`)).join('');

type Cell = [column: number, row: number];

/** Cluster: one line round all cells that touch, with soft corners inside and out. */
function outline(cells: Cell[], [left, top]: Spot, size: number, inset: number, radius: number) {
  const taken = new Set(cells.map(String));
  // Every edge between a cell and an empty place, by the corner it begins at
  const edges = new Map<string, [Cell, Cell][]>();
  for (const [c, r] of cells) {
    const sides: [Cell, Cell, Cell][] = [
      [[c, r - 1], [c, r], [c + 1, r]],
      [[c + 1, r], [c + 1, r], [c + 1, r + 1]],
      [[c, r + 1], [c + 1, r + 1], [c, r + 1]],
      [[c - 1, r], [c, r + 1], [c, r]],
    ];
    for (const [beside, from, to] of sides) if (!taken.has(String(beside))) edges.set(String(from), [...(edges.get(String(from)) ?? []), [from, to]]);
  }
  const lines: string[] = [];
  for (const starts of edges.values())
    while (starts.length) {
      const loop = [starts.shift()!];
      for (;;) {
        const [from, to] = loop.at(-1)!;
        const next = edges.get(String(to));
        if (!next?.length) break;
        // Two shapes that only touch at a corner stay two shapes
        const right: Cell = [from[1] - to[1], to[0] - from[0]];
        const turn = next.findIndex(([a, b]) => b[0] - a[0] === right[0] && b[1] - a[1] === right[1]);
        loop.push(next.splice(Math.max(0, turn), 1)[0]!);
      }
      const ways = loop.map(([from, to]): Cell => [to[0] - from[0], to[1] - from[1]]);
      const corners = loop.flatMap(([from], i) => {
        const [before, after] = [ways.at(i - 1)!, ways[i]!];
        if (String(before) === String(after)) return [];
        const spot: Spot = [left + from[0] * size - inset * (before[1] + after[1]), top + from[1] * size + inset * (before[0] + after[0])];
        return [{ spot, before, after, isOuter: before[0] * after[1] - before[1] * after[0] > 0 }];
      });
      const drawn = corners.map(({ spot, before, after, isOuter }, i) => {
        const r = Math.min(radius, distance(spot, corners.at(i - 1)!.spot) / 2, distance(spot, corners[(i + 1) % corners.length]!.spot) / 2);
        return `${fix(spot[0] - before[0] * r)} ${fix(spot[1] - before[1] * r)}A${fix(r)} ${fix(r)} 0 0 ${isOuter ? 1 : 0} ${fix(spot[0] + after[0] * r)} ${fix(spot[1] + after[1] * r)}`;
      });
      lines.push(`M${drawn.join('L')}Z`);
    }
  return lines.join('');
}

type ClusterInput = {
  width: number;
  height?: number;
  days: { isOver: boolean }[];
  /** Where the first day stands in its week. */
  lead: number;
  groups: { short: string; from: number }[];
  /** The word for the day that has no number yet, if there is one. */
  today?: string;
};

/** Cluster: a week in each column. Too narrow for that, a week in each row. Too long for both, the last weeks only. */
export function cluster({ width, height = Infinity, days, lead, groups, today }: ClusterInput) {
  const count = days.length;
  const weeks = Math.ceil((lead + count) / 7);
  const isFlat = weeks > 2 && ((width - 122) / weeks >= 27 || width >= 560);
  const left = isFlat ? 86 : 78;
  const top = isFlat ? 54 : 48;
  const most = isFlat ? Math.floor((width - 122) / 27) : 20;
  const lines = Math.min(weeks, most);
  const skipped = Math.max(0, weeks - most);
  const first = Math.max(0, skipped * 7 - lead);
  const widest = isFlat ? Math.min(60, (width - 122) / lines) : Math.min(40, (width - left - 28) / 7);
  const size = Math.max(24, Math.min(widest, (height - top - 29) / ((isFlat ? 7 : lines) + 0.5)));
  const scale = size / 46;
  const cell = (day: number): Cell => {
    const at = lead + day - skipped * 7;
    return isFlat ? [Math.floor(at / 7), at % 7] : [at % 7, Math.floor(at / 7)];
  };
  const middle = (day: number): Spot => {
    const [column, row] = cell(day);
    return [fix(left + (column + 0.5) * size), fix(top + (row + 0.5) * size)];
  };
  const shown = days.map((_, day) => day).slice(first);
  // The day of today has a place if its week has begun, and if the word fits in
  const hasToday = today !== undefined && (lead + count) % 7 > 0 && widthOf(today, 13, true) < size - 1;
  // A month is named where its first day lies. If two names would touch, the one with fewer days goes
  const months = groups
    .map(({ short, from }, i) => ({ name: short, from: Math.max(from, first), to: groups[i + 1]?.from ?? count }))
    .filter(({ name, to }) => name && to > first)
    .map(({ name, from }) => ({ name, at: (isFlat ? [middle(from)[0], 26] : [28, middle(from)[1]]) as Spot }));
  const hasRoom = (i: number) => {
    const [name, next] = [months[i]!, months[i + 1]];
    return !isFlat || !next || next.at[0] - name.at[0] > (widthOf(name.name, 13) + widthOf(next.name, 13)) / 2 + 5;
  };
  return {
    height: Math.ceil(top + (isFlat ? 7 : lines) * size + 23 * scale + 29),
    size: fix(size),
    scale,
    isFlat,
    shown,
    middle,
    today: hasToday ? middle(count) : undefined,
    months: months.filter((_, i) => hasRoom(i)),
    /** The place of each day of the week. */
    week: Array.from({ length: 7 }, (_, i): Spot => (isFlat ? [28, fix(top + (i + 0.5) * size)] : [fix(left + (i + 0.5) * size), 22])),
    field: outline([...shown, ...(hasToday ? [count] : [])].map(cell), [left, top], size, -11 * scale, 30 * scale),
    good: outline(shown.filter((day) => days[day]!.isOver).map(cell), [left, top], size, Math.max(2, 3 * scale), 18 * scale),
    /** How far the two shapes stand out, in pixels. */
    depth: [Math.max(4, Math.round(12 * scale)), Math.max(3, Math.round(5 * scale))] as const,
  };
}

/** A round line through spots at any distance. It never swings past one of them. */
function curve(xs: number[], ys: number[]): (x: number) => number {
  if (xs.length < 2) return () => ys[0] ?? 0;
  const last = xs.length - 1;
  const rises = xs.slice(1).map((x, i) => (ys[i + 1]! - ys[i]!) / (x - xs[i]!));
  const slope = xs.map((x, i) => {
    const [before, after] = [rises[i - 1], rises[i]];
    if (before === undefined || after === undefined) return before ?? after!;
    if (before * after <= 0) return 0;
    const [left, right] = [x - xs[i - 1]!, xs[i + 1]! - x];
    return (3 * (left + right)) / ((2 * right + left) / before + (right + 2 * left) / after);
  });
  return (x) => {
    let [low, high] = [0, last - 1];
    while (low < high) {
      const half = (low + high + 1) >> 1;
      if (x > xs[half]!) low = half;
      else high = half - 1;
    }
    const step = xs[low + 1]! - xs[low]!;
    const t = between(0, (x - xs[low]!) / step, 1);
    const [a, b] = [t ** 3, t ** 2];
    return (2 * a - 3 * b + 1) * ys[low]! + (a - 2 * b + t) * step * slope[low]! + (3 * b - 2 * a) * ys[low + 1]! + (a - b) * step * slope[low + 1]!;
  };
}

/** Cuts the beginning off a line. */
function trim(line: Spot[], length: number): Spot[] {
  for (let i = 1; i < line.length; i++) {
    const [from, to] = [line[i - 1]!, line[i]!];
    const step = distance(from, to);
    if (step > length) return [[from[0] + ((to[0] - from[0]) * length) / step, from[1] + ((to[1] - from[1]) * length) / step], ...line.slice(i)];
    length -= step;
  }
  return line.slice(-1);
}

type LedgeInput = {
  width: number;
  height?: number;
  goal: number;
  days: { value: number | null; group: number }[];
  groups: { name: string; over: number; under: number }[];
  /** The widest word of the list of months, in pixels. */
  list: number;
};

const EVEN = Array.from({ length: 201 }, (_, i) => i / 200);

/** Ledge: the days in order of size, lying on each other. A width is an amount, the edge is the goal. */
export function ledge({ width, height, goal, days, groups, list }: LedgeInput) {
  const known = days.filter((day): day is { value: number; group: number } => day.value !== null);
  // Divided by the largest one first, so even the hugest amounts can be drawn. Less than nothing has no width
  const unit = Math.max(goal, largest(known.map(({ value }) => value))) || 1;
  const row = known.map(({ value, group }) => ({ value: Math.max(0, value / unit), group, isOver: value >= goal })).sort((a, b) => b.value - a.value);
  const line = Math.max(0, goal / unit);
  const most = row[0]!.value || 1;
  const scale = Math.min((width * 322) / 480 / (line || most), (width - 18) / most);
  const edge = line * scale;
  const top = 26;
  const tall = height ? Math.max(80, height - top) : between(300, Math.round((width * 392) / 480), 392);

  /** The side of the body. `weights`: how much each month counts, from 0 to 1. */
  const shape = (weights: number[]) => {
    const all = sumOf(row.map(({ group }) => weights[group]!)) || 1;
    const [xs, ys]: [number[], number[]] = [[], []];
    let y = 0;
    for (const { value, group } of row) {
      const share = weights[group]! / all;
      if (share > 1e-4 / row.length) {
        xs.push(y + share / 2);
        ys.push(value);
      }
      y += share;
    }
    // Neighbours are evened out over about two hundredths of the height, so the side is a line and no stairs
    const exact = curve(xs, ys);
    const wide = (at: number) => sumOf(Array.from({ length: 9 }, (_, i) => exact(at + (i - 4) * 0.0055))) / 9;
    return { wide, over: sumOf(row.map(({ group, isOver }) => (isOver ? weights[group]! : 0))) / all };
  };

  /** A level top, a soft corner, the side, a level bottom. */
  const outlineOf = (weights: number[]) => {
    const { wide } = shape(weights);
    const side = EVEN.map((at): Spot => [wide(at) * scale, top + at * tall]);
    const corner = side[0]!;
    const radius = Math.min(12, corner[0] / 2, tall / 2);
    const [start, ...rest] = trim(side, radius);
    const at = ([x, y]: Spot) => `${fix(x)} ${fix(y)}`;
    return `M0 ${top}L${at([corner[0] - radius, top])}Q${at(corner)} ${at(start!)}${rest.map((spot) => `L${at(spot)}`).join('')}L0 ${fix(top + tall)}Z`;
  };

  /** Where the counts stand: beside the part they count. If one of them has no room there, both stand in the head. */
  const counts = (weights: number[], over: string, under: string) => {
    const { wide, over: share } = shape(weights);
    let [low, high] = [0, 1];
    for (let i = 0; i < 30; i++) {
      const half = (low + high) / 2;
      if (wide(half) > line) low = half;
      else high = half;
    }
    const at = [Math.max(18 / tall, low / 2), Math.min(1 - 18 / tall, (1 + low) / 2)] as const;
    const hasRoom = (y: number, text: string) => {
      const least = smallest([-1, -0.5, 0, 0.5, 1].map((step) => wide(between(0, y + (step * 10) / tall, 1)))) * scale;
      return Math.min(edge, least) > 28 + widthOf(text, 16, true) + 12;
    };
    const [hasOver, hasUnder] = [share > 0, share < 1];
    const isApart = !hasOver || !hasUnder || (at[1] - at[0]) * tall > 24;
    const isInside = isApart && (!hasOver || hasRoom(at[0], over)) && (!hasUnder || hasRoom(at[1], under));
    return { isInside, over: isInside && hasOver ? fix(top + at[0] * tall) : undefined, under: isInside && hasUnder ? fix(top + at[1] * tall) : undefined };
  };

  /** All months, or only one. */
  const weightsOf = (chosen: number | null) => groups.map((_, i) => (chosen === null || chosen === i ? 1 : 0));

  // The list of months stands beside the edge, if nothing that sticks out can touch it there in any month
  const listTop = (tall - 20 - (groups.length * 34 + 26)) / tall;
  const isClear = (chosen: number | null) => {
    if (chosen !== null && !(groups[chosen]!.over + groups[chosen]!.under)) return true;
    return shape(weightsOf(chosen)).wide(listTop) * scale < edge + 12;
  };
  const isBeside = groups.length > 1 && width - 18 - (edge + 20) >= list + 20 && listTop > 0.1 && [null, ...groups.keys()].every(isClear);
  return { height: top + tall, top, edge: fix(edge), isBeside, outlineOf, counts, weightsOf };
}
