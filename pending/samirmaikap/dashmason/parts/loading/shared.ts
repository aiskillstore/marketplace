import { createElement, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, FocusEvent, ReactNode } from 'react';

export type ColumnType = 'text' | 'number' | 'money' | 'date' | 'status';

/** How far a row is. The word in the cell says it, the colour and the icon repeat it. */
export type Tone = 'open' | 'now' | 'done' | 'bad';

export type Column<Row> = {
  key: keyof Row & string;
  title: string;
  /** What the values are. Decides how they are printed. Default: `text`. */
  type?: ColumnType;
  /** Its share of the width, beside the other columns. Default: 1. */
  width?: number;
  /** Its share in a narrow card. Default: `width`. */
  narrowWidth?: number;
  /** Leave the column out in a narrow card. */
  wide?: boolean;
  /** How long the bars are that stand in for the words to come, in px, row by row and then from the start again. */
  bars?: number[];
  /** For a status column: its icons in Soft, Sheet and Two-tone. */
  states?: { name: string; tone?: Tone; icon?: ReactNode }[];
  /** Your own content for the cell. */
  render?: (row: Row) => ReactNode;
};

export type Figure = {
  label: string;
  /** Leave it out as long as it is not here. */
  value?: number | null;
  /** How the figure is written. With `percent`, 2.1 means 2.1%. Default: `number`. */
  format?: 'number' | 'money' | 'percent';
  /** Digits after the point. Default: what the currency uses, 1 for percent, at most 2 for numbers. */
  digits?: number;
  /** The words under the figure, such as "Up 6.2%". */
  note?: string;
  /** How long the bars are that stand in for the figure and its note, in px. */
  bars?: [value: number, note: number];
};

/** The words for one and for many. A language with more forms than two adds them, such as `few`. */
export type Unit = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

type Load = {
  title: string;
  /** True as long as something is still to come. */
  loading: boolean;
  /** True when it broke off. What is here stays. */
  error?: boolean;
  /** Runs when the reader presses "Try again" or "Load again". */
  onReload: () => void;
  /** How long it usually takes, in milliseconds. After twice that time it says that it is slow. Default: 2000. */
  usual?: number;
  /** What is loaded. Default: `{ one: 'row', other: 'rows' }`, and for figures `{ one: 'figure', other: 'figures' }`. */
  unit?: Unit;
  /** Default: `en-US`. */
  locale?: string;
  /** Default: `USD`. */
  currency?: string;
  labels?: Partial<LoadingLabels>;
};

export type LoadingTableProps<Row> = Load & {
  columns: Column<Row>[];
  /** The rows that are here. */
  rows: Row[];
  /** The column that is different in every row. */
  rowKey: keyof Row & string;
  /** How many rows there will be, as soon as you know it. */
  total?: number;
  /** How many rows the card keeps room for as long as nobody knows. Default: 6. */
  room?: number;
  /** Words at the top right when everything is here, such as "6 of 142". Default: the number of rows. */
  note?: string;
  /** The picked row in Soft, Sheet and Two-tone. */
  selected?: string;
  defaultSelected?: string;
  onSelect?: (key: string) => void;
  figures?: undefined;
};

export type LoadingFiguresProps = Load & {
  /** All of them, also those that are still to come. They fill from the left. */
  figures: Figure[];
};

export type LoadingProps<Row> = LoadingTableProps<Row> | LoadingFiguresProps;

/** `{here}`, `{left}` and `{total}` are numbers, `{things}` is the unit that goes with them. */
export const defaultLabels = {
  all: '{total} {things}',
  noneYet: 'None here yet',
  none: 'None here',
  counted: '{here} of {total} here',
  uncounted: '{here} here so far',
  onlyHere: '{here} here',

  loading: 'Loading {things}',
  loadingMore: 'Loading more {things}',
  loadingLeft: 'Loading {left} more',
  loadingLast: 'Loading the last one',
  slow: 'Slower than usual',
  slowLeft: 'Slower than usual, {left} to come',
  failed: 'The {things} did not load',
  failedRest: 'The rest did not load',
  failedLeft: '{left} {things} did not load',
  tryAgain: 'Try again',
  loadAgain: 'Load again',

  /** In a row of figures. */
  figureLoading: 'Loading',
  figureFailed: 'Did not load',
  figureMissing: 'Not here',

  /** Beside the large words of Headline. */
  headline: 'Loading',
  headlineThings: '{things}',
  headlineThingsSlow: '{things}, slower than usual',
  headlineMore: 'more {things}',
  headlineMoreSlow: 'more {things}, slower than usual',
  headlineFailed: 'Did not load',
  headlineFailedLeft: '{things} did not load',
  headlineLeft: 'still to come',
  headlineLeftSlow: 'to come, slower than usual',
  headlineFigures: 'to come',
  headlineFiguresSlow: 'too slow',
  headlineFiguresFailed: 'did not load',

  /** Only heard by a screen reader. */
  heardRest: 'Loading the rest',
  heardSlow: 'Loading is slower than usual',
  heardFailed: '{left} of {total} {things} did not load',
  heardAll: '{total} {things} loaded',
};
export type LoadingLabels = typeof defaultLabels;

/** Puts values into the `{places}` of a text. */
export const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (place, name: string) => values[name] ?? place);

/** Quicker than this shows nothing at all, so the screen does not flicker. In milliseconds. */
const WAIT = 300;
/** What was shown stays at least this long, so nothing flashes by. */
const HOLD = 500;

/** Runs before the browser paints. On a server there is nothing to paint. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Everything the ten designs have in common: what happens when, the words, and where the cursor goes. */
export function useLoading<Row>(props: LoadingProps<Row>) {
  const { loading, error = false, usual = 2000, figures, locale = 'en-US', currency = 'USD' } = props;
  const labels: LoadingLabels = { ...defaultLabels, ...props.labels };
  const unit = props.unit ?? (figures ? { one: 'figure', other: 'figures' } : { one: 'row', other: 'rows' });

  // Figures fill from the left, so one that comes too early waits for those before it
  const missing = figures ? figures.findIndex((figure) => figure.value == null) : -1;
  const count = props.figures ? props.figures.length : props.rows.length;
  const arrived = missing < 0 ? count : missing;
  const expected = props.figures ? count : props.total;
  const room = props.figures ? count : (props.room ?? 6);
  const isOver = error || !loading || arrived >= (expected ?? room);

  // How the wait goes. It stays quiet when everything is here before anybody had to wait
  const [wait, setWait] = useState<'quiet' | 'steady' | 'slow' | 'over'>('quiet');
  const [tries, setTries] = useState(0);
  const shownAt = useRef(0);
  if (wait === 'over' && !isOver) setWait('quiet');

  useEffect(() => {
    if (wait === 'steady') shownAt.current = performance.now();
  }, [wait, tries]);

  useEffect(() => {
    if (isOver) {
      const end = setTimeout(() => setWait((now) => (now === 'quiet' ? now : 'over')), shownAt.current + HOLD - performance.now());
      return () => clearTimeout(end);
    }
    const show = setTimeout(() => setWait((now) => (now === 'quiet' ? 'steady' : now)), WAIT);
    const late = setTimeout(() => setWait('slow'), 2 * usual);
    return () => {
      clearTimeout(show);
      clearTimeout(late);
    };
  }, [isOver, tries, usual]);

  // It is over, but the waiting card has not been seen long enough. So it stays as it was
  const isHeld = isOver && (wait === 'steady' || wait === 'slow');
  const [last, setLast] = useState({ here: 0, total: expected });
  if (!isOver && (last.here !== arrived || last.total !== expected)) setLast({ here: arrived, total: expected });

  const state = isOver && !isHeld ? (error ? 'failed' : 'done') : wait === 'over' ? 'quiet' : wait;
  const here = isHeld ? last.here : state === 'done' ? count : arrived;
  const known = isHeld ? last.total : state === 'done' ? here : expected;
  const total = Math.max(known ?? room, here);
  const left = total - here;
  const isKnown = known !== undefined;
  const isCounted = isKnown && here > 0;

  const say = (text: string, many?: number) => {
    const number = new Intl.NumberFormat(locale);
    const form = many === undefined ? 'other' : new Intl.PluralRules(locale).select(many);
    return fill(text, { here: number.format(here), left: number.format(left), total: number.format(total), things: unit[form] ?? unit.other });
  };

  const top = () => {
    if (state === 'done') return (!figures && props.note) || say(labels.all, total);
    if (isCounted) return say(labels.counted);
    if (here > 0) return say(state === 'failed' ? labels.onlyHere : labels.uncounted);
    return state === 'failed' ? labels.none : labels.noneYet;
  };
  const text = () => {
    if (figures) return { failed: labels.figureFailed, slow: labels.slow }[state as string] ?? labels.figureLoading;
    if (state === 'failed') return isCounted ? say(labels.failedLeft, left) : say(here > 0 ? labels.failedRest : labels.failed);
    if (state === 'slow') return isCounted ? say(labels.slowLeft) : labels.slow;
    if (!isCounted) return say(here > 0 ? labels.loadingMore : labels.loading);
    return left === 1 ? labels.loadingLast : say(labels.loadingLeft);
  };
  const heard = () => {
    if (state === 'quiet' || (state === 'done' && wait === 'quiet')) return '';
    if (state === 'done') return say(labels.heardAll, total);
    if (state === 'failed') return isCounted ? say(labels.heardFailed, total) : say(labels.failed);
    if (state === 'slow') return labels.heardSlow;
    return here > 0 ? labels.heardRest : say(labels.loading);
  };

  // A screen reader is told when the state changes, and not every time a row comes in
  const [told, setTold] = useState({ state, text: heard() });
  if (told.state !== state) setTold({ state, text: heard() });

  // A button that goes away hands the cursor to the card, and takes it back when it is there again.
  // Some browsers drop the cursor at once, so the card remembers where it was
  const place = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const focused = useRef<HTMLElement | null>(null);
  useBeforePaint(() => {
    if (focused.current instanceof HTMLButtonElement && focused.current.hidden) place.current?.focus();
    if (focused.current === place.current && !button.current?.hidden) button.current?.focus();
  }, [state]);
  const focus = {
    onFocus: (event: FocusEvent<HTMLElement>) => {
      focused.current = event.target;
    },
    onBlur: () => {
      focused.current = null;
    },
  };

  const reload = () => {
    setWait('steady');
    setTries(tries + 1);
    props.onReload();
  };

  return {
    props,
    labels,
    state,
    here,
    left,
    total,
    /** How many places the card has. Fewer entries leave some of them empty. */
    places: Math.max(total, room),
    isKnown,
    isCounted,
    /** Only what somebody has seen waiting moves. */
    isShown: wait !== 'quiet',
    hasButton: state === 'slow' || state === 'failed',
    say,
    top: top(),
    text: text(),
    spoken: told.text,
    place,
    button,
    focus,
    reload,
    ...createPrint(locale, currency),
  };
}
export type Loading<Row> = ReturnType<typeof useLoading<Row>>;

/** Writes numbers, money and dates the way the language does. A missing value is a dash. */
function createPrint(locale: string, currency: string) {
  const money = { style: 'currency', currency } as const;
  return {
    cell<Row>(row: Row, { key, type, render }: Column<Row>): ReactNode {
      if (render) return render(row);
      const value: unknown = row[key];
      if (value == null || value === '') return '–';
      if (typeof value === 'number') {
        const text = new Intl.NumberFormat(locale, type === 'money' ? money : {}).format(value);
        // It gets smaller where its column is narrow. Where even that is too much it breaks after a thousands sign
        const [first, ...groups] = text.split(/(?<=\d\D)(?=\d{3})/);
        return createElement('b', { style: vars({ '--letters': text.length }) }, first, ...groups.flatMap((group) => [createElement('wbr'), group]));
      }
      // The calendar day as it is written, so that a server and a browser always print the same one. British English writes "Sept", all other months have three letters
      if (type === 'date') return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${String(value).slice(0, 10)}T00:00:00Z`)).replace(/\bSept\b(?!\.)/, 'Sep');
      return String(value);
    },
    figure({ value, format = 'number', digits = format === 'percent' ? 1 : undefined }: Figure) {
      if (value == null) return '–';
      const fraction = digits === undefined ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits };
      if (format === 'money') return new Intl.NumberFormat(locale, { ...money, ...fraction }).format(value);
      if (format === 'percent') return new Intl.NumberFormat(locale, { style: 'percent', ...fraction }).format(value / 100);
      return new Intl.NumberFormat(locale, { maximumFractionDigits: 2, ...fraction }).format(value);
    },
  };
}

/** A style with custom properties for the stylesheet. */
export const vars = (style: CSSProperties & Record<`--${string}`, string | number>): CSSProperties => style;

/** The widths of the columns, once for a wide and once for a narrow card. The stylesheet takes the one that fits. */
export function shareWidths<Row>(columns: Column<Row>[]) {
  const share = (some: Column<Row>[], widthOf: (column: Column<Row>) => number) => {
    const sum = some.reduce((total, column) => total + widthOf(column), 0);
    return (column: Column<Row>) => `${((widthOf(column) / sum) * 100).toFixed(3)}%`;
  };
  const kept = columns.filter((column) => !column.wide);
  const wide = share(columns, ({ width = 1 }) => width);
  const narrow = share(kept, ({ width = 1, narrowWidth = width }) => narrowWidth);
  return {
    table: vars({ '--wide': columns.map(wide).join(' '), '--narrow': kept.map(narrow).join(' '), '--wide-count': columns.length, '--narrow-count': kept.length }),
    column: (column: Column<Row>) => vars({ '--wide': wide(column), '--narrow': narrow(column) }),
  };
}
