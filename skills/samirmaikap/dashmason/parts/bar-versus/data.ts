/** What the numbers say: from a customer's points to pairs of bars and words. No React in here. */

export type BarPoint = {
  /** An ISO date or time: '2026-12', '2026-12-23' or '2026-12-23T14:00'. Or a plain name, such as 'Chair'. */
  x: string;
  /** null where there is no number. */
  y: number | null;
};

export type BarSeries = { name: string; points: BarPoint[] };

export type BarVersusLabels = {
  /** What the change says. {change} is a percentage, {previous} the name of the period before, as in 'last week' or 'November'. */
  up: string;
  down: string;
  same: string;
  /** How far two percentages are apart. */
  points: string;
  /** All bars together. */
  total: string;
  /** From the first to the last date. */
  range: string;
  /** There is no number for this bar. */
  noData: string;
  /** Nothing to draw at all. */
  empty: string;
};

export type BarVersusProps = {
  title: string;
  /** The period you are in, such as { name: 'This week', points }. */
  series: BarSeries;
  /** The one it is compared with, such as { name: 'Last week', points }. Its first date belongs to the first date of `series`, and so on. */
  previous: BarSeries;
  /** The bar you are on: a date, or the name of a bar. Left out: the last bar that has a number. */
  now?: string;
  /** 'percent' takes 82 for 82%. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. */
  timeZone?: string;
  /** Pixels of the drawing, with the names in it. Left out: what the design looks best at. */
  height?: number;
  labels?: Partial<BarVersusLabels>;
};

/** What the card says about one bar, or about all of them. */
export type Reading = {
  amount: string;
  amountBefore: string;
  /** 'Up 4.3% on last week', or nothing where one of the two is missing. */
  change: string;
  /** Up is 1, down is -1. */
  way: number;
  when: string;
};

export type Bar = Reading & {
  /** Short, for the drawing: 'Sun'. */
  name: string;
  /** Never below zero, for a bar cannot be. A missing number is zero too. */
  value: number;
  valueBefore: number;
  /** How much more it is than before, or how much less. */
  more: number;
  /** Are both numbers there? */
  isCompared: boolean;
  /** For the drawing: '$18,421'. */
  short: string;
  shortBefore: string;
  /** '+$1,578'. */
  moreShort: string;
  /** For a narrow column, long and short: '+9.4%' and '+9%'. */
  steps: [string, string];
  spoken: string;
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const defaultLabels: BarVersusLabels = {
  up: 'Up {change} on {previous}',
  down: 'Down {change} on {previous}',
  same: 'The same as {previous}',
  points: '{change} points',
  total: 'Total',
  range: '{from} to {to}',
  noData: 'No data',
  empty: 'No numbers yet',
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
    /** For the first and the last date: the weekdays stand at the bars already. */
    edge: unit === 'day' ? writer(formats.week.full) : full,
    spoken: writer(formats[unit].spoken),
    /** Is this moment inside the bar that begins at `start`? */
    holds: (start: number, moment: number) => (unit === 'hour' || unit === 'week' ? moment - start < step : full(moment) === full(start)),
    /** 'today' or 'this month', in the language of the reader. */
    thisOne: new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, unit),
  };
}

/** Writes values the way the reader's language does. */
function createNumbers({ format = 'number', currency = 'USD', locale = 'en-US' }: BarVersusProps, best: number) {
  const style: Intl.NumberFormatOptions = format === 'money' ? { style: 'currency', currency } : format === 'percent' ? { style: 'percent' } : {};
  const writer = (options: Intl.NumberFormatOptions, kind = style) => {
    const write = new Intl.NumberFormat(locale, { ...kind, ...options });
    return (amount: number) => write.format(kind.style === 'percent' ? amount / 100 : amount);
  };
  const digits = format === 'money' ? {} : { maximumFractionDigits: format === 'percent' ? 1 : 2 };
  const value = writer(digits);
  // In the drawing: whole ones, and from a million on in short
  const short = (sign: Intl.NumberFormatOptions) => {
    const [large, whole, small] = [writer({ ...sign, notation: 'compact', maximumSignificantDigits: 4 }), writer({ ...sign, maximumFractionDigits: 0 }), writer({ ...sign, ...digits })];
    return (amount: number) => (Math.abs(amount) >= 999_999.5 ? large : best >= 1000 ? whole : small)(amount);
  };
  const signed: Intl.NumberFormatOptions = { signDisplay: 'exceptZero' };
  const withMinus = (write: (amount: number) => string) => (amount: number) => write(amount).replace('-', '−');
  const part = (count: number, sign: Intl.NumberFormatOptions = {}) => writer({ ...sign, minimumFractionDigits: count, maximumFractionDigits: count }, { style: 'percent' });
  return {
    value,
    short: short({}),
    moreShort: withMinus(short(signed)),
    /** A share of the amount before, in percent. A whole hundred or more needs no decimals. */
    share: (amount: number) => part(amount < 99.95 ? 1 : 0)(amount),
    shares: (amount: number): [string, string] => [withMinus(part(Math.abs(amount) < 99.95 ? 1 : 0, signed))(amount), withMinus(part(0, signed))(amount)],
    tiny: withMinus(writer({ ...signed, notation: 'compact', maximumSignificantDigits: 3 })),
    tinier: withMinus(writer({ ...signed, notation: 'compact', maximumSignificantDigits: 2 })),
    /** How far two percentages are apart. */
    plain: writer({ maximumFractionDigits: 1 }, {}),
    plainSigned: withMinus(writer({ ...signed, maximumFractionDigits: 1 }, {})),
  };
}

const sum = (values: number[]) => values.reduce((sum, value) => sum + value, 0);
/** Without the crumbs of adding up: 0.1 + 0.2. */
const clean = (value: number) => Number(value.toPrecision(12));

const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (all, name: string) => words[name] ?? all);

/** Lays the first date of the period before on the first one of this period, and the others behind it. */
function shiftOf(first: number | undefined, before: number | undefined, isMonth: boolean) {
  if (first === undefined || before === undefined) return (time: number) => time;
  if (!isMonth) return (time: number) => time + first - before;
  // Months are not all as long, so they are counted
  const monthOf = (time: number) => new Date(time).getUTCFullYear() * 12 + new Date(time).getUTCMonth();
  return (time: number) => Date.UTC(2000, monthOf(time) + monthOf(first) - monthOf(before) - 24_000);
}

/** Turns the points of both periods into pairs, in order of time or, with plain names, in your order. */
export function readBars(props: BarVersusProps) {
  const { now, format, series, previous, locale = 'en-US', timeZone = 'UTC' } = props;
  const labels = { ...defaultLabels, ...(format === 'percent' && { total: 'Average' }), ...props.labels };

  const names = [series, previous].flatMap(({ points }) => points.map(({ x }) => x));
  const hasDates = names.length > 0 && names.every(isDate);
  const isMonth = names.every((x) => x.trim().length === 7);
  const read = clockReader(timeZone);
  const keyOf = (x: string) => (hasDates ? read(x) : x);
  const firstOf = ({ points }: BarSeries) => {
    const times = points.map(({ x }) => read(x)).filter((time) => !Number.isNaN(time));
    return times.length ? Math.min(...times) : undefined;
  };
  const shift = hasDates ? shiftOf(firstOf(series), firstOf(previous), isMonth) : undefined;
  const tableOf = ({ points }: BarSeries, move?: (time: number) => number) =>
    new Map(points.map(({ x, y }) => [move ? move(read(x)) : keyOf(x), y !== null && Number.isFinite(y) ? y : null]));
  const [table, before] = [tableOf(series), tableOf(previous, shift)];
  const keys = [...new Set([...table.keys(), ...before.keys()])].filter((key) => !Number.isNaN(key));
  const times = keys.filter((key) => typeof key === 'number').sort((a, b) => a - b);
  const calendar = times.length ? createCalendar(times, isMonth, locale) : undefined;
  const rows = (hasDates ? times : keys).map((key) => ({ key, value: table.get(key) ?? null, last: before.get(key) ?? null }));

  const best = Math.max(0, ...rows.flatMap(({ value, last }) => [value ?? 0, last ?? 0]));
  const numbers = createNumbers(props, best);
  const write = (value: number | null) => (value === null ? labels.noData : numbers.value(value));
  const small = (text: string) => text.charAt(0).toLocaleLowerCase(locale) + text.slice(1);
  // 'Last week' is small inside a sentence, 'November' is not
  const name = /^(last|previous|prior|same|the|yesterday|today|this)\b/i.test(previous.name) ? small(previous.name) : previous.name;

  /** What the two amounts say about each other. */
  const compare = (value: number | null, last: number | null) => {
    if (value === null || last === null) return { change: '', way: 0, more: 0, moreShort: '', steps: ['', ''] as [string, string] };
    const more = clean(value - last);
    const share = last > 0 && value >= 0 ? (value / last - 1) * 100 : 0;
    // In percent where there is something to compare with, otherwise as an amount
    const hasShare = Math.abs(share) >= 0.05;
    const change = format === 'percent' ? fill(labels.points, { change: numbers.plain(Math.abs(more)) }) : hasShare ? numbers.share(Math.abs(share)) : numbers.value(Math.abs(more));
    const steps: [string, string] = format === 'percent' ? [numbers.plainSigned(more), numbers.plainSigned(more)] : hasShare || !more ? numbers.shares(share) : [numbers.tiny(more), numbers.tinier(more)];
    return {
      change: fill(more > 0 ? labels.up : more < 0 ? labels.down : labels.same, { change, previous: name }),
      way: Math.sign(more),
      more,
      moreShort: format === 'percent' ? numbers.plainSigned(more) : numbers.moreShort(more),
      steps,
    };
  };

  const last = rows.reduce((last, { value }, i) => (value === null ? last : i), -1);
  const current = now === undefined ? -1 : keyOf(now);
  // A bar for a month is the one you are on until the next month begins
  const found = typeof current === 'number' ? rows.reduce((last, { key }, i) => (Number(key) <= current ? i : last), -1) : rows.findIndex(({ key }) => key === current);

  const bars = rows.map(({ key, value, last }, i): Bar => {
    const isNow = i === found && typeof key === 'number' && calendar!.holds(key, Number(current));
    const today = isNow ? `, ${calendar!.thisOne}` : '';
    const [short, when, spoken] = typeof key === 'number' ? [calendar!.short(key), calendar!.full(key), calendar!.spoken(key)] : [key, key, key];
    const compared = compare(value, last);
    return {
      ...compared,
      name: short,
      when: when + today,
      amount: write(value),
      amountBefore: write(last),
      short: value === null ? '' : numbers.short(value),
      shortBefore: last === null ? '' : numbers.short(last),
      spoken: [`${spoken}${today}`, write(value), `${name} ${write(last)}`, compared.change && small(compared.change)].filter(Boolean).join(', '),
      value: Math.max(0, value ?? 0),
      valueBefore: Math.max(0, last ?? 0),
      isCompared: value !== null && last !== null,
    };
  });

  // While a week is still running it is compared with the same days of the week before
  const done = rows.filter(({ value }) => value !== null);
  const known = (values: (number | null)[]) => values.filter((value) => value !== null);
  // Percentages have no sum
  const together = (values: number[]) => (values.length ? clean(sum(values) / (format === 'percent' ? values.length : 1)) : null);
  const [all, allBefore] = [together(known(done.map(({ value }) => value))), together(known((done.length ? done : rows).map(({ last }) => last)))];
  const [from, to] = [times[0], times.at(-1)];
  const range = calendar && from !== undefined && to !== undefined ? fill(labels.range, { from: calendar.edge(from), to: calendar.edge(to) }) : '';
  const { change, way } = compare(all, allBefore);
  const total: Reading = {
    amount: write(all),
    amountBefore: write(allBefore),
    change,
    way,
    when: !range ? labels.total : format === 'percent' ? `${labels.total}, ${range}` : from === to ? bars[0]!.when : range,
  };

  return {
    bars,
    total,
    /** The names of the two periods. */
    names: { now: series.name, before: previous.name },
    hasDates,
    /** The bar that is lit when nobody points at another one. */
    rest: found >= 0 ? found : last >= 0 ? last : rows.length - 1,
    best,
    empty: labels.empty,
  };
}
