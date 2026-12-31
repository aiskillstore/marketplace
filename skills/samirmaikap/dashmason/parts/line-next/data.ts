/** What the numbers say: from a customer's points to times, amounts and words. No React in here. */

export type LinePoint = {
  /** ISO date or time: '2026-12', '2026-12-23', '2026-12-23T14:00' or '2026-12-23T14:00:00Z'. */
  x: string;
  /** null: not known. The point is left out. */
  y: number | null;
};

export type ExpectedPoint = LinePoint & {
  /** The least and the most it can become. Left out: the same as `y`. */
  low?: number;
  high?: number;
};

export type LineSeries = { name: string; points: LinePoint[] };

export type LineNextLabels = {
  /** The two parts of the drawing. */
  happened: string;
  expected: string;
  /** Under the amount. {time} is a month, a day, an hour. */
  happenedIn: string;
  likelyIn: string;
  /** Both ends of what is possible, after `likelyIn` in Slots. */
  range: string;
  /** Beside the amount in Soft, Sheet and Two-tone: for a time to come, and for one that is over. */
  atMost: string;
  atLeast: string;
  change: string;
  /** In place of the time before the first one. */
  before: string;
  /** No amounts at all. */
  empty: string;
  /** Heads of the table for screen readers, beside `happened`, `atLeast` and `atMost`. */
  time: string;
  likely: string;
  /** Read out before the buttons of Slots. */
  buttons: string;
};

export type LineNextProps = {
  title: string;
  /** What happened. The name says what is counted. */
  series: LineSeries;
  /** What is expected after that: the likely amount, between the least and the most. */
  expected: { points: ExpectedPoint[] };
  /** 'percent' takes 82 for 82%. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. */
  timeZone?: string;
  /** Pixels: of the whole card in Slots, else of the drawing. Left out: what the design looks best at. */
  height?: number;
  labels?: Partial<LineNextLabels>;
};

type Unit = 'hour' | 'day' | 'week' | 'month' | 'year';

const before: Record<Unit, string> = { hour: 'at', day: 'on', week: 'in the week of', month: 'in', year: 'in' };

/** The words fit the times: 'likely in December', 'likely on December 24', 'likely at 14:00'. */
function defaultLabels(unit: Unit): LineNextLabels {
  return {
    happened: 'Happened',
    expected: 'Expected',
    happenedIn: `happened ${before[unit]} {time}`,
    likelyIn: `likely ${before[unit]} {time}`,
    range: '{low} to {high}',
    atMost: 'At most',
    atLeast: 'At least',
    change: 'Change',
    before: 'Before',
    empty: 'No figures yet',
    time: 'Time',
    likely: 'Likely',
    buttons: `{title}, one button for each ${unit}`,
  };
}

/** One time in the chart. For a time that is over, `low` and `high` are the amount itself. */
export type Moment = {
  amount: number;
  low: number;
  high: number;
  isNext: boolean;
  /** 'Dec' under the drawing, 'December' everywhere else. */
  name: string;
  full: string;
};

const DAY = 86_400_000;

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

/** In order of time, one point for each time. Points without a number or a readable time are left out. */
function readPoints(points: ExpectedPoint[], read: (iso: string) => number) {
  const byTime = new Map<number, { time: number; amount: number; low: number; high: number }>();
  for (const { x, y, low, high } of points) {
    const time = read(x);
    if (Number.isNaN(time) || typeof y !== 'number' || !Number.isFinite(y)) continue;
    const ends = [y, low ?? y, high ?? y].filter(Number.isFinite);
    byTime.set(time, { time, amount: y, low: Math.min(...ends), high: Math.max(...ends) });
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

/** How far apart the dates are decides what one of them stands for. */
function unitOf(times: number[]): Unit {
  const steps = times.slice(1).map((time, i) => time - times[i]!);
  const step = steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? DAY;
  return step >= 360 * DAY ? 'year' : step >= 28 * DAY ? 'month' : step >= 7 * DAY ? 'week' : 'day';
}

const formats: Record<Unit, [short: Intl.DateTimeFormatOptions, full: Intl.DateTimeFormatOptions]> = {
  hour: [{ hour: 'numeric', minute: '2-digit' }, { hour: 'numeric', minute: '2-digit' }],
  day: [{ month: 'short', day: 'numeric' }, { month: 'long', day: 'numeric' }],
  week: [{ month: 'short', day: 'numeric' }, { month: 'long', day: 'numeric' }],
  month: [{ month: 'short' }, { month: 'long' }],
  year: [{ year: 'numeric' }, { year: 'numeric' }],
};

/** Writes each time short and in full. Where two of them would read the same, the full one gets its year or its day. */
function writeTimes(times: number[], unit: Unit, locale: string): { name: string; full: string }[] {
  const writer = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return times.map((time) => format.format(time).replace(/\bSept\b(?!\.)/, 'Sep'));
  };
  const [shortest, long] = formats[unit];
  const names = writer(shortest);
  const usual = writer(long);
  const isUnique = new Set(usual).size === usual.length;
  const full = isUnique ? usual : writer({ ...long, ...(unit === 'hour' ? { month: 'short', day: 'numeric' } : { year: 'numeric' }) });
  return names.map((name, i) => ({ name, full: full[i]! }));
}

/** All times in order: first what happened, then what is expected. */
export function readMoments(props: LineNextProps) {
  const { series, expected, locale = 'en-US', timeZone = 'UTC' } = props;
  const read = clockReader(timeZone);
  const past = readPoints(series.points, read);
  // What has happened by now is no longer expected
  const next = readPoints(expected.points, read).filter(({ time }) => !past.length || time > past.at(-1)!.time);
  const all = [...past, ...next];
  const times = all.map(({ time }) => time);
  const isClock = [...series.points, ...expected.points].some(({ x }) => /\d[T ]\d/.test(x));
  // One date alone does not say what it stands for. Written without a day it is a month, or a year
  const [only] = [...series.points, ...expected.points].filter(({ x }) => read(x) === times[0]);
  const unit = isClock ? 'hour' : times.length > 1 ? unitOf(times) : /^\d{4}$/.test(only?.x ?? '') ? 'year' : /^\d{4}-\d\d$/.test(only?.x ?? '') ? 'month' : 'day';
  const words = writeTimes(times, unit, locale);
  const moments = all.map(({ amount, low, high }, i): Moment => {
    const isNext = i >= past.length;
    return { amount, low: isNext ? low : amount, high: isNext ? high : amount, isNext, ...words[i]! };
  });
  return {
    moments,
    /** How many of them have happened, and the one the card shows at rest: the first one to come. */
    past: past.length,
    rest: Math.max(0, next.length ? past.length : past.length - 1),
    labels: { ...defaultLabels(unit), ...props.labels },
  };
}

export type Reading = ReturnType<typeof readMoments>;

/** Writes amounts the way the reader's language does. Cents show as soon as one of the amounts has some. */
export function createNumbers({ series, expected, format = 'number', currency = 'USD', locale = 'en-US' }: LineNextProps) {
  const all = [...series.points.map(({ y }) => y), ...expected.points.flatMap(({ y, low, high }) => [y, low, high])];
  const isWhole = all.every((amount) => amount === null || amount === undefined || Number.isInteger(amount));
  const style: Intl.NumberFormatOptions = format === 'money' ? { style: 'currency', currency } : format === 'percent' ? { style: 'percent' } : {};
  const digits = isWhole ? { maximumFractionDigits: 0 } : format === 'money' ? {} : { maximumFractionDigits: format === 'percent' ? 1 : 2 };
  const scale = format === 'percent' ? 100 : 1;
  const amount = new Intl.NumberFormat(locale, { ...style, ...digits });
  // The difference of two percentages is not a percentage
  const signed = new Intl.NumberFormat(locale, { ...(format === 'money' && style), ...digits, signDisplay: 'exceptZero' });
  const compact = new Intl.NumberFormat(locale, { ...style, notation: 'compact', maximumSignificantDigits: 3 });
  return {
    amount: (value: number) => amount.format(value / scale),
    signed: (value: number) => signed.format(Number(value.toFixed(6))),
    /** For the scale and for small places: $500K. */
    compact: (value: number) => compact.format(value / scale),
  };
}

export type Numbers = ReturnType<typeof createNumbers>;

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

export const longest = (texts: string[]) => texts.reduce((a, b) => (b.length > a.length ? b : a), '');

/** The names from the last one back that have room, and always the chosen one. `half`: half the room of a name, `at`: where its middle stands. */
export function namesWithRoom(count: number, chosen: number, at: (i: number) => number, half: (i: number) => number): number[] {
  const touches = (i: number, k: number) => Math.abs(at(i) - at(k)) < half(i) + half(k);
  const free: number[] = [];
  for (let i = count - 1; i >= 0; i--) if (i !== chosen && !touches(i, chosen) && (!free.length || !touches(i, free.at(-1)!))) free.push(i);
  return [...free, chosen];
}
