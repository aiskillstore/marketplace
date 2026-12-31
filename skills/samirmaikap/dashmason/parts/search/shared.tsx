import { useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ReactNode } from 'react';

/** One thing to filter by, such as "Paid". Without `test` it stands for the rows that have exactly this value. */
export type Choice<Row> = { name: string; icon?: ReactNode; test?: (row: Row) => boolean };

export type Column<Row> = {
  key: keyof Row & string;
  title: string;
  /** How values are written. Dates are ISO strings. A `status` is the word that Soft, Sheet and Two-tone put into the line. */
  type?: 'text' | 'number' | 'money' | 'date' | 'status';
  /** The typed words are looked for in here. */
  search?: boolean;
  /** What this column can be filtered by. */
  choices?: (string | Choice<Row>)[];
  /** Stands beside the filter in Soft, Sheet and Two-tone. Any icon that takes its colour from `currentColor`. */
  icon?: ReactNode;
  /** Leave the column out where the table has less than 720 px. Its filter stays. */
  wide?: boolean;
};

/** The filters that are on: the key of a column and the name of a choice. */
export type Filters = Record<string, string>;

export const defaultLabels = {
  one: '1 row',
  many: '{count} rows',
  zero: 'no rows',
  of: '{count} of {all}',
  found: '{rows} found',
  nothing: 'Nothing found',
  inWay: '{what} is in the way. Without it, {rows}.',
  bothInWay: 'More than one filter is in the way.',
  takeOff: 'Take off {what}',
  clear: 'Clear all',
  wipe: 'Clear the text',
  add: 'Add a filter',
  addShort: 'Filter',
  filterBy: 'Filter by',
  back: 'Back to all filters',
  canAdd: 'Filters you can add',
  areOn: 'Filters that are on',
  oneOn: '1 filter on',
  manyOn: '{count} filters on',
  shortOn: '{count} on',
  on: 'on',
  more: 'Show {count} more',
  searching: 'Searching',
  stillSearching: 'Still searching',
  notLoaded: 'Not loaded',
  kept: 'Your words and filters are still here.',
  again: 'Try again',
};

export type SearchLabels = typeof defaultLabels;

export type SearchProps<Row> = {
  title: string;
  columns: Column<Row>[];
  /** All rows. The search takes away what does not match. */
  rows: Row[];
  /** The column that is different in every row. */
  rowKey: keyof Row & string;
  /** The column that names the row. Default: the first one with `search` that is not `rowKey`. */
  nameKey?: keyof Row & string;
  /** What stands over the field. Default: "Search". */
  label?: string;
  /** What stands in the empty field. Of several, the first one that fits. */
  placeholder?: string | string[];
  /** The typed words. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  filters?: Filters;
  defaultFilters?: Filters;
  onFilter?: (filters: Filters) => void;
  /** The key of the row that was pressed. */
  selected?: string | null;
  defaultSelected?: string | null;
  onSelect?: (key: string | null) => void;
  /** The key of the column whose choices are open. `#add` is the list of filters you can add, `#on` the list of those that are on. */
  open?: string | null;
  defaultOpen?: string | null;
  onOpenChange?: (open: string | null) => void;
  /** The rows are still on their way. */
  loading?: boolean;
  /** What went wrong, such as "The orders did not load". */
  error?: string;
  /** The button "Try again". Without it there is none. */
  onRetry?: () => void;
  /** The name of the field in a form. Every filter that is on is sent along under the key of its column. */
  name?: string;
  /** Default: `en-US`. Always the same on the server and in the browser. */
  locale?: string;
  /** Default: `USD`. */
  currency?: string;
  labels?: Partial<SearchLabels>;
};

/** Puts values into a label: "{count} rows" and 12 make "12 rows". */
export const fill = (label: string, values: Record<string, string>) => label.replace(/\{(\w+)\}/g, (all, name: string) => values[name] ?? all);

/** A server has no layout to measure. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Puts the first hint that fits into the empty field, so none is cut. */
export function fitHint(input: HTMLInputElement, hints: string[]) {
  const pen = document.createElement('canvas').getContext('2d');
  if (!pen) return;
  const { fontWeight, fontSize, fontFamily } = getComputedStyle(input, '::placeholder');
  pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
  input.placeholder = hints.find((text) => pen.measureText(text).width <= input.clientWidth) ?? hints.at(-1) ?? '';
}

/** Without capitals and accents, letter by letter, so that every letter keeps its place. */
const plain = (text: string) => Array.from(text, (letter) => letter.normalize('NFD').charAt(0).toLowerCase()).join('');

const without = (filters: Filters, key: string) => Object.fromEntries(Object.entries(filters).filter(([other]) => other !== key));

/** A value the search keeps by itself, until its parent hands one in. */
function useOwn<T>(given: T | undefined, start: T, tell?: (value: T) => void) {
  const [own, setOwn] = useState(start);
  const set = (value: T) => {
    setOwn(value);
    tell?.(value);
  };
  return [given === undefined ? own : given, set] as const;
}

/** Everything the ten designs have in common: finding, filtering, counting, and what is said to a screen reader. */
export function useSearch<Row>({ columns, rows, rowKey, loading = false, error, locale = 'en-US', currency = 'USD', ...props }: SearchProps<Row>) {
  const id = useId();
  const labels = { ...defaultLabels, ...props.labels };
  const [value, setValue] = useOwn(props.value, props.defaultValue ?? '', props.onChange);
  const [filters, setFilters] = useOwn(props.filters, props.defaultFilters ?? {}, props.onFilter);
  const [selected, setSelected] = useOwn(props.selected, props.defaultSelected ?? null, props.onSelect);
  const [open, setOpenOwn] = useOwn(props.open, props.defaultOpen ?? null, props.onOpenChange);
  const setOpen = (next: string | null) => next !== open && setOpenOwn(next);

  const print = useMemo(() => {
    const number = new Intl.NumberFormat(locale);
    const money = new Intl.NumberFormat(locale, { style: 'currency', currency });
    const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
    return (row: Row, { key, type }: Column<Row>) => {
      const cell: unknown = row[key];
      if (cell === null || cell === undefined || cell === '') return '–';
      if (typeof cell === 'number') return (type === 'money' ? money : number).format(cell);
      const date = type === 'date' ? new Date(`${String(cell).slice(0, 10)}T00:00:00Z`) : null;
      // British English writes "Sept", all other months have three letters
      return date && !Number.isNaN(date.getTime()) ? day.format(date).replace(/\bSept\b(?!\.)/, 'Sep') : String(cell);
    };
  }, [locale, currency]);
  const count = (amount: number) => new Intl.NumberFormat(locale).format(amount);
  const many = (amount: number) => (amount === 1 ? labels.one : amount ? fill(labels.many, { count: count(amount) }) : labels.zero);

  // Finding: every typed word has to stand somewhere in the row
  const texts = useMemo(() => rows.map((row) => plain(columns.filter(({ search }) => search).map((column) => print(row, column)).join('\n'))), [rows, columns, print]);
  const words = plain(value).split(/\s+/).filter(Boolean);
  const choicesOf = (key: string) => (columns.find((column) => column.key === key)?.choices ?? []).map((choice): Choice<Row> => (typeof choice === 'string' ? { name: choice } : choice));
  const find = (looked: string[], on: Filters) => {
    const tests = Object.entries(on).map(([key, name]) => choicesOf(key).find((choice) => choice.name === name)?.test ?? ((row: Row) => String(row[key as keyof Row]) === name));
    return rows.filter((row, index) => looked.every((word) => texts[index]!.includes(word)) && tests.every((test) => test(row)));
  };
  const all = useMemo(() => find(words, filters), [texts, value, filters]);
  const quiet = loading || error !== undefined;
  const found = quiet ? [] : all;

  const filterable = columns.filter(({ choices }) => choices);
  const on = Object.entries(filters).flatMap(([key, name]) => {
    const column = filterable.find((other) => other.key === key);
    return column ? [{ column, name }] : [];
  });

  /** Nothing found: the one thing without which most rows come back. */
  const inWay = () => {
    const things = on.map(({ column: { key, title }, name }) => ({ key: key as string, name, title: `${title}: ${name}`, left: find(words, without(filters, key)).length }));
    if (words.length) things.push({ key: '', name: `“${value.trim()}”`, title: `“${value.trim()}”`, left: find([], filters).length });
    return things.sort((a, b) => b.left - a.left).find(({ left }) => left);
  };

  // What the focus does after the next drawing
  const next = useRef<() => void>(undefined);
  const [, draw] = useReducer((turn: number) => turn + 1, 0);
  const then = (move: () => void) => {
    next.current = move;
    draw();
  };
  useEffect(() => {
    next.current?.();
    next.current = undefined;
  });

  // The number found is said once: a moment after the last letter, and at once after a filter
  const [said, say] = useState('');
  const news = quiet ? (loading ? labels.searching : error!) : found.length ? fill(labels.found, { rows: many(found.length) }) : labels.nothing;
  const before = useRef({ value, filters, news });
  useEffect(() => {
    const last = before.current;
    if (last.value === value && last.filters === filters && last.news === news) return;
    const timer = setTimeout(() => say(news), last.value === value ? 0 : 700);
    before.current = { value, filters, news };
    return () => clearTimeout(timer);
  }, [value, filters, news]);

  return {
    id,
    label: props.label ?? 'Search',
    labels,
    columns,
    filterable,
    value,
    words,
    filters,
    on,
    selected,
    open,
    loading,
    error,
    quiet,
    found,
    said,
    print,
    count,
    many,
    choicesOf,
    inWay,
    then,
    setOpen,
    keyOf: (row: Row) => String(row[rowKey]),
    nameKey: props.nameKey ?? columns.find(({ key, search }) => search && key !== rowKey)?.key ?? columns[0]?.key,
    isSearching: words.length > 0 || on.length > 0,
    /** How many rows this choice would leave, together with everything else that is on. */
    leaves: (key: string, name: string) => find(words, { ...filters, [key]: name }).length,
    write(text: string) {
      setValue(text);
      if (selected !== null) setSelected(null);
      setOpen(null);
    },
    pick(key: string, name: string) {
      setFilters({ ...filters, [key]: name });
      setOpen(null);
    },
    takeOff: (key: string) => setFilters(without(filters, key)),
    clear() {
      setValue('');
      setFilters({});
      setOpen(null);
    },
    select: setSelected,
  };
}

/** The letters you typed are marked. */
export function Marked({ text, words }: { text: string; words: string[] }) {
  const letters = Array.from(text);
  const low = plain(text);
  const hits = new Set<number>();
  for (const word of words) {
    for (let at = low.indexOf(word); at >= 0; at = low.indexOf(word, at + 1)) for (let i = 0; i < word.length; i++) hits.add(at + i);
  }
  if (!hits.size) return text;
  const parts: { hit: boolean; text: string }[] = [];
  letters.forEach((letter, index) => {
    const part = parts.at(-1);
    if (part && part.hit === hits.has(index)) part.text += letter;
    else parts.push({ hit: hits.has(index), text: letter });
  });
  return parts.map((part, index) => (part.hit ? <mark key={index}>{part.text}</mark> : part.text));
}

/** The filters that are on, for the form round the search. */
export const Hidden = ({ name, filters }: { name?: string; filters: Filters }) => name && Object.entries(filters).map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />);
