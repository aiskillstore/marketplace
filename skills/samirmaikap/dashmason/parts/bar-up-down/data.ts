/** What the numbers say: from a customer's points to entries and words. No React in here. */

export type BarUpDownPoint = {
  /** An ISO date or time: '2026-12', '2026-12-23' or '2026-12-23T14:00'. Or a plain name, such as 'Berlin'. */
  x: string;
  /** Below zero is lost. null where there is no number, such as a month that is still to come. */
  y: number | null;
};

export type BarUpDownSeries = { name: string; points: BarUpDownPoint[] };

export type BarUpDownLabels = {
  /** Two-tone: all that was won, and all that was lost. */
  won: string;
  lost: string;
  /** There is no number for this month. */
  noData: string;
  /** Nothing to draw at all. */
  empty: string;
};

export type BarUpDownProps = {
  title: string;
  /** One series. Several are added up, such as the profit of each branch. */
  series: BarUpDownSeries | BarUpDownSeries[];
  /** The month you are on: a date, or a name. It is chosen at first. Left out: the last one that has a number. */
  now?: string;
  /** 'percent' takes 8.5 for 8.5%. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. */
  timeZone?: string;
  /** Pixels of the drawing under the words. Left out: what the design looks best at. */
  height?: number;
  labels?: Partial<BarUpDownLabels>;
};

/** One amount in three lengths. */
export type Amount = {
  /** '−$12,100.50' */
  exact: string;
  /** '−$12,101' */
  round: string;
  /** '−$12.1K' */
  brief: string;
};

/** One month, one day, or one of whatever the points are. */
export type Entry = {
  /** Short, for the drawing: 'Dec'. */
  name: string;
  /** Shorter still, for a narrow drawing: 'D'. The same as `name` where that would say too little. */
  letter: string;
  /** For the words above the drawing: 'Dec 2026'. */
  date: string;
  /** The same, and if it is the one you are on: 'Dec 2026, this month'. */
  when: string;
  /** A missing number is zero. */
  value: number;
  hasNumber: boolean;
  /** From 1 for the best ones to 4 for the small ones. Decides how deep the blue is. */
  tone: 1 | 2 | 3 | 4;
  amount: Amount;
  spoken: string;
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const defaultLabels: BarUpDownLabels = { won: 'Won', lost: 'Lost', noData: 'No data', empty: 'No numbers yet' };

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

type Unit = 'hour' | 'day' | 'week' | 'month' | 'year';

const formats: Record<Unit, { full: Intl.DateTimeFormatOptions; spoken: Intl.DateTimeFormatOptions }> = {
  hour: { full: { weekday: 'short', hour: 'numeric', minute: '2-digit' }, spoken: { weekday: 'long', hour: 'numeric', minute: '2-digit' } },
  day: { full: { weekday: 'short', month: 'short', day: 'numeric' }, spoken: { weekday: 'long', month: 'long', day: 'numeric' } },
  week: { full: { month: 'short', day: 'numeric' }, spoken: { month: 'long', day: 'numeric' } },
  month: { full: { month: 'short', year: 'numeric' }, spoken: { month: 'long', year: 'numeric' } },
  year: { full: { year: 'numeric' }, spoken: { year: 'numeric' } },
};

/** How far apart the points are decides how their dates are written. */
function createCalendar(times: number[], isMonth: boolean, locale: string) {
  const steps = times.slice(1).map((time, i) => time - times[i]!);
  const step = steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? (isMonth ? 30 * DAY : DAY);
  const unit = step >= 360 * DAY ? 'year' : step >= 28 * DAY ? 'month' : step >= 7 * DAY ? 'week' : step >= DAY ? 'day' : 'hour';
  const isLong = times.at(-1)! - times[0]! > 14 * DAY;
  const short: Record<Unit, Intl.DateTimeFormatOptions> = {
    hour: { hour: 'numeric' },
    // Thirty days in a small drawing: the words above say the month
    day: isLong ? { day: 'numeric' } : { weekday: 'short' },
    week: { month: 'short', day: 'numeric' },
    month: { month: 'short' },
    year: { year: 'numeric' },
  };
  const writer = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return (time: number) => format.format(time).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  const full = writer(formats[unit].full);
  return {
    short: writer(short[unit]),
    letter: writer(unit === 'month' ? { month: 'narrow' } : unit === 'day' && !isLong ? { weekday: 'narrow' } : short[unit]),
    full,
    spoken: writer(formats[unit].spoken),
    /** Is this moment inside the month that begins at `start`? */
    holds: (start: number, moment: number) => (unit === 'hour' || unit === 'week' ? moment - start < step : full(moment) === full(start)),
    /** 'today' or 'this month', in the language of the reader. */
    thisOne: new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, unit),
  };
}

/** Writes amounts the way the reader's language does. Where all are whole, no cents are written. */
function createWriter({ format = 'number', currency = 'USD', locale = 'en-US' }: BarUpDownProps, values: number[]) {
  const largest = Math.max(0, ...values.map(Math.abs));
  const isWhole = values.every(Number.isInteger);
  const style: Intl.NumberFormatOptions =
    format === 'money' ? { style: 'currency', currency } : format === 'percent' ? { style: 'percent' } : {};
  const scale = format === 'percent' ? 100 : 1;
  const writer = (options: Intl.NumberFormatOptions) => {
    const write = new Intl.NumberFormat(locale, { ...style, ...options });
    // A real minus sign is as wide as a digit
    return (value: number) => write.format(value / scale).replace('-', '−');
  };
  const exact: Intl.NumberFormatOptions = format === 'money' ? (isWhole ? { maximumFractionDigits: 0 } : {}) : { maximumFractionDigits: format === 'percent' ? 1 : 2 };
  const all = {
    exact: writer(exact),
    round: writer(largest >= 100 && format !== 'percent' ? { maximumFractionDigits: 0 } : exact),
    brief: writer({ notation: 'compact', maximumSignificantDigits: 3 }),
  };
  return (value: number): Amount => ({ exact: all.exact(value), round: all.round(value), brief: all.brief(value) });
}

/** The sum of the numbers that are there, or null if there is none. Rounded, so that 0.1 + 0.2 is 0.3. */
function add(values: (number | null)[]) {
  const numbers = values.filter((value) => value !== null);
  return numbers.length ? Number(numbers.reduce((sum, value) => sum + value, 0).toFixed(6)) : null;
}

/** The larger the win, the deeper its blue, measured against the best one. */
const toneOf = (value: number, best: number) => (value > 0.68 * best ? 1 : value > 0.4 * best ? 2 : value > 0.135 * best ? 3 : 4);

/** Turns the points into entries, in order of time or, with plain names, in your order. */
export function readEntries(props: BarUpDownProps) {
  const { now, locale = 'en-US', timeZone = 'UTC' } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const all = [props.series].flat();

  const names = all.flatMap(({ points }) => points.map(({ x }) => x));
  const hasDates = names.length > 0 && names.every(isDate);
  const read = clockReader(timeZone);
  const keyOf = (x: string) => (hasDates ? read(x) : x);
  const tables = all.map(({ points }) => new Map(points.map(({ x, y }) => [keyOf(x), Number.isFinite(y) ? y : null])));
  const found = [...new Set(tables.flatMap((table) => [...table.keys()]))].filter((key) => !Number.isNaN(key));
  const times = found.filter((key) => typeof key === 'number').sort((a, b) => a - b);
  const keys = hasDates ? times : found;
  const calendar = times.length ? createCalendar(times, names.every((x) => x.trim().length === 7), locale) : undefined;

  const values = keys.map((key) => add(tables.map((table) => table.get(key) ?? null)));
  const known = values.filter((value) => value !== null);
  const write = createWriter(props, known);
  const best = Math.max(0, ...known);

  const current = now === undefined ? -1 : keyOf(now);
  // A month is the one you are on until the next month begins
  const at = typeof current === 'number' ? keys.reduce<number>((last, key, i) => (Number(key) <= current ? i : last), -1) : keys.indexOf(current);

  const entries = keys.map((key, i): Entry => {
    const value = values[i]!;
    const today = i === at && typeof key === 'number' && calendar!.holds(key, Number(current)) ? `, ${calendar!.thisOne}` : '';
    const [name, letter, date, spoken] = typeof key === 'number' ? [calendar!.short(key), calendar!.letter(key), calendar!.full(key), calendar!.spoken(key)] : [key, key, key, key];
    const amount = value === null ? { exact: labels.noData, round: '–', brief: '–' } : write(value);
    return { name, letter, date, when: date + today, value: value ?? 0, hasNumber: value !== null, tone: toneOf(value ?? 0, best), amount, spoken: `${spoken}${today}, ${amount.exact}` };
  });
  const sumOf = (side: 1 | -1) => write(add(known.map((value) => (value * side > 0 ? value : 0))) ?? 0);

  return {
    entries,
    hasDates,
    /** The best and the worst one, both counted from zero. */
    best,
    worst: Math.max(0, ...known.map((value) => -value)),
    won: { label: labels.won, ...sumOf(1) },
    lost: { label: labels.lost, ...sumOf(-1) },
    empty: labels.empty,
    /** The one that is chosen at first: the one you are on, or the last one with a number. */
    home: at >= 0 ? at : Math.max(0, entries.map(({ hasNumber }) => hasNumber).lastIndexOf(true)),
  };
}
