import type { ReactNode } from 'react';

/** What a calendar is made of: from a customer's events to days, hours and words. No React state in here. */

export type CalendarItem = {
  /** Every event needs its own. */
  id: string;
  label: string;
  /** '2026-12-17' is the whole day, '2026-12-17T09:30' is a time of that day. */
  start: string;
  /** The last day, or the time it ends on the same day. Left out: one day, or a moment without a length. */
  end?: string;
  /** The `id` of one of the kinds. */
  kind?: string;
  /** The same word in events that come back, such as a daily pickup. On days that touch they are drawn as one. */
  series?: string;
  /** Runs beside the work and takes no time, such as a discount. */
  aside?: boolean;
  /** Nobody works on these days. */
  closed?: boolean;
};

export type CalendarKind = {
  id: string;
  label: string;
  /** Only Soft, Sheet and Two-tone show it. */
  icon?: ReactNode;
};

/** {label}, {from}, {to}, {time}, {when} and {count} are filled in. */
export const defaultLabels = {
  newEvent: 'New event',
  today: 'Today',
  previousMonth: 'Month before',
  nextMonth: 'Month after',
  previousWeek: 'Week before',
  nextWeek: 'Week after',
  view: 'View',
  month: 'Month',
  week: 'Week',
  allDay: 'All day',
  range: '{from} to {to}',
  now: 'Now, until {time}',
  until: 'until {time}',
  over: 'Over',
  empty: 'Nothing on',
  more: '{count} more',
  atOnce: '{count} at once',
  free: 'h free',
  taken: 'h taken',
  name: 'Name',
  kind: 'Kind',
  day: 'Day',
  lastDay: 'Last day',
  from: 'From',
  to: 'To',
  earlier: 'earlier',
  later: 'later',
  remove: 'Remove',
  done: 'Done',
  close: 'Close',
  undo: 'Undo',
  undone: 'Undone',
  added: '{label} is on {when}',
  moved: '{label} is now on {when}',
  removed: '{label} is removed',
  clash: 'same time as {label}',
  closedThen: 'closed that day',
};
export type CalendarLabels = typeof defaultLabels;

export type CalendarProps = {
  /** What an event can be. Their order decides the colours. */
  kinds: CalendarKind[];
  items?: CalendarItem[];
  defaultItems?: CalendarItem[];
  /** All events after one was added, changed or removed. */
  onChange?: (items: CalendarItem[]) => void;
  /** The day that is chosen, such as '2026-12-19'. It decides which month is seen. */
  selected?: string;
  defaultSelected?: string;
  onSelect?: (day: string) => void;
  /** The `id` of the event whose window is open, or null. */
  open?: string | null;
  defaultOpen?: string | null;
  onOpenChange?: (id: string | null) => void;
  /** Only in Soft, Sheet and Two-tone. The others show month and week together. */
  view?: 'month' | 'week';
  defaultView?: 'month' | 'week';
  onViewChange?: (view: 'month' | 'week') => void;
  /** First and last hour of a working day. An event outside makes every day longer. */
  hours?: [number, number];
  /** The first day of a week: 0 is Sunday, 1 is Monday. */
  weekStart?: number;
  /** What time it is, such as '2026-12-19T14:06'. Left out: the clock of the browser. */
  now?: string;
  /** The place whose clock counts, such as 'Europe/Berlin'. Left out: the zone of the reader. */
  timeZone?: string;
  locale?: string;
  labels?: Partial<CalendarLabels>;
};

// ---------------------------------------------------------------- days and hours

/** A day is a number, counted from 1 January 1970, so a week can run over the end of a month. An hour is a number too: 9.5 is 9:30. */
export const dayOf = (iso: string) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 864e5);
export const hourOf = (iso: string) => Number(iso.slice(11, 13)) + Number(iso.slice(14, 16)) / 60;

const twoDigits = (value: number) => String(value).padStart(2, '0');
export const clock = (hour: number) => {
  const minutes = Math.round(hour * 60);
  return `${Math.floor(minutes / 60)}:${twoDigits(minutes % 60)}`;
};
export const isoOf = (day: number, hour?: number) =>
  new Date(day * 864e5).toISOString().slice(0, 10) + (hour === undefined ? '' : `T${clock(hour).padStart(5, '0')}`);

export const dateOf = (day: number) => new Date(day * 864e5).getUTCDate();
export const monthOf = (day: number) => day - dateOf(day) + 1;
/** The first day of a month further on. */
export const monthAfter = (day: number, months: number) => {
  const date = new Date(day * 864e5);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1) / 864e5;
};
export const lengthOfMonth = (day: number) => monthAfter(day, 1) - monthOf(day);

export const SEVEN = [0, 1, 2, 3, 4, 5, 6];
/** 0 is the first day of the week, 6 the last. */
export const placeInWeek = (day: number, weekStart: number) => (((day + 4 - weekStart) % 7) + 7) % 7;
/** The first days of all weeks a month touches. */
export function weeksOf(day: number, weekStart: number) {
  const first = monthOf(day);
  const start = first - placeInWeek(first, weekStart);
  const count = Math.ceil((first + lengthOfMonth(day) - start) / 7);
  return Array.from({ length: count }, (_, i) => start + i * 7);
}

export const clamp = (least: number, value: number, most: number) => Math.max(least, Math.min(most, value));

// ---------------------------------------------------------------- events

/** An event as the drawings use it. Without `from` it takes the whole day, without `to` it is a moment. */
export type Entry = Omit<CalendarItem, 'start' | 'end'> & { first: number; last: number; from?: number; to?: number };

export function readItem({ start, end, ...item }: CalendarItem): Entry {
  const first = dayOf(start);
  const last = Math.max(first, end ? dayOf(end) : first);
  if (start.length <= 10) return { ...item, first, last };
  const from = hourOf(start);
  // What goes on after midnight ends with its day
  const to = last > first ? 24 : end && hourOf(end) > from ? hourOf(end) : undefined;
  return { ...item, first, last: first, from, to };
}

export function writeItem({ first, last, from, to, ...item }: Entry): CalendarItem {
  const end = from === undefined ? (last > first ? isoOf(last) : undefined) : to && isoOf(first, to);
  return { ...item, start: isoOf(first, from), ...(end && { end }) };
}

export type Now = { day: number; hour: number };

export const covers = (entry: Entry, day: number) => entry.first <= day && entry.last >= day;
export const endOf = ({ from = 0, to = from }: Entry) => to;
export const isNow = (entry: Entry, day: number, now?: Now) => day === now?.day && entry.from !== undefined && entry.from <= now.hour && endOf(entry) > now.hour;
export const isOver = (entry: Entry, day: number, now: Now) =>
  entry.from === undefined ? entry.last < now.day : day < now.day || (day === now.day && endOf(entry) <= now.hour);
/** First what takes the whole day, then by the hour. */
export const byTime = (a: Entry, b: Entry) => (a.from ?? -1) - (b.from ?? -1);
export const onDay = (entries: Entry[], day: number) => entries.filter((entry) => covers(entry, day)).sort(byTime);
/** The same time of the same day. A moment counts as well. */
const meets = (a: Entry, b: Entry) =>
  covers(a, b.first) && a.from !== undefined && b.from !== undefined && a.from < Math.max(endOf(b), b.from + 0.01) && Math.max(endOf(a), a.from + 0.01) > b.from;

/** The hours of a day that shows these events. */
export const hoursOf = (entries: Entry[], [from, to]: readonly [number, number]) => {
  const timed = entries.filter((entry) => entry.from !== undefined);
  return [Math.floor(Math.min(from, ...timed.map((entry) => entry.from!))), Math.ceil(Math.max(to, ...timed.map(endOf)))] as const;
};

export function moveEntry(entry: Entry, days: number, hours = 0): Entry {
  const { first, last, from, to } = entry;
  if (from === undefined || !hours) return { ...entry, first: first + days, last: last + days };
  const start = clamp(0, from + hours, 24 - (to === undefined ? 0.5 : to - from));
  return { ...entry, first: first + days, last: last + days, from: start, to: to === undefined ? undefined : start + to - from };
}

// ---------------------------------------------------------------- words

export const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, name: string) => String(values[name] ?? all));

/** Everything the calendar says, in the language of the reader. */
export function createWords({ locale = 'en-US', kinds, labels: own, now }: Pick<CalendarProps, 'locale' | 'kinds' | 'labels'> & { now?: Now }) {
  const labels = { ...defaultLabels, ...own };
  const print = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    return (day: number) => format.format(day * 864e5);
  };
  const weekday = print({ weekday: 'short' });
  const longWeekday = print({ weekday: 'long' });
  const monthName = print({ month: 'long' });
  const month = print({ month: 'long', year: 'numeric' });
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const range = (from: string, to: string) => fill(labels.range, { from, to });

  const dayName = (day: number) => `${weekday(day)} ${dateOf(day)}`;
  const longDay = (day: number) => `${longWeekday(day)} ${dateOf(day)}`;
  const week = (first: number) => {
    const last = first + 6;
    const from = monthOf(first) === monthOf(last) ? String(dateOf(first)) : `${dateOf(first)} ${monthName(first)}`;
    return range(from, `${dateOf(last)} ${month(last)}`);
  };
  const days = ({ first, last }: Entry) => (last > first ? range(dayName(first), dayName(last)) : dayName(first));
  const time = ({ from, to }: Entry) => (from === undefined ? labels.allDay : to === undefined ? clock(from) : range(clock(from), clock(to)));
  /** The time as it is read on a day: what is on right now says until when. */
  const when = (entry: Entry, day: number) => (isNow(entry, day, now) ? fill(labels.now, { time: clock(endOf(entry)) }) : time(entry));
  const kindOf = (entry: Entry) => kinds.find(({ id }) => id === entry.kind)?.label;
  const overOn = (entry: Entry, day: number) => (now && isOver(entry, day, now) ? labels.over : undefined);
  const list = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(', ');
  const facts = (entry: Entry, day: number) => list(kindOf(entry), entry.last > entry.first ? days(entry) : longDay(day), when(entry, day), overOn(entry, day));
  /** The whole event in one line, for a screen reader. */
  const said = (entry: Entry, day: number) => list(entry.label, facts(entry, day));
  /** What is worth knowing about the place of an event: what it meets there. */
  const meeting = (entry: Entry, entries: Entry[]) => {
    const others = entries.filter(({ id }) => id !== entry.id);
    const other = others.find((one) => meets(one, entry));
    return list(other && fill(labels.clash, { label: other.label }), !entry.closed && others.some((one) => one.closed && covers(one, entry.first)) && labels.closedThen);
  };
  return { labels, weekday, dayName, longDay, longDate: (day: number) => `${longDay(day)} ${monthName(day)}`, month, week, amount: (hours: number) => number.format(hours), days, time, when, kindOf, overOn, list, facts, said, meeting };
}
