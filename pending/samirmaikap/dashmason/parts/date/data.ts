import type { FormEvent, ReactNode } from 'react';

export type DateField = 'from' | 'to' | 'day' | 'time';

/** Days as `2026-12-13`, times as `14:00`. A field without an answer is left out. */
export type DateValue = Partial<Record<DateField, string>>;

/** A stretch that is chosen with one press, such as "Last 7 days". */
export type DatePick = { label: string; from: string; to: string };

export const defaultLabels = {
  from: 'From',
  to: 'To',
  day: 'Day',
  time: 'Ends at',
  /** The words in an empty field. */
  askFrom: 'First day',
  askTo: 'Last day',
  askDay: 'Choose a day',
  askTime: 'Time',
  submit: 'Save dates',
  saved: 'Dates saved',
  length: 'Runs for {days}',
  noDates: 'No dates yet',
  noLastDay: 'No last day yet',
  noDay: 'No day yet',
  off: 'Cannot be changed',
  night: 'Night',
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  /** What is wrong with an answer. */
  missing: '{label} is still empty.',
  writeDay: 'Write a day like {example}.',
  writeMonth: 'Write the month as a word, like {example}.',
  writeTime: 'Write a time like {example}.',
  tooLong: '{month} has {days}.',
  tooEarly: 'The first day is {day}.',
  tooLate: 'The last day is {day}.',
  closed: '{day} cannot be chosen.',
  /** Only heard by a screen reader, or shown while the mouse rests on a button. */
  open: 'Open the calendar',
  close: 'Close the calendar',
  choose: 'Choose: {label}',
  next: '{label} {answer}. Now {ask}.',
  nothingEarlier: 'Nothing earlier',
  nothingLater: 'Nothing later',
  earlier: '15 minutes earlier',
  later: '15 minutes later',
  isFirst: 'first day',
  isLast: 'last day',
  isBetween: 'in the range',
  isClosed: 'cannot be chosen',
};

export type DateLabels = typeof defaultLabels;

export type DateProps = {
  /** What the dates are for, such as "Discount WINTER10". */
  title: string;
  /** Words at the top right, such as "10% off". Soft, Sheet and Two-tone show the number of days there. */
  note?: string;
  /** What is asked, in order. Default: `['from', 'to', 'time']`. For one day: `['day']` or `['day', 'time']`. */
  fields?: DateField[];
  value?: DateValue;
  defaultValue?: DateValue;
  onChange?: (value: DateValue) => void;
  /** The field that is open, `null` for none. */
  open?: DateField | null;
  defaultOpen?: DateField | null;
  onOpenChange?: (field: DateField | null) => void;
  /** Called when every answer is right. Read them with `new FormData(event.currentTarget)`. "Dates saved" waits for a promise. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  /** Where the browser posts the answers when there is no `onSubmit`. */
  action?: string;
  /** Stands before the names in the form data: `name="sale-"` gives `sale-from`, `sale-to` and `sale-time`. */
  name?: string;
  /** The form is not sent while a field is empty. Default: `true`. */
  required?: boolean;
  disabled?: boolean;
  /** The first and the last day that can be chosen. */
  min?: string;
  max?: string;
  /** Single days that cannot be chosen. */
  closed?: string[];
  /** Mistakes that you found, by field, such as `{ to: 'The sale is too long.' }`. One goes when its answer changes. */
  error?: DateValue;
  /** Default: today where the reader is. */
  today?: string;
  /** Only for Soft, Sheet and Two-tone: stretches to choose with one press. */
  picks?: DatePick[];
  /** Only for Soft, Sheet and Two-tone: the picture on the button. */
  icon?: ReactNode;
  /** Anything between the dates and the button. Questions of your own are sent with the form. */
  children?: ReactNode;
  /** How days and times are written. Default: `en-US`. */
  locale?: string;
  /** The day a week begins with, 0 for Sunday, 1 for Monday. Default: 0. */
  weekStart?: number;
  /** Your words for the texts that the form writes itself. */
  labels?: Partial<DateLabels>;
};

/* Inside, a day is the number of days since 1970 and a time is the number of minutes since midnight.
   A stretch over the end of a month is then a plain subtraction. */
const length = 86_400_000;
const two = (count: number) => String(count).padStart(2, '0');

export const toNumber = (text: string) => {
  if (!text.includes(':')) return Date.parse(`${text}T00:00Z`) / length;
  const [hours = 0, minutes = 0] = text.split(':').map(Number);
  return hours * 60 + minutes;
};
export const toText = (field: DateField, number: number) =>
  field === 'time' ? `${two(Math.floor(number / 60))}:${two(number % 60)}` : new Date(number * length).toISOString().slice(0, 10);

export const dayOf = (year: number, month: number, date: number) => Date.UTC(year, month, date) / length;
export const partsOf = (day: number) => {
  const date = new Date(day * length);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth(), date: date.getUTCDate(), weekday: date.getUTCDay() };
};

/* One page of the calendar is a month, or a quarter of the day */
export const quarter = 6 * 60;
export const step = 15;
export const pageOf = (field: DateField, number: number) => {
  if (field === 'time') return Math.floor(number / quarter);
  const { year, month } = partsOf(number);
  return year * 12 + month;
};
const firstOf = (page: number) => dayOf(Math.floor(page / 12), page % 12, 1);

/** The same date in another month, or the last one of a shorter month. */
export const sameDate = (day: number, page: number) => Math.min(firstOf(page) + partsOf(day).date, firstOf(page + 1)) - 1;

export type Cell = { number: number; text: string; name: string; isOut: boolean; isToday: boolean };
export type Page = { title: string; columns: { text: string; name: string }[]; weeks: { name: string; cells: Cell[] }[] };

export type Words = ReturnType<typeof createWords>;

/** Everything that is written by itself, in the language of `locale`. */
export function createWords({ locale = 'en-US', weekStart = 0, min, max, closed = [], ...props }: DateProps, today?: number) {
  const labels = { ...defaultLabels, ...props.labels };
  const first = min ? toNumber(min) : -Infinity;
  const last = max ? toNumber(max) : Infinity;

  // Browsers and servers do not agree on every comma and space
  const plain = (text: string) => text.replaceAll(',', '').replaceAll('\u202f', ' ');
  const writer = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return (day: number) => plain(format.format(day * length)).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  const short = writer({ day: 'numeric', month: 'short' });
  const withWeekday = writer({ weekday: 'short', day: 'numeric', month: 'short' });
  const withYear = writer({ day: 'numeric', month: 'short', year: 'numeric' });
  const withShortYear = writer({ day: 'numeric', month: 'short', year: '2-digit' });
  const full = writer({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const month = writer({ month: 'long', year: 'numeric' });
  const monthAlone = writer({ month: 'long' });
  const weekday = { short: writer({ weekday: 'short' }), long: writer({ weekday: 'long' }) };

  const isHalfDay = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hour12 ?? false;
  const clock = new Intl.DateTimeFormat(locale, { hour: isHalfDay ? 'numeric' : '2-digit', minute: '2-digit', timeZone: 'UTC' });
  const time = (minutes: number) => plain(clock.format(minutes * 60_000));
  const timeParts = (minutes: number) => clock.formatToParts(minutes * 60_000).filter(({ type }) => type !== 'dayPeriod');

  const count = new Intl.NumberFormat(locale, { style: 'unit', unit: 'day', unitDisplay: 'long' });
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const capital = (text: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);

  /** How far away a day is, in pieces: "In ", "21", " days". */
  const away = (day: number) => {
    const [first, ...rest] = inPieces(relative.formatToParts(day - (today ?? day), 'day'));
    return first ? [{ ...first, text: capital(first.text) }, ...rest] : [];
  };

  const isFar = (day: number) => today !== undefined && Math.abs(day - today) > 300;
  const day = (number: number, isNarrow = false) => {
    if (isFar(number)) return isNarrow ? withShortYear(number) : withYear(number);
    return isNarrow ? short(number) : withWeekday(number);
  };

  function monthPage(page: number): Page {
    const begin = firstOf(page);
    const start = begin - ((partsOf(begin).weekday - weekStart + 7) % 7);
    const cell = (number: number): Cell => ({
      number,
      text: String(partsOf(number).date),
      name: full(number),
      isOut: pageOf('day', number) !== page,
      isToday: number === today,
    });
    return {
      title: month(begin),
      columns: range(7).map((index) => ({ text: weekday.short(start + index), name: weekday.long(start + index) })),
      weeks: range(6).map((week) => ({ name: '', cells: range(7).map((index) => cell(start + week * 7 + index)) })),
    };
  }

  function timePage(page: number): Page {
    const cell = (number: number): Cell => ({
      number,
      text: timeParts(number).map(({ value }) => value).join('').trim(),
      name: time(number),
      isOut: false,
      isToday: false,
    });
    return {
      title: [labels.night, labels.morning, labels.afternoon, labels.evening][page] ?? '',
      columns: range(4).map((index) => ({ text: `:${two(index * step)}`, name: `:${two(index * step)}` })),
      weeks: range(6).map((index) => {
        const hour = page * quarter + index * 60;
        return { name: timeParts(hour).find(({ type }) => type === 'hour')?.value ?? '', cells: range(4).map((at) => cell(hour + at * step)) };
      }),
    };
  }

  return {
    labels,
    locale,
    today,
    first,
    last,
    away,
    /** The widest day there is: a Wednesday in September. */
    longest: withWeekday(dayOf(2026, 8, 30)),
    isHalfDay,
    todayText: capital(relative.format(0, 'day')),
    short,
    time,
    month,
    /** Every way to write a month: alone, in a date, and short. */
    monthNames: (index: number) => [monthAlone, full, short].map((write) => write(dayOf(2026, index, 1))).join(' '),
    answer: (field: DateField, number: number, isNarrow?: boolean) => (field === 'time' ? time(number) : day(number, isNarrow)),
    ask: (field: DateField) => ({ from: labels.askFrom, to: labels.askTo, day: labels.askDay, time: labels.askTime })[field],
    page: (field: DateField, page: number) => (field === 'time' ? timePage(page) : monthPage(page)),
    fill,

    /** "7 days" in pieces, so the number can stand out. */
    days: (days: number) => inPieces(count.formatToParts(days)),
    daysText: (days: number) => count.format(days),

    /** Why a day cannot be chosen. Nothing when it can. */
    whyNot(number: number) {
      if (number < first) return fill(labels.tooEarly, { day: short(first) });
      if (number > last) return fill(labels.tooLate, { day: short(last) });
      return closed.includes(toText('day', number)) ? fill(labels.closed, { day: day(number) }) : undefined;
    },
  };
}

/** What Intl writes, with the number in one piece and the words around it in others. */
function inPieces(parts: { type: string; value: string }[]) {
  const pieces: { isNumber: boolean; text: string }[] = [];
  for (const { type, value } of parts) {
    const isNumber = type === 'integer' || type === 'group';
    const last = pieces.at(-1);
    if (last?.isNumber === isNumber) last.text += value;
    else pieces.push({ isNumber, text: value });
  }
  return pieces;
}

export const range = (count: number) => Array.from({ length: count }, (_, index) => index);

function fill(text: string, values: Record<string, string>) {
  return text.replace(/\{(\w+)\}/g, (name, key: string) => values[key] ?? name);
}
