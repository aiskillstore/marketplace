/** What the numbers say: from a customer's points to entries and words. No React in here. */

export type BarAveragePoint = {
  /** An ISO date or time: '2026-12-19', '2026-12' or '2026-12-19T14:00'. Or a plain name, such as 'Week 48'. */
  x: string;
  /** null where there is no number, such as a day you were closed. It does not count for the average. */
  y: number | null;
};

export type BarAverageSeries = { name: string; points: BarAveragePoint[] };

/** The words. Those in curly brackets are filled in, and you may put them where your language wants them. */
export type BarAverageLabels = {
  /** {count} is '7 days', or fewer for the first ones. */
  average: string;
  /** How far a day is from its average. */
  over: string;
  under: string;
  same: string;
  /** Where the average goes. {time} is `week`, or '14 days'. */
  up: string;
  down: string;
  still: string;
  /** What stands for seven days in the three lines above. */
  week: string;
  /** Two-tone: what stands above the distance. */
  above: string;
  below: string;
  /** The distance between two percentages. */
  points: string;
  /** There is no number for this day. */
  noData: string;
  /** Nothing to draw at all. */
  empty: string;
};

export type BarAverageProps = {
  title: string;
  /** One series. Several are added up, such as the revenue of each shop. Send more days than are drawn: the earlier ones count for the average. */
  series: BarAverageSeries | BarAverageSeries[];
  /** How many days an average covers, the day itself among them. Left out: 7. The first days have fewer before them and take what there is. */
  averageOf?: number;
  /** How many days are drawn, counted back from the last one with a number. Left out: 14 in Pegs, Rack and Notch, 7 in Soft, Sheet and Two-tone. */
  last?: number;
  /** The day you are on: a date, or a name. It is chosen at first. Left out: the last one that has a number. */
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
  labels?: Partial<BarAverageLabels>;
};

/** One amount in three lengths. */
export type Amount = {
  /** '$18,420.50' */
  exact: string;
  /** '$18,421' */
  round: string;
  /** '$18.4K' */
  brief: string;
};

/** One day, or one of whatever the points are. */
export type Entry = {
  /** Its short name in two parts, for the drawing: 'Sat' and '19'. The second one can be empty. */
  name: string;
  number: string;
  /** Shorter than `name`, for a narrow drawing: 'S'. */
  letter: string;
  /** For the words above the drawing: 'Sat, Dec 19'. */
  date: string;
  /** The same, and if it is the one you are on: 'Sat, Dec 19, today'. */
  when: string;
  hasNumber: boolean;
  /** For the drawing, never below zero: the number, and the average of the days that end on it. */
  value: number;
  average: number;
  isOver: boolean;
  /** The first of the drawn days that count for this average. */
  first: number;
  amount: Amount;
  mean: Amount;
  /** 'Average of 7 days' */
  averageLine: string;
  /** '$3,300 above average' */
  gap: string;
  /** '+$3,300' and '+3.3K', for the drawing. */
  signed: string;
  signedBrief: string;
  /** The two parts of `gap`: 'Above average' and '$3,300'. */
  side: string;
  distance: string;
  /** 'Up $629 in a week'. Empty where nothing is known about the time before. */
  trend: string;
  turn: 'up' | 'down' | 'level';
  spoken: string;
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const defaultLabels: BarAverageLabels = {
  average: 'Average of {count}',
  over: '{amount} above average',
  under: '{amount} under average',
  same: 'about average',
  up: 'Up {amount} in {time}',
  down: 'Down {amount} in {time}',
  still: 'As {time} ago',
  week: 'a week',
  above: 'Above average',
  below: 'Under average',
  points: '{amount} pts',
  noData: 'No data',
  empty: 'No days yet',
};

/** Puts the values into the curly brackets. */
const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (all, name: string) => values[name] ?? all);

const isDate = (x: string) => /^\d{4}-\d\d(-\d\d([T ]\d\d:\d\d.*)?)?$/.test(x.trim());

/**
 * Reads a time as the clock on the wall shows it, in milliseconds. From here on everything counts in UTC,
 * so a server and a browser in different zones draw the same chart.
 */
function clockReader(timeZone: string): (iso: string) => number {
  // Swedish writes a time as 2026-12-19 14:00:00, which can be read back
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
type DateOptions = Intl.DateTimeFormatOptions;

const formats: Record<Unit, { name: DateOptions; letter: DateOptions; number?: DateOptions; full: DateOptions; spoken: DateOptions }> = {
  hour: {
    name: { hour: 'numeric' },
    letter: { hour: 'numeric' },
    full: { weekday: 'short', hour: 'numeric', minute: '2-digit' },
    spoken: { weekday: 'long', hour: 'numeric', minute: '2-digit' },
  },
  day: {
    name: { weekday: 'short' },
    letter: { weekday: 'narrow' },
    number: { day: 'numeric' },
    full: { weekday: 'short', month: 'short', day: 'numeric' },
    spoken: { weekday: 'long', month: 'long', day: 'numeric' },
  },
  week: {
    name: { month: 'short' },
    letter: { month: 'narrow' },
    number: { day: 'numeric' },
    full: { month: 'short', day: 'numeric' },
    spoken: { month: 'long', day: 'numeric' },
  },
  month: {
    name: { month: 'short' },
    letter: { month: 'narrow' },
    full: { month: 'short', year: 'numeric' },
    spoken: { month: 'long', year: 'numeric' },
  },
  year: { name: { year: 'numeric' }, letter: { year: 'numeric' }, full: { year: 'numeric' }, spoken: { year: 'numeric' } },
};

/** How far apart the points are decides how their dates are written. */
function createCalendar(times: number[], isMonth: boolean, locale: string) {
  const steps = times.slice(1).map((time, i) => time - times[i]!);
  const step = steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? (isMonth ? 30 * DAY : DAY);
  const unit: Unit = step >= 360 * DAY ? 'year' : step >= 28 * DAY ? 'month' : step >= 7 * DAY ? 'week' : step >= DAY ? 'day' : 'hour';
  const writer = (options: DateOptions | undefined) => {
    if (!options) return () => '';
    const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return (time: number) => format.format(time).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  const { name, letter, number, full, spoken } = formats[unit];
  const write = { name: writer(name), letter: writer(letter), number: writer(number), full: writer(full), spoken: writer(spoken) };
  const months = (time: number) => new Date(time).getUTCFullYear() * 12 + new Date(time).getUTCMonth();
  return {
    unit,
    write,
    /** How many hours, days, weeks, months or years lie between two moments. */
    between: (from: number, to: number) =>
      unit === 'month' ? months(to) - months(from) : unit === 'year' ? Math.round((months(to) - months(from)) / 12) : Math.round((to - from) / { hour: HOUR, day: DAY, week: 7 * DAY }[unit]),
    /** Is this moment inside the day that begins at `start`? */
    holds: (start: number, moment: number) => (unit === 'hour' || unit === 'week' ? moment >= start && moment - start < step : write.full(moment) === write.full(start)),
    /** 'today' or 'this month', in the language of the reader. */
    thisOne: new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, unit),
  };
}

/** Writes amounts the way the reader's language does. */
function createWriter({ format = 'number', currency = 'USD', locale = 'en-US' }: BarAverageProps, values: number[], points: string) {
  const largest = Math.max(0, ...values.map(Math.abs));
  const writer = (options: Intl.NumberFormatOptions, isPlain = false) => {
    const style: Intl.NumberFormatOptions = isPlain || format === 'number' ? {} : format === 'money' ? { style: 'currency', currency } : { style: 'percent' };
    const write = new Intl.NumberFormat(locale, { ...style, ...options });
    // A real minus sign is as wide as a digit
    return (value: number) => write.format(style.style === 'percent' ? value / 100 : value).replace('-', '−');
  };
  const isWhole = values.every(Number.isInteger);
  const whole = { maximumFractionDigits: 0 };
  const compact: Intl.NumberFormatOptions = { notation: 'compact', maximumSignificantDigits: 3 };
  const signed: Intl.NumberFormatOptions = { signDisplay: 'exceptZero' };
  // An average of small numbers needs its digits, also where every number is whole
  const rounded: Intl.NumberFormatOptions = (largest >= 100 || !largest) && format !== 'percent' ? whole : format === 'money' ? {} : { maximumFractionDigits: 1 };
  // Where all are whole, no cents are written
  const exact = writer(isWhole ? whole : format === 'money' ? {} : { maximumFractionDigits: 2 });
  const round = writer(rounded);
  const brief = writer(largest >= 1000 ? compact : rounded);
  // Two percentages are points apart, not percent
  const isPercent = format === 'percent';
  const apart = isPercent ? writer(rounded, true) : largest >= 1e6 ? brief : round;
  return {
    amount: (value: number): Amount => ({ exact: exact(value), round: values.includes(value) && rounded !== whole ? exact(value) : round(value), brief: brief(value) }),
    distance: (value: number) => (isPercent ? fill(points, { amount: apart(value) }) : apart(value)),
    isNothing: (value: number) => apart(Math.abs(value)) === apart(0),
    signed: writer({ ...rounded, ...signed }, isPercent),
    signedBrief: writer({ ...(largest >= 1000 ? compact : rounded), ...signed }, true),
  };
}

/** The sum of the numbers that are there, or null if there is none. */
function add(values: (number | null)[]) {
  const numbers = values.filter((value) => value !== null);
  return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) : null;
}

/** Turns the points into entries, in order of time or, with plain names, in your order. Only the last ones, `last` of them. */
export function readEntries(props: BarAverageProps, usual: number) {
  const { now, locale = 'en-US', timeZone = 'UTC' } = props;
  const averageOf = Math.max(1, Math.round(props.averageOf ?? 7));
  const labels = { ...defaultLabels, ...props.labels };
  const all = [props.series].flat();

  const names = all.flatMap(({ points }) => points.map(({ x }) => x));
  const hasDates = names.length > 0 && names.every(isDate);
  const read = clockReader(timeZone);
  const keyOf = (x: string) => (hasDates ? read(x) : x);
  const tables = all.map(({ points }) => new Map(points.map(({ x, y }) => [keyOf(x), Number.isFinite(y) ? y : null])));
  const found = [...new Set(tables.flatMap((table) => [...table.keys()]))].filter((key) => !Number.isNaN(key));
  const times = found.filter((key) => typeof key === 'number').sort((a, b) => a - b);
  const every = hasDates ? times : found;
  const calendar = times.length ? createCalendar(times, names.every((x) => x.trim().length === 7), locale) : undefined;

  // Rounded, so that 0.1 + 0.2 is 0.3. After the last number nothing is drawn
  const sums = every.map((key) => add(tables.map((table) => table.get(key) ?? null))).map((sum) => sum && Number(sum.toFixed(6)));
  const count = sums.map((sum) => sum !== null).lastIndexOf(true) + 1;
  const values = sums.slice(0, count);
  const keys = every.slice(0, count);

  const numbersIn = (from: number, to: number) => values.slice(Math.max(0, from), to).filter((value) => value !== null);
  /** The average of the days that end on each day. In a gap that is longer than that it is drawn where it was. */
  const averages: { value: number; count: number }[] = [];
  for (const i of keys.keys()) {
    const numbers = numbersIn(i - averageOf + 1, i + 1);
    averages.push({ value: numbers.length ? add(numbers)! / numbers.length : (averages[i - 1]?.value ?? 0), count: numbers.length });
  }

  const write = createWriter(props, numbersIn(0, count), labels.points);
  const unitWriter = (value: number) => new Intl.NumberFormat(locale, calendar && { style: 'unit', unit: calendar.unit, unitDisplay: 'long' }).format(value);

  const current = now === undefined ? undefined : keyOf(now);
  // A day is the one you are on until the next day begins
  const at = typeof current === 'number' ? keys.reduce<number>((last, key, i) => (Number(key) <= current ? i : last), -1) : keys.findIndex((key) => key === current);

  const start = Math.max(0, count - Math.max(1, Math.round(props.last ?? usual)));
  const entries = keys.slice(start).map((key, drawn): Entry => {
    const i = start + drawn;
    const value = values[i]!;
    const average = averages[i]!;
    const isNow = i === at && (typeof key !== 'number' || calendar!.holds(key, Number(current)));
    const today = isNow && calendar ? `, ${calendar.thisOne}` : '';
    const words = typeof key === 'number' ? calendar!.write : undefined;
    const date = words ? words.full(Number(key)) : String(key);
    // 'Week 48' has two parts as well
    const [, plain = date, digits = ''] = /^(.*\S)\s+(\d+)$/.exec(date) ?? [];

    const off = value === null ? 0 : value - average.value;
    const distance = write.distance(Math.abs(off));
    const gap = value === null ? '' : write.isNothing(off) ? labels.same : fill(off > 0 ? labels.over : labels.under, { amount: distance });

    // Only where a whole average stands one length earlier. Beside the first days it would only say that they are few
    const before = i - averageOf < averageOf - 1 ? undefined : averages[i - averageOf];
    const turn = before ? average.value - before.value : 0;
    const passed = !before ? 0 : typeof key === 'number' ? calendar!.between(Number(keys[i - averageOf]), key) : averageOf;
    const time = calendar?.unit === 'day' && passed === 7 ? labels.week : unitWriter(passed);
    const side = write.isNothing(turn) ? 'level' : turn > 0 ? 'up' : 'down';
    // With plain names nobody knows what the 4 in 'Up $120 in 4' are, so the line waits for words of your own
    const isKnown = calendar || props.labels?.up;
    const trend = !isKnown || !passed || !before?.count || !average.count ? '' : fill(side === 'level' ? labels.still : labels[side], { amount: write.distance(Math.abs(turn)), time });

    const amount = value === null ? { exact: labels.noData, round: '–', brief: '–' } : write.amount(value);
    const mean = average.count ? write.amount(average.value) : { exact: '–', round: '–', brief: '–' };
    const averageLine = fill(labels.average, { count: unitWriter(average.count) });
    return {
      name: words ? words.name(Number(key)) : plain,
      number: words ? words.number(Number(key)) : digits,
      letter: words ? words.letter(Number(key)) : plain,
      date,
      when: date + today,
      hasNumber: value !== null,
      value: Math.max(0, value ?? 0),
      average: Math.max(0, average.value),
      isOver: off >= 0,
      first: Math.max(0, drawn - averageOf + 1),
      amount,
      mean,
      averageLine,
      gap,
      signed: value === null ? '' : write.signed(off),
      signedBrief: value === null ? '' : write.signedBrief(off),
      side: off >= 0 ? labels.above : labels.below,
      distance: value === null ? '–' : distance,
      trend,
      turn: side,
      spoken: `${words ? words.spoken(Number(key)) : date}${today}, ${amount.exact}${gap && `, ${gap}`}. ${averageLine}: ${mean.round}`,
    };
  });

  return {
    entries,
    hasDates,
    /** The highest day or average. Everything is drawn from zero up to it. */
    top: Math.max(0, ...entries.flatMap(({ value, average }) => [value, average])),
    /** Days that stand above each other when the drawing has several rows: a week, or half a year. */
    perRow: calendar?.unit === 'month' || calendar?.unit === 'hour' ? 6 : 7,
    empty: labels.empty,
    /** The one that is chosen at first: the one you are on, or the last one. */
    home: at >= start && at < count ? at - start : Math.max(0, entries.length - 1),
  };
}
