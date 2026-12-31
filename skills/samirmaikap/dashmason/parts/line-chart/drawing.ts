/** Where things go in the drawing: curves, the labels under it and the names on it. No React in here. */

import { startOf } from './data';
import type { Clock, Row, Scale, Unit } from './data';

export type Line = 'main' | 'other';

/** A place in the drawing: x from the left and y from the top, both 0 to 100. */
export type Spot = { x: number; y: number };

export type Curve = {
  /** Path data of the line, and of the shape between the line and zero. */
  line: string;
  area: string;
  /** Its unbroken pieces. A gap in the numbers ends one and begins the next. */
  pieces: Spot[][];
  /** The place of zero, and of any value. */
  ground: number;
  y: (value: number) => number;
  /** The height of the line at x, or undefined where there is no line. */
  at: (x: number) => number | undefined;
};

export const short = (value: number) => Number(value.toFixed(3));

/** How steep the line is at each spot. The harmonic mean keeps it from swinging above or below the real numbers. */
function slopes(spots: Spot[]): number[] {
  const steep = spots.slice(1).map((spot, i) => (spot.y - spots[i]!.y) / (spot.x - spots[i]!.x));
  return spots.map((_, i) => {
    const before = steep[i - 1] ?? steep[i] ?? 0;
    const after = steep[i] ?? before;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
}

/** Where a value stands, and where the shape under a line ends, if not at zero. */
type Height = Pick<Scale, 'y'> & { ground?: number };

/** A round line through the numbers of one series, in as many pieces as its gaps make. `from` and `to` cut it at two of its points. */
export function drawCurve(rows: Row[], line: Line, { y, ground = y(0) }: Height, from = -Infinity, to = Infinity): Curve {
  const pieces: Spot[][] = [[]];
  for (const row of rows) {
    const value = row[line];
    if (value === null) pieces.push([]);
    else if (value !== undefined) pieces.at(-1)!.push({ x: row.x, y: y(value) });
  }
  const parts = pieces
    .map((spots) => {
      const slope = slopes(spots);
      const isIn = (_: unknown, i: number) => spots[i]!.x >= from && spots[i]!.x <= to;
      return { spots: spots.filter(isIn), slope: slope.filter(isIn) };
    })
    .filter(({ spots }) => spots.length > 0);
  const paths = parts.map(({ spots, slope }) =>
    spots
      .map(({ x, y }, i) => {
        const from = spots[i - 1];
        // A number on its own is a line of almost no length, which its round ends turn into a dot. With none at all, Safari pulls the dot as wide as the drawing
        if (!from) return `M${short(x)} ${short(y)}${spots.length === 1 ? 'h.01' : ''}`;
        const third = (x - from.x) / 3;
        const start = `${short(from.x + third)} ${short(from.y + slope[i - 1]! * third)}`;
        return `C${start} ${short(x - third)} ${short(y - slope[i]! * third)} ${short(x)} ${short(y)}`;
      })
      .join(''),
  );

  return {
    pieces: parts.map(({ spots }) => spots),
    ground,
    y,
    line: paths.join(''),
    area: paths
      .map((path, i) => {
        const { spots } = parts[i]!;
        return `${path}L${short(spots.at(-1)!.x)} ${short(ground)}H${short(spots[0]!.x)}Z`;
      })
      .join(''),
    at(x) {
      const part = parts.find(({ spots }) => spots[0]!.x <= x && spots.at(-1)!.x >= x);
      if (!part) return undefined;
      const { spots, slope } = part;
      const i = Math.max(1, spots.findIndex((spot) => spot.x >= x));
      const [from, to] = [spots[i - 1]!, spots[i]];
      if (!to) return from.y;
      const width = to.x - from.x;
      const t = (x - from.x) / width;
      const ease = t * t * (3 - 2 * t);
      return from.y + (to.y - from.y) * ease + width * t * (1 - t) * ((1 - t) * slope[i - 1]! - t * slope[i]!);
    },
  };
}

/** Like `drawCurve`, for designs that show no dot: a number on its own is a small bar. */
export function drawHills(rows: Row[], line: Line, height: Height, from?: number, to?: number): Curve {
  const curve = drawCurve(rows, line, height, from, to);
  const bars = curve.pieces.flatMap(([spot, next]) =>
    spot && !next ? [`M${short(spot.x - 1.4)} ${short(spot.y)}H${short(spot.x + 1.4)}V${short(curve.ground)}H${short(spot.x - 1.4)}Z`] : [],
  );
  return { ...curve, area: curve.area + bars.join('') };
}

/** A shape that is as thick as its number, around a middle line. A number below zero has no thickness. */
export function drawBody(rows: Row[], line: Line, top: number, height = 100, from?: number, to?: number): Curve {
  const half = (side: 1 | -1) =>
    drawHills(rows, line, { y: (value) => (height / 2) * (1 - (side * Math.max(0, value)) / (top || 1)) }, from, to);
  const [upper, lower] = [half(1), half(-1)];
  return { ...upper, line: upper.line + lower.line, area: upper.area + lower.area };
}

/** The rows with their places in pixels, for drawings with round parts that may not be stretched. */
export const inPixels = (rows: Row[], width: number): Row[] => rows.map((row) => ({ ...row, x: (row.x / 100) * width }));

export type Stretch = { from: number; to: number };

/** Spots along a line in pixels, close enough to look round, for shapes that a line alone does not make. */
export function walk(curve: Curve, { from, to }: Stretch): Spot[] {
  const step = 2.5;
  const steps = Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step);
  const points = curve.pieces.flatMap((spots) => spots.map(({ x }) => x)).filter((x) => x > from && x < to);
  const all = [...steps, ...points, to].sort((a, b) => a - b);
  return all.map((x) => ({ x: short(x), y: short(curve.at(x) ?? curve.ground) }));
}

/** Where the main line is nearer to zero than the other one. There its shape has to lie in front, or it would be hidden. */
export function hiddenStretches(main: Curve, other: Curve, ground: number): Stretch[] {
  const hidden = (x: number) => {
    const [a, b] = [main.at(x), other.at(x)];
    if (a === undefined || b === undefined) return false;
    return (a - ground) * (b - ground) > 0 && Math.abs(a - ground) < Math.abs(b - ground) - 0.001;
  };
  const stretches: Stretch[] = [];
  const step = 0.25;
  let open: number | undefined;
  for (let x = 0; x <= 100 + step; x += step) {
    const inside = x <= 100 && hidden(x);
    if (inside === (open !== undefined)) continue;
    // The exact place where the lines cross
    let [before, after] = [Math.max(0, x - step), Math.min(100, x)];
    for (let i = 0; i < 20; i++) {
      const middle = (before + after) / 2;
      if (hidden(middle) === inside) after = middle;
      else before = middle;
    }
    if (open === undefined) open = x === 0 ? 0 : after;
    else {
      stretches.push({ from: open, to: before });
      open = undefined;
    }
  }
  return stretches;
}

export type Size = { width: number; height: number };

/** About how many pixels a text needs at the 14 px of the labels, rather too many than too few. It is known before the first drawing, also on a server. */
export function widthOf(text: string): number {
  return [...text].reduce((sum, letter) => {
    if (/[\s.,:;'|ijl]/.test(letter)) return sum + 4.2;
    if (letter > '\u2e7f') return sum + 15;
    if (/[mwMNOQW%@]/.test(letter)) return sum + 13;
    if (/[-−()frt]/.test(letter)) return sum + 6;
    return sum + (/[a-z]/.test(letter) ? 7.8 : 9.2);
  }, 0);
}

/** Space at both sides that the times keep free, and how far the last one may go past the right side. */
type Margins = { inset: number; beyond?: number };

/** Where a label under the drawing has its middle, in pixels. The first and the last one stay inside. */
export function middleOf(x: number, text: string, width: number, { inset, beyond = 0 }: Margins) {
  const half = widthOf(text) / 2 + inset;
  return Math.max(half, Math.min(width + beyond - half, (x / 100) * width));
}

export type Tick = { x: number; text: string };

/** The times that are written under the drawing: as many as fit, at even steps, and the last one too if it can be. */
export function pickTicks(rows: Row[], clock: Clock, width: number, margins: Margins): Tick[] {
  const ticks = candidates(rows, clock);
  const fits = (step: number) =>
    ticks
      .filter((_, i) => i % step === 0)
      .every((tick, i, chosen) => {
        const before = chosen[i - 1];
        if (!before) return true;
        const distance = middleOf(tick.x, tick.text, width, margins) - middleOf(before.x, before.text, width, margins);
        return distance >= (widthOf(tick.text) + widthOf(before.text)) / 2 + 18;
      });
  const end = ticks.length - 1;
  const steps = Array.from({ length: Math.max(end, 1) }, (_, i) => i + 1);
  const step = steps.find((k) => k <= end / 2 && end % k === 0 && fits(k)) ?? steps.find(fits) ?? 1;
  return ticks.filter((_, i) => i % step === 0);
}

/** The first and the last text only, for names of whole steps are long. Without room for both, the last one. */
export function endTicks(rows: Row[], texts: string[], width: number): Tick[] {
  const ticks = rows.map(({ x }, i) => ({ x, text: texts[i]! }));
  const ends = [...new Set([ticks[0], ticks.at(-1)])].filter((tick) => tick !== undefined);
  return ends.reduce((sum, { text }) => sum + widthOf(text) + 18, 0) > width ? ends.slice(1) : ends;
}

/** Every row, or with many rows only those that begin an hour, a day, a month or a year. */
function candidates(rows: Row[], clock: Clock): Tick[] {
  const write = (unit: Unit) => (row: Row) => ({ x: row.x, text: clock.short(row.time, unit) });
  const many = 62;
  if (rows.length > many) {
    const units: Unit[] = ['hour', 'day', 'month', 'year'];
    for (const unit of units.slice(units.indexOf(clock.unit))) {
      const start = startOf[unit];
      const first = rows.filter((row, i) => i === 0 || start(row.time) !== start(rows[i - 1]!.time));
      // A chart that begins late in a month has its second month close behind
      if (first.length > 3 && first[1]!.x - first[0]!.x < (first[2]!.x - first[1]!.x) * 0.7) first.shift();
      if (first.length >= 3 && first.length <= many) return first.map(write(unit));
    }
  }
  return rows.map(write(clock.unit));
}

export type Name = {
  line: Line;
  text: string;
  /** The middle of the words, 0 to 100, as in a Spot. */
  x: number;
  y: number;
  /** What the words stand on. */
  on: Line | 'ground';
};

export type Box = { left: number; right: number; top: number; bottom: number };

export type NameSettings = {
  /**
   * Both lines are filled shapes, so a name stands on its own one or beside it. 'middle': rather in the middle of it than at its edge.
   * 'other': only the second one can carry words, low down.
   */
  filled: false | 'edge' | 'middle' | 'other';
  /** The shapes reach as far below zero as above it. */
  mirrored?: boolean;
  /** Half the thickness of the lines, if it is more than a few pixels. */
  thick?: number;
  /** How far the mark of the chosen time reaches: to both sides over the whole height, and around its value. */
  guide: number;
  dot: number;
  /** `nameInset`: more space at both sides for the names than for the times. */
  nameInset?: number;
} & Margins;

/** A line that wants its name on the drawing. `end` is its last number. */
export type Named = { line: Line; text: string; curve: Curve; end: Spot };

export type Surroundings = {
  /** The heights of zero and of the lines of the scale. */
  ground: number;
  grid: number[];
  front: Stretch[];
  /** The value at the chosen time. */
  mark: Spot | undefined;
  size: Size;
  settings: NameSettings;
  /** What else is in the way, in pixels. */
  boxes?: Box[];
};

/** Finds a free place on the drawing for the name of each line. A name without one is left out, the words above the drawing have it too. */
export function placeNames(
  lines: Named[],
  { ground, front, grid, mark, size, settings, boxes = [] }: Surroundings,
): Name[] {
  const { filled, mirrored = false, thick = 0, guide, dot, inset: side, nameInset: inset = side } = settings;
  const { width, height } = size;
  const zero = (ground / 100) * height;
  // The edge of each line at every half pixel, for it is asked for thousands of times
  const edges = new Map(
    lines.map(({ curve }) => [
      curve,
      Array.from({ length: Math.ceil(width * 2) + 1 }, (_, i) => {
        const y = curve.at(Math.min(100, (i / width) * 50));
        return y === undefined ? undefined : (y / 100) * height;
      }),
    ]),
  );
  const edge = (curve: Curve, x: number) => edges.get(curve)?.[Math.round(x * 2)];
  const inside = (line: Line, x: number, y: number) => {
    const curve = lines.find((one) => one.line === line)?.curve;
    const top = curve && edge(curve, x);
    if (top !== undefined && mirrored) return Math.abs(y - zero) < Math.abs(top - zero);
    return top !== undefined && (y - top) * (y - zero) < 0;
  };
  const standsOn = (x: number, y: number): Name['on'] => {
    const [main, other] = [inside('main', x, y), filled !== 'other' && inside('other', x, y)];
    const mainInFront = front.some(({ from, to }) => (x / width) * 100 >= from && (x / width) * 100 <= to);
    return main && (!other || mainInFront) ? 'main' : other ? 'other' : 'ground';
  };

  const taken: Box[] = [...boxes];
  if (mark) {
    const [x, y] = [(mark.x / 100) * width, (mark.y / 100) * height];
    const strip = Math.max(guide, Math.min(width - guide, x));
    taken.push({ left: strip - guide - 6, right: strip + guide + 6, top: -Infinity, bottom: Infinity });
    taken.push({ left: x - dot, right: x + dot, top: y - dot, bottom: y + dot });
  }

  const isFree = (box: Box) => {
    if (box.left < inset - 0.5 || box.right > width - inset + 0.5 || box.top < 0 || box.bottom > height) return false;
    if (taken.some((one) => one.left < box.right && one.right > box.left && one.top < box.bottom && one.bottom > box.top)) return false;
    if (grid.some((y) => (y / 100) * height > box.top + 1 && (y / 100) * height < box.bottom - 1)) return false;
    // No edge may run through the words, and they stand on one shape from their first to their last letter
    const middle = (box.top + box.bottom) / 2;
    const reach = 4 + thick;
    const touches = (y: number) => y > box.top - reach && y < box.bottom + reach;
    const isNear = (y: number | undefined) => y !== undefined && (touches(y) || (mirrored && touches(2 * zero - y)));
    const under = (x: number) => (filled ? standsOn(x, middle) : inside('main', x, middle));
    const first = under(box.left);
    if (filled && !mirrored && first !== 'ground' && isNear(zero)) return false;
    for (let x = Math.max(0, box.left - 5 - thick); x <= Math.min(width - 1, box.right + 5 + thick); x += 0.5)
      if (lines.some(({ curve }) => isNear(edge(curve, x))) || under(x) !== first) return false;
    return true;
  };

  return lines.flatMap(({ line, text, curve, end }) => {
    const wide = widthOf(text);
    const x = (end.x / 100) * width;
    const y = (end.y / 100) * height;
    /** Places from the end of the line back to its beginning, `away` pixels or parts of the shape from its edge. */
    const along = (away: (top: number) => number) =>
      Array.from({ length: Math.ceil(width / 12) }, (_, i) => Math.min(x, width - inset) - i * 12).flatMap((right) => {
        const top = edge(curve, right - wide / 2);
        return top === undefined ? [] : [{ left: right - wide, middle: away(top) }];
      });
    const depths = filled === 'other' ? [0.75, 0.6] : mirrored ? [1] : [0.5, 0.35, 0.65];
    const onShape = line === 'main' && filled === 'other' ? [] : depths.flatMap((part) => along((top) => top + (zero - top) * part));
    /** From the middle of a line to the middle of a name under it. */
    const away = Math.max(23, thick + 15);
    const nearLine = [away, 4 - away, -5 - away].flatMap((shift) => along((top) => top + shift));
    const apart = guide + 12 + Math.max(0, thick - 6);
    const besideEnd = [x - apart - wide, x + apart].map((left) => ({ left, middle: y, isSure: true }));
    const rival = lines.find((one) => one.line !== line)?.curve;
    /** Lower down, left of a line that rises to its end. It is sure if the other line does not come first. */
    const besideRise = [0.3, 0.4, 0.5, 0.6, 0.7].flatMap((part) => {
      const middle = y + (zero - y) * part;
      for (let right = x; right > 0; right -= 2)
        if ((edge(curve, right) ?? 0) >= middle + 12 + thick)
          return [{ left: right - 16 - thick / 2 - wide, middle, isSure: ((rival && edge(rival, right)) ?? Infinity) > middle }];
      return [];
    });
    const back = Math.min(x, width - inset) - wide;
    const underEnd = [away, away + 11, away + 23, 4 - away].map((shift) => ({ left: back, middle: y + shift }));
    /** Under something thick that rises: as low as its beginning over the name. */
    const underThick = thick ? [{ left: back, middle: (edge(curve, Math.max(0, back - 5 - thick)) ?? y) + thick + 14 }] : [];
    const order: { left: number; middle: number; isSure?: boolean }[] = [
      ...(line === 'main' ? [...besideEnd, ...besideRise] : []),
      ...(filled === 'middle' || filled === 'other' ? onShape : []),
      ...(line === 'other' ? [...underEnd, ...underThick] : []),
      ...nearLine,
      ...(filled === 'edge' ? onShape : []),
    ];

    /** Nobody should have to guess which line a name belongs to. */
    const isClear = (left: number, middle: number, isSure = false) => {
      const on = standsOn(left + wide / 2, middle);
      if (filled && on !== 'ground') return on === line && filled !== 'other';
      if (isSure || !rival) return true;
      return Array.from({ length: 9 }, (_, i) => left + (wide * i) / 8).every((x) => {
        const [own, others] = [edge(curve, x), edge(rival, x)];
        return own === undefined ? others === undefined : others === undefined || Math.abs(own - middle) < Math.abs(others - middle);
      });
    };
    const place = order.find(
      ({ left, middle, isSure }) =>
        isFree({ left, right: left + wide, top: middle - 9, bottom: middle + 9 }) && isClear(left, middle, isSure),
    );
    if (!place) return [];
    const { left, middle } = place;
    taken.push({ left: left - 8, right: left + wide + 8, top: middle - 14, bottom: middle + 14 });
    return [{ line, text, x: ((left + wide / 2) / width) * 100, y: (middle / height) * 100, on: standsOn(left + wide / 2, middle) }];
  });
}
