import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';

export const defaultLabels = {
  /** Lap, in the middle of the ring: "Today, 14:06". */
  now: '{current}, {time}',
  /** Snowball, under the name: "Dec 19, 2026, 14:06". */
  asOf: '{date}, {time}',
  /** The whole day up to one time. */
  by: 'By {time}',
  /** One part of the day. */
  span: '{from} to {to}',
  until: 'Until {to}',
  more: 'More than {previous}',
  up: 'Up {change} on {previous}',
  same: 'The same as all of {previous}',
  part: '{share} of {previous}',
  share: '{share} of {current}',
  /** There is nothing to compare with. */
  alone: 'Nothing from {previous} to compare with',
  /** The figure is below zero. */
  below: 'Below zero {current}',
  /** Lap, under the ring. */
  turn: 'One full turn is all of {previous}, {money}',
  turnAlone: 'One full turn is {current} so far',
  /** Soft, Sheet and Two-tone, at the dashed line. */
  goal: 'All of {previous}, {money}',
  empty: 'Nothing yet',
};

export type StatOneLabels = typeof defaultLabels;

export type StatOneProps = {
  /** The name of the figure, such as "Revenue today". */
  label: string;
  /** What each step of the day brought, oldest first. The steps add up to the figure. */
  history: number[];
  /** When each step ended, as an ISO time such as "2026-12-19T14:00". One for every entry in `history`. */
  dates: string[];
  /** The figure so far. Left out: all of `history` together. `null` when it is not known yet. */
  value?: number | null;
  /** The whole of the time before, such as all of yesterday. Left out: there is nothing to compare with. */
  previous?: number | null;
  /** When the figure was read, as an ISO time. Left out: the last of `dates`. */
  asOf?: string;
  /** Default: `number`. */
  format?: 'number' | 'money';
  /** Digits after the point. Default: what the currency uses, at most 2 for numbers. */
  digits?: number;
  /** Default: `USD`. */
  currency?: string;
  /** Default: `en-US`. Always the same on the server and in the browser. */
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. Default: `UTC`. */
  timeZone?: string;
  /** How the times in `dates` are written. Default: hours and minutes, such as "14:00". */
  dateFormat?: Intl.DateTimeFormatOptions;
  /** What the texts call the time shown and the time before it. Default: "today" and "yesterday". */
  currentName?: string;
  previousName?: string;
  /** Soft, Sheet and Two-tone: any icon that takes its colour from `currentColor`. */
  icon?: ReactNode;
  /** Words in place of the figure when it could not be loaded. */
  error?: string;
  /** Your words for the texts that the card writes itself. */
  labels?: Partial<StatOneLabels>;
  /** Somebody pressed a time: its place in `history`. `null` when the whole day is back. */
  onSelect?: (index: number | null) => void;
};

/* ---- Numbers and words ---- */

export type Day = ReturnType<typeof readDay>;

const CLOCK: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', hourCycle: 'h23' };

/** Everything a card says and draws about the day. */
export function readDay(props: StatOneProps) {
  const { label, history, dates, previous = null, format = 'number', digits, currency = 'USD', locale = 'en-US', error, icon } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const names = { label, current: props.currentName ?? 'today', previous: props.previousName ?? 'yesterday' };
  const say = (text: string, more: Record<string, string> = {}) => sentence(fill(text, { ...names, ...more }));

  const fraction = digits === undefined ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits };
  const writer = new Intl.NumberFormat(locale, format === 'money' ? { style: 'currency', currency, ...fraction } : { maximumFractionDigits: 2, ...fraction });
  const percent = new Intl.NumberFormat(locale, { style: 'percent' });
  const change = new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const signed = new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'always' });
  const write = (value: number) => writer.format(value);

  // All that came in up to each time. The last total is the figure itself
  let sum = 0;
  const totals = history.map((amount) => (sum = cent(sum + amount)));
  const isKnown = !error && props.value !== null;
  const now = isKnown ? props.value ?? sum : 0;
  if (!isKnown) totals.length = 0;
  else if (totals.length) totals[totals.length - 1] = now;
  else if (now) totals.push(now);

  const before = previous !== null && previous > 0 ? previous : null;
  const isSame = before !== null && write(now) === write(before);
  const isOver = before !== null && now > before && !isSame;

  const note = () => {
    if (!isKnown) return '';
    if (!totals.some(Boolean)) return say(labels.empty);
    if (now < 0) return say(labels.below);
    if (before === null) return say(labels.alone);
    if (isSame) return say(labels.same);
    if (isOver) return say(labels.up, { change: change.format(now / before - 1) });
    return say(labels.part, { share: percent.format(now / before) });
  };

  const moment = props.asOf ?? dates[dates.length - 1];
  const readTime = timeReader(locale, props.timeZone ?? 'UTC');
  const time = (index: number) => readTime(dates[index], props.dateFormat ?? CLOCK);
  const [first, second] = [dates[0], dates[1]].map((date) => (date ? instantOf(date).time : NaN));
  // The first step began one step before it ended
  const start = first !== undefined && second !== undefined && second > first && dates[0] ? readTime(dates[0], props.dateFormat ?? CLOCK, first - second) : '';

  return {
    label,
    icon,
    totals,
    now,
    before,
    isOver,
    isKnown,
    /** What stands in the place of the figure: the figure, or words. */
    figure: isKnown ? figureParts(writer, now) : [{ text: error ?? say(labels.empty), isSmall: false }],
    note: note(),
    /** "+6.2%", only when there is more than before. */
    lead: isOver ? signed.format(now / before - 1) : '',
    nowText: moment ? say(labels.now, { time: readTime(moment, props.dateFormat ?? CLOCK) }) : sentence(names.current),
    asOf: moment ? say(labels.asOf, { date: readTime(moment, { dateStyle: 'medium' }), time: readTime(moment, props.dateFormat ?? CLOCK) }) : sentence(names.current),
    turn: before === null ? say(labels.turnAlone) : say(labels.turn, { money: write(before) }),
    goal: before === null ? '' : say(labels.goal, { money: write(before) }),
    more: say(labels.more),

    write,
    parts: (value: number) => figureParts(writer, value),
    time,
    by: (index: number) => say(labels.by, { time: time(index) }),
    /** "10:00 to 12:00". `from` is the place of the time before the span, -1 for the start of the day. */
    span: (from: number, to: number) => (from < 0 && !start ? say(labels.until, { to: time(to) }) : say(labels.span, { from: from < 0 ? start : time(from), to: time(to) })),
    share: (value: number) => (now > 0 ? say(labels.share, { share: percent.format(value / now) }) : ''),
  };
}

/** Adding up cents leaves a tiny rest behind the last digit. */
const cent = (value: number) => Math.round(value * 1e4) / 1e4;

/** Puts the texts where the label has their names in braces. */
const fill = (label: string, texts: Record<string, string>) => label.replace(/\{(\w+)\}/g, (braces, name: string) => texts[name] ?? braces);

const sentence = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** A time without a zone is shown as it is written, so a server and a browser in different zones say the same. */
function instantOf(date: string) {
  const text = date.trim().replace(' ', 'T');
  const hasZone = /T.*(Z|[+-]\d\d:?\d\d)$/i.test(text);
  return { time: Date.parse(hasZone || !text.includes('T') ? text : `${text}Z`), hasZone };
}

function timeReader(locale: string, timeZone: string) {
  return (date: string | undefined, format: Intl.DateTimeFormatOptions, shift = 0) => {
    const { time, hasZone } = date ? instantOf(date) : { time: NaN, hasZone: false };
    if (Number.isNaN(time)) return '';
    const text = new Intl.DateTimeFormat(locale, { ...format, timeZone: hasZone ? timeZone : 'UTC' }).format(time + shift);
    // British English writes "Sept", all other months have three letters
    return text.replace(/^0(?=\d:)/, '').replace(/\bSept\b(?!\.)/, 'Sep');
  };
}

/* ---- The figure ---- */

export type FigurePart = { text: string; isSmall: boolean };

/** The cents of a figure are written small. */
function figureParts(writer: Intl.NumberFormat, value: number): FigurePart[] {
  const parts: FigurePart[] = [];
  for (const { type, value: text } of writer.formatToParts(value)) {
    const isSmall = type === 'decimal' || type === 'fraction';
    const last = parts[parts.length - 1];
    if (last?.isSmall === isSmall) last.text += text;
    else parts.push({ text, isSmall });
  }
  return parts;
}

/** About how wide the figure is, in its own font size. So it gets its size without being measured, on the server too. */
export function widthOf(parts: FigurePart[]) {
  const widths = parts.map(({ text, isSmall }) => [...text].reduce((sum, sign) => sum + (/[.,'’\s]/.test(sign) ? 0.23 : /[A-Z%]/.test(sign) ? 0.8 : 0.62), 0) * (isSmall ? 0.58 : 1));
  return Math.round(widths.reduce((sum, width) => sum + width, 0) * 100) / 100;
}

export function Figure({ parts, className, isWords = false }: { parts: FigurePart[]; className: string; isWords?: boolean }) {
  return (
    <b className={className} data-words={isWords || undefined} style={{ '--length': widthOf(parts) } as CSSProperties}>
      {parts.map(({ text, isSmall }, index) => (isSmall ? <small key={index}>{text}</small> : text))}
    </b>
  );
}

/* ---- Pressing ---- */

type PressOptions = {
  count: number;
  /** What counts as pressed as long as nothing is: the last time, or nothing at all (-1). */
  rest: number;
  /** The arrows only move, and go round. Without it they press what they reach. */
  isRound?: boolean;
  onPress: (index: number | null) => void;
};

/** One of several buttons is pressed. Tab goes in once, the arrow keys go on from there, Escape brings the whole day back. */
export function usePressed({ count, rest, isRound = false, onPress }: PressOptions) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [reached, setReached] = useState<number | null>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const pressed = chosen !== null && chosen < count ? chosen : rest;
  const stop = reached !== null && reached < count ? reached : Math.max(0, pressed);

  const choose = (index: number | null) => {
    setChosen(index);
    if (index !== chosen) onPress(index);
  };
  const goTo = (index: number) => {
    setReached(index);
    buttons.current[index]?.focus();
  };
  const press = (index: number) => {
    goTo(index);
    choose(index === rest || (isRound && index === pressed) ? null : index);
  };

  const handleKey = (event: KeyboardEvent, index: number) => {
    if (event.key === 'Escape') {
      if (chosen === null) return;
      choose(null);
      goTo(isRound ? index : rest);
    } else {
      const steps: Record<string, number> = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: count - 1 };
      const next = steps[event.key];
      if (next === undefined) return;
      const place = isRound ? (next + count) % count : Math.max(0, Math.min(count - 1, next));
      if (isRound) goTo(place);
      else press(place);
    }
    event.preventDefault();
  };

  return {
    pressed,
    press,
    /** What the button at this place needs. */
    button: (index: number) => ({
      ref: (element: HTMLButtonElement | null) => {
        buttons.current[index] = element;
      },
      type: 'button' as const,
      tabIndex: index === stop ? 0 : -1,
      'aria-pressed': index === pressed,
      onClick: () => press(index),
      onKeyDown: (event: KeyboardEvent) => handleKey(event, index),
    }),
  };
}

/** The width of a box in pixels. Until it is known, and on the server, it is `usual`. */
export function useWidth(usual: number) {
  const box = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(usual);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a width. The last one stays
      if (element.clientWidth) setWidth(element.clientWidth);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [box, width] as const;
}

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const round = (value: number) => Math.round(value * 100) / 100;
