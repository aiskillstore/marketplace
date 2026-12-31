import { byTime, clock, lengthOfMonth } from './data';
import type { Block, Pen } from './pen';
import { gapIn, isInOwnKind } from './plan';
import type { Piece, Run, Stretch } from './plan';
import { box, round, wave } from './shapes';
import type { Box } from './shapes';

/** What more than one of the seven drawings is made of. */

/** The time that is taken, as layers in a small vessel. What comes first lies at the bottom. Returns how the number at its top is written: on the event below it, or on a ground of its own where two shapes meet. */
export function vessel({ sharesOn, takenOn, length, kind, event }: Pen, day: number, { x, y, width, height }: Box, waves: number) {
  const [top, bottom] = [y + 8, y + 32];
  let level = y + height;
  let className = '';
  for (const { entry, taken } of sharesOn(day)) {
    const size = Math.max((taken * height) / length, 4);
    const foot = level;
    level -= size;
    event(entry, day, `M${round(x)} ${round(level)}${wave(x, level, width, takenOn(day) > length - 0.3 ? 0 : waves)}V${round(foot + 4)}H${round(x)}Z`, '', 'small');
    if (level < bottom + waves && foot > top) className = level <= top && foot >= bottom ? kind(entry) : 'is-tagged';
  }
  return className;
}

/** All days of the month in one line, or in two where the card is narrow. Returns where they end. */
export function strip(pen: Pen, y: number, height: number, draw: (day: number, place: Box) => void) {
  const { month, width, isWide, selected, weekOf } = pen;
  const count = lengthOfMonth(month);
  const rows = isWide ? 1 : 2;
  const inRow = Math.ceil(count / rows);
  const size = width / inRow;
  for (let i = 0; i < count; i++) {
    const day = month + i;
    const place = { x: (i % inRow) * size, y: y + Math.floor(i / inRow) * (height + 42), width: size, height };
    pen.day(day, { x: place.x + 0.5, y: place.y - 3, width: size - 1, height: height + 36 }, { radius: 10 });
    draw(day, place);
    pen.number(day, { x: place.x, y: place.y + height + 9, width: size }, `is-centre is-small${weekOf(day) === weekOf(selected) ? '' : ' is-muted'}`);
  }
  return y + rows * (height + 42) - 4;
}

/** What is on a day, by name, one line each. What has no room is counted. */
export function list({ asideOn, workOn, kind, note, press, more }: Pen, day: number, { x, y, width, height }: Box, all = [...asideOn(day), ...workOn(day)].sort(byTime)) {
  const LINE = 24;
  const room = Math.floor(height / LINE);
  const shown = all.slice(0, all.length > room ? room - 1 : all.length);
  shown.forEach((entry, i) => {
    const place = { x, y: y + i * LINE, width, height: LINE };
    note(place, <Name className={kind(entry)} time={entry.from === undefined ? undefined : clock(entry.from)} label={entry.label} />, 'cal-name is-centre is-cut');
    if (entry.aside) press(entry, day, place, { radius: 8 });
  });
  if (shown.length < all.length) more(day, all.length - shown.length, { x: x + width / 2 - 45, y: y + shown.length * LINE, width: 90, height: 24 });
}
/** A dot in the colour of the kind, the time and the name. */
export const Name = ({ className, time, label }: { className: string; time?: string; label: string }) => (
  <>
    <i className={`cal-dot ${className}`} />
    {time && <span>{time} </span>}
    <b>{label}</b>
  </>
);

/** What lies inside a piece, one below the other at its foot: as many as have room, the others are counted. Returns how much of the piece they take. */
export function stack({ block, more }: Pen, day: number, inner: Piece[], heights: number[], place: Box, gap: number, options: Block, widest = place.width) {
  const { x, y, width, height } = place;
  let count = 0;
  let used = 0;
  while (count < inner.length && used + heights[count]! + gap <= height) used += heights[count++]! + gap;
  let level = y + height;
  for (let i = count - 1; i >= 0; i--) {
    level -= heights[i]!;
    block(inner[i]!.entry, day, { x, y: level, width, height: heights[i]! }, { ...options, isInner: isInOwnKind(inner[i]!), isLifted: true });
    level -= gap;
  }
  if (count === inner.length) return used;
  more(day, inner.length - count, { x, y: level - 24, width: Math.min(widest, width), height: 24 });
  return used + 22 + gap;
}

/** The width of a run for its first piece, and 0 for the others: they are drawn and named with the first one. */
export const joinedIn = (runs: Run[], widthOf: (run: Run) => number) =>
  new Map(runs.flatMap((run) => run.pieces.map((piece, i) => [piece, i ? 0 : widthOf(run)] as const)));

type ColumnOptions = {
  radius?: number;
  /** How far what lies inside a piece stands in from its left side. */
  inset: number;
  /** The fewest hours a name needs. */
  least: number;
  /** A name stands no further down than this. */
  most?: number;
  joined?: Map<Piece, number>;
  /** What lies over the pieces. */
  lifted?: Stretch[];
  /** The names may be large. */
  isLarge?: boolean;
};
/** The hours of a day from top to bottom, and in them what takes time. */
export function column({ event, press, say, more, labels }: Pen, day: number, pieces: Piece[], { x, width }: Pick<Box, 'x' | 'width'>, yOf: (hour: number) => number, options: ColumnOptions) {
  const { radius = 14, inset, least, most = Infinity, joined, lifted, isLarge } = options;
  for (const piece of pieces) {
    const { entry, from, to, top, bottom, lane, lanes, group, inner } = piece;
    const size = (width - (lanes - 1) * 3) / lanes;
    const left = x + lane * (size + 3);
    const place = { x: left, y: yOf(top), width: size, height: yOf(bottom) - yOf(top) - (isFollowed(piece, pieces) ? 2 : 0) };
    if (!joined?.has(piece)) event(entry, day, box(place, radius));
    press(entry, day, place);
    if (lanes > 2 && size < 86) {
      // Three or more at the same time: the first one speaks for all
      const [start, end] = [Math.min(...group.map((one) => one.top)), Math.max(...group.map((one) => one.bottom))];
      const room = Math.min(82, width - 4);
      if (!lane) more(day, lanes, { x: x + (width - room) / 2, y: (yOf(start) + yOf(end)) / 2 - 12, width: room, height: 24 }, labels.atOnce);
    } else if (joined?.get(piece) !== 0) {
      const [start, end] = gapIn(piece, least, lifted);
      const height = yOf(end) - yOf(start);
      say(entry, day, { x: left, y: yOf(start), width: joined?.get(piece) ?? size, height: Math.min(height, most) }, { size: isLarge && height > 56 && size > 170 ? 20 : undefined, className: height > 80 ? 'is-top' : '' });
    }
    for (const one of inner) {
      const width = (size - inset - 5 - (one.lanes - 1) * 3) / one.lanes;
      const [start, end] = [yOf(one.top) + (one.from === from ? 3 : 0), yOf(one.bottom) - (one.to === to ? 3 : 0)];
      const place = { x: left + inset + one.lane * (width + 3), y: start, width, height: end - start };
      const isInner = isInOwnKind(one);
      event(one.entry, day, box(place, 10), `is-lifted${isInner ? ' is-inner' : ''}`);
      press(one.entry, day, place, { radius: 10 });
      if (width > 40) say(one.entry, day, place, { isSmall: true, pad: 8 }, isInner);
      else if (!one.lane && one.lanes > 2) more(day, one.lanes, { ...place, x: left + inset, y: (start + end) / 2 - 12, width: Math.min(82, size - inset - 5), height: 24 }, labels.atOnce);
    }
  }
}
/** Another one begins where it ends, so a line is left free between them. */
export const isFollowed = (piece: Piece, pieces: Piece[]) => pieces.some((other) => other !== piece && Math.abs(other.top - piece.bottom) < 0.01);
