/** Turns your points into a week: up to seven days with 24 hours each. No React in here. */

export type BusyHoursPoint = {
  /**
   * An hour as an ISO time (`'2026-12-19T13:00'`), or a day and an hour (`'Sat 13:00'`).
   * Points for the same day of the week and the same hour are added up, such as four Saturdays at 13:00.
   */
  x: string;
  y: number | null;
};

export type BusyHoursSeries = { name: string; points: BusyHoursPoint[] };

export type BusyHoursLabels = {
  /** What stands beside the busiest hour. `{amount}` is '42 orders'. */
  most: string;
  /** The same, when another hour has just as many. */
  equal: string;
  /** What stands beside any other hour. `{when}` is the busiest hour, `{count}` how many it has. */
  other: string;
  /** In Soft, Sheet and Two-tone, after the period. */
  where: string;
  /** Nothing to draw at all. */
  empty: string;
};

export type BusyHoursProps = {
  title: string;
  /** What the numbers span, such as 'last 4 weeks'. */
  period?: string;
  /** What is counted: `{ one: 'order', many: 'orders' }`. Left out: only the numbers stand there. */
  unit?: { one: string; many: string };
  /** One series. Several are added up, such as the orders of each shop. The day of the first point is the first day. */
  series: BusyHoursSeries | BusyHoursSeries[];
  format?: 'number' | 'money';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  /** Decides how numbers and hours are written: '1 PM' in 'en-US', '13:00' in 'en-GB'. */
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. */
  timeZone?: string;
  labels?: Partial<BusyHoursLabels>;
};

export type Hour = {
  day: number;
  hour: number;
  value: number;
  /** Its share of the busiest hour, from 0 to 1. */
  part: number;
  /** '42' */
  count: string;
  /** '42 orders' */
  amount: string;
  /** 'Sat 13:00' */
  when: string;
  /** '42 orders, more than in any other hour' */
  line: string;
  /** For a screen reader: 'Saturday 13:00, 42 orders'. */
  spoken: string;
};

export type Day = {
  /** 'Sat' */
  name: string;
  hours: Hour[];
  /** The hour with the most. */
  peak: number;
  /** All 24 hours together, from the longest writing to the shortest: '518 orders', '518'. */
  totals: string[];
};

export type Week = ReturnType<typeof readWeek>;

export const defaultLabels: Omit<BusyHoursLabels, 'empty'> = {
  most: '{amount}, more than in any other hour',
  equal: '{amount}, no hour has more',
  other: '{amount}. Most on {when}, {count}',
  where: 'Most on {when}',
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const allHours = Array.from({ length: 24 }, (_, hour) => hour);

/** Puts words into the places of a label. */
const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (place, name: string) => words[name] ?? place);

/** The sum, without the crumbs that computers leave: 0.1 + 0.2 is 0.3. */
const add = (values: number[]) => Number(values.reduce((sum, value) => sum + value, 0).toFixed(6));

/**
 * Reads an ISO time as the clock on the wall shows it, in milliseconds. From here on everything counts in UTC,
 * so a server and a browser in different zones draw the same week.
 */
function clockReader(timeZone: string): (iso: string) => number {
  // Swedish writes a time as 2026-12-23 14:00:00, which can be read back
  const clock = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'medium' });
  return (iso) => {
    const text = iso.trim().replace(' ', 'T');
    if (!/(Z|[+-]\d\d:?\d\d)$/i.test(text)) return Date.parse(`${text}Z`);
    const instant = Date.parse(text);
    return Number.isNaN(instant) ? instant : Date.parse(`${clock.format(instant).replace(' ', 'T')}Z`);
  };
}

type Spot = { day: string; hour: number; value: number };

/** The days in their order, and on which day and in which hour each point lies. */
function sortPoints(points: BusyHoursPoint[], locale: string, timeZone: string) {
  const known = points.map(({ x, y }) => ({ x, value: y !== null && Number.isFinite(y) ? y : 0 }));

  if (points.every(({ x }) => /^\d{4}-\d\d-\d\d[T ]\d\d/.test(x.trim()))) {
    const read = clockReader(timeZone);
    const found = known.map(({ x, value }) => ({ time: read(x), value })).filter(({ time }) => !Number.isNaN(time));
    const weekdayOf = (time: number) => new Date(time).getUTCDay();
    // Without any points it is an empty week from Monday on
    const first = found[0]?.time ?? Date.UTC(2026, 0, 5);
    const dates = found.map(({ time }) => Math.floor(time / DAY));
    // Less than a week shows only its own days. From a week on a day without points is a closed one
    const count = found.length ? Math.min(7, Math.max(...dates) - Math.min(...dates) + 1) : 7;
    const start = count < 7 ? Math.min(...dates) * DAY : first;
    const nameOf = (weekday: 'short' | 'long') => new Intl.DateTimeFormat(locale, { weekday, timeZone: 'UTC' });
    const [short, long] = [nameOf('short'), nameOf('long')];
    const days = Array.from({ length: count }, (_, i) => start + i * DAY).map((time) => ({ key: String(weekdayOf(time)), name: short.format(time), spoken: long.format(time) }));
    const spots = found.map(({ time, value }): Spot => ({ day: String(weekdayOf(time)), hour: new Date(time).getUTCHours(), value }));
    return { days, spots };
  }

  const spots = known.flatMap(({ x, value }): Spot[] => {
    const [, day, hour] = /^(.+?)[\s,]+(\d{1,2})(?:[:.]\d\d)?$/.exec(x.trim()) ?? [];
    return day && Number(hour) < 24 ? [{ day, hour: Number(hour), value }] : [];
  });
  const names = [...new Set(spots.map(({ day }) => day))].slice(0, 7);
  return { days: names.map((name) => ({ key: name, name, spoken: name })), spots };
}

/** How hours are written: '13:00' where the clock runs to 24, and '1 PM' where it runs to 12. */
function createClock(locale: string) {
  const twelve = new Intl.DateTimeFormat(locale, { hour: 'numeric', timeZone: 'UTC' });
  const isTwelve = /h1[12]/.test(twelve.resolvedOptions().hourCycle ?? '');
  const clock = isTwelve ? twelve : new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
  return {
    // 6:00 and not 06:00, on every machine
    names: allHours.map((hour) => clock.format(hour * HOUR).replace(/^0(?=\d)/, '').replace(/\s/g, '\u00a0')),
    /** Only the number, for a small drawing. */
    digits: allHours.map((hour) => String(isTwelve ? hour % 12 || 12 : hour)),
  };
}

export function readWeek(props: BusyHoursProps) {
  const { title, period, unit, format = 'number', currency = 'USD', locale = 'en-US', timeZone = 'UTC' } = props;
  const labels = { ...defaultLabels, empty: unit ? `No ${unit.many} yet` : 'No numbers yet', ...props.labels };
  const { days: names, spots } = sortPoints([props.series].flat().flatMap(({ points }) => points), locale, timeZone);
  const clock = createClock(locale);

  const table = new Map<string, number[]>();
  for (const { day, hour, value } of spots) {
    const key = `${day} ${hour}`;
    table.set(key, [...(table.get(key) ?? []), value]);
  }
  const values = names.map(({ key }) => allHours.map((hour) => add(table.get(`${key} ${hour}`) ?? [])));

  const style: Intl.NumberFormatOptions = format === 'money' ? { style: 'currency', currency } : {};
  const isWhole = values.flat().every(Number.isInteger);
  const number = new Intl.NumberFormat(locale, { ...style, ...(isWhole ? { maximumFractionDigits: 0 } : format === 'money' ? {} : { maximumFractionDigits: 2 }) });
  // Without the 0, Node writes '$3.0K' where a browser writes '$3K', and React would complain
  const compact = new Intl.NumberFormat(locale, { ...style, notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 });
  const plural = new Intl.PluralRules(locale);
  const withUnit = (value: number, text: string) => (unit ? `${text} ${plural.select(value) === 'one' ? unit.one : unit.many}` : text);

  // The busiest hour. When two are equal, the earlier day
  const most = Math.max(0, ...values.flat());
  const equals = values.flat().filter((value) => value === most).length;
  const at = values.flat().indexOf(most);
  const best = most > 0 ? { day: Math.floor(at / 24), hour: at % 24 } : undefined;
  const whenOf = (day: number, hour: number) => `${names[day]!.name} ${clock.names[hour]!}`;
  const bestWords = best ? { when: whenOf(best.day, best.hour), count: number.format(most) } : { when: '', count: '' };

  const days = values.map((row, day): Day => {
    const total = add(row);
    return {
      name: names[day]!.name,
      peak: row.indexOf(Math.max(...row)),
      totals: [withUnit(total, number.format(total)), withUnit(total, compact.format(total)), compact.format(total)],
      hours: row.map((value, hour): Hour => {
        const count = number.format(value);
        const amount = withUnit(value, count);
        return {
          day,
          hour,
          value,
          part: best ? Math.max(0, value) / most : 0,
          count,
          amount,
          when: whenOf(day, hour),
          line: fill(value < most ? labels.other : equals > 1 ? labels.equal : labels.most, { amount, ...bestWords }),
          spoken: `${names[day]!.spoken} ${clock.names[hour]!}, ${amount}`,
        };
      }),
    };
  });

  const beginning = period ? period.charAt(0).toLocaleUpperCase(locale) + period.slice(1) : '';
  return {
    days,
    /** Where most is going on. Undefined when there is nothing at all. */
    best,
    /** The same number, short: '1.3K'. */
    brief: (value: number) => compact.format(value),
    clock,
    empty: labels.empty,
    title,
    /** 'Orders by day and hour, last 4 weeks' */
    fullTitle: [title, period].filter(Boolean).join(', '),
    /** 'Last 4 weeks. Most on Sat 13:00' */
    about: [beginning, best && fill(labels.where, bestWords)].filter(Boolean).join('. '),
    /** The two ends of the scale. */
    ends: [number.format(0), bestWords.count] as const,
  };
}
