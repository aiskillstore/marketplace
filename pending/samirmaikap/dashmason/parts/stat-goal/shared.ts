import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

/** Words that change with a number of days. English needs these two, other languages may need `few` and `many`. */
export type Counted = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

export const defaultLabels = {
  goal: 'of {goal}',
  ahead: { one: '{days} day ahead.', other: '{days} days ahead.' } as Counted,
  behind: { one: '{days} day behind.', other: '{days} days behind.' } as Counted,
  onTrack: 'On track.',
  reached: 'Goal reached.',
  missed: 'Goal missed.',
  forecast: 'On course for {amount}',
  leftToday: '{amount} to go today',
  left: '{amount} to go',
  short: '{amount} short',
  more: '{amount} more than planned',
  exact: 'Exactly as planned',
  starts: 'Starts on {day}',
  noGoal: 'No goal set yet',
  empty: 'Nothing yet',
  due: 'Due by {day}',
  covered: 'Already in',
  /** Only heard by a screen reader. */
  days: '{label}, day by day',
  day: '{day}: {amount} due. {left}',
  today: 'Today, {day}',
};

export type GoalLabels = typeof defaultLabels;

export type GoalProps = {
  /** The name on the card, such as "December" or "New subscriptions". */
  label: string;
  /** What is in so far. `null` when there is no figure yet. */
  value: number | null;
  /** What has to be in when the last day ends. `null` when no goal is set. */
  goal: number | null;
  /** The first and the last day, as ISO dates such as "2026-12-01". */
  from: string;
  to: string;
  /** The day it is, as an ISO date. It comes from you, so the server and the browser draw the same. */
  today: string;
  /** How the amounts are written. Default: `number`. */
  format?: 'number' | 'money';
  /** Digits after the point. Default: 0. */
  digits?: number;
  /** Default: `en-US`. Always the same on the server and in the browser. */
  locale?: string;
  /** Default: `USD`. */
  currency?: string;
  /** Ahead: the first day of a week, 0 is Sunday. Default: 0. */
  weekStart?: number;
  /** What it will come to by the last day. Default: at the pace of the days so far. `null` leaves it out. */
  forecast?: number | null;
  /** Words in place of the figure when `value` is `null`. */
  emptyText?: string;
  /** Words in place of the figure when it could not be loaded. */
  error?: string;
  /** Your words for the texts that the card writes itself. */
  labels?: Partial<GoalLabels>;
  /** Ahead: the day that is pressed, as an ISO date. Leave it out and the card remembers it by itself. */
  selected?: string | null;
  /** Ahead: the day that is pressed at first. */
  defaultSelected?: string | null;
  /** Ahead: somebody pressed a day, or let go of it. */
  onSelect?: (date: string | null) => void;
};

/** `covered`: the money reaches this day. `late`: the day is over and the money does not reach it. */
export type GoalDay = {
  date: string;
  /** The day of the month. */
  number: string;
  state: 'covered' | 'covered-ahead' | 'late' | 'open';
  isToday: boolean;
  /** "Dec 28". */
  shortDate: string;
  /** "Due by Dec 28", "$343,226" and "$41,986 to go". */
  title: string;
  due: string;
  left: string;
  /** All of it in one sentence, for a screen reader. */
  summary: string;
};

export type Goal = ReturnType<typeof readGoal>;

/** Everything that a card says and draws. Every day is an equal part of the goal, and only whole days count. */
export function readGoal(props: GoalProps) {
  const { label, value, goal, format = 'number', digits = 0, locale = 'en-US', currency = 'USD', forecast, emptyText, error } = props;
  const labels = { ...defaultLabels, ...props.labels };

  const printer = new Intl.NumberFormat(locale, {
    ...(format === 'money' && { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }),
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  const print = (amount: number) => printer.format(roundTo(amount, digits)).replace('-', '−');
  const writer = (options: Intl.DateTimeFormatOptions) => {
    const calendar = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    // British English writes "Sept", all other months have three letters
    return (day: number) => calendar.format(new Date(day * DAY)).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  const [shortDate, longDate, month] = [writer({ day: 'numeric', month: 'short' }), writer({ day: 'numeric', month: 'long' }), writer({ month: 'short' })];

  const first = countDays(props.from);
  const length = Math.max(1, countDays(props.to) - first + 1);
  /** Which day of the plan it is: 1 on the first day, 0 before it, `length` on the last day and after it. */
  const place = countDays(props.today) - first + 1;
  const isOver = place > length;
  const today = Math.min(length, Math.max(0, place));

  const target = goal !== null && goal > 0 ? goal : 0;
  const isKnown = value !== null && !error;
  const amount = isKnown ? value : 0;
  const share = target ? Math.min(1, Math.max(0, amount / target)) : 0;
  const covered = Math.floor(share * length + 1e-9);
  // Today is not over yet, so nothing is late before tomorrow
  const late = isKnown && target ? Math.max(0, (isOver ? length : today - 1) - covered) : 0;

  /** What is due is rounded up. So what is due, less what is in, is what is to go. */
  const dueOn = (day: number) => roundTo((target * day) / length, digits, Math.ceil);
  const leftOn = (day: number) => (day <= covered ? 0 : dueOn(day) - roundTo(amount, digits));
  const sayLeft = (day: number) => (leftOn(day) > 0 ? fill(labels.left, { amount: print(leftOn(day)) }) : labels.covered);

  const count = (words: Counted, days: number) => fill(words[new Intl.PluralRules(locale).select(days)] ?? words.other, { days: new Intl.NumberFormat(locale).format(days) });
  const status = (): { state: 'error' | 'empty' | 'no-goal' | 'early' | 'missed' | 'reached' | 'behind' | 'ahead' | 'on-track'; verdict?: string; note?: string } => {
    if (error) return { state: 'error' };
    if (!isKnown) return { state: 'empty' };
    if (!target) return { state: 'no-goal', note: labels.noGoal };
    if (!today) return { state: 'early', note: fill(labels.starts, { day: shortDate(first) }) };

    const difference = print(Math.abs(target - amount));
    const pace = today < length && amount > 0 ? (amount / today) * length : null;
    const end = isOver ? null : forecast === undefined ? pace : forecast;
    const rest = amount < target ? labels.left : amount > target ? labels.more : labels.exact;
    const note = end === null ? fill(rest, { amount: difference }) : fill(labels.forecast, { amount: print(end) });
    if (amount >= target) return { state: 'reached', verdict: labels.reached, note };
    if (isOver) return { state: 'missed', verdict: labels.missed, note: fill(labels.short, { amount: difference }) };
    if (late) return { state: 'behind', verdict: count(labels.behind, late), note };
    if (covered > today) return { state: 'ahead', verdict: count(labels.ahead, covered - today), note };
    return { state: 'on-track', verdict: labels.onTrack, note: covered === today ? note : fill(labels.leftToday, { amount: print(leftOn(today)) }) };
  };

  const days = Array.from({ length }, (_, index): GoalDay => {
    const day = index + 1;
    const isToday = day === today && !isOver;
    const name = longDate(first + index);
    return {
      date: new Date((first + index) * DAY).toISOString().slice(0, 10),
      number: String(new Date((first + index) * DAY).getUTCDate()),
      state: day <= covered ? (day <= today ? 'covered' : 'covered-ahead') : day <= covered + late ? 'late' : 'open',
      isToday,
      shortDate: shortDate(first + index),
      title: fill(labels.due, { day: shortDate(first + index) }),
      due: print(dueOn(day)),
      left: sayLeft(day),
      summary: target && !error ? fill(labels.day, { day: isToday ? fill(labels.today, { day: name }) : name, amount: print(dueOn(day)), left: sayLeft(day) }) : name,
    };
  });

  return {
    label,
    daysLabel: fill(labels.days, { label }),
    figure: error ?? (isKnown ? print(amount) : (emptyText ?? labels.empty)),
    isNumber: isKnown,
    /** The sign of the currency, such as "$". */
    symbol: printer.formatToParts(0).find(({ type }) => type === 'currency')?.value,
    goal: target && !error ? fill(labels.goal, { goal: print(target) }) : undefined,
    ...status(),
    days,
    /** The part of the goal that is in, from 0 to 1. */
    share,
    covered,
    late,
    today,
    isOver,
    /** The day of the week on which the plan begins, 0 is Sunday. */
    weekday: new Date(first * DAY).getUTCDay(),
    firstDay: shortDate(first),
    lastDay: shortDate(first + length - 1),
    month: month(first + Math.max(1, today) - 1),
  };
}

const DAY = 86_400_000;
const countDays = (date: string) => Math.floor(Date.parse(`${date.slice(0, 10)}T00:00Z`) / DAY);

/** To so many digits after the point. What is right to a millionth stays as it is. */
function roundTo(amount: number, digits: number, round = Math.round) {
  const step = 10 ** digits;
  return (round === Math.round ? round(amount * step) : round(amount * step - 1e-6)) / step || 0;
}

/** Puts the texts where the label has their names in braces. */
function fill(label: string, texts: Record<string, string>) {
  return label.replace(/\{(\w+)\}/g, (braces, name: string) => texts[name] ?? braces);
}

/** The width of an element. The server draws with the assumed one. */
export function useWidth(element: RefObject<HTMLElement | null>, assumed: number) {
  const [width, setWidth] = useState(assumed);

  useEffect(() => {
    if (!element.current) return;
    const observer = new ResizeObserver(([entry]) => {
      // In a closed tab nothing has a width. The last one stays
      if (entry?.contentRect.width) setWidth(entry.contentRect.width);
    });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [element]);

  return width;
}
