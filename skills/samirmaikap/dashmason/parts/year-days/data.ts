/** What the numbers say: from a customer's points to days, months, sums and words. No drawing in here. */

export type DayPoint = {
  /** A day as an ISO date: '2026-12-19'. */
  x: string;
  /** 0 is a closed day. null: there is no number for this day. */
  y: number | null;
};

export type DaySeries = {
  /** What is counted, such as 'orders'. It stands behind every amount, but not behind money or percentages. */
  name: string;
  /** The word for exactly one, such as 'order'. */
  one?: string;
  points: DayPoint[];
};

export const defaultLabels = {
  /** Over the sum, while the year is not over. */
  soFar: 'All of {year} so far',
  /** The same when it is. */
  year: 'All of {year}',
  /** The same for twelve months that lie in two years, or a year that began later than January. */
  range: '{from} to {to}',
  /** Over the figure at the top where a sum says nothing. Only for 'percent'. */
  average: 'Average',
  best: 'the best day',
  /** Several days are equally good. */
  among: 'one of the best days',
  /** Under a wheel of Cogs: the chosen day and its month. */
  part: '{day} of {month}',
  /** Only Soft, Sheet and Two-tone set a day against the average of all days that had any. */
  more: '{amount} more than average',
  less: '{amount} less than average',
  usual: 'an average day',
  /** The difference of two percentages. */
  points: '{amount} points',
  /** The two ends of the scale. */
  few: 'Less',
  many: 'More',
  /** There is no number for this day. */
  noData: 'No number',
  /** Nothing to draw at all. */
  empty: 'No numbers yet',
  wait: 'The first day starts the year.',
  /** The heads of the table for screen readers. */
  month: 'Month',
  sum: 'Sum',
  top: 'Best day',
};

export type YearDaysLabels = typeof defaultLabels;

/** Everything that decides what the chart shows. */
export type YearDaysContent = {
  title: string;
  /** One number for each day, in any order. Of more than twelve months the last twelve count. */
  series: DaySeries;
  /** The day it is, such as '2026-12-19'. Later days are left out. Without it the year goes to the last day that is given. */
  now?: string;
  /** 'percent' takes 82 for 82%. Months and the year then show their average instead of their sum. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** For times that end in Z or an offset: the zone that decides which day they are in. */
  timeZone?: string;
  /** The first day of a week in Soft, Sheet and Two-tone: 0 is Sunday, 1 is Monday. */
  weekStart?: number;
  labels?: Partial<YearDaysLabels>;
};

export type YearDaysProps = YearDaysContent & {
  /** The chosen day, such as '2026-11-27'. Left out: the chart keeps it by itself. */
  selected?: string;
  /** The one that is chosen first. Without it: the best day. */
  defaultSelected?: string;
  onSelect?: (day: string) => void;
};

export type Day = {
  index: number;
  value: number | null;
  /** How large it is drawn: never below zero. A missing number is zero too. */
  size: number;
  /** '2026-11-27' */
  iso: string;
  /** Its place among the months that are shown. */
  month: number;
  /** 27 */
  number: number;
  /** 0 is Sunday. */
  weekday: number;
  /** 'Nov 27' */
  date: string;
  /** 'Fri, Nov 27' */
  name: string;
  /** 'Friday, November 27' */
  long: string;
};

export type Month = {
  index: number;
  /** 'Nov' */
  short: string;
  /** 'November 2026' */
  long: string;
  /** How many days it has in the calendar, and the weekday of its first one. */
  length: number;
  start: number;
  days: Day[];
  /** What is written beside its name: the sum, or for percentages the average. null: none of its days has a number. */
  total: number | null;
  /** All its sizes together. */
  size: number;
  best: Day | undefined;
};

const DAY = 86_400_000;

export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
export const fill = (text: string, words: Record<string, string>) => text.replace(/\{(\w+)\}/g, (all, name: string) => words[name] ?? all);

/** Reads a day and counts it from January 1st, 1970. NaN if it cannot be read. */
function dayReader(timeZone: string): (iso: string) => number {
  const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' });
  return (iso) => {
    const text = iso.trim().replace(' ', 'T');
    const hasZone = /T.*(Z|[+-]\d\d:?\d\d)$/i.test(text);
    if (!hasZone) return Date.parse(text.slice(0, 10)) / DAY;
    const time = Date.parse(text);
    return Number.isNaN(time) ? NaN : Date.parse(calendar.format(time)) / DAY;
  };
}

/** Writes amounts the way the reader's language does. */
function createNumbers({ format = 'number', currency = 'USD', locale = 'en-US' }: YearDaysContent, values: number[]) {
  const scale = format === 'percent' ? 100 : 1;
  const style: Intl.NumberFormatOptions = format === 'money' ? { style: 'currency', currency } : format === 'percent' ? { style: 'percent' } : {};
  // Whole amounts need no cents, and the average of whole percentages is a whole one too
  const isWhole = values.every(Number.isInteger);
  const digits = isWhole && format !== 'number' ? { maximumFractionDigits: 0 } : format === 'money' ? {} : { maximumFractionDigits: format === 'percent' ? 1 : 2 };
  const english = locale.startsWith('en');
  const writer = (options: Intl.NumberFormatOptions) => {
    const number = new Intl.NumberFormat(locale, options);
    // A real minus sign is as wide as a digit, and in English a small k is easier to read than a K
    return (value: number) =>
      number
        .formatToParts(value)
        .map(({ type, value }) => (type === 'minusSign' ? value.replace('-', '−') : type === 'compact' && english && value === 'K' ? 'k' : value))
        .join('');
  };
  const [full, brief, share, points] = [
    writer({ ...style, ...digits }),
    writer({ ...style, notation: 'compact', maximumSignificantDigits: 3 }),
    writer({ style: 'percent' }),
    writer({ maximumFractionDigits: isWhole ? 0 : 1 }),
  ];
  return {
    /** "$18,421" */
    full: (value: number) => full(value / scale),
    /** "$18.4k" */
    brief: (value: number) => (Math.abs(value) < 10_000 && Number.isInteger(value) ? full(value / scale) : brief(value / scale)),
    /** The step in which two percentages are compared. */
    step: isWhole ? 1 : 0.1,
    /** 0.13 is "13%". */
    share,
    points,
  };
}

/** Everything a design needs to know about the year. */
export function readYear(content: YearDaysContent) {
  const { series, now, format = 'number', locale = 'en-US', timeZone = 'UTC', weekStart = 0 } = content;
  const labels = { ...defaultLabels, ...content.labels };
  const read = dayReader(timeZone);

  // Points without a readable day are left out. Of two on one day the last one counts
  const today = now === undefined ? Infinity : read(now);
  const given = new Map<number, number | null>();
  for (const { x, y } of series.points) {
    const day = read(x);
    if (!Number.isNaN(day) && !(day > today)) given.set(day, Number.isFinite(y) ? y : null);
  }

  // From the first day, or from the first of the last twelve months, to today
  const last = given.size ? Math.max(...given.keys(), Number.isFinite(today) ? today : -Infinity) : -1;
  const end = new Date(last * DAY);
  const start = given.size ? Math.max(Math.min(...given.keys()), Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1) / DAY) : 0;

  const writer = (options: Intl.DateTimeFormatOptions) => {
    const calendar = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return (day: number) => calendar.format(day * DAY).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  const [date, name, long, shortMonth, longMonth, year] = [
    writer({ month: 'short', day: 'numeric' }),
    writer({ weekday: 'short', month: 'short', day: 'numeric' }),
    writer({ weekday: 'long', month: 'long', day: 'numeric' }),
    writer({ month: 'short' }),
    writer({ month: 'long', year: 'numeric' }),
    writer({ year: 'numeric' }),
  ];

  const months: Month[] = [];
  const monthOf = (day: number, index: number): Month => {
    const at = new Date(day * DAY);
    const [y, m] = [at.getUTCFullYear(), at.getUTCMonth()];
    return { index, short: shortMonth(day), long: longMonth(day), length: new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), start: new Date(Date.UTC(y, m, 1)).getUTCDay(), days: [], total: null, size: 0, best: undefined };
  };
  const days = Array.from({ length: Math.max(0, last - start + 1) }, (_, index): Day => {
    const day = start + index;
    const at = new Date(day * DAY);
    const number = at.getUTCDate();
    const value = given.get(day) ?? null;
    if (index === 0 || number === 1) months.push(monthOf(day, months.length));
    const month = months.at(-1)!;
    const own = { index, value, size: Math.max(0, value ?? 0), iso: at.toISOString().slice(0, 10), month: month.index, number, weekday: at.getUTCDay(), date: date(day), name: name(day), long: long(day) };
    month.days.push(own);
    return own;
  });

  const together = (days: Day[]) => {
    const values = days.flatMap(({ value }) => (value === null ? [] : [value]));
    return values.length ? sum(values) / (format === 'percent' ? values.length : 1) : null;
  };
  const bestOf = (days: Day[]) => days.reduce<Day | undefined>((best, day) => (day.size > (best?.size ?? 0) ? day : best), undefined);
  for (const month of months) {
    month.total = together(month.days);
    month.size = sum(month.days.map(({ size }) => size));
    month.best = bestOf(month.days);
  }

  const known = days.filter(({ value }) => value !== null);
  const best = bestOf(days);
  const top = best?.size ?? 0;
  const ties = known.filter(({ value }) => value === top).length;
  const sizes = days.map(({ size }) => size).filter((size) => size > 0).sort((a, b) => a - b);
  /** The size that this part of all days stays under or reaches. */
  const sizeAt = (part: number) => sizes[Math.floor(part * (sizes.length - 1))] ?? 0;
  const mean = sizes.length ? sum(sizes) / sizes.length : 1;

  const numbers = createNumbers(content, known.map(({ value }) => value!));
  const amount = (value: number | null) => {
    if (value === null) return labels.noData;
    const unit = format !== 'number' ? '' : value === 1 && series.one ? series.one : series.name;
    return unit ? `${numbers.full(value)} ${unit}` : numbers.full(value);
  };
  const isBest = (day: Day) => day.size > 0 && day.size === top;
  const praise = ties > 1 ? labels.among : labels.best;

  /** "13% more than average". Closed days and days without a number are not judged. */
  const compare = (day: Day): { sentence: string; sign: 'best' | 'up' | 'down' | 'none' } => {
    if (isBest(day)) return { sentence: praise, sign: 'best' };
    if (!day.size) return { sentence: '', sign: 'none' };
    const gap = format === 'percent' ? Math.round((day.size - mean) / numbers.step) * numbers.step : Math.round((day.size / mean - 1) * 100) / 100;
    if (!gap) return { sentence: labels.usual, sign: 'none' };
    const size = Math.abs(gap);
    const words = format === 'percent' ? fill(labels.points, { amount: numbers.points(size) }) : numbers.share(size);
    return { sentence: fill(gap > 0 ? labels.more : labels.less, { amount: words }), sign: gap > 0 ? 'up' : 'down' };
  };

  const [first, final] = [days[0], days.at(-1)];
  const isOneYear = first?.iso.slice(0, 4) === final?.iso.slice(0, 4);
  // One calendar year from its first of January, or any other twelve months
  const isCalendarYear = isOneYear && !!first?.iso.endsWith('-01-01');
  const span = !first || !final ? '' : isCalendarYear ? fill(final.iso.endsWith('-12-31') ? labels.year : labels.soFar, { year: year(last) }) : fill(labels.range, { from: longShort(first), to: longShort(final) });
  function longShort({ index }: Day) {
    return `${shortMonth(start + index)} ${year(start + index)}`;
  }

  // Within one year a calendar has all twelve months, so nobody asks where the other ones are
  const ownYear = Number((first ?? { iso: '2026' }).iso.slice(0, 4));
  const pages = !isOneYear
    ? months
    : Array.from({ length: 12 }, (_, m) => {
        const page = monthOf(Date.UTC(ownYear, m, 1) / DAY, -1);
        return months.find(({ long }) => long === page.long) ?? page;
      });

  return {
    labels,
    isShare: format === 'percent',
    weekStart,
    days,
    months,
    /** The months of the calendar in Soft, Sheet and Two-tone. Those before the first day and after the last one have no days. */
    pages,
    /** Nothing to draw at all. */
    isEmpty: !known.length,
    best,
    top,
    mean,
    sizeAt,
    /** The day that is chosen first. */
    home: (best ?? known.at(-1))?.index ?? 0,
    /** Over the figure for all days: "All of 2026 so far". */
    span: format === 'percent' ? labels.average : span,
    total: together(days),
    numbers,
    /** "236 orders" */
    amount,
    isBest,
    /** "236 orders, the best day" */
    say: (day: Day) => (isBest(day) ? `${amount(day.value)}, ${praise}` : amount(day.value)),
    compare,
    placeOf: (iso: string | undefined) => {
      const index = iso === undefined ? NaN : read(iso) - start;
      return days[index]?.index;
    },
  };
}

export type Year = ReturnType<typeof readYear>;
