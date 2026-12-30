/** What the numbers say: from a customer's points to days, months and words. No React in here. */

export type GoalPoint = {
  /** An ISO date or time: '2026-12', '2026-12-23' or '2026-12-23T14:00'. Or a plain name, such as 'Round 4'. */
  x: string;
  /** null where there is no number. */
  y: number | null;
};

export const defaultLabels = {
  /** Cluster and Ledge, after the count of days. */
  over: 'over the goal of {goal}',
  /** Ledge, while one month is pressed. */
  overIn: 'over the goal of {goal} in {group}',
  /** Ledge, where the count of the others has no room on the drawing. */
  also: '{text}, {count} under',
  /** Cluster, under the amount of one day. */
  overBy: '{amount} over the goal of {goal}',
  underBy: '{amount} under the goal of {goal}',
  /** Ledge: the two counts on the drawing. */
  countOver: '{count} over',
  countUnder: '{count} under',
  /** Cluster: the day that has no number yet. */
  today: 'Today',
  /** Cluster and Sheet, where not all days have room. */
  cut: 'The last {count} are drawn',
  /** Soft, Sheet and Two-tone. */
  goal: 'Goal {goal}',
  /** Soft and Sheet, after the count of days. The second one if there is only one month. */
  front: 'over the goal in {group}, {all} in all {count}',
  frontOnly: 'over the goal, of {count} in all',
  /** Soft and Sheet, after the amount of one day. */
  dayOver: '{when}, {amount} over the goal',
  dayUnder: '{when}, {amount} under the goal',
  /** Two-tone: over the two figures. */
  blockOver: 'Over in {group}',
  blockUnder: 'Under in {group}',
  blockOverOnly: 'Over the goal',
  blockUnderOnly: 'Under the goal',
  blockOverBy: 'Over by',
  blockUnderBy: 'Under by',
  /** Soft: under the name of a month. */
  of: 'of {count}',
  /** Over the list of months in Ledge, and its name for a screen reader in all designs. */
  list: 'Days over',
  /** What a screen reader says of a month. */
  spoken: '{group}, {over} of {count} over the goal',
  /** There is no number for this day. */
  noData: 'No data',
  /** There is no number at all. */
  empty: 'No numbers yet',
};

export type GoalLabels = typeof defaultLabels;

export type AreaGoalProps = {
  title: string;
  /** The numbers, one for each day. Hours, weeks and months work too, but Cluster is made for days. */
  series: { name: string; points: GoalPoint[] };
  /** The line to reach. A day exactly on it counts as over. */
  goal: number;
  /** The day you are on. Later points are left out. Left out: the last point that has a number. */
  now?: string;
  /** 'percent' takes 82 for 82%. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** For times that end in Z or an offset: the zone they are shown in. Other times are shown as they are written. */
  timeZone?: string;
  /** Cluster: the first day of a week. 0 is Sunday, 1 is Monday. */
  weekStart?: number;
  /** Pixels of the drawing. Left out: what the design looks best at. */
  height?: number;
  labels?: Partial<GoalLabels>;
};

export type Day = {
  value: number | null;
  isOver: boolean;
  /** Its month. */
  group: number;
  /** For Cluster: '25'. */
  short: string;
  /** 'Wed, Nov 25' */
  when: string;
  spoken: string;
  amount: string;
  /** How far it is from the goal. */
  gap: string;
};

export type Group = {
  /** With the year, if there is more than one. */
  name: string;
  /** Without it: 'Dec'. */
  short: string;
  /** Its first day. */
  from: number;
  /** All its days, also those without a number. */
  length: number;
  over: number;
  under: number;
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
type Unit = 'hour' | 'day' | 'week' | 'month' | 'year';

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

const formats: Record<Unit, { short: Intl.DateTimeFormatOptions; when: Intl.DateTimeFormatOptions; spoken: Intl.DateTimeFormatOptions }> = {
  hour: { short: { hour: 'numeric' }, when: { weekday: 'short', hour: 'numeric', minute: '2-digit' }, spoken: { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' } },
  day: { short: { day: 'numeric' }, when: { weekday: 'short', month: 'short', day: 'numeric' }, spoken: { weekday: 'long', month: 'long', day: 'numeric' } },
  week: { short: { day: 'numeric' }, when: { month: 'short', day: 'numeric' }, spoken: { month: 'long', day: 'numeric' } },
  month: { short: { month: 'short' }, when: { month: 'short', year: 'numeric' }, spoken: { month: 'long', year: 'numeric' } },
  year: { short: { year: 'numeric' }, when: { year: 'numeric' }, spoken: { year: 'numeric' } },
};
const lengths: [Unit, number, number][] = [
  ['hour', HOUR, HOUR],
  ['day', 23 * HOUR, 25 * HOUR],
  ['week', 7 * DAY, 7 * DAY],
  ['month', 28 * DAY, 31 * DAY],
  ['year', 365 * DAY, 366 * DAY],
];

/** How far apart the points are: that decides how a date is written, and what lies together in one group. */
function measure(times: number[], sample: string) {
  const steps = times.slice(1).map((time, i) => time - times[i]!);
  const step = steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? (sample.length === 7 ? 30 * DAY : sample.length > 10 ? HOUR : DAY);
  const unit: Unit = step >= 360 * DAY ? 'year' : step >= 28 * DAY ? 'month' : step >= 7 * DAY ? 'week' : step >= 23 * HOUR ? 'day' : 'hour';
  // '12 days' is only true if a point is a day. Every second hour, for example, has no word
  return { unit, isWhole: lengths.some(([name, least, most]) => name === unit && step >= least && step <= most) };
}

export const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (all, name: string) => words[name] ?? all);

const dayOf = (time: number) => Math.floor(time / DAY);

export function readGoal(props: AreaGoalProps) {
  const { series, goal, now, format = 'number', currency = 'USD', locale = 'en-US', timeZone = 'UTC', weekStart = 0 } = props;
  const { points } = series;
  const hasDates = points.length > 0 && points.every(({ x }) => isDate(x));
  const read = clockReader(timeZone);
  let row = points.map(({ x, y }) => ({ key: hasDates ? read(x) : x, value: typeof y === 'number' && Number.isFinite(y) ? y : null }));
  row = row.filter(({ key }) => !Number.isNaN(key));
  let unit: Unit | undefined;
  let isWhole = false;
  let isTodayOpen = false;

  if (hasDates && row.length) {
    row.sort((a, b) => Number(a.key) - Number(b.key));
    ({ unit, isWhole } = measure(row.map(({ key }) => Number(key)), points[0]!.x.trim()));
    if (unit === 'day') row = row.map(({ key, value }) => ({ key: dayOf(Number(key)) * DAY, value }));
  }
  const table = new Map(row.map(({ key, value }) => [key, value]));
  let keys = [...table.keys()];
  if (unit === 'day') {
    // A day that was left out is a day without a number. Only a slip of the pen makes a chart of more than twenty years
    const [first, last] = [Number(keys[0]), Number(keys.at(-1))];
    const count = (last - first) / DAY + 1;
    if (count <= 7500) keys = Array.from({ length: count }, (_, i) => first + i * DAY);
  }
  const current = now === undefined ? undefined : hasDates ? read(now) : now;
  if (typeof current === 'number') keys = keys.filter((key) => Number(key) <= current);
  else if (current !== undefined && keys.includes(current)) keys = keys.slice(0, keys.indexOf(current) + 1);
  while (keys.length && (table.get(keys.at(-1)!) ?? null) === null) keys.pop();
  if (unit === 'day' && keys.length && typeof current === 'number') isTodayOpen = dayOf(current) === dayOf(Number(keys.at(-1))) + 1;

  const style: Intl.NumberFormatOptions = format === 'money' ? { style: 'currency', currency } : format === 'percent' ? { style: 'percent', maximumFractionDigits: 1 } : { maximumFractionDigits: 2 };
  const size = format === 'percent' ? 100 : 1;
  const amounts = new Intl.NumberFormat(locale, style);
  const plain = new Intl.NumberFormat(locale);
  const units = unit && isWhole ? new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }) : plain;
  const dates = (options: Intl.DateTimeFormatOptions) => {
    const writer = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return (key: number | string) => (typeof key === 'number' ? writer.format(key).replace(/\bSept\b(?!\.)/, 'Sep') : key);
  };
  const [short, when, spoken] = unit ? [dates(formats[unit].short), dates(formats[unit].when), dates(formats[unit].spoken)] : [String, String, String];

  // Hours lie together by day, days and weeks by month, months by year
  const groupOf = (key: number | string) => {
    if (typeof key === 'string' || unit === 'year') return 0;
    const date = new Date(key);
    return unit === 'hour' ? dayOf(key) : unit === 'month' ? date.getUTCFullYear() : date.getUTCFullYear() * 12 + date.getUTCMonth();
  };
  const groupKeys = [...new Set(keys.map(groupOf))];
  const isLong = groupKeys.length > (unit === 'hour' ? 7 : 12);
  const shortest: Intl.DateTimeFormatOptions = unit === 'hour' ? { weekday: 'short' } : unit === 'month' || unit === 'year' ? { year: 'numeric' } : { month: 'short' };
  // Plain names have no months. All of them are one group, which needs no name
  const [shortOf, nameOf] = [shortest, !isLong ? shortest : unit === 'hour' ? { month: 'short', day: 'numeric' } as const : { ...shortest, year: 'numeric' } as const].map((options) => (unit ? dates(options) : () => ''));
  const groups: Group[] = [];
  const days = keys.map((key, i): Day => {
    const value = table.get(key) ?? null;
    const isOver = value !== null && value >= goal;
    if (!i || groupOf(key) !== groupOf(keys[i - 1]!)) groups.push({ name: nameOf!(key), short: shortOf!(key), from: i, length: 0, over: 0, under: 0 });
    const group = groups.at(-1)!;
    group.length++;
    if (value !== null) group[isOver ? 'over' : 'under']++;
    return {
      value,
      isOver,
      group: groups.length - 1,
      short: short(key),
      when: when(key),
      spoken: spoken(key),
      amount: value === null ? (props.labels?.noData ?? defaultLabels.noData) : amounts.format(value / size),
      gap: value === null ? '' : amounts.format(Math.abs(value / size - goal / size)),
    };
  });

  const first = Number(keys[0]);
  // 4 January 1970 was a Sunday
  const weekday = (day: number) => (((day - 3 - weekStart) % 7) + 7) % 7;
  const weekdays = dates({ weekday: 'short' });
  return {
    days,
    groups,
    isEmpty: !days.length,
    /** The whole time as one group. */
    whole: groups.reduce((all, group) => ({ ...all, length: all.length + group.length, over: all.over + group.over, under: all.under + group.under }), { name: '', short: '', from: 0, length: 0, over: 0, under: 0 } as Group),
    /** The goal without needless cents. */
    goalText: new Intl.NumberFormat(locale, { ...style, ...(Number.isInteger(goal) && { minimumFractionDigits: 0, maximumFractionDigits: 0 }) }).format(goal / size),
    /** '12 days', in the language of the reader. */
    count: (count: number) => units.format(count),
    plain: (count: number) => plain.format(count),
    /** Only days have a week: where the first one stands in it, and the names of its days. */
    week: unit === 'day' && keys.length ? { lead: weekday(dayOf(first)), names: Array.from({ length: 7 }, (_, i) => weekdays((3 + weekStart + i) * DAY)) } : { lead: 0, names: [] },
    /** The day after the last number is today. */
    isTodayOpen,
    words: { ...defaultLabels, ...(unit !== 'day' && { list: 'Over the goal' }), ...props.labels },
  };
}
