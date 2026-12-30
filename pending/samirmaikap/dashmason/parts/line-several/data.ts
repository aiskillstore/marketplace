import type { ReactNode } from 'react';

/** What the numbers say: from a customer's series to places in time, amounts and words. No drawing in here. */

export type LinePoint = {
  /** ISO date or time: '2026-12-23', '2026-12-23T14:00' or '2026-12-23T14:00:00Z'. */
  x: string;
  /** null: there is no number for this time. */
  y: number | null;
};

export type LineSeveralSeries = {
  /** Every series needs a different name. */
  name: string;
  points: LinePoint[];
  /** Any icon that takes its colour from `currentColor`. Only Soft, Sheet and Two-tone show it. Without one they show the first letter. */
  icon?: ReactNode;
};

export const defaultLabels = {
  /** Under the large figure: {now} and {first} are the last and the first time, {amount} is the first number. */
  since: '{name} {now}, {amount} {first}',
  /** The same while there is only one number. */
  alone: '{name} {now}',
  /** How a time stands in a sentence, for months and years, for days and for hours. */
  inTime: 'in {time}',
  onTime: 'on {time}',
  atTime: 'at {time}',
  /** How far a series has come since its first number. */
  more: '{amount} more than {first}',
  less: '{amount} less than {first}',
  same: 'the same as {first}',
  /** More than ten times as much. */
  times: '{amount} times as much as {first}',
  /** The difference of two percentages. */
  points: '{amount} points',
  /** At the first number, where there is nothing to compare with. */
  start: 'the first number',
  /** From the first to the last time, at the top of Soft, Sheet and Two-tone. */
  range: '{from} to {to}',
  /** There is no number for this time. */
  noData: 'No number',
  /** Nothing to draw at all. */
  empty: 'No numbers yet',
  wait: 'The first number brings the first line.',
  /** The head of the first column in the table for screen readers, and the name of the slider. */
  time: 'Time',
};

export type LineSeveralLabels = typeof defaultLabels;

export type LineSeveralProps = {
  title: string;
  series: LineSeveralSeries[];
  /** Points after this time are left out, such as a month that is not over. */
  now?: string;
  /** 'percent' takes 82 for 82%. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. */
  timeZone?: string;
  /** The name of the chosen series. Left out: the chart keeps it by itself. */
  selected?: string;
  /** The one that is chosen first. Left out: the one with the highest last number. */
  defaultSelected?: string;
  onSelect?: (name: string) => void;
  labels?: Partial<LineSeveralLabels>;
};

/** One moment on the way from left to right. */
export type Moment = {
  time: number;
  /** Its distance from the first one, in months, in years or in milliseconds. */
  step: number;
  /** "Nov", as it stands in a drawing. */
  short: string;
  /** "November" */
  long: string;
  /** "in November" */
  inWords: string;
};

/** What a series says at one moment. */
export type Reading = {
  value: string;
  /** The same in a few letters, "$1.3M", if it is long. */
  brief: string;
  /** "+65%", "+$20k" from zero or from below zero, or "+3 points" between two percentages. */
  growth: string;
  /** "65% more than in January" */
  sentence: string;
  trend: -1 | 0 | 1;
};

export type Row = {
  index: number;
  name: string;
  icon?: ReactNode;
  /** One for each moment. */
  values: (number | null)[];
  /** The moments that have a number. */
  known: number[];
  last: number;
};

type Unit = 'hour' | 'day' | 'month' | 'year';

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

const yearOf = (time: number) => new Date(time).getUTCFullYear();
const startOf: Record<Unit, (time: number) => number> = {
  hour: (time) => time,
  day: (time) => Math.floor(time / DAY),
  month: (time) => yearOf(time) * 12 + new Date(time).getUTCMonth(),
  year: yearOf,
};

/** How far apart the points usually are decides how their time is written: 14:00, 23 December, November or 2026. */
function unitOf(times: number[]): Unit {
  const steps = times.slice(1).map((time, i) => time - times[i]!);
  const usual = steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? DAY;
  const isTooRough = (unit: Unit) => times.slice(1).some((time, i) => startOf[unit](time) === startOf[unit](times[i]!));
  if (usual >= 360 * DAY && !isTooRough('year')) return 'year';
  if (usual >= 28 * DAY && !isTooRough('month')) return 'month';
  // One point alone is a month if it stands for one: the first of a month, without an hour
  if (times.length === 1 && new Date(times[0]!).getUTCDate() === 1 && times[0]! % DAY === 0) return 'month';
  return usual >= DAY && !isTooRough('day') ? 'day' : 'hour';
}

function writeMoments(times: number[], locale: string, labels: LineSeveralLabels): Moment[] {
  const unit = unitOf(times);
  const writer = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return (time: number) => format.format(time).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  const years = new Set(times.map(yearOf)).size > 1 && { year: 'numeric' as const };
  const manyDays = new Set(times.map(startOf.day)).size > 1;
  const cycle = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle;
  const isWhole = times.every((time) => time % HOUR === 0) && (cycle === 'h12' || cycle === 'h11');
  const clock: Intl.DateTimeFormatOptions = isWhole ? { hour: 'numeric' } : { hour: 'numeric', minute: '2-digit' };

  const [year, month, day, hour] = [writer({ year: 'numeric' }), writer({ month: 'short' }), writer({ month: 'short', day: 'numeric' }), writer(clock)];
  const short = {
    year,
    month: (time: number) => (years && new Date(time).getUTCMonth() === 0 ? year(time) : month(time)),
    day,
    hour: (time: number) => (manyDays && time % DAY === 0 ? day(time) : hour(time)),
  }[unit];
  const long = {
    year,
    month: writer({ month: 'long', ...years }),
    day: writer({ month: 'long', day: 'numeric', ...years }),
    hour: writer(manyDays ? { month: 'short', day: 'numeric', ...clock } : clock),
  }[unit];
  const sentence = { year: labels.inTime, month: labels.inTime, day: labels.onTime, hour: labels.atTime }[unit];
  return times.map((time) => ({
    time,
    // Months and years are not all equally long. In the drawing they are
    step: startOf[unit](time) - startOf[unit](times[0]!),
    short: short(time),
    long: long(time),
    inWords: sentence.replace('{time}', long(time)),
  }));
}

/** Writes amounts the way the reader's language does. */
function createNumbers({ format = 'number', currency = 'USD', locale = 'en-US' }: LineSeveralProps, values: number[]) {
  const scale = format === 'percent' ? 100 : 1;
  const style: Intl.NumberFormatOptions = format === 'money' ? { style: 'currency', currency } : format === 'percent' ? { style: 'percent' } : {};
  // Whole amounts need no cents
  const whole = format === 'money' && values.every(Number.isInteger) && { maximumFractionDigits: 0 };
  const digits = format === 'money' ? {} : { maximumFractionDigits: format === 'percent' ? 1 : 2 };
  const plus = { signDisplay: 'exceptZero' as const };
  const english = locale.startsWith('en');
  const writer = (options: Intl.NumberFormatOptions) => {
    const number = new Intl.NumberFormat(locale, options);
    // A real minus sign is as wide as the plus, and in English a small k is easier to read than a K
    return (value: number) =>
      number
        .formatToParts(value)
        .map(({ type, value }) => (type === 'minusSign' ? value.replace('-', '−') : type === 'compact' && english && value === 'K' ? 'k' : value))
        .join('');
  };
  const [value, compact, change, percent] = [
    writer({ ...style, ...digits, ...whole }),
    writer({ ...(format === 'percent' && style), notation: 'compact' }),
    writer({ ...style, notation: 'compact', ...plus }),
    writer({ style: 'percent', ...plus }),
  ];
  const [scaleOf, size, sizeOfPercent, times] = [writer({ ...style, notation: 'compact' }), writer({ ...style, ...digits, ...whole }), writer({ style: 'percent' }), writer({ maximumFractionDigits: 1, notation: 'compact' })];
  return {
    value: (amount: number) => value(amount / scale),
    /** "107k", without its currency. */
    compact: (amount: number) => compact(amount / scale),
    /** "$100k", at the lines of a scale. */
    scale: (amount: number) => scaleOf(amount / scale),
    change: (amount: number) => change(amount / scale),
    size: (amount: number) => size(Math.abs(amount) / scale),
    percent,
    sizeOfPercent: (share: number) => sizeOfPercent(Math.abs(share)),
    times,
    signed: writer({ maximumFractionDigits: 1, ...plus }),
    plain: writer({ maximumFractionDigits: 1 }),
  };
}

export const fill = (text: string, words: Record<string, string>) => text.replace(/\{(\w+)\}/g, (all, name: string) => words[name] ?? all);
export const capital = (text: string) => text.slice(0, 1).toUpperCase() + text.slice(1);

/** Everything a design needs to know about the numbers. */
export function readSeries(props: LineSeveralProps) {
  const { series, now, locale = 'en-US', timeZone = 'UTC' } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const read = clockReader(timeZone);
  const end = now === undefined ? Infinity : read(now);

  // Points without a readable time are left out. Of two at the same time the last one counts
  const maps = series.map(({ points }) => {
    const map = new Map<number, number | null>();
    for (const { x, y } of points) {
      const time = read(x);
      if (!Number.isNaN(time) && time <= end) map.set(time, Number.isFinite(y) ? y : null);
    }
    return map;
  });
  const times = [...new Set(maps.flatMap((map) => [...map.keys()]))].sort((a, b) => a - b);
  const moments = times.length ? writeMoments(times, locale, labels) : [];
  const rows = series.map(({ name, icon }, index): Row => {
    const values = times.map((time) => maps[index]!.get(time) ?? null);
    const known = values.flatMap((value, i) => (value === null ? [] : [i]));
    return { index, name, icon, values, known, last: values[known.at(-1) ?? -1] ?? 0 };
  });
  const values = rows.flatMap((row) => row.values.filter((value) => value !== null));
  const numbers = createNumbers(props, values);

  /** What a series says at a moment. At its last number, if none is given. */
  const say = (row: Row, at = row.known.at(-1) ?? -1): Reading => {
    const value = row.values[at] ?? null;
    if (value === null) return { value: labels.noData, brief: labels.noData, growth: '–', sentence: '', trend: 0 };
    const start = row.known[0]!;
    const full = numbers.value(value);
    const written = { value: full, brief: full.length > 9 ? numbers.scale(value) : full };
    if (at === start) return { ...written, growth: '–', sentence: labels.start, trend: 0 };
    const [from, first] = [row.values[start]!, moments[start]!.inWords];
    const trend = Math.sign(value - from) as Reading['trend'];
    const write = (growth: string, label: string, amount = '') => ({ ...written, growth, sentence: fill(label, { amount, first }), trend });
    const label = trend < 0 ? labels.less : labels.more;
    if (props.format === 'percent' && trend) {
      const points = (text: string) => fill(labels.points, { amount: text });
      return write(points(numbers.signed(value - from)), label, points(numbers.plain(Math.abs(value - from))));
    }
    // From zero or from below zero there is no percentage
    if (from <= 0 || value < 0) return trend ? write(numbers.change(value - from), label, numbers.size(value - from)) : write(numbers.percent(0), labels.same);
    const share = Math.round((value / from - 1) * 100) / 100;
    if (share >= 10) return write(`${numbers.times(value / from)}×`, labels.times, numbers.times(value / from));
    return share ? write(numbers.percent(share), label, numbers.sizeOfPercent(share)) : write(numbers.percent(0), labels.same);
  };

  const readings = rows.map((row) => say(row));
  return {
    labels,
    moments,
    rows,
    values,
    numbers,
    say,
    /** One for each series, at its last number. */
    readings,
    /** The series that is chosen while nobody chose one: the highest at its end. */
    first: rows.filter(({ known }) => known.length).sort((a, b) => b.last - a.last)[0],
    /** "Online store in November, $107,360 in January" */
    headline(row: Row) {
      const [start, last] = [row.known[0], row.known.at(-1)];
      if (start === undefined || last === undefined) return { figure: labels.noData, words: row.name };
      const words = { name: row.name, now: moments[last]!.inWords, amount: numbers.value(row.values[start]!), first: moments[start]!.inWords };
      return { figure: readings[row.index]!.value, words: fill(start === last ? labels.alone : labels.since, words) };
    },
    /** What a screen reader says about a series: "Online store, $177,514 in November, 65% more than in January". */
    spoken(row: Row, at = row.known.at(-1) ?? -1) {
      const { value, sentence } = say(row, at);
      return [row.name, [value, moments[at]?.inWords].filter(Boolean).join(' '), sentence].filter(Boolean).join(', ');
    },
  };
}

export type Data = ReturnType<typeof readSeries>;
