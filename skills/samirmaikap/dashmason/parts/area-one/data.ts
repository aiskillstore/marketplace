/** What the numbers say: from a customer's points to steps, amounts and words. No React in here. */

export type AreaPoint = {
  /** ISO date or time: '2026-12', '2026-12-23', '2026-12-23T14:00' or '2026-12-23T14:00:00Z'. */
  x: string;
  /** Everything up to this time added up, not only what came in at it. null: not known, or not yet. */
  y: number | null;
};

export type AreaSeries = { name: string; points: AreaPoint[] };

export type AreaOneLabels = {
  /** Both ends of a stretch of time. */
  stretch: string;
  /** Under the total, while you read an earlier time. */
  until: string;
  /** Nothing to add up yet. */
  empty: string;
  /** Heads of the table for screen readers. */
  time: string;
  amount: string;
  /** Read out before the layers of Strata. */
  layers: string;
};

export type AreaOneProps = {
  title: string;
  /** The sum as it grew. The name says what is added up. */
  series: AreaSeries;
  /** A line under the total, such as 'Up 6.2% on yesterday'. */
  hint?: string;
  /** An arrow before the hint, in Soft, Sheet and Two-tone. */
  trend?: 'up' | 'down';
  format?: 'money' | 'number';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. */
  timeZone?: string;
  /** Pixels: of the whole card in Strata, else of the drawing. Left out: what the design looks best at. */
  height?: number;
  labels?: Partial<AreaOneLabels>;
};

export const defaultLabels: AreaOneLabels = {
  stretch: '{from} to {to}',
  until: 'until {time}',
  empty: 'Nothing yet',
  time: 'Time',
  amount: 'In this time',
  layers: '{title}, by the time it came in',
};

/** A corner of the area: the sum at one moment. `x` is its place from the left, 0 to 1. */
export type Moment = { x: number; sum: number };

/** What came in between two moments that follow each other. */
export type Step = { amount: number; sum: number; name: string; stretch: string; until: string };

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

type Entry = { time: number; sum: number };

/** In order of time, one entry for each time. Points without a number or a readable time are left out. */
function readEntries({ series, timeZone = 'UTC' }: AreaOneProps): Entry[] {
  const read = clockReader(timeZone);
  const byTime = new Map<number, number>();
  for (const { x, y } of series.points) {
    const time = read(x);
    if (!Number.isNaN(time) && typeof y === 'number' && Number.isFinite(y)) byTime.set(time, y);
  }
  return [...byTime].map(([time, sum]) => ({ time, sum })).sort((a, b) => a.time - b.time);
}

type Unit = 'day' | 'week' | 'month' | 'year';

/** The moment a day, week, month or year ends. */
function endOf(time: number, unit: Unit): number {
  if (unit === 'day' || unit === 'week') return time + (unit === 'day' ? DAY : 7 * DAY);
  const date = new Date(time);
  return Date.UTC(date.getUTCFullYear() + (unit === 'year' ? 1 : 0), date.getUTCMonth() + (unit === 'month' ? 1 : 0), date.getUTCDate());
}

/** How far apart the dates are decides what one of them stands for. */
function unitOf(entries: Entry[]): Unit {
  const steps = entries.slice(1).map(({ time }, i) => time - entries[i]!.time);
  const step = steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? DAY;
  return step >= 360 * DAY ? 'year' : step >= 28 * DAY ? 'month' : step >= 7 * DAY ? 'week' : 'day';
}

/** Writes moments of a day: 14:00, or 2 PM. The midnight that ends the day is 24:00 where the clock counts to 24. */
function createClock(entries: Entry[], locale: string) {
  const [first, last] = [entries[0]?.time ?? 0, entries.at(-1)?.time ?? 0];
  const cycle = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle;
  const isWhole = entries.every(({ time }) => time % HOUR === 0);
  const manyDays = last - first > DAY;
  const writer = (options: Intl.DateTimeFormatOptions) => {
    const [usual, atEnd] = [options, cycle === 'h23' ? { ...options, hourCycle: 'h24' as const } : options].map(
      (one) => new Intl.DateTimeFormat(locale, { ...one, timeZone: 'UTC' }),
    );
    // British English writes "Sept", all other months have three letters
    return (time: number) => (!manyDays && time === last && time > first && time % DAY === 0 ? atEnd! : usual!).format(time).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  const minute = { hour: 'numeric', minute: '2-digit' } as const;
  const clock = isWhole && (cycle === 'h12' || cycle === 'h11') ? ({ hour: 'numeric' } as const) : minute;
  return {
    full: writer(manyDays ? { month: 'short', day: 'numeric', ...clock } : clock),
    short: writer(isWhole ? { hour: 'numeric' } : minute),
  };
}

const formats: Record<Unit, Intl.DateTimeFormatOptions> = {
  day: { month: 'short', day: 'numeric' },
  week: { month: 'short', day: 'numeric' },
  month: { month: 'short' },
  year: { year: 'numeric' },
};

/** '10 AM' and '12 AM' become '10–12 AM', '0' and '2' become '0–2'. */
function shortStretch(from: string, to: string): string {
  const word = /\s\D+$/.exec(to)?.[0] ?? '';
  return `${word && from.endsWith(word) ? from.slice(0, -word.length) : from}–${to}`;
}

/**
 * The moments of the sum and the steps between them. A time is a moment, so two of them make a step. A date is a whole day,
 * week, month or year, so each one is a step of its own, and the sum begins at zero before the first.
 */
export function readSum(props: AreaOneProps) {
  const { series, locale = 'en-US' } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const entries = readEntries(props);
  const isClock = series.points.some(({ x }) => /\d[T ]\d/.test(x));
  const [first, last] = [entries[0], entries.at(-1)];
  const between = (from: string, to: string) => (from === to ? to : labels.stretch.replace('{from}', from).replace('{to}', to));
  if (!first || !last) return { moments: [] as Moment[], steps: [] as Step[], stretch: () => '', labels };

  // Every step ends at `end` and has both its ends in words
  type Piece = { end: number; sum: number; from: string; to: string; name: string };
  const start = first.time;
  let pieces: Piece[];
  if (isClock) {
    const { full, short } = createClock(entries, locale);
    pieces = entries.slice(1).map(({ time, sum }, i) => {
      const before = entries[i]!.time;
      return { end: time, sum, from: full(before), to: full(time), name: shortStretch(short(before), short(time)) };
    });
    // One time alone has nothing before it
    if (!pieces.length) pieces = [{ end: start + HOUR, sum: first.sum, from: full(start), to: full(start), name: short(start) }];
  } else {
    const unit = unitOf(entries);
    const manyYears = unit !== 'year' && new Date(last.time).getUTCFullYear() > new Date(first.time).getUTCFullYear();
    const writer = (options: Intl.DateTimeFormatOptions) => {
      const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
      // British English writes "Sept", all other months have three letters
      return (time: number) => format.format(time).replace(/\bSept\b(?!\.)/, 'Sep');
    };
    const [full, short] = [writer({ ...formats[unit], ...(manyYears && { year: 'numeric' }) }), writer(formats[unit])];
    pieces = entries.map(({ time, sum }, i) => {
      const from = i ? endOf(entries[i - 1]!.time, unit) : time;
      return { end: endOf(time, unit), sum, from: full(Math.min(from, time)), to: full(time), name: short(time) };
    });
  }

  const span = pieces.at(-1)!.end - start;
  const zero = isClock && entries.length > 1 ? first.sum : 0;
  const moments: Moment[] = [{ x: 0, sum: zero }, ...pieces.map(({ end, sum }) => ({ x: (end - start) / span, sum }))];
  const steps = pieces.map(({ sum, from, to, name }, i): Step => ({
    amount: tidy(sum - (i ? pieces[i - 1]!.sum : zero)),
    sum,
    name,
    stretch: between(from, to),
    until: labels.until.replace('{time}', to),
  }));
  return {
    moments,
    steps,
    /** The time from one step to another, both with them. A sum that does not begin at zero says 'until', for some of it came before. */
    stretch: (from: number, to: number) => (from === 0 && zero ? steps[to]!.until : between(pieces[from]!.from, pieces[to]!.to)),
    labels,
  };
}

/** 0.1 + 0.2 is not 0.30000000000000004 for a customer. */
export const tidy = (amount: number) => Number(amount.toFixed(6));

/** Writes amounts the way the reader's language does. Cents show as soon as one of the sums has some. */
export function createNumbers({ series, format = 'number', currency = 'USD', locale = 'en-US' }: AreaOneProps) {
  const isWhole = series.points.every(({ y }) => y === null || Number.isInteger(y));
  const style: Intl.NumberFormatOptions = format === 'money' ? { style: 'currency', currency } : {};
  const digits = isWhole ? { maximumFractionDigits: 0 } : format === 'money' ? {} : { maximumFractionDigits: 2 };
  const amount = new Intl.NumberFormat(locale, { ...style, ...digits });
  const signed = new Intl.NumberFormat(locale, { ...style, ...digits, signDisplay: 'exceptZero' });
  const compact = new Intl.NumberFormat(locale, { ...style, notation: 'compact', maximumSignificantDigits: 3 });
  return {
    amount: (value: number) => amount.format(value),
    signed: (value: number) => signed.format(value),
    /** For the scale: $20K. Small change keeps its cents. */
    compact: (value: number) => (Math.abs(value) < 10 && !Number.isInteger(value) ? amount : compact).format(value),
  };
}

/** The next round number above a value. */
function roundUp(value: number): number {
  if (value <= 0) return 0;
  const size = 10 ** Math.floor(Math.log10(value));
  return ([1, 1.2, 1.6, 2, 3, 4, 5, 6, 8].find((step) => step * size >= value) ?? 10) * size;
}

/** From zero to the next round number over the highest sum, and under the lowest one if that is below zero. */
export function makeScale(moments: Moment[]) {
  const sums = moments.map(({ sum }) => sum);
  const bottom = -roundUp(-Math.min(0, ...sums)) || 0;
  const highest = roundUp(Math.max(0, ...sums));
  const isFlat = highest === bottom;
  const top = isFlat ? 1 : highest;
  const y = (sum: number) => ((top - sum) / (top - bottom)) * 100;
  const marks = isFlat ? [] : bottom === 0 ? [top, top / 2] : top === 0 ? [bottom / 2, bottom] : [top, bottom];
  return { y, marks: marks.map(tidy) };
}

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
