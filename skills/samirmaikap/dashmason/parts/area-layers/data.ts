/** What the numbers say: from a customer's points to layers, amounts and words. No React in here. */
import type { ReactNode } from 'react';

export type AreaLayersPoint = {
  /** ISO date or time: '2026-12', '2026-12-23', '2026-12-23T14:00' or '2026-12-23T14:00:00Z'. */
  x: string;
  /** The amount of this time alone, not added up. null: not known, or not yet. */
  y: number | null;
};

export type AreaLayersSeries = {
  name: string;
  points: AreaLayersPoint[];
  /** Any icon that takes its colour from `currentColor`. Only Soft, Sheet and Two-tone show it. */
  icon?: ReactNode;
};

export type AreaLayersLabels = {
  /** The time all points stand for. */
  stretch: string;
  /** Under the total of one pressed layer. */
  of: string;
  /** Nothing to add up yet. */
  empty: string;
  /** Read out where a layer has no number. */
  noData: string;
  /** Heads of the table for screen readers. */
  time: string;
  total: string;
  /** Read out before the layers. */
  layers: string;
};

export type AreaLayersProps = {
  title: string;
  /** The layers, the lowest one first. */
  series: AreaLayersSeries[];
  /** A line under the total, such as 'Up 8% on last year'. Left out: the time all points stand for. */
  hint?: string;
  /** The time all points stand for, in your own words, such as 'Jan to 19 Dec'. */
  span?: string;
  format?: 'money' | 'number';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. */
  timeZone?: string;
  /** Pixels: of the whole card in Fall and Loaf, else the least height of the drawing. Left out: what the design looks best at. */
  height?: number;
  labels?: Partial<AreaLayersLabels>;
};

export const defaultLabels: AreaLayersLabels = {
  stretch: '{from} to {to}',
  of: '{name}, {span}',
  empty: 'Nothing yet',
  noData: 'no data',
  time: 'Time',
  total: 'Together',
  layers: '{title}, one button for each',
};

export type Layer = { name: string; icon?: ReactNode; amounts: (number | null)[]; total: number };

/** One time: its short and its full name, and all layers together. */
export type Time = { short: string; full: string; sum: number };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * Reads a time as the clock on the wall shows it, in milliseconds. From here on everything counts in UTC,
 * so a server and a browser in different zones draw the same chart.
 */
function clockReader(timeZone: string): (iso: string) => number {
  // Swedish writes a time as 2026-12-23 14:00:00, which can be read back
  const clock = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'medium' });
  return (iso) => {
    const text = iso.trim().replace(' ', 'T');
    if (!text.includes('T')) return Date.parse(text);
    if (!/(Z|[+-]\d\d:?\d\d)$/i.test(text)) return Date.parse(`${text}Z`);
    const instant = Date.parse(text);
    return Number.isNaN(instant) ? instant : Date.parse(`${clock.format(instant).replace(' ', 'T')}Z`);
  };
}

/** Writes times as short as they can be told apart: 14:00, 23 Dec, Dec or 2026. `edge` is for both ends of the whole time. */
function createTimes(times: number[], isClock: boolean, locale: string) {
  const [first, last] = [times[0] ?? 0, times.at(-1) ?? 0];
  const steps = times.slice(1).map((time, i) => time - times[i]!);
  const step = steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? (new Date(first).getUTCDate() === 1 ? 28 * DAY : DAY);
  const writer = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return (time: number) => format.format(time).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  if (isClock) {
    const { hourCycle } = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions();
    const isShort = hourCycle?.startsWith('h1') && times.every((time) => time % HOUR === 0);
    const clock: Intl.DateTimeFormatOptions = isShort ? { hour: 'numeric' } : { hour: 'numeric', minute: '2-digit' };
    const full = writer(last - first >= DAY ? { month: 'short', day: 'numeric', ...clock } : clock);
    return { short: writer(clock), full, edge: full };
  }
  if (step >= 360 * DAY) {
    const write = writer({ year: 'numeric' });
    return { short: write, full: write, edge: write };
  }
  const year = new Date(last).getUTCFullYear() > new Date(first).getUTCFullYear() ? ({ year: 'numeric' } as const) : {};
  const day = step >= 28 * DAY ? {} : ({ day: 'numeric' } as const);
  return { short: writer({ month: 'short', ...day }), full: writer({ month: 'long', ...day, ...year }), edge: writer({ month: 'short', ...day, ...year }) };
}

/** 0.1 + 0.2 is not 0.30000000000000004 for a customer. */
const tidy = (amount: number) => Number(amount.toFixed(6));
const add = (amounts: (number | null)[]) => tidy(amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0));

/** Every layer with one amount for each time, whatever order the points came in. Times that no layer has a number for are left out. */
export function readLayers(props: AreaLayersProps) {
  const { series, timeZone = 'UTC', locale = 'en-US' } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const read = clockReader(timeZone);
  const known = series.map(({ points }) => {
    const byTime = new Map<number, number>();
    for (const { x, y } of points) {
      const time = read(x);
      if (!Number.isNaN(time) && typeof y === 'number' && Number.isFinite(y)) byTime.set(time, y);
    }
    return byTime;
  });
  const moments = [...new Set(known.flatMap((byTime) => [...byTime.keys()]))].sort((a, b) => a - b);
  const layers = series.map(({ name, icon }, i): Layer => {
    const amounts = moments.map((time) => known[i]!.get(time) ?? null);
    return { name, icon, amounts, total: add(amounts) };
  });
  const isClock = series.some(({ points }) => points.some(({ x }) => /\d[T ]\d/.test(x)));
  const { short, full, edge } = createTimes(moments, isClock, locale);
  const times = moments.map((time, i): Time => ({ short: short(time), full: full(time), sum: add(layers.map(({ amounts }) => amounts[i]!)) }));

  const stretch = () => labels.stretch.replace('{from}', edge(moments[0]!)).replace('{to}', edge(moments.at(-1)!));
  const span = props.span ?? (moments.length > 1 ? stretch() : (times[0]?.full ?? ''));
  const isEmpty = layers.every(({ amounts }) => amounts.every((amount) => !amount));
  return {
    layers,
    times,
    labels,
    total: add(layers.map(({ total }) => total)),
    isEmpty,
    /** The line under the total: at rest, and with one layer pressed. */
    hint: isEmpty ? labels.empty : (props.hint ?? span),
    hintOf: ({ name }: Layer) => labels.of.replace('{name}', () => name).replace('{span}', () => span),
  };
}

/** Writes amounts the way the reader's language does. Cents show as soon as one of the amounts has some. */
export function createNumbers({ series, format = 'number', currency = 'USD', locale = 'en-US' }: AreaLayersProps) {
  const isWhole = series.every(({ points }) => points.every(({ y }) => y === null || Number.isInteger(y)));
  const style: Intl.NumberFormatOptions = format === 'money' ? { style: 'currency', currency } : {};
  const digits = isWhole ? { maximumFractionDigits: 0 } : format === 'money' ? {} : { maximumFractionDigits: 2 };
  const amount = new Intl.NumberFormat(locale, { ...style, ...digits });
  const compact = new Intl.NumberFormat(locale, { ...style, notation: 'compact', maximumSignificantDigits: 3 });
  return {
    amount: (value: number | null) => (value === null ? '–' : amount.format(value)),
    /** For the scale: $20K. Small change keeps its cents. */
    compact: (value: number) => (Math.abs(value) < 10 && !Number.isInteger(value) ? amount : compact).format(value),
  };
}

export type Numbers = ReturnType<typeof createNumbers>;

/** The longest text holds the room for all that can stand in its place. */
export const longestOf = (texts: string[]) => texts.reduce((a, b) => (b.length > a.length ? b : a), '');

/** About how many pixels a text needs at 15 px, rather too many than too few. It is known before the first drawing, also on a server. */
export function widthOf(text: string): number {
  return [...text].reduce((sum, letter) => {
    if (/[\s.,:;'|ijl]/.test(letter)) return sum + 4.5;
    if (letter > '\u2e7f') return sum + 16;
    if (/[mwMNOQW%@]/.test(letter)) return sum + 14;
    if (/[-–−()frt]/.test(letter)) return sum + 7;
    return sum + (/[a-z]/.test(letter) ? 8.4 : 9.8);
  }, 0);
}
