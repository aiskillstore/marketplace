import type { ReactNode } from 'react';
import { clock, dateOf, endOf, fill, isNow, monthOf, placeInWeek } from './data';
import type { Entry } from './data';
import { createPlan } from './plan';
import type { Band } from './plan';
import { kindClass } from './shared';
import type { Calendar } from './shared';
import { box } from './shapes';
import type { Box, Corners, Point } from './shapes';

/** One of the seven drawings, as a list of what is in it. A design calls the pen for everything it wants to have drawn, and drawn.tsx puts it on the page. */
export type Drawing = {
  /** Painted one over the other. A layer with a clip shows only what lies inside that path. */
  layers: Layer[];
  days: DayArea[];
  events: EventArea[];
  notes: Note[];
  /** Buttons for what had no room. A day may have more than one of them. */
  counts: (Box & { day: number; place: number; text: string })[];
  /** Which day lies under the mouse. The last one that was drawn comes first. */
  zones: Zone[];
};
type Layer = { name: string; clip?: string; shapes: Shape[] };
type Shape = { name: string; path: string; className: string; event?: string };
/** `outline` is the path that is marked when the mouse or the keys are there. */
type Area = Box & { day: number; outline: string; radius: number };
export type DayArea = Area & { taken?: string; isRaised: boolean };
/** `clip` is there when the area is not a box. `spot` is a point that surely lies on it. */
export type EventArea = Area & { entry: Entry; clip?: string; spot: Point };
type Note = Box & { className: string; content: ReactNode; pad?: number };
export type Zone = Box & {
  day: number;
  /** Without this it is the whole box. */
  contains?: (spot: Point) => boolean;
  /** Which hour lies at a spot, where the drawing shows hours. */
  hourAt?: (spot: Point) => number;
  /** How far the mouse goes for an hour, where the drawing shows a length and no hours. */
  perHour?: number;
};

/** How wide a text is, in pixels. */
export type Measure = (text: string, size?: number, weight?: number) => number;
type Scene = Pick<Calendar, 'entries' | 'kinds' | 'words' | 'now' | 'selected' | 'weekStart' | 'hours'> & { width: number; measure: Measure };

/** How the name of an event is written: by itself in the size, the lines and with the time that fit. */
type Say = {
  isSmall?: boolean;
  size?: number;
  pad?: number;
  text?: string;
  /** '' is none. */
  time?: string;
  /** The event it is written on, when that is another one. */
  on?: Entry;
  className?: string;
};
export type Block = { radius?: number; corners?: Corners; isInner?: boolean; isLifted?: boolean; say?: Say };

export type Pen = ReturnType<typeof createPen>;

export function createPen({ entries, kinds, words, now, selected, weekStart, hours, width, measure }: Scene) {
  const month = monthOf(selected);
  const plan = createPlan({ entries, hours, weekStart, month });
  const { closedOn, takenOn } = plan;
  const { labels } = words;
  const isWide = width > 900;

  const drawing: Drawing = { layers: [], days: [], events: [], notes: [], counts: [], zones: [] };
  const kind = (entry: Pick<Entry, 'kind'>) => kindClass(kinds, entry);
  const isInMonth = (day: number) => monthOf(day) === month;
  const weekOf = (day: number) => day - placeInWeek(day, weekStart);

  // ---------------------------------------------------------------- shapes

  const newLayer = (name: string, clip?: string) => drawing.layers.push({ name, clip, shapes: [] });
  newLayer('ground');
  /** Only shapes with a name move when they change. */
  const shape = (path: string, className = 'is-bed', name?: string, event?: string) => {
    const { shapes } = drawing.layers.at(-1)!;
    shapes.push({ name: name ?? `shape ${shapes.length}`, path, className: name ? `${className} can-move` : className, event });
  };
  /** What `draw` draws is only seen inside of the path. */
  const within = (name: string, clip: string, draw: () => void) => {
    newLayer(name, clip);
    draw();
    newLayer(`after ${name}`);
  };
  /** The shape of an event. `part` tells it from the other shapes the same event has on this day. */
  const event = (entry: Entry, day: number, path: string, className = '', part = 'large') =>
    shape(path, `${kind(entry)} ${className}${part === 'large' ? ' is-large' : ''}`, `${entry.id} ${day} ${part}`, entry.id);

  // ---------------------------------------------------------------- what can be pressed

  const zone = (one: Zone) => drawing.zones.unshift(one);
  const day = (day: number, place: Box, { radius = 14, outline = box(place, radius), hasZone = true, isRaised = false } = {}) => {
    drawing.days.push({ ...place, day, outline, radius, isRaised, taken: closedOn(day) ? undefined : `${words.amount(takenOn(day))} ${labels.taken}` });
    if (hasZone) zone({ ...place, day });
  };
  /** `outline` draws a shape that is not a box, moved to the left and up by so much. */
  const press = (entry: Entry, day: number, place: Box, { radius = 14, outline, spot }: { radius?: number; outline?: (left: number, up: number) => string; spot?: Point } = {}) => {
    // Never smaller than a finger can hit
    const [width, height] = [Math.max(24, place.width), Math.max(24, place.height)];
    const x = place.x - (width - place.width) / 2;
    const y = place.y - (height - place.height) / 2;
    drawing.events.push({ entry, day, x, y, width, height, radius, outline: outline?.(0, 0) ?? box(place, radius), clip: outline?.(x, y), spot: spot ?? [x + width / 2, y + height / 2] });
  };
  /** Opens the list of a day. */
  const more = (day: number, count: number, box: Box, text = labels.more) =>
    drawing.counts.push({ ...box, day, place: drawing.counts.filter((one) => one.day === day).length, text: fill(text, { count }) });

  // ---------------------------------------------------------------- words

  const note = (place: Omit<Box, 'height'> & { height?: number }, content: ReactNode, className = '', pad?: number) => drawing.notes.push({ height: 20, ...place, content, className, pad });
  const linesOf = (text: string, room: number, size = 13) => {
    let lines = 1;
    let x = 0;
    for (const word of text.split(' ')) {
      const length = measure(`${word} `, size);
      if (x && x + length - size * 0.25 > room) {
        lines++;
        x = 0;
      }
      x += length;
    }
    return lines;
  };
  /** Name and time of an event in a box. The name takes as many lines as fit, the time is only there when all of it has room. */
  const say = (entry: Entry, day: number, place: Box, options: Say = {}, isInner = false) => {
    const { width, height } = place;
    const isSmall = options.isSmall ?? (width < 116 || height < 40);
    const { size = isSmall ? 13 : 15, pad = width < 100 ? 7 : width < 150 ? 9 : 12, text = entry.label, time = words.when(entry, day), on = entry, className = '' } = options;
    const room = width - 2 * pad;
    const isCut = text.split(' ').some((word) => measure(word, size) > room);
    if (height < 15 || room < (isCut ? 40 : 26)) return;

    const lineHeight = Math.round(size * 1.22);
    const most = Math.max(1, Math.floor((height - 1) / lineHeight));
    const lines = linesOf(text, room, size);
    const times = time ? [time, entry.from === undefined ? '' : clock(entry.from)].filter(Boolean) : [];
    const below = height >= lineHeight * lines + 23 && lines <= most ? times.find((one) => measure(one, 13, 400) + 3 < room) : undefined;
    const beside = !below && lines === 1 && times.find((one) => measure(`${text} ${one}`, size) + 4 <= room);
    // A word joiner keeps "Pop-up" on one line
    const whole = isCut ? text : text.replace(/(\S)-(?=\S)/g, '$1\u2060-\u2060');
    note(
      place,
      <>
        <b className={isCut || (most === 1 && lines > 1) ? 'is-cut' : undefined} style={{ fontSize: size, lineHeight: `${lineHeight}px`, WebkitLineClamp: below ? Math.floor((height - 21) / lineHeight) : most }}>
          {beside ? `${whole} ${beside}` : whole}
        </b>
        {below && <span>{below}</span>}
      </>,
      `cal-say ${kind(on)}${isInner ? ' is-inner' : ''} ${className}`,
      pad,
    );
  };
  /** An event as a box: its shape, the area to press, and its name. */
  const block = (entry: Entry, day: number, place: Box, { radius = 14, corners, isInner = false, isLifted, say: options }: Block = {}) => {
    event(entry, day, box(place, corners ?? radius), `${isInner ? 'is-inner' : ''}${isLifted ? ' is-lifted' : ''}`);
    press(entry, day, place, { radius });
    say(entry, day, place, options, isInner);
  };

  const dayClass = (day: number) => `${day === now?.day ? 'is-today' : ''}${day === selected ? ' is-picked' : ''}`;
  const number = (day: number, place: Omit<Box, 'height'>, className = '') =>
    note({ height: 26, ...place }, <b className={dayClass(day)}>{dateOf(day)}</b>, `cal-number ${className}${isInMonth(day) ? '' : ' is-out'}`);
  const heading = (day: number, place: Omit<Box, 'height'>, className = 'is-centre') =>
    note(
      { height: 32, ...place },
      <>
        {words.weekday(day)} <b className={dayClass(day)}>{dateOf(day)}</b>
      </>,
      `cal-heading ${className}`,
    );
  /** What time it is, on this day and within its hours. */
  const hourOn = (day: number) => (now?.day === day && now.hour >= plan.open && now.hour <= plan.shut ? now.hour : undefined);
  const clockAt = ([x, y]: Point) => now && note({ x: x - 28, y: y - 13, width: 56, height: 26 }, clock(now.hour), 'cal-pill');

  /** The day is closed. It is only told on the first day of a month, a week, or of the whole time. */
  const closedWord = (day: number, isInRow = true) => {
    const entry = closedOn(day);
    return entry && (day === entry.first || dateOf(day) === 1 || (isInRow && weekOf(day) === day)) ? entry.label : undefined;
  };
  const sayClosed = (day: number, place: Omit<Box, 'height'>, className = 'is-centre', isInRow = true) => {
    const text = closedWord(day, isInRow);
    if (text) note({ ...place, height: 18 }, text, `cal-closed is-muted is-wrapped ${className}`);
  };
  const freeText = (day: number) => `${words.amount(plan.length - takenOn(day))} ${labels.free}`;
  const takenText = (day: number) => `${words.amount(takenOn(day))} ${labels.taken}, ${freeText(day)}`;
  /** The name of a band, and its days when they cannot be seen. */
  const bandText = ({ entry, from, to, goesOnLeft, goesOnRight }: Band, isSeen: boolean) =>
    goesOnLeft || goesOnRight || (!isSeen && to - from < 6) ? words.list(entry.label, words.days(entry)) : entry.label;
  /** What is on right now, unless it takes the whole day. */
  const runningOn = (day: number) => plan.workOn(day).find((entry) => entry.from !== undefined && isNow(entry, day, now));
  const untilText = (entry: Entry) => fill(labels.until, { time: clock(endOf(entry)) });

  return {
    ...plan, drawing, width, isWide, words, labels, now, selected, month, kind, isInMonth, weekOf, measure, linesOf,
    shape, within, event, zone, day, press, more, note, say, block, number, heading, hourOn, clockAt, closedWord, sayClosed, freeText, takenText, bandText, runningOn, untilText,
  };
}
