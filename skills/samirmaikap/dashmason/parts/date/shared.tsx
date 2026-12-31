'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties, FocusEvent, FormEvent, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { createWords, pageOf, quarter, sameDate, step, toNumber, toText } from './data';
import type { Cell, DateField, DatePick, DateProps, DateValue } from './data';
import { useLetters, useWidth } from './letters';
import { read } from './read';
import { stretchPath } from './shapes';
import type { Grid } from './shapes';
import './shared.css';

export type { DateField, DateLabels, DatePick, DateProps, DateValue } from './data';

/** A value the form keeps by itself, until its parent hands one in. */
function useOwn<T>(given: T | undefined, start: T, tell?: (value: T) => void) {
  const [own, setOwn] = useState(start);
  const set = (value: T) => {
    setOwn(value);
    tell?.(value);
  };
  return [given === undefined ? own : given, set] as const;
}

const never = () => () => {};
const localToday = () => new Intl.DateTimeFormat('sv-SE').format();

/** The server does not know which day it is where the reader is. Until the page is alive nothing is marked as today. */
function useToday(given?: string) {
  const today = useSyncExternalStore(never, () => given ?? localToday(), () => given);
  return today === undefined ? undefined : toNumber(today);
}

/** Where somebody is in the calendar. `pressed` is the day the mouse is still on, after it opened the next field. */
type Place = { field: DateField; number: number; page: number; pressed?: number };

/** What somebody typed that is no day or time yet, and what is wrong with it. */
type Draft = { text?: string; mistake?: string };

type Stretch = [first: number, last: number] | null;

export type Day = Cell & {
  isHere: boolean;
  isChosen: boolean;
  isFirst: boolean;
  isLast: boolean;
  isClosed: boolean;
};

type Options = {
  /** The calendar is always there, and does not open from a field. */
  isInline?: boolean;
  /** The days of a week stand under each other, so the arrow keys do too. */
  runsDown?: boolean;
};

/** Everything a design needs: the fields with their answers and states, one page of the calendar, and what happens. */
export function useDates(props: DateProps, { isInline = false, runsDown = false }: Options = {}) {
  const { fields = ['from', 'to', 'time'], action, onSubmit, name = '', required = true, disabled = false } = props;
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const dayInput = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const letters = useLetters(form);
  const width = useWidth(form, 432);
  const room = useWidth(dayInput, 110);
  const words = createWords(props, useToday(props.today));
  const { labels } = words;

  const [value, setValue] = useOwn(props.value, props.defaultValue ?? {}, props.onChange);
  const [open, setOpen] = useOwn<DateField | null>(props.open, props.defaultOpen ?? null, props.onOpenChange);
  const [place, setPlace] = useState<Place | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<DateField, Draft>>>({});
  /** The answers that changed since the form was last sent. A mistake found by the parent no longer speaks of them. */
  const [changed, setChanged] = useState<DateField[]>([]);
  const [notice, setNotice] = useState('');
  const [heard, setHeard] = useState('');

  const numberOf = (field: DateField) => (value[field] ? toNumber(value[field]) : undefined);
  const from = numberOf('from');
  const to = numberOf('to');
  const day = numberOf('day');

  /* The field that the calendar fills. One that is always there never shows times */
  const reaching = from !== undefined && to === undefined ? 'to' : 'from';
  const inlineField = open === null || open === 'time' ? (fields.includes('day') ? 'day' : reaching) : open;
  const field = isInline ? inlineField : (open ?? fields[0] ?? 'from');
  const isTime = field === 'time';

  /* Where somebody is: where they went, or what is chosen, or the first day, or today, or 14:00 */
  const begin = (of: DateField) => {
    if (of === 'time') return numberOf('time') ?? 14 * 60;
    const today = Math.min(words.last, Math.max(words.first, words.today ?? 0));
    return (isInline ? (to ?? from ?? day) : (numberOf(of) ?? (of === 'to' ? from : undefined))) ?? today;
  };
  // 14:07 can be typed. In the calendar you then stand on 14:00
  const placeAt = (of: DateField, number: number): Place => ({ field: of, number: of === 'time' ? number - (number % step) : number, page: pageOf(of, number) });
  const here = place && (isInline || place.field === field) ? place : placeAt(field, begin(field));

  /* What is chosen on this page. After the first day the stretch follows the keys and the mouse, until the last day is chosen */
  const isReaching = field === 'to' && reaching === 'to';
  const tip = isReaching && !drafts.to && hover !== null ? hover : here.number;
  const stretchTo = (end: number): Stretch => {
    const single = isTime ? numberOf('time') : field === 'day' ? day : (from ?? (field === 'to' ? to : undefined));
    if (single === undefined) return null;
    if (isTime || field === 'day' || from === undefined) return [single, single];
    const last = to ?? (isReaching ? end : from);
    return [Math.min(from, last), Math.max(from, last)];
  };

  const page = words.page(field, here.page);
  const cells = page.weeks.flatMap((week) => week.cells);
  const begins = cells[0]?.number ?? 0;
  const size = isTime ? step : 1;
  /** A stretch in places on this page, so 0 is the first day that you see. */
  const onPage = (stretch: Stretch): Stretch => {
    if (!stretch) return null;
    const [first, last] = stretch.map((number) => (number - begins) / size) as [number, number];
    const isSeen = last >= 0 && first < cells.length && Number.isInteger(first);
    return isSeen ? [Math.max(0, first), Math.min(cells.length - 1, last)] : null;
  };
  const chosen = stretchTo(tip);
  const shown = onPage(chosen);

  const nameOf = (cell: Cell) => {
    const notes = [cell.name];
    if (cell.isToday) notes.push(words.todayText.toLocaleLowerCase(words.locale));
    if (!isTime && words.whyNot(cell.number)) notes.push(labels.isClosed);
    if (!isTime && from !== undefined) {
      if (cell.number === from) notes.push(labels.isFirst);
      if (cell.number === to) notes.push(labels.isLast);
      if (to !== undefined && cell.number > from && cell.number < to) notes.push(labels.isBetween);
    }
    return notes.join(', ');
  };

  const weeks = page.weeks.map(({ name: weekName, cells: days }) => ({
    name: weekName,
    days: days.map(
      (cell): Day => ({
        ...cell,
        name: nameOf(cell),
        isHere: cell.number === tip,
        isChosen: chosen !== null && cell.number >= chosen[0] && cell.number <= chosen[1],
        isFirst: cell.number === chosen?.[0],
        isLast: cell.number === chosen?.[1],
        isClosed: !isTime && words.whyNot(cell.number) !== undefined,
      }),
    ),
  }));

  /* The fields. The days are written with their weekday when there is room, all of them or none */
  const isNarrow = letters(words.longest) * 15 > room;
  const questions = fields.map((of) => {
    const number = numberOf(of);
    const draft = drafts[of];
    const mistake = draft?.mistake ?? (changed.includes(of) ? undefined : props.error?.[of]);
    const text = draft?.text ?? (number === undefined ? '' : words.answer(of, number, isNarrow));
    // A calendar that is always there waits for the last day, wherever the cursor is
    const isActive = of === open || (isInline && of === 'to' && field === 'to');
    const state = disabled ? 'off' : mistake ? 'bad' : isActive ? 'open' : number === undefined ? 'todo' : 'done';
    return { field: of, label: labels[of], placeholder: words.ask(of), text, mistake, state, length: letters(text || words.ask(of)) } as const;
  });

  /* How long it is, or how far away the one day is. Or else what is missing */
  const missing = () => {
    if (disabled) return labels.off;
    if (fields.includes('day')) return day === undefined ? labels.noDay : undefined;
    return from === undefined ? labels.noDates : to === undefined ? labels.noLastDay : undefined;
  };
  const length = day === undefined ? words.days((to ?? 0) - (from ?? 0) + 1) : words.away(day);
  const summary = () => {
    const text = length.map((piece) => piece.text).join('');
    return missing() ?? (day === undefined ? words.fill(labels.length, { days: text }) : text);
  };
  const mistake = questions.find((question) => question.field === open)?.mistake ?? questions.find((question) => question.mistake)?.mistake;

  /* After an action the cursor goes to a field, or to the day where you are */
  const [goal, setGoal] = useState<{ at: DateField | 'calendar' } | null>(null);
  const goTo = (at: DateField | 'calendar') => setGoal({ at });
  useEffect(() => {
    const place = goal?.at === 'calendar' ? '[role="gridcell"][tabindex="0"]' : `[data-field="${goal?.at}"] input`;
    if (goal) form.current?.querySelector<HTMLElement>(place)?.focus();
  }, [goal]);

  /* Near the lower edge of the screen the page scrolls just enough to show all of the calendar */
  const scrolledAt = useRef(0);
  const isOpen = !isInline && open !== null;
  useEffect(() => {
    if (!isOpen || !picker.current?.contains(document.activeElement)) return;
    const before = picker.current.getBoundingClientRect().top;
    picker.current.scrollIntoView({ block: 'nearest' });
    if (picker.current.getBoundingClientRect().top !== before) scrolledAt.current = performance.now();
  }, [isOpen]);

  const show = (next: DateField | null, start: Place | null = null) => {
    setNotice('');
    setHover(null);
    if (!isInline || start) setPlace(start);
    if (next !== open) setOpen(next);
  };

  const close = () => {
    goTo(field);
    show(null);
  };

  const answer = (of: DateField, number: number | undefined, base = value) => {
    const next = { ...base };
    if (number === undefined) delete next[of];
    else next[of] = toText(of, number);
    // The last day before the first: the two change places. A first day after the last: the last is asked again
    if (next.from && next.to && next.from > next.to) {
      if (of === 'to') [next.from, next.to] = [next.to, next.from];
      else delete next.to;
    }
    setValue(next);
    setChanged([...changed, of]);
    setDrafts({ ...drafts, [of]: undefined });
    setNotice('');
    return next;
  };

  /** What was typed becomes the answer. If it cannot be read it stays as it is, with a line that says what to write. */
  const settle = (of: DateField) => {
    const text = drafts[of]?.text;
    if (text === undefined) return value;
    if (!text.trim()) return answer(of, undefined);
    const { number, why } = readTyped(of, text);
    if (why !== undefined) {
      setDrafts({ ...drafts, [of]: { text, mistake: why } });
      return null;
    }
    if (isInline && of !== 'time') setPlace(placeAt(of, number));
    return answer(of, number);
  };
  const readTyped = (of: DateField, text: string) =>
    read(of, text, words, place?.field === of || isInline ? here.page : pageOf(of, begin(of)), numberOf(of) ?? from ?? to ?? words.today ?? 0);

  /** After the first day comes the last one. After that the next field, if it is still empty. */
  const nextAfter = (of: DateField, now: DateValue) => {
    if (of === 'from') return 'to';
    const next = fields[fields.indexOf(of) + 1];
    return next && !now[next] ? next : null;
  };

  const pick = (number: number, isByKey: boolean) => {
    // The second half of a double click, after the page has scrolled under the mouse
    if (!isByKey && performance.now() - scrolledAt.current < 350) return;
    const why = isTime ? undefined : words.whyNot(number);
    if (why) return setNotice(why);

    if (isInline) {
      // A new first day always begins a new stretch
      answer(field, number, field === 'from' ? { time: value.time } : value);
      setPlace(placeAt(field, number));
      setHover(null);
      return setOpen(field === 'from' ? 'to' : null);
    }
    const next = nextAfter(field, answer(field, number));
    if (!next) return close();
    // The week that was pressed stays under the mouse
    const isSameKind = next !== 'time' && !isTime;
    const start = placeAt(next, next === 'to' ? (to !== undefined && to >= number ? to : number) : begin(next));
    show(next, !isByKey && isSameKind ? { ...start, pressed: number } : start);
    setHeard(words.fill(labels.next, { label: labels[field], answer: words.answer(field, number), ask: words.ask(next).toLocaleLowerCase(words.locale) }));
    goTo(isByKey ? 'calendar' : next);
  };

  const move = (number: number) => {
    const isSeen = cells.some((cell) => cell.number === number);
    const [low, high] = isTime ? [0, 4 * quarter - step] : [words.first, words.last];
    // A closed day on this page can be reached, and is read out. Another page only when it has a day to choose
    const next = isSeen && !isTime ? number : Math.min(high, Math.max(low, number));
    setPlace({ field, number: next, page: isSeen ? here.page : pageOf(field, next) });
    setHover(null);
    setNotice((!isTime && words.whyNot(number)) || '');
    goTo('calendar');
  };

  const pages = isTime ? [0, 3] : [words.first, words.last].map((number) => (Number.isFinite(number) ? pageOf('day', number) : number));
  const [firstPage = 0, lastPage = 0] = pages;
  const canTurn = (by: number) => here.page + by >= firstPage && here.page + by <= lastPage;
  const turn = (by: number, isByKey = false) => {
    const next = Math.min(lastPage, Math.max(firstPage, here.page + by));
    const number = isTime ? here.number + (next - here.page) * quarter : Math.min(words.last, Math.max(words.first, sameDate(here.number, next)));
    setPlace({ field, number, page: next });
    setHover(null);
    setNotice('');
    if (isByKey) goTo('calendar');
  };

  const press = (event: KeyboardEvent) => {
    const row = page.columns.length;
    const [side, up] = runsDown ? [row, 1] : [1, row];
    const at = cells.findIndex((cell) => cell.number === here.number) % row;
    const by = { ArrowRight: side, ArrowLeft: -side, ArrowDown: up, ArrowUp: -up, Home: -at, End: row - 1 - at }[event.key];
    const byPage = { PageDown: 1, PageUp: -1 }[event.key];
    if (by === undefined && byPage === undefined) return;
    event.preventDefault();
    if (by !== undefined) move(here.number + by * size);
    if (byPage !== undefined) turn(byPage * (event.shiftKey && !isTime ? 12 : 1), true);
  };

  const type = (of: DateField, text: string) => {
    setDrafts({ ...drafts, [of]: { text } });
    setNotice('');
    const { number } = readTyped(of, text);
    if (of !== open) setOpen(of);
    if (number !== undefined && !(isInline && of === 'time')) setPlace(placeAt(of, number));
  };

  const pressInField = (of: DateField, event: KeyboardEvent<HTMLInputElement>) => {
    const by = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (by && isInline && of === 'time') {
      event.preventDefault();
      stepTime(by as 1 | -1);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (isInline) settle(of);
      else if (of !== open) show(of);
      goTo('calendar');
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (isInline) {
        settle(of);
        return event.currentTarget.select();
      }
      if (of !== open) return show(of);
      const now = settle(of);
      if (!now) return;
      if (!now[of]) return goTo('calendar');
      const next = nextAfter(of, now);
      if (!next) return close();
      show(next);
      goTo(next);
    }
  };

  /** Escape leaves everything as it was before the field was opened. */
  const escape = (event: KeyboardEvent) => {
    const at = open ?? field;
    if (event.key !== 'Escape' || (!isOpen && !drafts[at])) return;
    event.preventDefault();
    setDrafts({ ...drafts, [at]: undefined });
    if (isOpen) close();
  };

  /** To the next quarter of an hour, or to the one before. */
  const stepTime = (by: 1 | -1) => {
    const now = numberOf('time') ?? 14 * 60 - by * step;
    const next = by > 0 ? Math.floor(now / step) + 1 : Math.ceil(now / step) - 1;
    answer('time', (next * step + 4 * quarter) % (4 * quarter));
  };

  return {
    id,
    form,
    picker,
    button,
    letters,
    width,
    props,
    words,
    labels,
    fields,
    disabled,
    action,
    field,
    isTime,
    isOpen,
    isReady: words.today !== undefined || from !== undefined || to !== undefined || day !== undefined,
    from,
    to,
    day,
    questions,
    mistake,
    notice,
    missing: missing(),
    length,
    message: mistake ?? (notice || summary()),
    heard,

    title: page.title,
    columns: page.columns,
    weeks,
    /** The places on this page of the first and last day that are chosen, and of the day where you are. */
    stretch: shown,
    here: cells.findIndex(({ number }) => number === tip),
    /** The same before the mouse began to pull the stretch along. The mouse alone opens no other week. */
    still: { stretch: onPage(stretchTo(here.number)), here: Math.max(0, cells.findIndex(({ number }) => number === (here.pressed ?? here.number))) },
    canTurn,
    turn,
    pageName: (by: number) => (canTurn(by) ? words.page(field, here.page + by).title : by < 0 ? labels.nothingEarlier : labels.nothingLater),
    canGoToday: !isTime && words.today !== undefined && pageOf('day', words.today) !== here.page && !words.whyNot(words.today),
    goToday: () => move(words.today ?? 0),
    pick,
    press,
    escape,
    point: (number: number | null) => {
      if (isReaching && number !== hover) setHover(number);
    },

    stepTime,

    /** Sets the first and the last day at once. */
    choose({ from: first, to: last }: DatePick) {
      setValue({ ...value, from: first, to: last });
      setChanged([...changed, 'from', 'to']);
      setDrafts({ ...drafts, from: undefined, to: undefined });
      show(null, placeAt('to', toNumber(last)));
    },
    isChosen: ({ from: first, to: last }: DatePick) => value.from === first && value.to === last,

    /** The button with the calendar: opens the first empty field, or closes. */
    toggle() {
      if (isOpen) {
        settle(field);
        return close();
      }
      const next = fields.find((of) => !value[of]) ?? field;
      show(next);
      goTo(next);
    },

    leave(event: FocusEvent) {
      // Another window took the focus, not another part of the page
      if (event.currentTarget.contains(event.relatedTarget) || !document.hasFocus()) return;
      if (open) show(null);
    },

    inputOf: ({ field: of, text, placeholder, mistake: wrong }: (typeof questions)[number]) => ({
      ref: of === fields.find((other) => other !== 'time') ? dayInput : undefined,
      type: 'text',
      className: 'date-input',
      autoComplete: 'off',
      spellCheck: false,
      disabled,
      placeholder,
      value: text,
      'aria-invalid': wrong !== undefined,
      'aria-required': required,
      'aria-describedby': isInline && of === 'time' ? `${id}-time-message` : `${id}-message`,
      onChange: (event: { currentTarget: HTMLInputElement }) => type(of, event.currentTarget.value),
      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => pressInField(of, event),
      onBlur: () => settle(of),
      onFocus: () => {
        if ((isInline || isOpen) && of !== open) show(of);
      },
      onClick: (event: MouseEvent<HTMLInputElement>) => {
        if (of === open && !isInline) return;
        show(of);
        event.currentTarget.select();
      },
    }),

    hidden: fields.map((of) => ({ name: `${name}${of}`, value: value[of] ?? '' })),

    async submit(event: FormEvent<HTMLFormElement>) {
      const wrong = questions.find((question) => question.mistake)?.field;
      const empty = required ? fields.find((of) => !value[of]) : undefined;
      const stop = wrong ?? empty;
      if (stop || onSubmit || !action) event.preventDefault();
      if (stop) {
        if (!wrong) setDrafts({ ...drafts, [stop]: { mistake: words.fill(labels.missing, { label: labels[stop] }) } });
        return goTo(stop);
      }
      setChanged([]);
      await onSubmit?.(event);
      show(null);
      setNotice(labels.saved);
    },
  };
}

export type Dates = ReturnType<typeof useDates>;
export type Question = Dates['questions'][number];

type CardProps = { dates: Dates; look: string; style?: CSSProperties; children: ReactNode };

/** The card around the unique designs: the title, the dates, what you put under them, and the foot with the button. */
export function DateCard({ dates, look, style, children }: CardProps) {
  const { id, props, labels } = dates;
  return (
    <form ref={dates.form} className={`date ${look}`} aria-labelledby={id} action={dates.action} method="post" noValidate onSubmit={dates.submit}>
      <header className="date-header">
        <h3 id={id}>{props.title}</h3>
        {props.note && <p>{props.note}</p>}
      </header>
      <div className="date-stage">
        <div ref={dates.picker} className="date-picker" style={style} data-open={dates.isOpen} onBlur={dates.leave} onKeyDown={dates.escape}>
          {children}
        </div>
      </div>
      <Hidden dates={dates} />
      {props.children}
      <div className="date-foot">
        <Message dates={dates} />
        <button className="date-submit" disabled={dates.disabled}>
          {labels.submit}
        </button>
      </div>
    </form>
  );
}

/** The answers for the form data, written as `2026-12-13` and `14:00`. */
export const Hidden = ({ dates }: { dates: Dates }) =>
  dates.hidden.map(({ name, value }) => <input key={name} type="hidden" name={name} value={value} disabled={dates.disabled} />);

export const Message = ({ dates }: { dates: Dates }) => (
  <p id={`${dates.id}-message`} className="date-message" role="status" data-mistake={dates.mistake !== undefined}>
    {dates.message}
  </p>
);

type FieldProps = {
  dates: Dates;
  question: Question;
  /** Shows the button with the calendar, when there is room. */
  hasButton?: boolean;
  children?: ReactNode;
};

/** One field: its name, and a text input that opens the calendar. */
export function Field({ dates, question, hasButton, children }: FieldProps) {
  const { field, label, state, length } = question;
  const inputId = `${dates.id}-${field}`;
  return (
    <div className="date-field" data-field={field} data-state={state} style={{ '--length': length } as CSSProperties}>
      <label htmlFor={inputId} className="date-label">
        {label}
      </label>
      <input id={inputId} role="combobox" aria-haspopup="dialog" aria-expanded={state === 'open' || (dates.isOpen && dates.field === field)} aria-controls={`${dates.id}-calendar`} {...dates.inputOf(question)} />
      {children}
      {hasButton && (
        <button type="button" className="date-button" tabIndex={-1} disabled={dates.disabled} aria-label={dates.isOpen ? dates.labels.close : dates.labels.open} onMouseDown={(event) => event.preventDefault()} onClick={dates.toggle}>
          <Icon path="M6.5 5.5h11a2.5 2.5 0 0 1 2.5 2.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17V8a2.5 2.5 0 0 1 2.5-2.5zM4 10.5h16M8.5 3.5v4M15.5 3.5v4" />
        </button>
      )}
    </div>
  );
}

/** All fields side by side. */
export const Fields = ({ dates }: { dates: Dates }) => (
  <div className="date-fields">
    {dates.questions.map((question, index) => (
      <Field key={question.field} dates={dates} question={question} hasButton={index === dates.questions.length - 1} />
    ))}
  </div>
);

export const Icon = ({ path }: { path: string }) => (
  <svg className="date-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);

/** What opens from the fields. A press in it takes the cursor out of no field, so you can always go on typing. */
export function Calendar({ dates, children }: { dates: Dates; children: ReactNode }) {
  if (!dates.isOpen) return null;
  return (
    <div id={`${dates.id}-calendar`} className="date-calendar" role="dialog" aria-label={dates.words.fill(dates.labels.choose, { label: dates.labels[dates.field] })} data-ready={dates.isReady} data-times={dates.isTime} onMouseDown={(event) => event.preventDefault()}>
      {children}
      <span className="date-heard" role="status">
        {dates.heard}
      </span>
    </div>
  );
}

/** The name of the month, or of the part of the day, and the buttons to the ones beside it. */
export const Head = ({ dates }: { dates: Dates }) => (
  <div className="date-head">
    <Title dates={dates} />
    <Today dates={dates} />
    <Turn dates={dates} by={-1} />
    <Turn dates={dates} by={1} />
  </div>
);

export const Title = ({ dates }: { dates: Dates }) => (
  <h4 id={`${dates.id}-title`} aria-live="polite">
    {dates.title}
  </h4>
);

/** Back to today, once you are in another month. */
export const Today = ({ dates }: { dates: Dates }) =>
  dates.canGoToday && (
    <button type="button" className="date-today" onClick={dates.goToday}>
      {dates.words.todayText}
    </button>
  );

export const Turn = ({ dates, by }: { dates: Dates; by: 1 | -1 }) => (
  <button type="button" className="date-turn" title={dates.pageName(by)} aria-label={dates.pageName(by)} aria-disabled={!dates.canTurn(by)} onClick={() => dates.turn(by)}>
    <Icon path={by < 0 ? 'M14 6l-6 6 6 6' : 'M10 6l6 6-6 6'} />
  </button>
);

type DaysProps = {
  dates: Dates;
  /** Only so many letters of the weekday. */
  letters?: number;
  /** The weeks that stand out. */
  isRaised?: (week: number) => boolean;
  /** What stands in a day, when it is more than its number. */
  write?: (day: Day, week: number, column: number) => ReactNode;
  /** The shapes under the days. */
  children?: ReactNode;
};

/** Six weeks, or six hours. The arrow keys go from day to day, Page Up and Page Down from month to month. */
export const Days = ({ dates, letters, isRaised, write, children }: DaysProps) => (
  <div className="date-days" role="grid" aria-labelledby={`${dates.id}-title`} style={{ '--columns': dates.columns.length } as CSSProperties} onKeyDown={dates.press} onPointerLeave={() => dates.point(null)}>
    <div className="date-weekdays" role="row">
      {dates.columns.map(({ text, name }) => (
        <span key={name} role="columnheader" aria-label={name}>
          {text.slice(0, letters)}
        </span>
      ))}
    </div>
    <div className="date-weeks" role="rowgroup">
      {children}
      {dates.weeks.map(({ name, days }, week) => (
        <div key={week} className="date-week" role="row" data-hour={name || undefined} data-raised={isRaised?.(week)}>
          {days.map((day, column) => (
            <DayButton key={day.number} dates={dates} day={day}>
              {write ? write(day, week, column) : day.text}
            </DayButton>
          ))}
        </div>
      ))}
    </div>
  </div>
);

const DayButton = ({ dates, day, children }: { dates: Dates; day: Day; children: ReactNode }) => (
  <button
    type="button"
    role="gridcell"
    className="date-day"
    tabIndex={day.isHere ? 0 : -1}
    aria-label={day.name}
    aria-selected={day.isChosen}
    aria-disabled={day.isClosed || undefined}
    data-here={day.isHere || undefined}
    data-chosen={day.isChosen || undefined}
    data-first={day.isFirst || undefined}
    data-last={day.isLast || undefined}
    data-out={day.isOut || undefined}
    data-today={day.isToday || undefined}
    onPointerEnter={() => dates.point(day.number)}
    onClick={(event) => dates.pick(day.number, event.detail === 0)}
  >
    {children}
  </button>
);

/** One piece under the days or the fields. */
export const Shape = ({ path, look = 'date-chosen', state }: { path: string; look?: string; state?: Question['state'] }) => (
  <svg className={`date-shape ${look}`} data-state={state} aria-hidden="true">
    <path d={path} />
  </svg>
);

/** What is chosen, as one piece over all its weeks. */
export function Stretch({ dates, width, row = 36, inset = 1, radius = 12 }: { dates: Dates } & Partial<Grid> & Pick<Grid, 'width'>) {
  if (!dates.stretch) return null;
  return <Shape path={stretchPath(dates.stretch, { columns: dates.columns.length, width, row, inset, radius })} />;
}
