/** What the numbers say: from a customer's months to twelve places, sums, amounts and words. No drawing in here. */

export type LinePoint = {
  /** Any day of the month: '2026-11' or '2026-11-01'. */
  x: string;
  /** null: there is no number for this month. */
  y: number | null;
};

export type LineSeries = { name: string; points: LinePoint[] };

export const defaultLabels = {
  /** A month that is not over. */
  soFar: '{month} so far',
  /** The same in a drawing, beside the short name of the month. */
  mark: 'so far',
  /** Three months. */
  range: '{from} to {to}',
  /** Three months that are not over. */
  until: '{from} until now',
  /** The number of `compareWith`. */
  last: '{amount} last year',
  /** Only Soft, Sheet and Two-tone set the two years against each other. */
  more: '{amount} more than last year',
  less: '{amount} less than last year',
  same: 'The same as last year',
  /** From eleven times as much on. */
  times: '{amount} times as much as last year',
  /** The difference of two percentages. */
  points: '{amount} points',
  /** There is no number for this month. */
  noData: 'No number',
  /** Nothing to draw at all. */
  empty: 'No numbers yet',
  wait: 'The first month opens the year.',
  /** The head of the first column in the table for screen readers, and the name of the slider. */
  time: 'Month',
};

export type LineYearLabels = typeof defaultLabels;

export type LineYearProps = {
  title: string;
  /** One number for each month. The year begins with the first month that is given. */
  series: LineSeries;
  /** The same months of the year before. */
  compareWith?: LineSeries;
  /** The day it is, such as '2026-12-19'. Its month is not over, so it is pale. Later months are left out. */
  now?: string;
  /** 'percent' takes 82 for 82%. Three months then show their average instead of their sum. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** For times that end in Z or an offset: the zone that decides which month they are in. */
  timeZone?: string;
  /** The chosen month, such as '2026-11'. Where three months are chosen together, any one of them. Left out: the chart keeps it by itself. */
  selected?: string;
  /** The one that is chosen first. */
  defaultSelected?: string;
  /** Gets the chosen month, or the first of the three: '2026-10'. */
  onSelect?: (month: string) => void;
  labels?: Partial<LineYearLabels>;
};

/** Three months together. */
export type Quarter = {
  index: number;
  /** null: none of its months has a number. */
  value: number | null;
  /** The year before, only from the months that this year has too. */
  before: number | null;
  /** One of its numbers is from the month that is not over. */
  isOpen: boolean;
  /** "Oct to", "Dec": a narrow card sets them one above the other. */
  name: [string, string];
  /** "October until now" */
  long: string;
};

const PLACES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

/** Reads a day and says its month, counted from January 1970. NaN if it cannot be read. */
function monthReader(timeZone: string): (iso: string) => number {
  const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' });
  return (iso) => {
    const text = iso.trim().replace(' ', 'T');
    const hasZone = /T.*(Z|[+-]\d\d:?\d\d)$/i.test(text);
    const time = Date.parse(hasZone || !text.includes('T') ? text : `${text}Z`);
    if (Number.isNaN(time)) return NaN;
    const day = new Date(hasZone ? calendar.format(time) : time);
    return (day.getUTCFullYear() - 1970) * 12 + day.getUTCMonth();
  };
}

/** The number of each month. Points without a readable day are left out. Of two in one month the last one counts. */
function readMonths(series: LineSeries | undefined, read: (iso: string) => number, end = Infinity) {
  const months = new Map<number, number | null>();
  for (const { x, y } of series?.points ?? []) {
    const month = read(x);
    if (!Number.isNaN(month) && month <= end) months.set(month, Number.isFinite(y) ? y : null);
  }
  return months;
}

/** Writes amounts the way the reader's language does. */
function createNumbers({ format = 'number', currency = 'USD', locale = 'en-US' }: LineYearProps, values: number[]) {
  const scale = format === 'percent' ? 100 : 1;
  const style: Intl.NumberFormatOptions = format === 'money' ? { style: 'currency', currency } : format === 'percent' ? { style: 'percent' } : {};
  // Whole amounts need no cents
  const whole = format === 'money' && values.every(Number.isInteger) && { maximumFractionDigits: 0 };
  const digits = format === 'money' ? {} : { maximumFractionDigits: format === 'percent' ? 1 : 2 };
  const english = locale.startsWith('en');
  const writer = (options: Intl.NumberFormatOptions) => {
    const number = new Intl.NumberFormat(locale, options);
    return (value: number) => {
      let parts = number.formatToParts(value);
      // Some languages, such as German, have no short form for thousands. Then it is a k here too
      if (options.notation === 'compact' && Math.abs(value) >= 10_000 && !parts.some(({ type }) => type === 'compact')) {
        parts = number.formatToParts(value / 1000);
        const last = parts.map(({ type }) => type === 'integer' || type === 'fraction').lastIndexOf(true);
        parts.splice(last + 1, 0, { type: 'compact', value: 'k' });
      }
      // A real minus sign is as wide as a digit, and in English a small k is easier to read than a K
      return parts.map(({ type, value }) => (type === 'minusSign' ? value.replace('-', '−') : type === 'compact' && english && value === 'K' ? 'k' : value)).join('');
    };
  };
  const compact = { ...style, notation: 'compact' as const };
  const [value, brief, rough, bare, percent, plain] = [
    writer({ ...style, ...digits, ...whole }),
    writer({ ...compact, maximumSignificantDigits: 3 }),
    writer(compact),
    writer({ ...(format === 'percent' && style), notation: 'compact' }),
    writer({ style: 'percent' }),
    writer({ maximumFractionDigits: 1, notation: 'compact' }),
  ];
  return {
    value: (amount: number) => value(amount / scale),
    /** "$1.04M" */
    brief: (amount: number) => brief(amount / scale),
    /** "$1M" */
    rough: (amount: number) => rough(amount / scale),
    /** "1M", without its currency. */
    bare: (amount: number) => bare(amount / scale),
    percent,
    plain,
  };
}

export const fill = (text: string, words: Record<string, string>) => text.replace(/\{(\w+)\}/g, (all, name: string) => words[name] ?? all);
const isKnown = (value: number | null | undefined): value is number => value != null;

/** Everything a design needs to know about the year. */
export function readYear(props: LineYearProps) {
  const { series, compareWith, now, format, locale = 'en-US', timeZone = 'UTC' } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const read = monthReader(timeZone);
  const today = now === undefined ? NaN : read(now);

  // Twelve places. Of more months the last twelve count
  const main = readMonths(series, read, Number.isNaN(today) ? undefined : today);
  const given = [...main.keys()];
  const start = given.length ? Math.max(Math.min(...given), Math.max(...given) - 11) : 0;
  const values = PLACES.map((place) => main.get(start + place) ?? null);
  const known = PLACES.filter((place) => values[place] !== null);
  const open = PLACES.indexOf(today - start);

  // The other line lies one or more whole years earlier, or in the same year, such as a plan
  const other = readMonths(compareWith, read);
  const isShared = (years: number) => PLACES.filter((place) => other.has(start + place - years * 12)).length;
  const years = [0, 1, 2, 3, 4, 5].reduce((best, years) => (isShared(years) > 0 && isShared(years) >= isShared(best) ? years : best), 0);
  const before = compareWith ? PLACES.map((place) => other.get(start + place - years * 12) ?? null) : undefined;

  const writer = (month: 'short' | 'long') => {
    const calendar = new Intl.DateTimeFormat(locale, { month, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return (place: number) => calendar.format(Date.UTC(1970, start + place)).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  const [short, long] = [PLACES.map(writer('short')), PLACES.map(writer('long'))];
  const monthName = (place: number) => (place === open ? fill(labels.soFar, { month: long[place]! }) : long[place]!);

  const total = (some: number[]) => {
    if (!some.length) return null;
    const sum = some.reduce((a, b) => a + b);
    return format === 'percent' ? sum / some.length : sum;
  };
  const cut = labels.range.lastIndexOf('{');
  const quarters = [0, 1, 2, 3].map((index): Quarter => {
    const own = PLACES.slice(index * 3, index * 3 + 3);
    const there = own.filter((place) => values[place] !== null);
    const isOpen = there.includes(open);
    const [first, last] = [there[0] ?? own[0]!, there.at(-1) ?? own[2]!];
    const names = { from: short[own[0]!]!, to: short[own[2]!]! };
    return {
      index,
      value: total(there.map((place) => values[place]!)),
      before: total(there.map((place) => before?.[place]).filter(isKnown)),
      isOpen,
      name: [fill(labels.range.slice(0, cut), names).trim(), fill(labels.range.slice(cut), names).trim()],
      long: first === last ? monthName(first) : isOpen ? fill(labels.until, { from: long[first]! }) : fill(labels.range, { from: long[first]!, to: long[last]! }),
    };
  });

  const all = [...values, ...(before ?? [])].filter(isKnown);
  const numbers = createNumbers(props, all);
  const write = (value: number | null) => (value === null ? labels.noData : numbers.value(value));
  const lastYear = (value?: number | null) => (isKnown(value) ? fill(labels.last, { amount: numbers.value(value) }) : '');

  /** "13% more than last year". While a month is not over, last year only stands beside it. */
  const compare = (value: number | null, before: number | null | undefined, isOpen: boolean): { sentence: string; trend: number } => {
    if (value === null || !isKnown(before)) return { sentence: '', trend: 0 };
    if (isOpen) return { sentence: lastYear(before), trend: 0 };
    const trend = Math.sign(value - before);
    const say = (amount: string, label = trend > 0 ? labels.more : labels.less) => ({ sentence: fill(label, { amount }), trend });
    if (!trend) return { sentence: labels.same, trend };
    if (format === 'percent') return say(fill(labels.points, { amount: numbers.plain(Math.abs(value - before)) }));
    // From zero or from below zero there is no percentage
    if (before <= 0 || value < 0) return say(numbers.value(Math.abs(value - before)));
    if (value / before >= 11) return say(numbers.plain(value / before), labels.times);
    const share = Math.round(Math.abs(value / before - 1) * 100) / 100;
    return share ? say(numbers.percent(share)) : { sentence: labels.same, trend: 0 };
  };

  return {
    labels,
    /** The names of the two lines. */
    names: [series.name, compareWith?.name] as const,
    short,
    long,
    values,
    before,
    /** The places that have a number. */
    known,
    /** The place of the month that is not over, or -1. */
    open,
    quarters,
    /** The best month. */
    best: known.reduce((best, place) => (values[place]! > values[best]! ? place : best), known[0] ?? 0),
    numbers,
    write,
    compare,
    lastYear,
    monthName,
    /** '2026-11' */
    isoOf: (place: number) => new Date(Date.UTC(1970, start + place)).toISOString().slice(0, 7),
    placeOf: (iso?: string) => (iso === undefined ? -1 : PLACES.indexOf(read(iso) - start)),
  };
}

export type Year = ReturnType<typeof readYear>;
