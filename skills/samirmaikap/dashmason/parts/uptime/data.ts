/** What the faults say: from a customer's list to days, breaks and words. No React in here. */

export type UptimeFault = {
  /** When it began, as an ISO date or time: '2026-10-21', '2026-10-21T14:05' or '2026-10-21T14:05:00Z'. */
  start: string;
  /** How long it lasted. What goes on after midnight counts for the next day. */
  minutes: number;
};

export type UptimeService = { name: string; faults: UptimeFault[] };

/** Words in curly brackets are filled in. Leave them as they are. */
export type UptimeLabels = {
  good: string;
  of: string;
  today: string;
  untilToday: string;
  range: string;
  longest: string;
  empty: string;
  /** Only read out: the whole card, a fault, and a time without one. */
  summary: string;
  fault: string;
  run: string;
};

export type UptimeProps = {
  title: string;
  services: UptimeService[];
  /** The last day, as an ISO date or time. The days are counted back from here. */
  now: string;
  /** How many days, with the last one. */
  days?: number;
  locale?: string;
  /** For times that end in Z or an offset: the zone whose midnight counts. Other times are taken as they are written. */
  timeZone?: string;
  labels?: Partial<UptimeLabels>;
};

/** Days of one service that belong together: a break, or the time between two breaks. */
export type Piece = {
  service: number;
  /** The first day, counted from 0, and the day after the last one. */
  from: number;
  to: number;
  days: number;
  /** 0 for a time without a fault. */
  minutes: number;
  /** '335 min' or '31 days', and the same in two parts. */
  amount: string;
  count: string;
  unit: string;
  /** When it was, line by line: ['21 Oct 95 min', '22 Oct 240 min']. */
  when: string[];
  /** The same in one short line: '21 Oct to 22 Oct'. */
  span: string;
  spoken: string;
};

export type Service = {
  name: string;
  percent: string;
  breaks: Piece[];
  runs: Piece[];
  /** For each day: was there a fault? */
  isDown: boolean[];
};

export type Uptime = ReturnType<typeof readUptime>;

export const defaultLabels: UptimeLabels = {
  good: '{good} of {days}',
  of: 'of {days}',
  today: 'Today',
  untilToday: '{from} to today',
  range: '{from} to {to}',
  longest: '{service}, longest fault',
  empty: 'No services yet',
  summary: '{title}, last {days} days: {good} of {days}. {services}',
  fault: '{service}, {when}, fault of {minutes}',
  run: '{service}, {when}, {days} without a fault',
};

const MINUTE = 60_000;
const DAY = 1440 * MINUTE;

const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (all, name: string) => words[name] ?? all);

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

/** Writes numbers, amounts and days the way the reader's language does. `first` is the first day. */
function createWriter(locale: string, first: number) {
  const number = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 2 });
  const wholePercent = new Intl.NumberFormat(locale, { style: 'percent' });
  const amountOf = (unit: 'minute' | 'day', unitDisplay: 'short' | 'long') => {
    const format = new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay });
    // British English writes "335 mins". A short unit has no plural here, so it is "335 min"
    const plain = (text: string) => text.replace(/\bmins\b/, 'min');
    return (value: number) => {
      const parts = format.formatToParts(value);
      const only = (isUnit: boolean) => plain(parts.filter(({ type }) => type !== 'literal' && (type === 'unit') === isUnit).map((part) => part.value).join(''));
      return { amount: plain(format.format(value)), count: only(false), unit: only(true) };
    };
  };
  const dateOf = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return (day: number) => format.format(first + day * DAY).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  return {
    number: (value: number) => number.format(value),
    /** Rounded down, so that a service with a fault never says 100%. */
    percent: (share: number) => {
      const floor = Math.floor(share * 1e4 + 1e-7) / 1e4;
      return (floor === 0 || floor === 1 ? wholePercent : percent).format(floor);
    },
    minutes: amountOf('minute', 'short'),
    spokenMinutes: amountOf('minute', 'long'),
    days: amountOf('day', 'long'),
    date: dateOf({ day: 'numeric', month: 'short' }),
    weekday: dateOf({ weekday: 'short', day: 'numeric', month: 'short' }),
    month: dateOf({ month: 'short' }),
  };
}

/** The minutes without service on each day. What was too short to count is still one minute. */
function countMinutes(faults: UptimeFault[], first: number, days: number, read: (iso: string) => number) {
  const down = Array<number>(days).fill(0);
  for (const { start, minutes } of faults) {
    const begin = (read(start) - first) / MINUTE;
    if (!(minutes > 0) || Number.isNaN(begin)) continue;
    for (let day = Math.max(0, Math.floor(begin / 1440)); day < days && day * 1440 < begin + minutes; day++)
      down[day]! += Math.min(begin + minutes, (day + 1) * 1440) - Math.max(begin, day * 1440);
  }
  return down.map((minutes) => (minutes > 0 ? Math.min(1440, Math.max(1, Math.round(minutes))) : 0));
}

/** Turns the faults into days, breaks and words. */
export function readUptime(props: UptimeProps) {
  const { title, now, locale = 'en-US', timeZone = 'UTC' } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const days = Math.max(1, Math.round(props.days ?? 90));
  const read = clockReader(timeZone);
  const today = Math.floor(read(now) / DAY);
  // Without a last day there is nothing to count
  const given = Number.isNaN(today) ? [] : props.services;
  const first = ((today || 0) - days + 1) * DAY;
  const write = createWriter(locale, first);

  const spanOf = (from: number, to: number) => (to === days ? fill(labels.untilToday, { from: write.date(from) }) : fill(labels.range, { from: write.date(from), to: write.date(to - 1) }));
  const whenOf = (down: number[], from: number, to: number) => {
    if (to - from === 1) return [to === days ? labels.today : write.weekday(from)];
    // Two days have room to say how long each one was
    return down[from] && to - from === 2 ? [from, from + 1].map((day) => `${write.date(day)} ${write.minutes(down[day]!).amount}`) : [spanOf(from, to)];
  };

  const services = given.map(({ name, faults }, service): Service => {
    const down = countMinutes(faults, first, days, read);
    const pieces: Piece[] = [];
    for (let from = 0, to = 1; from < days; from = to, to++) {
      while (to < days && Boolean(down[to]) === Boolean(down[from])) to++;
      const minutes = down.slice(from, to).reduce((sum, value) => sum + value, 0);
      const when = whenOf(down, from, to);
      const words = { service: name, when: when.join(', '), minutes: write.spokenMinutes(minutes).amount, days: write.days(to - from).amount };
      const span = to - from === 1 ? when[0]! : spanOf(from, to);
      pieces.push({ service, from, to, days: to - from, minutes, ...(minutes ? write.minutes(minutes) : write.days(to - from)), when, span, spoken: fill(minutes ? labels.fault : labels.run, words) });
    }
    const lost = down.reduce((sum, value) => sum + value, 0);
    return { name, percent: write.percent(1 - lost / (days * 1440)), breaks: pieces.filter(({ minutes }) => minutes), runs: pieces.filter(({ minutes }) => !minutes), isDown: down.map(Boolean) };
  });

  const breaks = services.flatMap((service) => service.breaks);
  const longest = breaks.reduce<Piece | undefined>((best, one) => (one.minutes > (best?.minutes ?? 0) ? one : best), undefined);
  const count = Array.from({ length: days }, (_, day) => day).filter((day) => !services.some(({ isDown }) => isDown[day])).length;
  const words = { title, good: write.number(count), days: write.number(days) };

  return {
    title,
    services,
    breaks,
    days,
    /** The break with the most minutes. */
    longest,
    /** Days on which no service had a fault. */
    good: { count: words.good, of: fill(labels.of, words), whole: fill(labels.good, words) },
    /** The first of each month. */
    months: Array.from({ length: days }, (_, day) => ({ day, name: write.month(day) })).filter(({ day }) => day > 0 && new Date(first + day * DAY).getUTCDate() === 1),
    span: spanOf(0, days),
    today: labels.today,
    longestOf: (service: string) => fill(labels.longest, { service }),
    empty: labels.empty,
    summary: services.length ? fill(labels.summary, { ...words, services: services.map(({ name, percent }) => `${name} ${percent}`).join(', ') }) : `${title}. ${labels.empty}`,
  };
}
