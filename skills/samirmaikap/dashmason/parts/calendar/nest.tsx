import { covers, SEVEN } from './data';
import { Drawn } from './drawn';
import type { Pen } from './pen';
import { column, joinedIn } from './pieces';
import type { Piece } from './plan';
import type { CalendarProps } from './shared';
import { box, round, wave } from './shapes';
import type { Corners } from './shapes';

/** The month is a deep plate. The week you are in lies in it, large, and the day you are on lies in the week. */
export const CalendarNest = (props: CalendarProps) => <Drawn {...props} draw={draw} />;

const PAD = 12;
/** How high a week is that is not open, and the hours of the open one. */
const ROW = 58;
const HOURS = 362;

function draw(pen: Pen) {
  const { width, words, selected, weeks, weekOf, bandRows, shape, note } = pen;
  const size = (width - 2 * PAD) / 7;
  const openHeight = ROW + bandRows * 42 + HOURS + 20;
  const height = 44 + (weeks.length - 1) * ROW + openHeight + 6;
  shape(box({ x: 0, y: 0, width, height }, 30), 'is-plate');
  SEVEN.forEach((place) => note({ x: PAD + place * size, y: 13, width: size }, words.weekday(weeks[0]! + place), 'is-centre is-on-plate'));
  let y = 44;
  for (const week of weeks) {
    if (week === weekOf(selected)) drawOpen(pen, week, y, openHeight, size);
    else drawRow(pen, week, y, size);
    y += week === weekOf(selected) ? openHeight : ROW;
  }
  return height;
}

/** A week in the plate. The water in its days is as high as what is on. */
function drawRow(pen: Pen, week: number, y: number, size: number) {
  const { length, weeks, isInMonth, workOn, closedOn, takenOn, bandsOf, kind, shape, within, note } = pen;
  const height = ROW - 6;
  const xOf = (place: number) => PAD + place * size;
  const cells = SEVEN.map((place) => ({ x: xOf(place) + 3, y: y + 3, width: size - 6, height }));
  const levelOf = (taken: number) => y + 3 + height - Math.max(8, (taken * height) / length);

  // What takes whole days, what has no length and what is closed is told by name, on its first day
  const untimed = (day: number) => workOn(day).filter(({ from, to }) => from === undefined || to === undefined);
  const told = SEVEN.map((place) => {
    const day = week + place;
    if (!isInMonth(day)) return;
    const closed = closedOn(day);
    return [...untimed(day), ...(closed ? [closed] : [])].find(({ first }) => first === day || !place);
  });
  /** The last day whose room the name of this one can take. */
  const reachOf = (place: number) => {
    let last = place;
    while (last < 6 && !told[last + 1] && told[place]!.last > week + last && isInMonth(week + last + 1)) last++;
    return last;
  };

  // The water runs through where the same thing goes on
  const bridges = SEVEN.slice(1).filter((place) => {
    const day = week + place;
    return isInMonth(day - 1) && isInMonth(day) && workOn(day).some((entry) => entry.from === undefined && covers(entry, day - 1));
  });
  cells.forEach((cell, place) => {
    pen.day(week + place, cell);
    if (isInMonth(week + place)) shape(box(cell, 14), 'is-dim');
  });
  const clip = [...cells.map((cell) => box(cell, 14)), ...bridges.map((place) => box({ x: xOf(place) - 24, y: y + 3, width: 48, height }, 0))].join('');
  within(`week ${week}`, clip, () =>
    SEVEN.forEach((place) => {
      const day = week + place;
      const taken = isInMonth(day) ? takenOn(day) : 0;
      if (!taken) return;
      const top = levelOf(taken);
      const surface = taken > length - 0.3 ? `H${round(xOf(place + 1) + 1)}` : wave(xOf(place), top, size, 2);
      shape(`M${round(xOf(place))} ${round(top)}${surface}V${y + ROW}H${round(xOf(place))}Z`, 'is-sky', `bar ${day}`);
    }),
  );

  SEVEN.forEach((place) => {
    const day = week + place;
    const taken = isInMonth(day) ? takenOn(day) : 0;
    const ground = taken > length / 2 ? 'is-on-sky' : 'is-on-plate';
    const isUnderName = told.some((entry, start) => entry && start <= place && reachOf(start) >= place);
    const top = y + (isUnderName ? 7 : ROW / 2 - 13);
    // The surface of the water would go through the number
    const isCrossed = taken > 0 && Math.abs(levelOf(taken) - top - 13) < 8;
    pen.number(day, { x: xOf(place) + 8, y: top, width: 40 }, isCrossed ? 'is-tagged' : ground);
    const entry = told[place];
    if (!entry) return;
    // Where there is a little water at the foot the name stands beside the number
    const isBeside = taken > 0 && taken <= length / 2;
    const width = (reachOf(place) - place + 1) * size;
    note({ x: xOf(place) + (isBeside ? 40 : 13), y: y + (isBeside ? 11 : 32), width: width - (isBeside ? 47 : 20), height: 18 }, entry.label, `is-small is-cut ${ground}`);
  });
  for (const { entry, from, to, row, goesOnLeft, goesOnRight } of bandsOf(week)) {
    if (row) continue;
    // In the last week the round corners of the plate are in the way
    const beyond = week === weeks.at(-1) ? 2 : -6;
    const x = xOf(from) + (goesOnLeft ? beyond : 12);
    shape(box({ x, y: y + ROW - 6, width: xOf(to + 1) - (goesOnRight ? beyond : 12) - x, height: 7 }, 3.5), kind(entry));
  }
}

/** The open week shows its hours. */
function drawOpen(pen: Pen, week: number, y: number, height: number, size: number) {
  const { width, isWide, now, selected, open, shut, length, bandRows, bandsOf, closedOn, momentsOn, weave, linesOf, shape, event, press, say, block, zone, note } = pen;
  const top = y + ROW + bandRows * 42;
  const hour = HOURS / length;
  const xOf = (place: number) => PAD + place * size;
  const yAt = (time: number) => top + (time - open) * hour;
  shape(box({ x: PAD / 2, y: y + 4, width: width - PAD, height: height - 8 }, 26), 'is-bed-2 is-lifted');
  SEVEN.forEach((place) => {
    if (week + place !== selected) shape(box({ x: xOf(place) + 5, y: top - 5, width: size - 10, height: HOURS + 10 }, 16), closedOn(week + place) ? 'is-bed' : 'is-sheet');
  });
  const chosen = selected - week;
  const [left, right] = [chosen ? xOf(chosen) - 4 : PAD / 2, chosen < 6 ? xOf(chosen + 1) + 4 : width - PAD / 2];
  shape(box({ x: left, y: y - 4, width: right - left, height: height + 8 }, 24), 'is-sheet is-lifted');

  for (const band of bandsOf(week)) {
    const { entry, from, to, row, goesOnLeft, goesOnRight } = band;
    if (row > 1) continue;
    const x = goesOnLeft ? PAD / 2 : xOf(from) + 5;
    const place = { x, y: y + 54 + row * 42, width: (goesOnRight ? width - PAD / 2 : xOf(to + 1) - 5) - x, height: 36 };
    const corners: Corners = [goesOnLeft ? 4 : 18, goesOnRight ? 4 : 18, goesOnRight ? 4 : 18, goesOnLeft ? 4 : 18];
    event(entry, week + from, box(place, corners), row ? 'is-inner' : '');
    press(entry, week + from, place, { radius: 18 });
    say(entry, week + from, { ...place, x: x + 2, width: place.width - 4 }, { text: pen.bandText(band, true), time: '' }, row > 0);
  }
  SEVEN.forEach((place) => {
    const day = week + place;
    const closed = closedOn(day);
    pen.heading(day, { x: xOf(place), y: y + 12, width: size });
    pen.day(day, { x: xOf(place) + 4, y: y + 6, width: size - 8, height: 44 });
    zone({ day, x: xOf(place), y: top - 6, width: size, height: HOURS + 12, hourAt: ([, y]) => open + (y - top) / hour });
    if (closed) note({ x: xOf(place) + 8, y: top + 12, width: size - 16, height: 60 }, closed.label, 'is-centre is-muted is-wrapped');
  });

  // A piece is never too low for its name
  const least = ({ entry, outer }: Piece) =>
    entry.from === undefined ? 0 : Math.max(20, linesOf(entry.label, size - (outer ? (isWide ? 41 : 36) : isWide ? 29 : 25)) * 16 + 5) / hour;
  const { days, runs } = weave(week, least, 3 / hour);
  for (const { from, to, pieces } of runs) {
    const piece = pieces[0]!;
    event(piece.entry, week + from, box({ x: xOf(from) + 5, y: yAt(piece.top), width: (to - from + 1) * size - 10, height: (piece.bottom - piece.top) * hour }, 12));
  }
  /** The name goes as far as nothing lies over it. */
  const joined = joinedIn(runs, ({ from, pieces }) => {
    const isUnder = ({ inner, top, bottom }: Piece, i: number) => inner.length > 0 || momentsOn(week + from + i).some((entry) => entry.from! < bottom && entry.from! + 26 / hour > top);
    const next = pieces.findIndex((piece, i) => i > 0 && isUnder(piece, i));
    return (next < 0 ? pieces.length : next) * size - 10;
  });
  days.forEach((pieces, place) => {
    const day = week + place;
    const [x, width] = [xOf(place) + 5, size - 10];
    const moments = momentsOn(day).map((entry) => ({ entry, top: Math.min(entry.from!, shut - 26 / hour) }));
    const lifted = moments.map(({ top }) => ({ top, bottom: top + 26 / hour }));
    column(pen, day, pieces, { x, width }, yAt, { joined, lifted, most: 120, least: 17 / hour, inset: isWide ? 9 : 6 });
    for (const { entry, top } of moments) block(entry, day, { x, y: yAt(top), width, height: 26 }, { radius: 13, isLifted: true, say: { isSmall: true, pad: 6 } });
  });

  const today = now ? now.day - week : -1;
  const hourNow = pen.hourOn(week + today);
  if (hourNow === undefined || !days[today]) return;
  // The time stands at the side of the day where it covers no name
  const isFree = (place: number) => days[place]?.every(({ top, bottom }) => top > hourNow + 0.5 || Math.min(bottom, top + 2.2) < hourNow - 0.5);
  const isLeft = isFree(today - 1) || (today === 6 && !isFree(6));
  const x = isLeft ? xOf(today) - 4 : isFree(today + 1) ? xOf(today + 1) + 4 : xOf(today + 1) - 34;
  pen.clockAt([Math.min(width - 30, Math.max(30, x)), yAt(hourNow)]);
}
