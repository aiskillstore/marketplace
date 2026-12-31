/** What the numbers say: from a customer's points to days, weeks and words. No React in here. */

export type DayPoint = {
  /** A day as an ISO date: '2026-12-19'. */
  x: string;
  /** null where there is no number. */
  y: number | null;
};

export type BarManyLabels = {
  /** From the first to the last day. */
  range: string;
  /** Before the days, where the figure is an average. Only for 'percent'. */
  average: string;
  /** There is no number for this day or week. */
  noData: string;
  /** Nothing to draw at all. */
  empty: string;
};

export type BarManyProps = {
  title: string;
  /** One point for each day, in any order. Days you leave out have no number. */
  series: { name: string; points: DayPoint[] };
  /** The day you begin with. Left out: the last day that has a number. */
  now?: string;
  /** 'percent' takes 82 for 82%. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** The first day of a week: 0 is Sunday, 1 is Monday. */
  weekStart?: number;
  /** Pixels of the drawing with its names. Left out: what the design looks best at. */
  height?: number;
  labels?: Partial<BarManyLabels>;
};

export type Day = {
  value: number | null;
  /** How high it is drawn: never below zero. A missing number is zero too. */
  size: number;
  /** '$18,421' */
  amount: string;
  /** 'Sat' */
  weekday: string;
  /** Its place in the week, 0 to 6. */
  column: number;
  /** '19' */
  number: string;
  /** 'Dec 19' */
  date: string;
  /** 'Dec' */
  month: string;
  startsMonth: boolean;
  /** 'Sat, Dec 19' */
  when: string;
  spoken: string;
};

export type Week = {
  /** Seven places. A day before the first or after the last one is null. */
  days: (number | null)[];
  first: number;
  last: number;
  /** The heights of its days on top of each other. */
  size: number;
  amount: string;
  when: string;
  spoken: string;
};

/** A figure and the days it belongs to. */
export type Reading = { amount: string; when: string };

const DAY = 86_400_000;

export const defaultLabels: BarManyLabels = {
  range: '{from} – {to}',
  average: 'Average',
  noData: 'No data',
  empty: 'No numbers yet',
};

const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (all, name: string) => words[name] ?? all);

/** Writes values the way the reader's language does. Three ways, the later ones for less and less room. */
export function createNumbers({ format = 'number', currency = 'USD', locale = 'en-US' }: BarManyProps, largest: number) {
  const style: Intl.NumberFormatOptions = format === 'money' ? { style: 'currency', currency } : format === 'percent' ? { style: 'percent' } : {};
  const scale = format === 'percent' ? 100 : 1;
  const writer = (options: Intl.NumberFormatOptions) => {
    const write = new Intl.NumberFormat(locale, { ...style, ...options });
    return (value: number) => write.format(value / scale);
  };
  // Cents say nothing beside thousands
  const whole: Intl.NumberFormatOptions = largest >= 1000 ? { maximumFractionDigits: 0 } : format === 'money' ? {} : { maximumFractionDigits: format === 'percent' ? 1 : 2 };
  return [
    writer(whole),
    writer(largest >= 1000 ? { notation: 'compact', maximumSignificantDigits: 3 } : whole),
    writer({ notation: 'compact', maximumFractionDigits: 0 }),
  ] as const;
}

const known = (values: (number | null)[]) => values.filter((value) => value !== null);

export function readDays(props: BarManyProps) {
  const { series, now, format, locale = 'en-US', weekStart = 0 } = props;
  const labels = { ...defaultLabels, ...props.labels };

  // Everything counts in whole days of UTC, so a server and a browser in different zones draw the same chart
  const dayOf = (x: string) => (/^\d{4}-\d\d-\d\d/.test(x) ? Date.parse(x.slice(0, 10)) / DAY : NaN);
  const table = new Map(series.points.map(({ x, y }) => [dayOf(x), Number.isFinite(y) ? y : null]));
  table.delete(NaN);
  const start = Math.min(...table.keys());
  const count = table.size ? Math.max(...table.keys()) - start + 1 : 0;
  const values = Array.from({ length: count }, (_, i) => table.get(start + i) ?? null);

  const numbers = createNumbers(props, Math.max(0, ...known(values).map(Math.abs)));
  const write = (value: number | null) => (value === null ? labels.noData : numbers[0](value));
  /** The sum. Percentages have none, so there it is the average. */
  const together = (values: (number | null)[]) => {
    const all = known(values);
    const sum = all.reduce((sum, value) => sum + value, 0);
    return write(all.length ? (format === 'percent' ? sum / all.length : sum) : null);
  };

  const writer = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return (i: number) => format.format((start + i) * DAY).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  const [weekday, number, date, month, when, spoken] = [
    writer({ weekday: 'short' }),
    writer({ day: 'numeric' }),
    writer({ month: 'short', day: 'numeric' }),
    writer({ month: 'short' }),
    writer({ weekday: 'short', month: 'short', day: 'numeric' }),
    writer({ weekday: 'long', month: 'long', day: 'numeric' }),
  ];
  const at = (i: number) => new Date((start + i) * DAY);
  const days = values.map((value, i): Day => ({
    value,
    size: Math.max(0, value ?? 0),
    amount: write(value),
    weekday: weekday(i),
    column: (at(i).getUTCDay() - weekStart + 7) % 7,
    number: number(i),
    date: date(i),
    month: month(i),
    startsMonth: i === 0 || at(i).getUTCDate() === 1,
    when: when(i),
    spoken: `${spoken(i)}, ${write(value)}`,
  }));

  const range = (from: number, to: number) => (from === to ? days[from]!.when : fill(labels.range, { from: days[from]!.when, to: days[to]!.when }));
  const lead = days[0]?.column ?? 0;
  const weeks = Array.from({ length: Math.ceil((count + lead) / 7) }, (_, w): Week => {
    const places = Array.from({ length: 7 }, (_, column) => w * 7 + column - lead).map((i) => (i >= 0 && i < count ? i : null));
    const own = known(places);
    const amount = together(own.map((i) => values[i]!));
    const when = range(own[0]!, own.at(-1)!);
    return {
      days: places,
      first: own[0]!,
      last: own.at(-1)!,
      size: own.reduce((sum, i) => sum + days[i]!.size, 0),
      amount,
      when,
      spoken: `${when}, ${amount}: ${own.map((i) => `${days[i]!.weekday} ${days[i]!.amount}`).join(', ')}`,
    };
  });

  const all = count ? range(0, count - 1) : '';
  const total: Reading = { amount: together(values), when: format === 'percent' ? `${labels.average}, ${all}` : all };
  const asked = now === undefined ? -1 : dayOf(now) - start;
  const lastKnown = values.reduce<number>((last, value, i) => (value === null ? last : i), -1);

  return {
    days,
    weeks,
    lead,
    total,
    /** The names of the seven days, from the first day of a week. */
    weekdays: Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format((3 + weekStart + i) * DAY)),
    /** The day you begin with. */
    rest: asked >= 0 && asked < count ? asked : lastKnown >= 0 ? lastKnown : count - 1,
    best: Math.max(1e-9, ...days.map(({ size }) => size)),
    numbers,
    labels,
  };
}
