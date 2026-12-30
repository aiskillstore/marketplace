import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { KeyboardEvent, PointerEvent as Press, ReactNode } from 'react';
import { clamp, clock, createWords, dateOf, dayOf, endOf, fill, hourOf, isoOf, lengthOfMonth, monthAfter, moveEntry, onDay, placeInWeek, readItem, writeItem } from './data';
import type { CalendarItem, CalendarProps, Entry, Now } from './data';
import './shared.css';

export type { CalendarItem, CalendarKind, CalendarLabels, CalendarProps } from './data';

/** A value the calendar keeps by itself, until its parent hands one in. */
function useOwn<T>(given: T | undefined, start: T, tell?: (value: T) => void) {
  const [own, setOwn] = useState(start);
  const set = (value: T) => {
    setOwn(value);
    tell?.(value);
  };
  return [given === undefined ? own : given, set] as const;
}

const everyTenSeconds = (tell: () => void) => {
  const timer = setInterval(tell, 10_000);
  return () => clearInterval(timer);
};

/** The time on the wall. A server does not know what time it is for the reader, so there it stays open. */
function useNow(given: string | undefined, timeZone: string | undefined): Now | undefined {
  // Sweden writes 2026-12-19 14:06
  const read = () => given ?? new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone }).format();
  const text = useSyncExternalStore(everyTenSeconds, read, () => given);
  return useMemo(() => (text ? { day: dayOf(text), hour: hourOf(text) } : undefined), [text]);
}

/** An event that is being changed. Nobody outside hears of it before it is done. */
type Work = {
  entry: Entry;
  /** The day that was chosen before. */
  selected: number;
  /** The mouse holds it. Without this it is in the window. */
  isHeld?: boolean;
  /** A new event that was drawn stays, also without a name. */
  isDrawn?: boolean;
  /** The hours of an event that takes the whole day for now. */
  hours?: [number, number?];
};
const put = (entries: Entry[], entry: Entry) => (entries.some(({ id }) => id === entry.id) ? entries.map((one) => (one.id === entry.id ? entry : one)) : [...entries, entry]);

type Message = { text: string; undo?: { items: CalendarItem[]; selected: number } };

/** Everything the designs have in common: which day, which events, and all that can be done with them. */
export function useCalendar(props: CalendarProps) {
  const { kinds, locale, weekStart = 0, hours = [8, 18] } = props;
  const id = useId();
  const root = useRef<HTMLElement>(null);
  const now = useNow(props.now, props.timeZone);
  const words = useMemo(() => createWords({ locale, kinds, labels: props.labels, now }), [locale, kinds, props.labels, now]);
  const { labels } = words;

  const [items, setItems] = useOwn(props.items, props.defaultItems ?? [], props.onChange);
  const [chosen, setChosen] = useOwn(props.selected, props.defaultSelected ?? '', props.onSelect);
  const [view, setView] = useOwn(props.view, props.defaultView ?? 'month', props.onViewChange);
  const [openId, setOpenId] = useOwn(props.open, props.defaultOpen ?? null, props.onOpenChange);
  const [listDay, setListDay] = useState<number>();
  const [message, setMessage] = useState<Message>();
  const [begun, setWork] = useState<Work>();
  // The page outside may keep the window shut
  const work = begun?.isHeld || begun?.entry.id === openId ? begun : undefined;
  /** The event the Tab key goes to. */
  const [current, setCurrent] = useState<string>();
  /** The event that was changed last. It is never the one that has no room. */
  const [inHand, setInHand] = useState<string>();
  /** The moment of the press that closed the window. */
  const leftAt = useRef(0);

  const given = useMemo(() => items.map(readItem), [items]);
  const entries = useMemo(() => (work ? put(given, work.entry) : given), [given, work]);
  const selected = chosen ? dayOf(chosen) : (now?.day ?? given[0]?.first ?? 0);
  const opened = entries.find((entry) => entry.id === openId);
  const isFresh = Boolean(opened && !given.some((entry) => entry.id === openId));
  const before = work?.selected ?? selected;

  // After a change the focus goes to the first of these that is there
  const [wanted, setWanted] = useState<string[]>([]);
  const isAwake = useRef(false);
  useEffect(() => {
    isAwake.current = true;
    const target = wanted.map((selector) => root.current?.querySelector<HTMLElement>(selector)).find(Boolean);
    target?.focus({ preventScroll: true });
  }, [wanted]);
  const focusDay = (day: number) => setWanted([`[data-date="${day}"]`]);
  const focusEvent = (id: string, day: number) => {
    const press = `[data-event="${CSS.escape(id)}"]`;
    setWanted([`${press}[data-on="${day}"]`, press, `[data-date="${day}"]`]);
  };

  const select = (day: number) => {
    if (day !== selected || !chosen) setChosen(isoOf(day));
  };
  /** Chooses a day of the event, `near` this one. */
  const stayWith = (entry: Entry, near = selected) => {
    const day = clamp(entry.first, near, entry.last);
    select(day);
    return day;
  };
  const go = (day: number, isFocused = false) => {
    select(day);
    setCurrent(undefined);
    if (isFocused) focusDay(day);
  };
  /** The same day of another month, or of another week. */
  const pageAway = (pages: number) => {
    if (view === 'week') return selected + 7 * pages;
    const first = monthAfter(selected, pages);
    return first + Math.min(dateOf(selected), lengthOfMonth(first)) - 1;
  };

  /** Hands the new events to the outside. What did not change stays the very same object. */
  const commit = (next: Entry[], text: string) => {
    setWork(undefined);
    setItems(next.map((entry) => items[given.indexOf(entry)] ?? writeItem(entry)));
    setMessage({ text, undo: { items, selected: before } });
  };
  const commitEntry = (entry: Entry) => {
    const next = put(given, entry);
    const old = given.find((one) => one.id === entry.id);
    if (JSON.stringify(old) === JSON.stringify(entry)) return setWork(undefined);
    const when = words.list(words.days(entry), words.time(entry));
    commit(next, words.list(fill(old ? labels.moved : labels.added, { label: entry.label, when }), words.meeting(entry, next)));
  };

  const edit = (entry: Entry, near?: number, isDrawn = false) => {
    setMessage(undefined);
    setListDay(undefined);
    setWork({ entry, selected: before, isDrawn });
    setOpenId(entry.id);
    setInHand(entry.id);
    stayWith(entry, near);
  };
  const createEntry = (time: Pick<Entry, 'first' | 'last' | 'from' | 'to'>): Entry => ({ id: `event-${Date.now().toString(36)}`, label: labels.newEvent, kind: kinds[0]?.id, ...time });
  /** A new event, in the first hour that is free. */
  const add = (day: number, at?: number) => {
    const busy = onDay(entries, day).filter(({ from }) => from !== undefined);
    const isFree = (hour: number) => !busy.some((entry) => entry.from! < hour + 1 && endOf(entry) > hour);
    const all = Array.from({ length: hours[1] - hours[0] }, (_, i) => hours[0] + i);
    const from = at ?? all.find(isFree) ?? hours[0];
    edit(createEntry({ first: day, last: day, from, to: Math.min(24, from + 1) }));
  };
  const change = (patch: Partial<Entry>, more?: Partial<Work>) => {
    const entry = { ...opened!, ...patch };
    setWork({ selected, ...work, ...more, entry });
    stayWith(entry);
  };
  const setAllDay = (isAllDay: boolean) => {
    const { from = 9, to, first } = opened!;
    if (isAllDay) return change({ from: undefined, to: undefined, aside: given.find((one) => one.id === openId)?.aside }, { hours: [from, to] });
    const [start, end] = work?.hours ?? [9, 10];
    change({ from: start, to: end, last: first, aside: undefined });
  };
  const openList = (day: number) => {
    select(day);
    setMessage(undefined);
    setListDay(day);
  };
  const cancel = () => {
    setWork(undefined);
    select(before);
  };
  /** Closes the window. `isKept`: with what was changed in it. */
  const close = (isKept = true) => {
    if (listDay !== undefined) {
      setListDay(undefined);
      setWanted([`[data-list="${listDay}"]`, `[data-date="${listDay}"]`]);
    }
    if (!opened) return;
    setOpenId(null);
    focusEvent(opened.id, isKept ? selected : before);
    if (isKept) commitEntry(opened);
    else cancel();
  };
  /** A press somewhere else. A new event nobody named or drew is let go. */
  const leave = (at = 0) => {
    leftAt.current = at;
    close(!isFresh || work?.isDrawn || opened?.label !== labels.newEvent);
    setWanted([]);
  };
  const remove = (entry: Entry) => {
    const presses = eventsOf(root.current!);
    const place = presses.findIndex(({ dataset }) => dataset.event === entry.id);
    const next = presses[place + 1] ?? presses[place - 1];
    setOpenId(null);
    if (next?.dataset.event) focusEvent(next.dataset.event, Number(next.dataset.on));
    else focusDay(selected);
    if (isFresh) cancel();
    else commit(given.filter(({ id }) => id !== entry.id), fill(labels.removed, { label: given.find(({ id }) => id === entry.id)!.label }));
  };
  const move = (entry: Entry, days: number, by = 0) => {
    const moved = moveEntry(entry, days, by);
    setInHand(entry.id);
    commitEntry(moved);
    focusEvent(moved.id, stayWith(moved));
  };
  const undo = () => {
    if (!message?.undo) return;
    setItems(message.undo.items);
    select(message.undo.selected);
    setMessage({ text: labels.undone });
    focusDay(message.undo.selected);
  };

  /** While the mouse holds an event: how it would look, and the day to choose, if it goes along. */
  const hold = (entry: Entry, day?: number) => {
    setInHand(entry.id);
    setWork({ entry, selected: before, isHeld: true });
    if (day !== undefined) stayWith(entry, day);
  };
  const drop = (entry: Entry, day?: number) => {
    commitEntry(entry);
    if (day !== undefined) stayWith(entry, day);
  };

  const calendar = {
    id, root, isAwake, now, words, kinds, weekStart, hours, view, setView, given, entries, selected, opened, isFresh, listDay, message, setMessage, inHand, leftAt, current, setCurrent,
    today: now?.day, held: work?.isHeld ? work.entry.id : undefined, isKnown: Boolean(chosen || now),
    go, pageAway, edit, createEntry, add, change, setAllDay, openList, close, leave, cancel, remove, move, undo, hold, drop,
  };
  /** For what is called later than it was drawn. */
  const latest = useRef(calendar);
  useEffect(() => {
    latest.current = calendar;
  });
  return { ...calendar, latest };
}
export type Calendar = ReturnType<typeof useCalendar>;

// ---------------------------------------------------------------- keys and mouse

/** All events that can be pressed, in the order of time. */
const eventsOf = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[data-at]')].sort((a, b) => Number(a.dataset.at) - Number(b.dataset.at));

/** What makes a button stand for a day. */
export const dayPress = ({ selected, today, words, entries }: Pick<Calendar, 'selected' | 'today' | 'words' | 'entries'>, day: number, note?: string) => ({
  'data-date': day,
  tabIndex: day === selected ? 0 : -1,
  'aria-pressed': day === selected,
  'aria-current': day === today ? ('date' as const) : undefined,
  'aria-label': words.list(words.longDate(day), day === today && words.labels.today, note, onDay(entries, day).map(({ label }) => label).join(', ') || words.labels.empty),
});

/** What makes a button stand for an event on a day, or for all that did not fit there. */
export const eventPress = (day: number, entry?: Entry, place = 0) =>
  entry
    ? { 'data-press': `${entry.id} ${day}`, 'data-at': day * 100 + (entry.from ?? 0), 'data-on': day, 'data-event': entry.id }
    : { 'data-press': `list ${day} ${place}`, 'data-at': day * 100 + 99, 'data-on': day, 'data-list': day };
export type EventPress = ReturnType<typeof eventPress>;

/** Of all events only one is a stop for the Tab key: the last one used, or the first one of the chosen day. */
export function tabStop({ current, selected }: Calendar, presses: EventPress[]) {
  const inOrder = [...presses].sort((a, b) => a['data-at'] - b['data-at']);
  const stop = inOrder.find((press) => press['data-press'] === current) ?? inOrder.find((press) => press['data-on'] === selected) ?? inOrder[0];
  return stop?.['data-press'];
}

const ARROWS: Record<string, readonly [days: number, weeks: number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };

/** Days and events answer to the keys. `hasHours`: up and down are hours. `isTurned`: the days of a week stand below each other. */
export function answerKeys(calendar: Calendar, event: KeyboardEvent<HTMLElement>, hasHours: boolean, isTurned = false) {
  const { selected, weekStart, entries } = calendar;
  if (event.key === 'Escape') return calendar.close(false);
  const { dataset } = event.target as HTMLElement;
  const arrow = ARROWS[event.key];
  const [days, weeks] = (isTurned && arrow ? [arrow[1], arrow[0]] : arrow) ?? [0, 0];
  const place = placeInWeek(selected, weekStart);

  if (dataset.date) {
    const day = arrow ? selected + days + 7 * weeks : { Home: selected - place, End: selected - place + 6, PageUp: calendar.pageAway(-1), PageDown: calendar.pageAway(1) }[event.key];
    if (day === undefined) return;
    event.preventDefault();
    calendar.go(day, true);
  } else if (dataset.at) {
    const entry = entries.find(({ id }) => id === dataset.event);
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (entry) calendar.remove(entry);
    } else if (arrow && event.shiftKey) {
      const byHour = hasHours && entry?.from !== undefined;
      if (entry) calendar.move(entry, days + (byHour ? 0 : 7 * weeks), byHour ? weeks / 2 : 0);
    } else {
      const all = eventsOf(event.currentTarget);
      const at = all.indexOf(event.target as HTMLElement);
      const next = arrow ? all[at + arrow[0] + arrow[1]] : { Home: all[0], End: all.at(-1) }[event.key];
      if (!next && !arrow) return;
      next?.focus({ preventScroll: true });
    }
    event.preventDefault();
  }
}

/** Takes an event along with the mouse. `look` says how it is with the mouse at a place. A press that hardly moves stays a press. */
export function drag({ latest }: Calendar, press: Press, look: (event: PointerEvent) => { entry: Entry; day?: number }, isDrawn = false) {
  const end = new AbortController();
  const { signal } = end;
  let state: 'still' | 'moving' | 'cancelled' = 'still';
  let last: ReturnType<typeof look> | undefined;
  const cancel = () => {
    if (state === 'moving') latest.current.cancel();
    state = 'cancelled';
  };
  addEventListener(
    'pointermove',
    (event) => {
      if (state === 'moving') {
        last = look(event);
        latest.current.hold(last.entry, last.day);
      } else if (state === 'still' && Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) >= 6) {
        state = 'moving';
        latest.current.leave();
        latest.current.setMessage(undefined);
      }
    },
    { signal },
  );
  addEventListener(
    'pointerup',
    () => {
      end.abort();
      if (state === 'still') return;
      // Letting go is no press
      const swallow = (event: MouseEvent) => event.stopPropagation();
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', swallow, true));
      if (state === 'cancelled' || !last) return;
      if (isDrawn) latest.current.edit(last.entry, last.day, true);
      else latest.current.drop(last.entry, last.day);
    },
    { signal },
  );
  addEventListener(
    'pointercancel',
    () => {
      end.abort();
      cancel();
    },
    { signal },
  );
  addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      cancel();
    },
    { signal, capture: true },
  );
}

export const toHalf = (hour: number) => Math.round(hour * 2) / 2;

// ---------------------------------------------------------------- the window

/** The window of an event or of a day. It stands beside what was pressed. */
type PopoverProps = {
  calendar: Calendar;
  className: string;
  label: string;
  /** How far it begins above what it belongs to. */
  rise?: number;
  /** What has the focus at first. */
  first?: string;
  children: ReactNode;
};
export function Popover({ calendar, className, label, rise = 20, first = 'input, button', children }: PopoverProps) {
  const { latest, isAwake } = calendar;
  const box = useRef<HTMLDivElement>(null);

  // Only when it opens, so the buttons do not run away when a day further is pressed
  const place = useCallback((node: HTMLDivElement | null) => {
    box.current = node;
    const card = node?.parentElement;
    if (!node || !card) return;
    const { opened, listDay, selected } = calendar;
    const name = opened ? `[data-event="${CSS.escape(opened.id)}"]` : `[data-list="${listDay}"]`;
    const anchor = card.querySelector(`${name}[data-on="${selected}"]`) ?? card.querySelector(name) ?? card.querySelector(`[data-date="${selected}"]`) ?? card;
    const all = card.getBoundingClientRect();
    const { left, right, top, bottom, width } = anchor.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = node;
    const isWide = width > all.width / 2;
    const fitsRight = !isWide && right + offsetWidth + 20 < all.right;
    const fitsLeft = !isWide && left - offsetWidth - 20 > all.left;
    const x = fitsRight ? right + 12 : fitsLeft ? left - 12 - offsetWidth : clamp(all.left + 12, left, all.right - offsetWidth - 12);
    const y = fitsRight || fitsLeft ? top - rise : bottom + 10;
    // Written like this it stays inside when the card gets smaller
    node.style.left = `min(${x - all.left}px, 100% - ${offsetWidth + 12}px)`;
    node.style.top = `max(12px, min(${y - all.top}px, 100% - ${offsetHeight + 12}px))`;
    if (isAwake.current) node.querySelector<HTMLElement>(first)?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onClick = ({ target, timeStamp }: MouseEvent) => {
      if (!box.current?.contains(target as Node)) latest.current.leave(timeStamp);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [latest]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      calendar.close();
    } else if (event.key === 'Tab') {
      // The Tab key stays inside
      const stops = [...event.currentTarget.querySelectorAll<HTMLElement>('button, select, input:not([type="radio"]:not(:checked))')];
      const [from, to] = event.shiftKey ? [stops[0], stops.at(-1)] : [stops.at(-1), stops[0]];
      if (event.target !== from) return;
      event.preventDefault();
      to?.focus();
    }
  };
  return (
    <div className={className} ref={place} role="dialog" aria-label={label} onKeyDown={onKeyDown}>
      {children}
    </div>
  );
}

/** The field for the name of the open event. It keeps what is typed, the event gets it without the spaces around it. */
export function NameInput({ calendar }: { calendar: Calendar }) {
  const { opened, isFresh, words, change } = calendar;
  const { newEvent } = words.labels;
  const [text, setText] = useState(isFresh && opened?.label === newEvent ? '' : opened?.label);
  return (
    <input
      value={text}
      placeholder={newEvent}
      maxLength={80}
      autoComplete="off"
      onChange={({ target }) => {
        setText(target.value);
        change({ label: target.value.trim() || newEvent });
      }}
    />
  );
}

/** A day or an hour with a step back and a step on. Without a step it ends there. */
export type Step = { label: string; value: string; isHour?: boolean; earlier?: () => void; later?: () => void };
export function stepsOf({ opened, words, change }: Calendar): Step[] {
  const entry = opened!;
  const { labels, dayName } = words;
  const { first, last, from, to } = entry;
  // From 9:45 the next step is 10:00
  const next = (hour: number) => Math.floor(hour * 2 + 1.001) / 2;
  const previous = (hour: number) => Math.ceil(hour * 2 - 1.001) / 2;
  const move = (days: number) => () => change(moveEntry(entry, days));
  const day: Step = { label: labels.day, value: dayName(first), earlier: move(-1), later: move(1) };
  if (from === undefined)
    return [day, { label: labels.lastDay, value: dayName(last), earlier: last > first ? () => change({ last: last - 1 }) : undefined, later: () => change({ last: last + 1 }) }];

  const end = endOf(entry);
  const start = (hour: number) => () => change(moveEntry(entry, 0, hour - from));
  const stop = (hour: number) => () => change({ to: hour > from ? hour : undefined });
  return [
    day,
    { label: labels.from, value: clock(from), earlier: from > 0 ? start(Math.max(0, previous(from))) : undefined, later: end < 24 ? start(next(from)) : undefined, isHour: true },
    { label: labels.to, value: clock(end), earlier: to === undefined ? undefined : stop(previous(end)), later: end < 24 ? stop(next(end)) : undefined, isHour: true },
  ];
}

/** The first six kinds have a colour of their own. */
export const kindClass = (kinds: CalendarProps['kinds'], { closed, kind }: Pick<Entry, 'closed' | 'kind'>) =>
  closed ? 'is-closed' : `is-kind-${(Math.max(0, kinds.findIndex(({ id }) => id === kind)) % 6) + 1}`;

const ICONS = {
  tick: 'M5 12.5l4.5 4.5L19 7.5',
  close: 'M7 7l10 10M17 7L7 17',
  down: 'M6 9l6 6 6-6',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
  tag: 'M4 4h8l8 8-8 8-8-8zM8.5 8.5v.01',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
};
export const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);
