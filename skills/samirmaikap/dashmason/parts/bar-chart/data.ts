/** What the numbers say: from a customer's points to bars and words. No React in here. */

export type BarPoint = {
  /** An ISO date or time: '2026-12', '2026-12-23' or '2026-12-23T14:00'. Or a plain name, such as 'Chair'. */
  x: string;
  /** null where there is no number. */
  y: number | null;
};

export type BarSeries = { name: string; points: BarPoint[] };

export type BarLabels = {
  /** All bars together. */
  total: string;
  /** From the first to the last date. */
  range: string;
  /** There is no number for this bar. */
  noData: string;
  /** Nothing to draw at all. */
  empty: string;
  /** The series a design has no colour left for, taken together. */
  other: string;
  /** Rainbow: which bar goes all the way round. */
  fullQuarter: string;
  /** Seeds: what one dot stands for. */
  dot: string;
};

export type BarChartProps = {
  title: string;
  /** One series, or several that lie on each other in one bar, such as sales channels. */
  series: BarSeries | BarSeries[];
  /** The bar you are on: a date, or the name of a bar. Left out: the last bar that has a number. */
  now?: string;
  /** 'percent' takes 82 for 82%. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. */
  timeZone?: string;
  /** Pixels of the drawing, with the names under it. Left out: what the design looks best at. */
  height?: number;
  labels?: Partial<BarLabels>;
};

/** What the card says about one bar, or about all of them. */
export type Reading = { amount: string; when: string; parts: string[] };

export type Bar = Reading & {
  /** Short, for the drawing: 'Sun'. */
  name: string;
  /** Never below zero, for a bar cannot be. A missing number is zero too. */
  value: number;
  parts: string[];
  /** The value of each series, from the bottom up. */
  layers: number[];
  hasNumber: boolean;
  /** For a scale with little room: '$18.4K'. */
  short: string;
  spoken: string;
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const defaultLabels: BarLabels = {
  total: 'Total',
  range: '{from} to {to}',
  noData: 'No data',
  empty: 'No numbers yet',
  other: 'Other',
  fullQuarter: 'A full quarter is {name}',
  dot: '1 dot is {amount}',
};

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

/** How far apart the bars are decides how their dates are written. */
function createCalendar(times: number[], isMonth: boolean, locale: string) {
  const steps = times.slice(1).map((time, i) => time - times[i]!);
  const step = steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? (isMonth ? 30 * DAY : DAY);
  const unit = step >= 360 * DAY ? 'year' : step >= 28 * DAY ? 'month' : step >= 7 * DAY ? 'week' : step >= DAY ? 'day' : 'hour';
  const isLong = times.at(-1)! - times[0]! > 14 * DAY;
  const short: Record<Unit, Intl.DateTimeFormatOptions> = {
    hour: { hour: 'numeric' },
    day: isLong ? { month: 'short', day: 'numeric' } : { weekday: 'short' },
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
    full,
    /** For the first and the last date: the weekdays stand under the bars already. */
    edge: unit === 'day' ? writer(formats.week.full) : full,
    spoken: writer(formats[unit].spoken),
    /** Is this moment inside the bar that begins at `start`? */
    holds: (start: number, moment: number) => (unit === 'hour' || unit === 'week' ? moment - start < step : full(moment) === full(start)),
    /** 'today' or 'this month', in the language of the reader. */
    thisOne: new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, unit),
  };
}

/** Writes values the way the reader's language does. */
export function createNumbers({ format = 'number', currency = 'USD', locale = 'en-US' }: BarChartProps) {
  const style: Intl.NumberFormatOptions =
    format === 'money' ? { style: 'currency', currency } : format === 'percent' ? { style: 'percent' } : {};
  const scale = format === 'percent' ? 100 : 1;
  const writer = (options: Intl.NumberFormatOptions) => {
    const write = new Intl.NumberFormat(locale, { ...style, ...options });
    return (amount: number) => write.format(amount / scale);
  };
  return {
    value: writer(format === 'money' ? {} : { maximumFractionDigits: format === 'percent' ? 1 : 2 }),
    compact: writer({ notation: 'compact', maximumSignificantDigits: 3 }),
    /** Without cents: $500. */
    round: writer({ maximumFractionDigits: 0 }),
  };
}

const known = (values: (number | null)[]) => values.filter((value) => value !== null);

/** The sum of the numbers that are there, or null if there is none. */
function add(values: (number | null)[]) {
  const numbers = known(values);
  return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) : null;
}

const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (all, name: string) => words[name] ?? all);

/** Turns the points into bars, in order of time or, with plain names, in your order. A design that has colours for `most` series takes the others together. */
export function readBars(props: BarChartProps, most: number) {
  const { now, format, locale = 'en-US', timeZone = 'UTC' } = props;
  const labels = { ...defaultLabels, ...(format === 'percent' && { total: 'Average' }), ...props.labels };
  const numbers = createNumbers(props);
  const all = [props.series].flat();

  const names = all.flatMap(({ points }) => points.map(({ x }) => x));
  const hasDates = names.length > 0 && names.every(isDate);
  const read = clockReader(timeZone);
  const keyOf = (x: string) => (hasDates ? read(x) : x);
  const tables = all.map(({ points }) => new Map(points.map(({ x, y }) => [keyOf(x), Number.isFinite(y) ? y : null])));
  const keys = [...new Set(tables.flatMap((table) => [...table.keys()]))].filter((key) => !Number.isNaN(key));
  const times = keys.filter((key) => typeof key === 'number').sort((a, b) => a - b);
  const calendar = times.length ? createCalendar(times, names.every((x) => x.trim().length === 7), locale) : undefined;

  const groups = all.slice(0, most).map(({ name }, i) => {
    const isRest = i === most - 1 && all.length > most;
    return { name: isRest ? labels.other : name, tables: isRest ? tables.slice(i) : [tables[i]!] };
  });
  const rows = (hasDates ? times : keys).map((key) => ({
    key,
    layers: groups.map(({ tables }) => add(tables.map((table) => table.get(key) ?? null))),
  }));

  const last = rows.reduce((last, { layers }, i) => (known(layers).length ? i : last), -1);
  const current = now === undefined ? -1 : keyOf(now);
  // A bar for a month is the one you are on until the next month begins
  const found = typeof current === 'number' ? rows.reduce((last, { key }, i) => (Number(key) <= current ? i : last), -1) : rows.findIndex(({ key }) => key === current);

  const write = (value: number | null) => (value === null ? labels.noData : numbers.value(value));
  const bars = rows.map(({ key, layers }, i): Bar => {
    const value = add(layers);
    const isNow = i === found && typeof key === 'number' && calendar!.holds(key, Number(current));
    const today = isNow ? `, ${calendar!.thisOne}` : '';
    const [name, when, spoken] = typeof key === 'number' ? [calendar!.short(key), calendar!.full(key), calendar!.spoken(key)] : [key, key, key];
    const parts = layers.map(write);
    const details = groups.length > 1 ? `: ${groups.map((group, i) => `${group.name} ${parts[i]}`).join(', ')}` : '';
    return {
      name,
      when: when + today,
      amount: write(value),
      short: value === null ? '' : numbers.compact(value),
      spoken: `${spoken}${today}, ${write(value)}${details}`,
      value: Math.max(0, value ?? 0),
      layers: layers.map((layer) => Math.max(0, layer ?? 0)),
      parts,
      hasNumber: value !== null,
    };
  });

  // Percentages have no sum
  const together = (values: (number | null)[]) => {
    const sum = add(values);
    return write(format === 'percent' && sum !== null ? sum / known(values).length : sum);
  };
  const [from, to] = [times[0], times.at(-1)];
  const range = calendar && from !== undefined && to !== undefined ? fill(labels.range, { from: calendar.edge(from), to: calendar.edge(to) }) : '';
  const total: Reading = {
    amount: together(rows.map(({ layers }) => add(layers))),
    when: !range ? labels.total : format === 'percent' ? `${labels.total}, ${range}` : from === to ? bars[0]!.when : range,
    parts: groups.map((_, i) => together(rows.map(({ layers }) => layers[i]!))),
  };

  return {
    bars,
    total,
    /** From the first to the last date. Plain names have none. */
    range: range && from === to ? bars[0]!.when : range,
    parts: groups.map(({ name }) => name),
    hasDates,
    /** The bar that is lit when nobody points at another one. */
    rest: found >= 0 ? found : last >= 0 ? last : rows.length - 1,
    best: Math.max(0, ...bars.map(({ value }) => value)),
    numbers,
    say: (label: 'total' | 'noData' | 'empty' | 'fullQuarter' | 'dot', words: Record<string, string> = {}) => fill(labels[label], words),
  };
}
