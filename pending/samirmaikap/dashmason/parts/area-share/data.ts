import type { ReactNode } from 'react';

/** What the numbers say: from a customer's points to shares and words. No React in here. */

export type SharePoint = {
  /** An ISO date or time: '2026-12', '2026-12-23' or '2026-12-23T14:00'. Or a plain name, such as '2026'. */
  x: string;
  /** null where there is no number. */
  y: number | null;
};

export type ShareSeries = {
  /** The name of the part. Every part needs a different one. */
  name: string;
  points: SharePoint[];
  /** Any icon that takes its colour from `currentColor`. Only Soft shows it. */
  icon?: ReactNode;
};

export const defaultLabels = {
  up: '{name}, up from {was} in {then}',
  down: '{name}, down from {was} in {then}',
  /** Both shares are written the same. */
  same: '{name}, as much as in {then}',
  /** While you point at another moment, or when there is only one. */
  at: '{name} in {when}',
  /** What a screen reader says of a part. */
  spoken: '{name}, {share} in {when}, {was} in {then}',
  spokenOnce: '{name}, {share} in {when}',
  /** Two-tone: all the other parts together. */
  rest: 'Everything else',
  /** The name of the slider that goes from moment to moment. */
  moment: 'Moment',
  /** The name of the group of buttons. */
  parts: 'Parts',
  /** There is nothing to split. */
  empty: 'No numbers yet',
};

export type ShareLabels = typeof defaultLabels;

export type AreaShareProps = {
  title: string;
  /** The parts of the whole, such as sales channels. All of them together are 100% at every moment. */
  series: ShareSeries[];
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. */
  timeZone?: string;
  /** Pixels of the drawing. Left out: what the design looks best at. */
  height?: number;
  /** The name of the part that stays chosen, or null. Left out: the chart keeps it by itself. */
  selected?: string | null;
  defaultSelected?: string | null;
  /** A part was pressed. null: Dome only, the chosen one was pressed again and is let go. */
  onSelect?: (name: string | null) => void;
  labels?: Partial<ShareLabels>;
};

export type Part = {
  name: string;
  icon?: ReactNode;
  /** 0 to 1, one for each moment. */
  shares: number[];
  /** The same, written. */
  percents: string[];
};

export type Moment = {
  /** For the drawing: 'Dec'. */
  short: string;
  /** 'December 2026'. */
  spoken: string;
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const isDate = (x: string) => /^\d{4}-\d\d(-\d\d([T ]\d\d:\d\d.*)?)?$/.test(x.trim());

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

/** How far apart the moments are decides how their dates are written. */
function createCalendar(times: number[], isMonth: boolean, locale: string): (time: number) => Moment {
  const steps = times.slice(1).map((time, i) => time - times[i]!);
  const step = steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? (isMonth ? 30 * DAY : DAY);
  const [first, last] = [times[0]!, times.at(-1)!];
  const isLong = last - first > 14 * DAY;
  const year = new Date(first).getUTCFullYear() === new Date(last).getUTCFullYear() ? undefined : 'numeric';
  const [short, spoken]: [Intl.DateTimeFormatOptions, Intl.DateTimeFormatOptions] =
    step >= 360 * DAY
      ? [{ year: 'numeric' }, { year: 'numeric' }]
      : step >= 28 * DAY
        ? [{ month: 'short', year }, { month: 'long', year: 'numeric' }]
        : step >= DAY
          ? [isLong || step >= 7 * DAY ? { month: 'short', day: 'numeric' } : { weekday: 'short' }, { month: 'long', day: 'numeric', ...(step < 7 * DAY && { weekday: 'long' }) }]
          : [{ hour: 'numeric' }, { weekday: 'long', hour: 'numeric', minute: '2-digit' }];
  const [writeShort, writeSpoken] = [short, spoken].map((options) => new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }));
  // British English writes "Sept", all other months have three letters
  return (time) => ({ short: writeShort!.format(time).replace(/\bSept\b(?!\.)/, 'Sep'), spoken: writeSpoken!.format(time) });
}

export const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (all, name: string) => words[name] ?? all);

/** Writes a share. No part that is there says 0%, and none says 100% beside another. */
function percentWriter(locale: string) {
  const percent = new Intl.NumberFormat(locale, { style: 'percent' });
  return (share: number) => {
    if (share > 0 && share < 0.005) return `<${percent.format(0.01)}`;
    if (share < 1 && share >= 0.995) return `>${percent.format(0.99)}`;
    return percent.format(share);
  };
}

/** Turns the points into shares, in order of time or, with plain names, in your order. */
export function readShares({ series, locale = 'en-US', timeZone = 'UTC', labels }: AreaShareProps) {
  const names = series.flatMap(({ points }) => points.map(({ x }) => x));
  const hasDates = names.length > 0 && names.every(isDate);
  const read = clockReader(timeZone);
  const keyOf = (x: string) => (hasDates ? read(x) : x);
  const tables = series.map(({ points }) => new Map(points.map(({ x, y }) => [keyOf(x), Number.isFinite(y) ? y : null])));
  const keys = [...new Set(tables.flatMap((table) => [...table.keys()]))].filter((key) => !Number.isNaN(key));
  if (hasDates) keys.sort((a, b) => Number(a) - Number(b));
  const calendar = hasDates && keys.length ? createCalendar(keys.map(Number), names.every((x) => x.trim().length === 7), locale) : undefined;

  // Less than nothing has no share. A moment with nothing at all keeps the split of the one before, or takes that of the first one after
  const splits = keys.map((key) => {
    const amounts = tables.map((table) => Math.max(0, table.get(key) ?? 0));
    const most = Math.max(...amounts);
    // Divided by the largest one first, so even the hugest amounts can be added up
    const whole = amounts.reduce((sum, amount) => sum + amount / (most || 1), 0);
    return most ? amounts.map((amount) => amount / most / whole) : undefined;
  });
  let before = splits.find(Boolean);
  const isEmpty = !before;
  const kept = splits.map((split) => (before = split ?? before));

  const write = percentWriter(locale);
  const parts = series.map(({ name, icon }, i): Part => {
    const shares = kept.map((split) => split?.[i] ?? 0);
    return { name, icon, shares, percents: shares.map(write) };
  });
  const last = keys.length - 1;
  return {
    parts,
    moments: keys.map((key) => (calendar ? calendar(Number(key)) : { short: String(key), spoken: String(key) })),
    /** The part that is largest at the last moment. */
    largest: parts.reduce((most, { shares }, i) => (shares[last]! > parts[most]!.shares[last]! ? i : most), 0),
    isEmpty,
    write,
    words: { ...defaultLabels, ...labels },
  };
}

export type Shares = ReturnType<typeof readShares>;
