/** What the customer hands over, and what all designs read from it: days as numbers, the words, and who waits for whom. No React in here. */

export type TimePlanTask = {
  /** A name for `after`, `selected` and `onSelect`. Every task needs a different one. */
  id: string;
  name: string;
  /** Who does it. */
  who?: string;
  /** The first day, such as '2026-12-09'. */
  start: string;
  /** The last day. It counts too. Leave it out for a moment, which takes no days. */
  end?: string;
  /** How far it is, in percent. */
  done?: number;
  /** The ids of the tasks it waits for. */
  after?: string[];
};

export const defaultLabels = {
  /** The large figure. */
  days: '{count} days',
  day: '1 day',
  lastDay: 'Last day',
  finished: 'Finished',
  empty: 'No tasks yet',
  /** Under the figure. */
  until: 'until {task}, {date}',
  untilEnd: 'until the end, {date}',
  endsToday: 'ends today, {date}',
  late: 'late, the end was {date}',
  allDone: 'everything is done',
  addFirst: 'Add the first task and its days.',
  /** For one task. */
  span: '{from} to {to}',
  done: 'done',
  part: '{share} done',
  notStarted: 'not started',
  after: 'after {tasks}',
  waits: 'waits for {tasks}',
  free: 'waits for nothing',
  /** In the drawings. */
  today: 'Today',
  daysLeft: 'days left',
  dayLeft: 'day left',
};

export type TimePlanLabels = typeof defaultLabels;

export type TimePlanProps = {
  /** What is planned, such as "Spring collection". */
  title: string;
  tasks: TimePlanTask[];
  /** The day it is, such as '2026-12-19'. The card has no clock of its own, so server and browser draw the same. */
  today: string;
  locale?: string;
  /** The id of the task that is pressed, or null. Left out: the card keeps it by itself. */
  selected?: string | null;
  defaultSelected?: string | null;
  /** A task was pressed. null: back to the whole plan. */
  onSelect?: (id: string | null) => void;
  labels?: Partial<TimePlanLabels>;
};

export type Task = {
  id: string;
  name: string;
  who?: string;
  /** Its place in `tasks`. */
  index: number;
  /** The day it begins, and the day after its last one, counted from the first day of the plan. */
  from: number;
  to: number;
  /** In percent, and the day up to which it is done. */
  share: number;
  reached: number;
  /** A running one has begun, or should have. */
  state: 'done' | 'running' | 'waiting';
  /** The places of the tasks it waits for. */
  waitsFor: number[];
  words: Words;
  /** "45%" and "45% done", as this language writes it. */
  percent: string;
  progress: string;
};

/** What stands in the head: for the whole plan, or for one task. */
export type Words = {
  title: string;
  figure: string;
  lines: string[];
};

const dayLength = 24 * 60 * 60 * 1000;
/** Days since 1970, the same in every time zone. */
const dayOf = (date: string) => Math.round(Date.parse(`${date.slice(0, 10)}T00:00Z`) / dayLength);

const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (whole, key: string) => words[key] ?? whole);

export function readPlan({ title, tasks: given, today: now, locale = 'en-US', ...props }: TimePlanProps) {
  const labels = { ...defaultLabels, ...props.labels };
  const first = given.length ? Math.min(...given.map(({ start }) => dayOf(start))) : dayOf(now);
  const today = dayOf(now) - first;

  const days = given.map(({ start, end }) => {
    const from = dayOf(start) - first;
    return { from, to: end === undefined ? from : Math.max(from, dayOf(end) - first + 1) };
  });
  /** How many days the plan has. */
  const length = Math.max(1, ...days.map(({ to }) => to));

  // A plan that is longer than eleven months needs the year
  const calendar = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC', ...(length > 330 && { year: 'numeric' }) });
  /** A day of the plan as a word, which never breaks into two lines. British English writes "Sept", all other months have three letters. */
  const dateOf = (day: number) => calendar.format((first + day) * dayLength).replace(/\bSept\b(?!\.)/, 'Sep').replace(/\s/g, '\u00a0');
  /** The same in two words. What a language writes after the number of a day, such as a point, stands in neither. */
  const dayAndMonth = (day: number) => {
    const parts = calendar.formatToParts((first + day) * dayLength);
    const at = parts.findIndex(({ type }) => type === 'day');
    const others = parts.filter((part, i) => i !== at && !(i === at + 1 && part.type === 'literal'));
    return [parts[at]?.value ?? '', others.map(({ value }) => value).join('').trim().replace(/\bSept\b(?!\.)/, 'Sep')] as const;
  };
  const percent = new Intl.NumberFormat(locale, { style: 'percent' });
  const number = new Intl.NumberFormat(locale);
  const list = new Intl.ListFormat(locale, { type: 'conjunction' });
  const countOf = (count: number) => (count === 1 ? labels.day : fill(labels.days, { count: number.format(count) }));

  const tasks = given.map(({ id, name, who, done = 0, after = [] }, index): Task => {
    const { from, to } = days[index]!;
    const share = Math.max(0, Math.min(100, done));
    const state = share === 100 ? 'done' : share || from <= today ? 'running' : 'waiting';
    const waitsFor = [...new Set(after)].map((other) => given.findIndex((task) => task.id === other)).filter((place) => place >= 0 && place !== index);
    const written = percent.format(Math.round(share) / 100);
    const progress = state === 'done' ? labels.done : state === 'running' ? fill(labels.part, { share: written }) : labels.notStarted;
    const names = list.format(waitsFor.map((place) => given[place]!.name));
    return {
      id, name, who, index, from, to, share, state, waitsFor, progress,
      reached: from + ((to - from) * share) / 100,
      percent: written,
      words: {
        title: name,
        figure: to - from < 2 ? dateOf(from) : fill(labels.span, { from: dateOf(from), to: dateOf(to - 1) }),
        lines: [[who, progress].filter(Boolean).join(', '), names ? fill(state === 'waiting' ? labels.waits : labels.after, { tasks: names }) : labels.free],
      },
    };
  });

  /** In the order they begin. */
  const order = [...tasks].sort((a, b) => a.from - b.from || a.index - b.index);
  const [opening] = order;
  /** The task with which the plan ends. */
  const closing = tasks.reduce<Task | undefined>((best, task) => (!best || task.to > best.to || (task.to === best.to && task.from > best.from) ? task : best), undefined);

  /** The head at rest: the days until what counts next. */
  const rest = (): [figure: string, line: string] => {
    if (!opening || !closing) return [labels.empty, labels.addFirst];
    const until = ({ name, from }: Task): [string, string] => [countOf(from - today), fill(labels.until, { task: name, date: dateOf(from) })];
    const end = length - 1;
    const date = dateOf(end);
    if (tasks.every(({ state }) => state === 'done')) return [labels.finished, labels.allDone];
    if (today < opening.from) return until(opening);
    if (today < closing.from) return until(closing);
    if (today < end) return [countOf(end - today), fill(labels.untilEnd, { date })];
    return today === end ? [labels.lastDay, fill(labels.endsToday, { date })] : [countOf(today - end), fill(labels.late, { date })];
  };
  const [figure, line] = rest();

  return {
    tasks,
    order,
    length,
    today,
    /** Is today a day of this plan? Before and after it only the head says what day it is. */
    isRunning: tasks.length > 0 && today >= 0 && today < length,
    dateOf,
    dayAndMonth,
    labels,
    words: { title, figure, lines: [line] } satisfies Words,
  };
}

export type Plan = ReturnType<typeof readPlan>;

/** Everything about a task in one sentence, for a screen reader. */
export const sentence = ({ title, figure, lines }: Words) => [title, figure, ...lines].join(', ');
