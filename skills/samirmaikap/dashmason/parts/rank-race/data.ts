/** What the numbers say: places in time, amounts and words. No drawing in here. */

export type RankRacePoint = {
  /** ISO date or time: '2026-12', '2026-12-23', '2026-12-23T14:00' or '2026-12-23T14:00:00Z'. */
  x: string;
  /** null: there is no number for this time, and so no place. */
  y: number | null;
};

export type RankRaceSeries = {
  /** Every series needs a different name. */
  name: string;
  points: RankRacePoint[];
};

export const defaultLabels = {
  /** The large words: the first and the last place of the chosen one. */
  from: 'From {first} to {last}',
  /** The same place at the beginning and at the end. */
  stay: '{place} all the way',
  /** There is only one time. */
  once: 'Place {place}',
  /** The line under it. {time} is written like the next three. */
  amount: '{name}, {amount} {time}',
  noAmount: '{name}, no number {time}',
  /** How a time stands in a sentence, for months and years, for days and for hours. */
  inTime: 'in {time}',
  onTime: 'on {time}',
  atTime: 'at {time}',
  /** What happened since the time before. */
  passed: 'Passed {names}',
  behind: 'Fell behind {names}',
  both: 'Passed {passed}, fell behind {behind}',
  still: 'Still in place {place}',
  start: 'Starts in place {place}',
  fresh: 'New, in place {place}',
  out: 'Not in the ranking',
  /** Several names in one sentence. */
  and: '{names} and {last}',
  more: '{count} more',
  /** Nothing to rank at all. */
  empty: 'Nothing sold yet',
  hint: 'The first sales bring the first places.',
  /** In the place of an amount. Only Soft, Sheet and Two-tone write it. */
  noNumber: 'No number',
  /** What a screen reader reads: the names of the two groups, and one name or one time. */
  names: 'Product',
  times: 'Time',
  spoken: '{name}, place {place}, {amount}',
  spokenOut: '{name}, no number',
};

export type RankRaceLabels = typeof defaultLabels;

export type RankRaceProps = {
  title: string;
  series: RankRaceSeries[];
  /** Points after this time are left out, such as a month that is not over. */
  now?: string;
  /** 'percent' takes 82 for 82%. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. */
  timeZone?: string;
  /** The name of the chosen series. Left out: the chart keeps it by itself. */
  selected?: string;
  /** The one that is chosen first. Left out: the best one of the last time. */
  defaultSelected?: string;
  onSelect?: (name: string) => void;
  /** The chosen time, written like an `x` of yours. Left out: the chart keeps it by itself. */
  time?: string;
  /** The time that is chosen first. Left out: the last one. */
  defaultTime?: string;
  onTimeChange?: (x: string) => void;
  labels?: Partial<RankRaceLabels>;
};

/** One step on the way from left to right. */
export type Moment = {
  /** As it was given. */
  x: string;
  time: number;
  /** "Nov" */
  short: string;
  /** "N", where there is no room for more. */
  tiny: string;
  /** "November" */
  long: string;
  /** "in November" */
  inWords: string;
};

export type Row = {
  index: number;
  name: string;
  /** One for each moment. */
  values: (number | null)[];
  /** 1 is the best. */
  places: (number | null)[];
};

type Unit = 'hour' | 'day' | 'month' | 'year';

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

/** The roughest unit in which every time still has a name of its own: 2026, November, 23 November or 14:00. */
function unitOf(times: number[]): Unit {
  const isWhole = (test: (date: Date) => boolean) => times.every((time) => time % DAY === 0 && test(new Date(time)));
  // The first of January alone may just as well be a month, so one year alone is written as a month
  if (times.length > 1 && isWhole((date) => date.getUTCDate() === 1 && date.getUTCMonth() === 0)) return 'year';
  if (isWhole((date) => date.getUTCDate() === 1)) return 'month';
  return isWhole(() => true) ? 'day' : 'hour';
}

function writeMoments(times: Map<number, string>, locale: string, labels: RankRaceLabels): Moment[] {
  const sorted = [...times.keys()].sort((a, b) => a - b);
  const unit = unitOf(sorted);
  const isSpread = (part: (iso: string) => string) => new Set(sorted.map((time) => part(new Date(time).toISOString()))).size > 1;
  const year = isSpread((iso) => iso.slice(0, 4)) ? ({ year: 'numeric' } as const) : {};
  const date = isSpread((iso) => iso.slice(0, 10)) ? ({ month: 'short', day: 'numeric' } as const) : {};
  const clock = { hour: 'numeric', minute: '2-digit' } as const;

  const styles: Record<Unit, Record<'short' | 'tiny' | 'long', Intl.DateTimeFormatOptions>> = {
    year: { short: { year: 'numeric' }, tiny: { year: '2-digit' }, long: { year: 'numeric' } },
    month: { short: { month: 'short' }, tiny: { month: 'narrow' }, long: { month: 'long', ...year } },
    day: { short: { month: 'short', day: 'numeric' }, tiny: { day: 'numeric' }, long: { month: 'long', day: 'numeric', ...year } },
    hour: { short: clock, tiny: { hour: '2-digit', hourCycle: 'h23' }, long: { ...date, ...clock } },
  };
  const write = (style: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(locale, { ...style, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return (time: number) => format.format(time).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  const [short, tiny, long] = [write(styles[unit].short), write(styles[unit].tiny), write(styles[unit].long)];
  const sentence = { year: labels.inTime, month: labels.inTime, day: labels.onTime, hour: labels.atTime }[unit];
  return sorted.map((time) => ({
    x: times.get(time)!,
    time,
    short: short(time),
    tiny: tiny(time),
    long: long(time),
    inWords: fill(sentence, { time: long(time) }),
  }));
}

/** Writes amounts the way the reader's language does. */
function createNumbers({ format = 'number', currency = 'USD', locale = 'en-US' }: RankRaceProps, values: number[]) {
  const scale = format === 'percent' ? 100 : 1;
  const style: Intl.NumberFormatOptions = format === 'money' ? { style: 'currency', currency } : format === 'percent' ? { style: 'percent' } : {};
  // Whole amounts need no cents
  const digits: Intl.NumberFormatOptions = format === 'money' ? (values.every(Number.isInteger) ? { maximumFractionDigits: 0 } : {}) : { maximumFractionDigits: format === 'percent' ? 1 : 2 };
  const writer = (options: Intl.NumberFormatOptions) => {
    const number = new Intl.NumberFormat(locale, options);
    // A real minus sign is as wide as a digit, and in English a small k is easier to read than a K
    return (amount: number) =>
      number
        .formatToParts(amount / scale)
        .map(({ type, value }) => (type === 'minusSign' ? value.replace('-', '−') : type === 'compact' && locale.startsWith('en') && value === 'K' ? 'k' : value))
        .join('');
  };
  const small = writer({ ...style, notation: 'compact', maximumFractionDigits: 1 });
  const large = writer({ ...style, notation: 'compact', maximumFractionDigits: 0 });
  return {
    /** "$42,860" */
    full: writer({ ...style, ...digits }),
    /** "$42.9k", "$107k" */
    short: (amount: number) => (/\d{3}/.test(large(amount)) ? large : small)(amount),
  };
}

export type Writer = (amount: number) => string;

export const fill = (text: string, words: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, name: string) => String(words[name] ?? all));

/** Everything a design needs to know about the numbers. */
export function readRace(props: RankRaceProps) {
  const { series, now, locale = 'en-US', timeZone = 'UTC' } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const read = clockReader(timeZone);
  const end = now === undefined ? Infinity : read(now);

  // Points without a readable time are left out. Of two at the same time the last one counts
  const times = new Map<number, string>();
  const amounts = series.map(({ points }) => {
    const map = new Map<number, number | null>();
    for (const { x, y } of points) {
      const time = read(x);
      if (Number.isNaN(time) || time > end) continue;
      map.set(time, Number.isFinite(y) ? y : null);
      if (!times.has(time)) times.set(time, x);
    }
    return map;
  });
  const moments = times.size ? writeMoments(times, locale, labels) : [];
  const last = moments.length - 1;

  // The places are counted here. Two with the same number get two places, the first in the list the better one
  const table = amounts.map((map) => moments.map(({ time }) => map.get(time) ?? null));
  const rows = series.map(({ name }, index): Row => {
    const values = table[index]!;
    const isAhead = (other: number | null, i: number, value: number) => other !== null && (other > value || (other === value && i < index));
    return { index, name, values, places: values.map((value, at) => (value === null ? null : 1 + table.filter((all, i) => isAhead(all[at]!, i, value)).length)) };
  });
  const values = table.flat().filter((value) => value !== null);
  const numbers = createNumbers(props, values);
  const placeOf = (row: Row, at: number) => row.places[at] ?? Infinity;

  /** All rows as they stand at a moment, the best one first. Who has no number then comes last. */
  const order = (at: number) => [...rows].sort((a, b) => (placeOf(a, at) === placeOf(b, at) ? a.index - b.index : placeOf(a, at) - placeOf(b, at)));

  const join = (names: string[]) => {
    const shown = names.length > 3 ? [...names.slice(0, 2), fill(labels.more, { count: names.length - 2 })] : names;
    return shown.length < 2 ? shown.join('') : fill(labels.and, { names: shown.slice(0, -1).join(', '), last: shown.at(-1)! });
  };

  return {
    title: props.title,
    labels,
    moments,
    last,
    rows,
    numbers,
    order,
    isEmpty: values.every((value) => value === 0),
    /** The moment that belongs to a time of yours, or -1. */
    find: (x?: string) => (x === undefined ? -1 : moments.findIndex(({ time }) => time === read(x))),
    /** "From 3 to 1" */
    headline({ places }: Row) {
      const known = places.filter((place) => place !== null);
      const [first, final] = [known[0], known.at(-1)];
      if (first === undefined || final === undefined) return '–';
      if (last < 1) return fill(labels.once, { place: first });
      return first === final ? fill(labels.stay, { place: first }) : fill(labels.from, { first, last: final });
    },
    /** "Linen bed set, $42,860 in December" */
    sentence({ name, values }: Row, at: number) {
      const [value, time] = [values[at] ?? null, moments[at]!.inWords];
      return value === null ? fill(labels.noAmount, { name, time }) : fill(labels.amount, { name, time, amount: numbers.full(value) });
    },
    /** What happened to one row since the moment before: whom it passed, and who passed it. */
    story(row: Row, at: number): { text: string; trend: -1 | 0 | 1 } {
      const place = row.places[at] ?? null;
      if (place === null) return { text: labels.out, trend: 0 };
      if (at === 0) return { text: fill(labels.start, { place }), trend: 0 };
      if (row.places[at - 1] === null) return { text: fill(labels.fresh, { place }), trend: 1 };
      const change = (other: Row) => Math.sign(placeOf(other, at) - place) - Math.sign(placeOf(other, at - 1) - placeOf(row, at - 1));
      const names = (test: (change: number) => boolean) => join(order(at).filter((other) => other !== row && test(change(other))).map(({ name }) => name));
      const [passed, behind] = [names((change) => change > 0), names((change) => change < 0)];
      if (passed && behind) return { text: fill(labels.both, { passed, behind }), trend: 0 };
      if (passed) return { text: fill(labels.passed, { names: passed }), trend: 1 };
      return behind ? { text: fill(labels.behind, { names: behind }), trend: -1 } : { text: fill(labels.still, { place }), trend: 0 };
    },
    /** What a screen reader says about a row at a moment. `name` is the row, or the moment. */
    spoken(row: Row, at: number, name: string) {
      const [value, place] = [row.values[at] ?? null, row.places[at] ?? null];
      return value === null || place === null ? fill(labels.spokenOut, { name }) : fill(labels.spoken, { name, place, amount: numbers.full(value) });
    },
  };
}

export type Race = ReturnType<typeof readRace>;
