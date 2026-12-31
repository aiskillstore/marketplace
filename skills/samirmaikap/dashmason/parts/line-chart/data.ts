/** What the numbers say: from a customer's points to rows, a scale and words. No React in here. */

export type LinePoint = {
  /** ISO date or time: '2026-12-23', '2026-12-23T14:00' or '2026-12-23T14:00:00Z'. */
  x: string;
  /** null is a gap: the line stops there and goes on after it. */
  y: number | null;
};

export type LineSeries = { name: string; points: LinePoint[] };

export type LineLabels = {
  /** {amount} is the difference between the two lines. */
  ahead: string;
  behind: string;
  same: string;
  /** The time has not come yet. */
  notYet: string;
  /** There is no number for this time. */
  noData: string;
  /** Nothing to draw at all. */
  empty: string;
  /** Head of the first column in the table for screen readers. */
  time: string;
  /** Only for Stairs, where a step stands for a stretch of time: {time} is its end. */
  by: string;
  /** Only for Stairs: {from} and {to} are both ends of a step. */
  stretch: string;
};

/** What a line is made of. Only the shares count: 42, 26 and 16 are the same as 21, 13 and 8. */
export type LinePart = { name: string; share: number };

export type LineChartProps = {
  title: string;
  series: LineSeries;
  /** A second line to compare with, such as yesterday. Its first point is laid under the first point of `series`. */
  compareWith?: LineSeries;
  /** What `series` is made of, the largest part first. Only Contours shows it. */
  parts?: LinePart[];
  /** Points of `series` after this time are not drawn. Left out: the last point that has a number. */
  now?: string;
  /** 'percent' takes 82 for 82%. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. */
  timeZone?: string;
  /** Pixels from the lowest to the highest value. Left out: what the design looks best at. */
  height?: number;
  labels?: Partial<LineLabels>;
};

/** One moment both lines can be read at. A value is undefined where that line has no point. */
export type Row = {
  time: number;
  /** From the left, 0 to 100. */
  x: number;
  main: number | null | undefined;
  other: number | null | undefined;
  otherTime: number;
  /** Only for Stairs: half the width of a step, 0 to 50, and the time it begins at if it stands for a stretch of time. */
  half?: number;
  since?: number;
};

/** The words for one row. `ahead` is undefined where there is nothing to compare. */
export type Reading = {
  when: string;
  /** What stands under the drawing. The same as `when`, but for a step both its ends. */
  tick: string;
  otherWhen: string;
  main: string;
  other: string;
  gap: string;
  ahead: boolean | undefined;
  spoken: string;
};

export type Unit = 'hour' | 'day' | 'month' | 'year';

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

type TimedPoint = { time: number; value: number | null };

/** In order of time, one point for each time. Points without a readable time are left out. */
function timedPoints(series: LineSeries | undefined, read: (iso: string) => number): TimedPoint[] {
  const byTime = new Map<number, number | null>();
  for (const { x, y } of series?.points ?? []) {
    const time = read(x);
    if (!Number.isNaN(time)) byTime.set(time, Number.isFinite(y) ? y : null);
  }
  return [...byTime].map(([time, value]) => ({ time, value })).sort((a, b) => a.time - b.time);
}

/** The usual distance between two points. */
function usualStep(points: { time: number }[]): number {
  const steps = points.slice(1).map((point, i) => point.time - points[i]!.time);
  return steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? DAY;
}

/** Lays the second line under the first one, so that both can be read at the same moment. */
export function readRows({ series, compareWith, now, timeZone = 'UTC' }: LineChartProps): Row[] {
  const read = clockReader(timeZone);
  const main = timedPoints(series, read);
  const other = timedPoints(compareWith, read);
  const shift = main[0] && other[0] ? main[0].time - other[0].time : 0;
  const reach = usualStep(main.length > 1 ? main : other) / 2;
  const end = now === undefined ? Infinity : read(now);

  const rows: Omit<Row, 'x'>[] = main.map(({ time, value }) => ({
    time,
    main: time > end ? undefined : value,
    other: undefined,
    otherTime: time - shift,
  }));
  // Months and years are not all equally long, so a point goes to the nearest moment, not to the exact one
  const extra: typeof rows = [];
  let i = 0;
  for (const { time, value } of other) {
    const moved = time + shift;
    while (i + 1 < main.length && Math.abs(rows[i + 1]!.time - moved) <= Math.abs(rows[i]!.time - moved)) i++;
    const row = rows[i];
    if (row && Math.abs(row.time - moved) < reach) Object.assign(row, { other: value, otherTime: time });
    else extra.push({ time: moved, main: undefined, other: value, otherTime: time });
  }

  const all = [...rows, ...extra].sort((a, b) => a.time - b.time);
  const start = all[0]?.time ?? 0;
  const span = (all.at(-1)?.time ?? 0) - start;
  return all.map((row) => ({ ...row, x: span ? ((row.time - start) / span) * 100 : 50 }));
}

export type Scale = {
  top: number;
  bottom: number;
  /** Every value is zero. */
  isFlat: boolean;
  /** The place of a value from the top, 0 to 100. */
  y: (value: number) => number;
};

/** The next round number above a value. */
function roundUp(value: number): number {
  if (value <= 0) return 0;
  const size = 10 ** Math.floor(Math.log10(value));
  return ([1, 1.2, 1.6, 2, 3, 4, 5, 6, 8].find((step) => step * size >= value) ?? 10) * size;
}

/** From zero to the highest value, and down to the lowest one if it is below zero. Zero is always in view. */
export function makeScale(rows: Row[], round: boolean): Scale {
  const values = rows.flatMap((row) => [row.main ?? 0, row.other ?? 0]);
  const end = round ? roundUp : (value: number) => value;
  const bottom = -end(-Math.min(0, ...values)) || 0;
  const highest = end(Math.max(0, ...values));
  const isFlat = highest === bottom;
  const top = isFlat ? 1 : highest;
  return { top, bottom, isFlat, y: (value) => ((top - value) / (top - bottom)) * 100 };
}

export const defaultLabels: LineLabels = {
  ahead: '{amount} ahead',
  behind: '{amount} behind',
  same: 'No difference',
  notYet: 'Not yet',
  noData: 'No data',
  empty: 'No numbers yet',
  time: 'Time',
  by: 'by {time}',
  stretch: '{from} to {to}',
};

/** The difference of two percentages is counted in points. */
const percentLabels = { ahead: '{amount} points ahead', behind: '{amount} points behind' };

/** Counts the hours, days, months or years up to a time. */
export const startOf: Record<Unit, (time: number) => number> = {
  hour: (time) => Math.floor(time / HOUR),
  day: (time) => Math.floor(time / DAY),
  month: (time) => new Date(time).getUTCFullYear() * 12 + new Date(time).getUTCMonth(),
  year: (time) => new Date(time).getUTCFullYear(),
};

/** How far apart the points are decides how their time is written: 14:00, Dec 23, Dec 2026 or 2026. */
function unitOf(rows: Row[]): Unit {
  const step = usualStep(rows);
  // Two points in one month need their day, two on one day need their hour
  const isTooRough = (unit: Unit) => rows.slice(1).some((row, i) => startOf[unit](row.time) === startOf[unit](rows[i]!.time));
  if (step >= 360 * DAY && !isTooRough('year')) return 'year';
  if (step >= 28 * DAY && !isTooRough('month')) return 'month';
  return step >= DAY && !isTooRough('day') ? 'day' : 'hour';
}

const spanOf = (rows: Row[]) => (rows.at(-1)?.time ?? 0) - (rows[0]?.time ?? 0);

/** Writes a time in full for reading, and short for the labels under the drawing. */
export function createClock(rows: Row[], locale: string) {
  const unit = unitOf(rows);
  const manyDays = spanOf(rows) > DAY;
  const manyYears = new Set(rows.map((row) => new Date(row.time).getUTCFullYear())).size > 1;

  const writer = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return (time: number) => format.format(time).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  const cycle = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle;
  const wholeHours = rows.every((row) => row.time % HOUR === 0);
  const clock: Intl.DateTimeFormatOptions =
    wholeHours && (cycle === 'h12' || cycle === 'h11') ? { hour: 'numeric' } : { hour: 'numeric', minute: '2-digit' };

  const hour = writer(clock);
  const endOfDay = writer(cycle === 'h23' ? { ...clock, hourCycle: 'h24' } : clock);
  const day = writer({ month: 'short', day: 'numeric' });
  const month = writer({ month: 'short' });
  const year = writer({ year: 'numeric' });
  const full = {
    hour: writer(manyDays ? { month: 'short', day: 'numeric', ...clock } : clock),
    day: writer({ month: 'short', day: 'numeric', ...(manyYears && { year: 'numeric' }) }),
    month: writer({ month: 'short', year: 'numeric' }),
    year,
  };
  const last = rows.at(-1)?.time;
  /** The midnight that ends a day is 24:00, not a second 00:00. */
  const endsDay = (time: number) => unit === 'hour' && !manyDays && time === last && time % DAY === 0 && rows.length > 1;

  return {
    unit,
    full: (time: number, isLast: boolean) => (isLast && endsDay(last ?? 0) ? endOfDay(time) : full[unit](time)),
    short(time: number, as: Unit) {
      if (as === 'hour') return endsDay(time) ? endOfDay(time) : manyDays && time % DAY === 0 ? day(time) : hour(time);
      if (as === 'day') return day(time);
      if (as === 'month') return manyYears && new Date(time).getUTCMonth() === 0 ? year(time) : month(time);
      return year(time);
    },
  };
}

export type Clock = ReturnType<typeof createClock>;

/** Writes values the way the reader's language does. */
export function createNumbers({ format = 'number', currency = 'USD', locale = 'en-US' }: LineChartProps) {
  const style: Intl.NumberFormatOptions =
    format === 'money' ? { style: 'currency', currency } : format === 'percent' ? { style: 'percent' } : {};
  const scale = format === 'percent' ? 100 : 1;
  const value = new Intl.NumberFormat(locale, format === 'money' ? style : { ...style, maximumFractionDigits: format === 'percent' ? 1 : 2 });
  const compact = new Intl.NumberFormat(locale, { ...style, notation: 'compact', maximumSignificantDigits: 3 });
  const points = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });

  return {
    value: (amount: number) => value.format(amount / scale),
    /** For the scale: $20K. Small change keeps its cents: $0.80. */
    compact: (amount: number) =>
      format === 'money' && Math.abs(amount) < 10 && !Number.isInteger(amount) ? value.format(amount) : compact.format(amount / scale),
    /** The size of a difference, without a sign. */
    difference: (amount: number) => (format === 'percent' ? points : value).format(Math.abs(amount)),
    symbol: format === 'money' ? value.formatToParts(0).find((part) => part.type === 'currency')?.value : undefined,
  };
}

/** All the words of the chart, one reading for each row. `end` is the last row of the main line that has a number. */
export function readAloud(props: LineChartProps, rows: Row[], end: number, clock: Clock): Reading[] {
  const { series, compareWith, format } = props;
  const labels = { ...defaultLabels, ...(format === 'percent' && percentLabels), ...props.labels };
  const numbers = createNumbers(props);
  const say = (value: Row['main'], missing: string) => (typeof value === 'number' ? numbers.value(value) : missing);

  return rows.map((row, i) => {
    const isLast = i === rows.length - 1;
    const time = clock.full(row.time, isLast);
    const isStep = row.since !== undefined;
    const write = (text: string) => (isStep ? labels.by.replace('{time}', text) : text);
    const when = write(time);
    const tick = isStep ? labels.stretch.replace('{from}', clock.full(row.since!, false)).replace('{to}', time) : when;
    const main = say(row.main, i > end ? labels.notYet : labels.noData);
    const other = say(row.other, labels.noData);
    const spoken = [...new Set([tick, when]), `${series.name} ${main}`];

    let gap = '';
    let ahead: boolean | undefined;
    if (typeof row.main === 'number' && typeof row.other === 'number') {
      const amount = numbers.difference(row.main - row.other);
      if (amount === numbers.difference(0)) gap = labels.same;
      else {
        ahead = row.main > row.other;
        gap = (ahead ? labels.ahead : labels.behind).replace('{amount}', amount);
      }
    }
    if (compareWith) spoken.push(`${compareWith.name} ${other}`);
    if (gap) spoken.push(gap);
    return { when, tick, otherWhen: write(clock.full(row.otherTime, isLast)), main, other, gap, ahead, spoken: spoken.join(', ') };
  });
}
