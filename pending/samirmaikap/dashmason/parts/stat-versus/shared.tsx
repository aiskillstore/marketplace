import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';

export const defaultLabels = {
  /** Swell, over the figure: "This week". */
  now: '{current}',
  /** One day in full: "Fri, Dec 18". `{day}` and `{month}` are there as well, for another order. */
  entry: '{name}, {date}',
  change: '{change} on {previous}',
  /** Not every day has both figures yet. */
  soFar: '{change} on the same days {previous}',
  same: 'The same as {previous}',
  /** There is nothing to compare with. */
  alone: 'Nothing from {previous} to compare with',
  /** A day without a figure. */
  none: 'No figure yet',
  /** Soft, Sheet and Two-tone, at the figure of the week before: "Last week", "Last week to Wed", "Fri last week". */
  before: '{previous}',
  beforeSoFar: '{previous} to {name}',
  beforeEntry: '{name} {previous}',
};

export type StatVersusLabels = typeof defaultLabels;

export type StatVersusProps = {
  /** The name of the figure, such as "Revenue this week". */
  label: string;
  /** What each day of this week brought, first day first. `null` for a day that has not come. */
  history: (number | null)[];
  /** The same days of last week, in the same order. Left out: there is nothing to compare with. */
  previous?: (number | null)[] | null;
  /** The days of `history`, as ISO dates such as "2026-12-19". One for every entry. */
  dates: string[];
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
  /** How a day is written in the drawing. Default: the short weekday, such as "Sat". */
  dateFormat?: Intl.DateTimeFormatOptions;
  /** What the texts call the time shown and the time before it. Default: "this week" and "last week". */
  currentName?: string;
  previousName?: string;
  /** Words in place of the figure when it could not be loaded. */
  error?: string;
  /** Your words for the texts that the card writes itself. */
  labels?: Partial<StatVersusLabels>;
  /** Somebody pressed a day: its place in `history`. `null` when the whole week is back. */
  onSelect?: (index: number | null) => void;
};

/* ---- Numbers and words ---- */

export type Week = ReturnType<typeof readWeek>;

/** A line of words, and the part of it that stands out. */
export type Note = { text: string; strong: string };

const quiet = (text: string): Note => ({ text, strong: '' });

/** Everything a card says and draws about the two weeks. */
export function readWeek(props: StatVersusProps) {
  const { label, dates, format = 'number', digits, currency = 'USD', locale = 'en-US', error } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const names = { label, current: props.currentName ?? 'this week', previous: props.previousName ?? 'last week' };
  const say = (text: string, more: Record<string, string> = {}) => sentence(fill(text, { ...names, ...more }));

  const fraction = digits === undefined ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits };
  const style: Intl.NumberFormatOptions = format === 'money' ? { style: 'currency', currency, ...fraction } : { maximumFractionDigits: 2, ...fraction };
  const writer = new Intl.NumberFormat(locale, style);
  const signed = new Intl.NumberFormat(locale, { ...style, signDisplay: 'exceptZero' });
  const write = (value: number) => join(figureParts(writer, value));

  const now = error ? [] : props.history;
  const before = now.map((_, index) => props.previous?.[index] ?? null);
  // Only days that have both figures are held against each other
  const differences = now.map((value, index) => {
    const old = before[index] ?? null;
    return value === null || old === null ? null : cent(value - old);
  });
  const compared = differences.filter((value) => value !== null).length;
  const isKnown = now.some((value) => value !== null);

  const readDate = dateReader(locale, props.timeZone ?? 'UTC');
  const name = (index: number) => readDate(dates[index], props.dateFormat ?? { weekday: 'short' });
  const entry = (index: number) => {
    const date = (form: Intl.DateTimeFormatOptions) => readDate(dates[index], form);
    return say(labels.entry, { name: name(index), date: date({ day: 'numeric', month: 'short' }), day: date({ day: 'numeric' }), month: date({ month: 'short' }) });
  };

  const lead = sum(differences);
  const isSame = (value: number) => write(value) === write(0);
  /** What the difference says. `isShort`: only the amount, as last week stands beside it. */
  const compare = (difference: number | null, text: string, isShort: boolean): Note => {
    if (difference === null) return quiet(say(labels.alone));
    if (isSame(difference)) return quiet(say(labels.same));
    const change = join(figureParts(signed, difference));
    return { text: isShort ? change : say(text, { change }), strong: change };
  };
  const last = differences.reduce<number>((found, value, index) => (value === null ? found : index), 0);

  /** The words and figures of one day, or of the whole week (-1). */
  const about = (index: number, isShort = false) => {
    const isWeek = index < 0;
    const value = isWeek ? (isKnown ? sum(now) : null) : now[index] ?? null;
    const difference = isWeek ? (compared ? lead : null) : differences[index] ?? null;
    const old = isWeek ? (compared ? sum(before.map((amount, place) => (differences[place] === null ? null : amount))) : null) : before[index] ?? null;
    const isPart = isWeek && compared < now.length;
    // The week is not over: every day so far has its rival. Otherwise some earlier day has none, and the card has to say so
    const isOpen = isPart && compared === last + 1;
    return {
      figure: value === null ? [{ text: error ?? say(labels.none), isSmall: false }] : figureParts(writer, value),
      isWords: value === null,
      note: value === null ? quiet('') : compare(difference, isPart ? labels.soFar : labels.change, isShort && (!isPart || isOpen)),
      trend: value === null || difference === null || isSame(difference) ? undefined : difference > 0 ? ('up' as const) : ('down' as const),
      before: old === null ? null : figureParts(writer, old),
      beforeName: say(isWeek ? (isOpen && compared ? labels.beforeSoFar : labels.before) : labels.beforeEntry, { name: name(isWeek ? last : index) }),
    };
  };

  return {
    label,
    count: now.length,
    now,
    before,
    /** What each day brought more or less than last week. Zero where there is nothing to compare. */
    differences: differences.map((value) => value ?? 0),
    current: say(labels.now),
    name,
    entry,
    about,
    /** What a button of this day is called: the day, its figure, and how it compares. */
    spoken: (index: number) => {
      const { figure, note } = about(index);
      return [entry(index), join(figure), note.text].filter(Boolean).join(', ');
    },
  };
}

/** Adding up cents leaves a tiny rest behind the last digit. */
const cent = (value: number) => Math.round(value * 1e4) / 1e4;

const sum = (values: (number | null)[]) => cent(values.reduce<number>((total, value) => total + (value ?? 0), 0));

/** Puts the texts where the label has their names in braces. */
const fill = (label: string, texts: Record<string, string>) => label.replace(/\{(\w+)\}/g, (braces, name: string) => texts[name] ?? braces);

const sentence = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** A time without a zone is shown as it is written, so a server and a browser in different zones say the same. */
function dateReader(locale: string, timeZone: string) {
  return (date: string | undefined, format: Intl.DateTimeFormatOptions) => {
    const text = (date ?? '').trim().replace(' ', 'T');
    const hasZone = /T.*(Z|[+-]\d\d:?\d\d)$/i.test(text);
    const time = Date.parse(hasZone || !text.includes('T') ? text : `${text}Z`);
    if (Number.isNaN(time)) return '';
    return new Intl.DateTimeFormat(locale, { ...format, timeZone: hasZone ? timeZone : 'UTC' }).format(time).replace(/^0(?=\d:)/, '').replace(/\bSept\b(?!\.)/, 'Sep'); // British English writes "Sept", all other months have three letters
  };
}

/* ---- The figure ---- */

export type FigurePart = { text: string; isSmall: boolean };

const join = (parts: FigurePart[]) => parts.map(({ text }) => text).join('');

/** The cents of a figure are written small, and a minus is as wide as a plus. */
function figureParts(writer: Intl.NumberFormat, value: number): FigurePart[] {
  const parts: FigurePart[] = [];
  for (const { type, value: written } of writer.formatToParts(value)) {
    const text = type === 'minusSign' ? written.replace('-', '\u2212') : written;
    const isSmall = type === 'decimal' || type === 'fraction';
    const last = parts[parts.length - 1];
    if (last?.isSmall === isSmall) last.text += text;
    else parts.push({ text, isSmall });
  }
  return parts;
}

/** About how wide the figure is, in its own font size. So it gets its size without being measured, on the server too. */
function widthOf(parts: FigurePart[], smaller: number) {
  const widths = parts.map(({ text, isSmall }) => [...text].reduce((width, sign) => width + (/[.,'’\s]/.test(sign) ? 0.23 : /[A-Z%]/.test(sign) ? 0.8 : 0.62), 0) * (isSmall ? smaller : 1));
  return Math.round(widths.reduce((total, width) => total + width, 0) * 100) / 100;
}

type FigureProps = {
  parts: FigurePart[];
  className: string;
  isWords?: boolean;
  /** How large the cents are beside the rest. The stylesheet has the same number. */
  smaller?: number;
};

export function Figure({ parts, className, isWords = false, smaller = 1 }: FigureProps) {
  return (
    <b className={className} data-words={isWords || undefined} style={{ '--length': widthOf(parts, smaller) } as CSSProperties}>
      {parts.map(({ text, isSmall }, index) => (isSmall ? <small key={index}>{text}</small> : text))}
    </b>
  );
}

/** Words with the amount in them bold. */
export function Words({ note }: { note: Note }) {
  const at = note.strong ? note.text.indexOf(note.strong) : -1;
  if (at < 0) return note.text;
  return (
    <>
      {note.text.slice(0, at)}
      <strong>{note.strong}</strong>
      {note.text.slice(at + note.strong.length)}
    </>
  );
}

/* ---- Pressing ---- */

type PressOptions = {
  count: number;
  /** The arrow keys only move, and Enter or space presses. Without it they press what they reach. */
  isCareful?: boolean;
  onPress: (index: number | null) => void;
};

/** One day is pressed, or none (-1). Tab goes in once, the arrow keys go round from there, and the same press again or Escape brings the week back. */
export function usePressed({ count, isCareful = false, onPress }: PressOptions) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [reached, setReached] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const pressed = chosen !== null && chosen < count ? chosen : -1;
  const stop = reached < count ? reached : 0;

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
    choose(index === pressed ? null : index);
  };

  const handleKey = (event: KeyboardEvent, index: number) => {
    if (event.key === 'Escape') {
      if (pressed < 0) return;
      choose(null);
    } else {
      const steps: Record<string, number> = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: count - 1 };
      const next = steps[event.key];
      if (next === undefined) return;
      const place = (next + count) % count;
      goTo(place);
      if (!isCareful) choose(place);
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
