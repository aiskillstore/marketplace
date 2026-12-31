/** What the numbers say: from a customer's points to days and words. No React in here. */

export type BarGoalPoint = {
  /** An ISO date or time: '2026-12', '2026-12-23' or '2026-12-23T14:00'. Or a plain name, such as 'Berlin'. */
  x: string;
  /** null where there is no number, such as a day that is still to come. */
  y: number | null;
};

export type BarGoalSeries = { name: string; points: BarGoalPoint[] };

export type BarGoalLabels = {
  /** Stands with the goal. */
  goal: string;
  /** How many made it, out of all that have a number. */
  count: string;
  over: string;
  short: string;
  /** Neither over nor short. */
  exact: string;
  /** From the first to the last date. */
  range: string;
  /** Two-tone: all that is over the goal, and all that is missing. */
  allOver: string;
  allShort: string;
  /** There is no number for this day. */
  noData: string;
  /** Nothing to draw at all. */
  empty: string;
};

export type BarGoalProps = {
  title: string;
  /** One series. Several are added up, such as the sales channels of a day. */
  series: BarGoalSeries | BarGoalSeries[];
  /** What every day has to reach. */
  goal: number;
  /** The day you are on: a date, or a name. Left out: the last one that has a number. */
  now?: string;
  /** 'percent' takes 82 for 82%. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. */
  timeZone?: string;
  /** Pixels of the drawing under the words. Left out: what the design looks best at. */
  height?: number;
  labels?: Partial<BarGoalLabels>;
};

/** One amount in three lengths. */
export type Amount = {
  /** '$11,204.60' */
  exact: string;
  /** '$11,205' */
  round: string;
  /** '$11.2K' */
  brief: string;
};

export type Day = {
  /** Short, for the drawing: 'Sun'. */
  name: string;
  /** For the words above it: 'Sun, Dec 13'. */
  date: string;
  /** The same, and if it is the day you are on: 'Sun, Dec 13, today'. */
  when: string;
  /** Never below zero, for a bar cannot be. A missing number is zero too. */
  value: number;
  hasNumber: boolean;
  isMade: boolean;
  amount: Amount;
  /** How far from the goal, with its sign: '−$3,795'. */
  gap: Amount;
  /** The same in words: '$3,795.40 short of the goal'. */
  distance: string;
  spoken: string;
};

/** The three lines above the drawing, and the first and the third one again for where they have no room. */
export type Reading = { title: string; shortTitle: string; figure: string; line: string; brief: string };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const defaultLabels: BarGoalLabels = {
  goal: 'Goal',
  count: '{count} of {all}',
  over: '{amount} over the goal',
  short: '{amount} short of the goal',
  exact: 'Right on the goal',
  range: '{from} to {to}',
  allOver: 'Over the goal',
  allShort: 'Short of the goal',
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

/** How far apart the days are decides how their dates are written. */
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
    full,
    /** For the first and the last date: the weekdays stand in the drawing already. */
    edge: unit === 'day' ? writer(formats.week.full) : full,
    spoken: writer(formats[unit].spoken),
    /** Is this moment inside the day that begins at `start`? */
    holds: (start: number, moment: number) => (unit === 'hour' || unit === 'week' ? moment - start < step : full(moment) === full(start)),
    /** 'today' or 'this month', in the language of the reader. */
    thisOne: new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, unit),
  };
}

/** Writes amounts the way the reader's language does. `largest` decides if the drawing needs the digits after the point. */
function createWriter({ format = 'number', currency = 'USD', locale = 'en-US' }: BarGoalProps, largest: number) {
  const style: Intl.NumberFormatOptions =
    format === 'money' ? { style: 'currency', currency } : format === 'percent' ? { style: 'percent' } : {};
  const scale = format === 'percent' ? 100 : 1;
  const writer = (options: Intl.NumberFormatOptions) => {
    const write = new Intl.NumberFormat(locale, { ...style, ...options });
    // A real minus sign is as wide as the plus
    return (value: number) => write.format(value / scale).replace('-', '−');
  };
  const exact: Intl.NumberFormatOptions = format === 'money' ? {} : { maximumFractionDigits: format === 'percent' ? 1 : 2 };
  const all = {
    exact: writer(exact),
    round: writer(largest >= 100 && format !== 'percent' ? { maximumFractionDigits: 0 } : exact),
    brief: writer({ notation: 'compact', maximumSignificantDigits: 3 }),
  };
  return (value: number, sign = ''): Amount => ({ exact: sign + all.exact(value), round: sign + all.round(value), brief: sign + all.brief(value) });
}

/** The sum of the numbers that are there, or null if there is none. Whole cents, so that 0.1 + 0.2 makes the goal of 0.3. */
function add(values: (number | null)[]) {
  const numbers = values.filter((value) => value !== null);
  return numbers.length ? Number(numbers.reduce((sum, value) => sum + value, 0).toFixed(6)) : null;
}

const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (all, name: string) => words[name] ?? all);

/** Turns the points into days, in order of time or, with plain names, in your order. */
export function readDays(props: BarGoalProps) {
  const { title, goal, now, locale = 'en-US', timeZone = 'UTC' } = props;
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
  const write = createWriter(props, Math.max(Math.abs(goal), ...values.map((value) => Math.abs(value ?? 0))));

  const current = now === undefined ? -1 : keyOf(now);
  // A month is the one you are on until the next month begins
  const at = typeof current === 'number' ? keys.reduce<number>((last, key, i) => (Number(key) <= current ? i : last), -1) : keys.indexOf(current);

  const days = keys.map((key, i): Day => {
    const value = values[i]!;
    const today = i === at && typeof key === 'number' && calendar!.holds(key, Number(current)) ? `, ${calendar!.thisOne}` : '';
    const [name, date, spoken] = typeof key === 'number' ? [calendar!.short(key), calendar!.full(key), calendar!.spoken(key)] : [key, key, key];
    if (value === null) {
      const none = { exact: '', round: '', brief: '' };
      const amount = { exact: labels.noData, round: '–', brief: '–' };
      return { name, date, when: date + today, value: 0, hasNumber: false, isMade: false, amount, gap: none, distance: '', spoken: `${spoken}${today}, ${labels.noData}` };
    }
    const isMade = value >= goal;
    const amount = write(value);
    const far = Math.abs(value - goal);
    const distance = far ? fill(isMade ? labels.over : labels.short, { amount: write(far).exact }) : labels.exact;
    return {
      name,
      date,
      when: date + today,
      value: Math.max(0, value),
      hasNumber: true,
      isMade,
      amount,
      gap: write(far, isMade ? '+' : '−'),
      distance,
      spoken: `${spoken}${today}, ${amount.exact}, ${distance}`,
    };
  });

  const known = days.filter(({ hasNumber }) => hasNumber);
  const made = known.filter(({ isMade }) => isMade);
  const [from, to] = [times[0], times.at(-1)];
  const range = calendar && from !== undefined && to !== undefined ? (from === to ? days[0]!.when : fill(labels.range, { from: calendar.edge(from), to: calendar.edge(to) })) : '';
  const list = made.map(({ name }) => name).join(', ');
  /** What the card says when no day is open: how many made it, and which. */
  const rest: Reading = {
    title,
    shortTitle: title,
    figure: known.length ? fill(labels.count, { count: String(made.length), all: String(known.length) }) : labels.empty,
    line: (days.length < 8 && list) || range,
    brief: range || list,
  };
  const sumOf = (side: 1 | -1) => write(add(values.map((value) => (value === null ? 0 : Math.max(0, (value - goal) * side)))) ?? 0);

  return {
    days,
    goal: { value: Math.max(0, goal), label: labels.goal, ...write(goal) },
    rest,
    over: { label: labels.allOver, ...sumOf(1) },
    short: { label: labels.allShort, ...sumOf(-1) },
    empty: labels.empty,
    hasDates,
    /** The day you are on, or the last one with a number. */
    now: at >= 0 ? at : Math.max(0, days.map(({ hasNumber }) => hasNumber).lastIndexOf(true)),
  };
}

/** What the card says about one day. */
export const readingOf = ({ when, date, amount, distance }: Day): Reading => ({ title: when, shortTitle: date, figure: amount.exact, line: distance, brief: distance });
