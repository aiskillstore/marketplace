import { covers, endOf, hoursOf, SEVEN, weeksOf } from './data';
import type { Entry } from './data';

/** How the seven drawings divide days and weeks: what lies inside what, what stands side by side, and how much time is left. */

/** An event on one day, with the place it gets there. */
export type Piece = {
  entry: Entry;
  /** Its hours. */
  from: number;
  to: number;
  /** The hours it is drawn at. They are longer when it would be too small to read. */
  top: number;
  bottom: number;
  /** What runs at the same time stands side by side in lanes. */
  lane: number;
  lanes: number;
  /** All that stand side by side with it, and itself. */
  group: Piece[];
  /** What lies inside it, because it takes place during it. */
  inner: Piece[];
  outer?: Piece;
};

/** An event that runs beside the work, in a row of its week. From one day to another, counted from the first day of the week. */
export type Band = { entry: Entry; from: number; to: number; row: number; goesOnLeft: boolean; goesOnRight: boolean };

/** A piece that is the same on days that touch. */
export type Run = { from: number; to: number; pieces: Piece[] };

/** The shortest a piece may be drawn, in hours. */
type Least = (piece: Piece) => number;

/** Rounding must not make neighbours touch. */
const HAIR = 1e-6;
export const sum = (values: number[]) => values.reduce((all, value) => all + value, 0);

function putInLanes(pieces: Piece[]) {
  let group: Piece[] = [];
  let end = -1;
  const close = () => {
    const lanes = Math.max(0, ...group.map(({ lane }) => lane)) + 1;
    for (const piece of group) Object.assign(piece, { lanes, group });
    group = [];
    end = -1;
  };
  for (const piece of pieces) {
    if (piece.top >= end - HAIR) close();
    while (group.some(({ lane, bottom }) => lane === piece.lane && bottom > piece.top + HAIR)) piece.lane++;
    group.push(piece);
    end = Math.max(end, piece.bottom);
  }
  close();
}

type Given = { entries: Entry[]; hours: readonly [number, number]; weekStart: number; month: number };

export function createPlan({ entries, hours, weekStart, month }: Given) {
  // A moment has no length, and still needs room
  const [open, shut] = hoursOf(entries.map((entry) => (entry.from === undefined || entry.to ? entry : { ...entry, to: Math.min(24, entry.from + 0.5) })), hours);
  const length = shut - open;
  const weeks = weeksOf(month, weekStart);

  /** All that is done on a day, without what runs beside it. */
  const workOn = (day: number) => entries.filter((entry) => !entry.aside && !entry.closed && covers(entry, day));
  const asideOn = (day: number) => entries.filter((entry) => entry.aside && covers(entry, day));
  const closedOn = (day: number) => entries.find((entry) => entry.closed && covers(entry, day));
  /** What has no length, such as a payout. */
  const momentsOn = (day: number) => workOn(day).filter(({ from, to }) => from !== undefined && to === undefined);

  /** What takes time on a day. `pad` is the room, in hours, that a piece keeps below what lies inside it. */
  const piecesOn = (day: number, least: Least = () => 0, pad = 0) => {
    const outer: Piece[] = [];
    const all = workOn(day)
      .filter(({ from, to }) => from === undefined || to !== undefined)
      .map((entry): Piece => {
        const [from, to] = entry.from === undefined ? [open, shut] : [entry.from, endOf(entry)];
        return { entry, from, to, top: from, bottom: to, lane: 0, lanes: 1, group: [], inner: [] };
      })
      .sort((a, b) => a.from - b.from || b.to - a.to);
    for (const piece of all) {
      piece.outer = outer.find(({ from, to }) => from <= piece.from && to >= piece.to && piece.to - piece.from <= (to - from) * 0.75);
      (piece.outer?.inner ?? outer).push(piece);
    }

    /** Where the next one begins. */
    const endFor = (piece: Piece, others: Piece[], end: number) => Math.min(end, ...others.filter((other) => other !== piece && other.from >= piece.to - HAIR).map(({ from }) => from));
    const stretch = (piece: Piece, end: number) => {
      const needed = least(piece);
      piece.bottom = Math.min(end, Math.max(piece.to, piece.from + needed, ...(pad ? piece.inner.map(({ bottom }) => bottom + pad) : [])));
      piece.top = Math.max(open, Math.min(piece.from, piece.bottom - (pad ? Math.min(needed, piece.to - piece.from) : needed)));
    };
    for (const piece of outer) {
      const end = endFor(piece, outer, shut);
      for (const one of piece.inner) stretch(one, endFor(one, piece.inner, pad ? end - pad : piece.to));
      stretch(piece, end);
      putInLanes(piece.inner);
    }
    putInLanes(outer);
    return outer;
  };

  /** The hours each piece takes, without counting any twice: an hour belongs to the shortest that is on, and equal ones share it. */
  const sharesOn = (day: number) => {
    const pieces = piecesOn(day).flatMap((piece) => [piece, ...piece.inner]);
    const times = [...new Set(pieces.flatMap(({ from, to }) => [from, to]))].sort((a, b) => a - b);
    const taken = new Map(pieces.map((piece) => [piece, 0]));
    times.slice(1).forEach((end, i) => {
      const start = times[i]!;
      const on = pieces.filter(({ from, to }) => from < end && to > start);
      const shortest = Math.min(...on.map(({ from, to }) => to - from));
      const owners = on.filter(({ from, to }) => to - from < shortest + 0.01);
      for (const piece of owners) taken.set(piece, taken.get(piece)! + (end - start) / owners.length);
    });
    return pieces
      .map((piece) => ({ ...piece, taken: taken.get(piece)! }))
      .filter((share) => share.taken > 0)
      .sort((a, b) => a.from - b.from);
  };
  const takenOn = (day: number) => sum(sharesOn(day).map(({ taken }) => taken));

  /** The first time of a day that is free for so many hours. */
  const freeOn = (day: number, least: number) => {
    let start = open;
    for (const { from, to } of piecesOn(day)) {
      if (from - start >= least) return [start, from] as const;
      start = Math.max(start, to);
    }
    return shut - start >= least ? ([start, shut] as const) : undefined;
  };

  /** What runs beside the work in a week, in rows. */
  const bandsOf = (first: number) => {
    const bands: Band[] = [];
    const inWeek = entries.filter((entry) => entry.aside && entry.first <= first + 6 && entry.last >= first).sort((a, b) => a.first - b.first);
    for (const entry of inWeek) {
      const from = Math.max(0, entry.first - first);
      const to = Math.min(6, entry.last - first);
      let row = 0;
      while (bands.some((band) => band.row === row && band.from <= to && band.to >= from)) row++;
      bands.push({ entry, from, to, row, goesOnLeft: entry.first < first, goesOnRight: entry.last > first + 6 });
    }
    return bands;
  };
  /** One or two rows are kept for them in every week of the month, so nothing jumps when another week is chosen. */
  const bandRows = Math.min(2, Math.max(0, ...weeks.flatMap(bandsOf).map(({ row }) => row + 1)));

  /** A week in which the same thing on days that touch is one run: it takes several days, or it comes back at the same hour. */
  const weave = (first: number, least: Least, pad?: number) => {
    const days = SEVEN.map((place) => piecesOn(first + place, least, pad));
    const runs: Run[] = [];
    days.forEach((pieces, place) => {
      for (const piece of pieces) {
        const run = runs.find(({ to, pieces: [begin] }) => to === place - 1 && begin!.lanes === 1 && piece.lanes === 1 && isSame(begin!, piece));
        if (run) {
          run.to = place;
          run.pieces.push(piece);
        } else runs.push({ from: place, to: place, pieces: [piece] });
      }
    });
    return { days, runs: runs.filter(({ from, to }) => to > from) };
  };
  const isSame = (a: Piece, b: Piece) =>
    a.entry === b.entry || Boolean(b.entry.series && a.entry.series === b.entry.series && a.from === b.from && a.to === b.to && a.entry.kind === b.entry.kind);

  return { open, shut, length, weeks, workOn, asideOn, closedOn, momentsOn, piecesOn, sharesOn, takenOn, freeOn, bandsOf, bandRows, weave };
}

/** It lies in one of its own kind, so it needs another step of the colour. */
export const isInOwnKind = ({ entry, outer }: Pick<Piece, 'entry' | 'outer'>) => entry.kind === outer?.entry.kind;

/** The groups of pieces that stand side by side, with the hours each takes. */
export const groupsOf = (pieces: Piece[]) =>
  [...new Set(pieces.map(({ group }) => group))].map((group) => ({ group, hours: Math.max(...group.map(({ to }) => to)) - Math.min(...group.map(({ from }) => from)) }));

/** Pieces that do not meet may share a lane, one after the other: how many do, and which of them this one is. */
export function inLane(piece: Piece) {
  const all = piece.group.filter(({ lane }) => lane === piece.lane);
  return { place: all.indexOf(piece), count: all.length };
}

/** Some hours of a day, as they are drawn. */
export type Stretch = Pick<Piece, 'top' | 'bottom'>;

/** Where the name of a piece has room: the first stretch that nothing inside it covers, or the longest one, which it is where something is `lifted` over the piece. */
export function gapIn({ top, bottom, inner }: Piece, least: number, lifted: Stretch[] = []) {
  const gaps: [number, number][] = [];
  let start = top;
  const over = lifted.filter((one) => one.top < bottom && one.bottom > top);
  for (const one of [...inner, ...over].sort((a, b) => a.top - b.top)) {
    gaps.push([start, one.top]);
    start = Math.max(start, one.bottom);
  }
  gaps.push([start, bottom]);
  const size = ([from, to]: [number, number]) => to - from;
  return gaps.find((gap) => !over.length && size(gap) >= least) ?? gaps.sort((a, b) => size(b) - size(a))[0]!;
}
