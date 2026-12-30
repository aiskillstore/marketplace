import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

/** One answer. `value` is what stands in the row, `label` what people read. */
export type Option = { value: string; label?: string; icon?: ReactNode };

/** Something people can filter on. */
export type Field<Row> = {
  /** The key of the row it looks at. */
  key: keyof Row & string;
  /** The first word of the sentence, such as "Fulfilment". */
  title: string;
  /** Default: `choice`. */
  type?: 'choice' | 'number' | 'money';
  /** For a choice. Without them they are the values that stand in the rows. */
  options?: Option[];
  /** For a number: where a new filter starts. Default: in the middle. */
  start?: number;
  /** The words between title and answer, when those in `labels` do not fit. */
  is?: string;
  over?: string;
  upTo?: string;
  /** Shown by Soft, Sheet and Two-tone. */
  icon?: ReactNode;
};

/** One sentence of the question: Fulfilment is Unfulfilled, Total is over 50. */
export type Filter = {
  key: string;
  value: string | number;
  /** A number counts up to `value`, and not over it. */
  upTo?: boolean;
  /** Switched off, but not lost. */
  off?: boolean;
};

/** A question that is kept under a name. */
export type FilterSet = { name: string; filters: Filter[] };

/** How the bar shows one row. */
export type Item = {
  name: string;
  /** A number or a short name, such as "#4829". */
  id?: string;
  /** Such as the place. */
  detail?: string;
  /** Such as "2 items". */
  note?: string;
  /** Money. The bar adds it up. */
  amount?: number;
  /** Shown by Soft, Sheet and Two-tone. */
  status?: string;
  icon?: ReactNode;
};

export type FilterBarProps<Row> = {
  title: string;
  /** Every row that can be found. The bar counts them by itself. */
  rows: Row[];
  /** The column that tells rows apart. */
  rowKey: keyof Row & string;
  item: (row: Row) => Item;
  fields: Field<Row>[];
  value?: Filter[];
  /** Default: the filters of the set in `defaultSelected`. */
  defaultValue?: Filter[];
  onChange?: (filters: Filter[]) => void;
  /** Questions under a name. Without `sets` and `defaultSets` nothing can be kept. */
  sets?: FilterSet[];
  defaultSets?: FilterSet[];
  onSetsChange?: (sets: FilterSet[]) => void;
  /** The name of the set that is chosen. */
  selected?: string | null;
  defaultSelected?: string | null;
  onSelect?: (name: string | null) => void;
  /** Large, or one line when closed. Not in Soft, Sheet and Two-tone. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The key of the filter that looks as if it is being changed at the start. Shelf shows it open. Not in Soft, Sheet and Two-tone. */
  defaultActive?: string;
  /** The name of the bar for a screen reader. Default: the title. */
  label?: string;
  locale?: string;
  currency?: string;
  labels?: Partial<Labels>;
};

/** Every word the bar adds to yours. Numbers arrive printed for the `locale`. */
const LABELS = {
  count: (count: number, printed: string) => (count === 1 ? '1 row' : `${printed} rows`),
  rows: 'rows',
  all: 'All rows',
  none: 'No rows',
  zero: 'none',
  found: (count: string, total: string) => `${count} of ${total}`,
  of: (total: string) => `of ${total}`,
  more: (count: string) => `${count} more`,
  showMore: (count: string) => `Show ${count} more`,
  showLess: 'Show fewer',
  is: 'is',
  over: 'is over',
  upTo: 'is up to',
  anything: 'any',
  filters: 'Filters',
  /** Two lines: "4 more" and "filters". */
  otherFilters: (count: string): [string, string] => [`${count} more`, 'filters'],
  add: 'Add filter',
  off: 'Off',
  switchOn: 'Switch on',
  switchOff: 'Switch off',
  takeOut: 'Take out',
  takeAllOut: 'Take all out',
  inTheWay: (filter: ReactNode, count: string): ReactNode => <>{filter} is in the way. Without it: {count}.</>,
  blocks: 'in the way',
  clash: 'No row fits all of these.',
  leftWithEach: 'left with each',
  left: (count: string) => `${count} left`,
  stops: (count: string, names: string) => `stops ${count}${names && `: ${names}`}`,
  sets: 'Kept sets',
  changed: 'changed',
  keep: 'Keep',
  back: 'Go back',
  name: 'Name of this set',
  newName: 'A new name makes a new set.',
  small: 'Make small',
  open: 'Open the filters',
};
export type Labels = typeof LABELS;

/** A row as the bar shows it. */
export type Entry = Item & { key: string; row: object };

/** A filter in words, and what it does. `list` holds the filters that stand together as "4 more filters". */
export type Shown = {
  key: string;
  /** "Fulfilment is" and "Unfulfilled". */
  what: string;
  answer: string;
  state: 'on' | 'now' | 'off' | 'bad';
  /** What this filter lets through by itself, and what is left after it and all before it. */
  alone: number;
  left: number;
  lost: Entry[];
  list?: Shown[];
  filter?: Filter;
};

/** What is open beside the bar. */
export type Panel = { show: 'filter'; key: string } | { show: 'more'; keys: string[] } | { show: 'add'; keys?: string[] } | { show: 'keep' };

/** A field for the code that does not know your rows. */
type AnyField = Omit<Field<object>, 'key'> & { key: string };

const cell = (row: object, key: string) => (row as Record<string, unknown>)[key];

function fits(filter: Filter, row: object) {
  const value = cell(row, filter.key);
  if (typeof filter.value === 'string') return String(value) === filter.value;
  return typeof value === 'number' && (filter.upTo ? value <= filter.value : value > filter.value);
}

/** The rows that a question leaves, for a list of your own. */
export const filterRows = <Row extends object>(rows: Row[], filters: Filter[]) =>
  rows.filter((row) => filters.every((filter) => filter.off || fits(filter, row)));

const same = (a: Filter[], b: Filter[]) =>
  a.length === b.length && a.every((filter, i) => {
    const other = b[i];
    return filter.key === other?.key && filter.value === other.value && !filter.upTo === !other.upTo && !filter.off === !other.off;
  });

export type Bar = ReturnType<typeof useFilterBar>;

/** What all designs have in common: the question, what it leaves, the kept sets, and where the focus goes. */
export function useFilterBar<Row extends object>(props: FilterBarProps<Row>) {
  const { locale = 'en-US', currency = 'USD' } = props;
  const fields: AnyField[] = props.fields;
  const labels: Labels = { ...LABELS, ...props.labels };
  const root = useRef<HTMLElement>(null);

  const [ownSets, setOwnSets] = useState(props.defaultSets ?? []);
  const sets = props.sets ?? ownSets;
  const [ownSelected, setOwnSelected] = useState(props.defaultSelected ?? null);
  const selected = props.selected === undefined ? ownSelected : props.selected;
  const set = sets.find(({ name }) => name === selected);
  const [ownValue, setOwnValue] = useState(props.defaultValue ?? set?.filters ?? []);
  const value = (props.value ?? ownValue).filter(({ key }) => fields.some((field) => field.key === key));
  const [ownOpen, setOwnOpen] = useState(props.defaultOpen ?? true);
  const open = props.open ?? ownOpen;
  const [active, setActive] = useState(props.defaultActive);
  const [panel, setPanel] = useState<Panel>();

  // The focus goes to the first of these that is there once the bar is drawn again
  const [goal, setGoal] = useState<string[]>([]);
  const focus = (...selectors: string[]) => setGoal(selectors);
  useBeforePaint(() => {
    for (const selector of goal) {
      const element = root.current?.querySelector<HTMLElement>(selector);
      if (element) return element.focus();
    }
  }, [goal]);
  const at = (key: string) => `[data-filter="${CSS.escape(key)}"]`;

  const entries: Entry[] = props.rows.map((row) => ({ ...props.item(row), key: String(row[props.rowKey]), row }));
  const number = new Intl.NumberFormat(locale);
  const print = (count: number) => number.format(count);
  const count = (of: number) => labels.count(of, print(of));
  const money = (amount: number, short = false) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: short && Number.isInteger(amount) ? 0 : undefined }).format(amount);

  /** What people type, in the way their language writes numbers. */
  const read = (text: string) => {
    const [whole = '', part = ''] = text.split(number.format(1.5).charAt(1)).map((digits) => digits.replace(/\D/g, ''));
    return whole || part ? Number(`${whole}.${part}`) : undefined;
  };
  /** The sign of the money, and whether it stands before the number. */
  const sign = () => {
    const parts = new Intl.NumberFormat(locale, { style: 'currency', currency }).formatToParts(0).filter(({ type }) => type === 'currency' || type === 'integer');
    return { text: parts.find(({ type }) => type === 'currency')?.value ?? '', first: parts[0]?.type === 'currency' };
  };

  const find = (key: string) => fields.find((field) => field.key === key);
  const isNumber = (key: string) => (find(key)?.type ?? 'choice') !== 'choice';
  const printValue = (key: string, amount: number) => (find(key)?.type === 'money' ? money(amount, true) : print(amount));
  const options = (key: string): Option[] =>
    find(key)?.options ?? [...new Set(entries.map(({ row }) => String(cell(row, key))))].map((each) => ({ value: each }));
  const word = (key: string, upTo?: boolean) => {
    const field = find(key);
    if (!isNumber(key)) return field?.is ?? labels.is;
    return upTo ? (field?.upTo ?? labels.upTo) : (field?.over ?? labels.over);
  };
  const what = ({ key, upTo }: Filter) => `${find(key)?.title} ${word(key, upTo)}`;
  const answer = ({ key, value: to }: Filter) =>
    typeof to === 'number' ? printValue(key, to) : (options(key).find((option) => option.value === to)?.label ?? to);

  const live = value.filter(({ off }) => !off);
  const having = (filters: Filter[]) => entries.filter(({ row }) => filters.every((filter) => fits(filter, row)));
  const left = having(live);
  const without = (filter: Filter) => having(live.filter((each) => each !== filter)).length;
  // Nothing is left: the filter without which most rows come back
  const worst = left.length ? undefined : live.map((filter) => ({ filter, back: without(filter) })).filter(({ back }) => back).sort((a, b) => b.back - a.back)[0];

  /** One after the other: what each filter leaves of what came through the one before. */
  const run = (filters: Omit<Shown, 'alone' | 'left' | 'lost'>[]): Shown[] => {
    let rest = entries;
    return filters.map((each) => {
      const own = (each.list ?? [each]).flatMap(({ filter }) => filter ?? []);
      const lost = rest.filter(({ row }) => !own.every((filter) => fits(filter, row)));
      rest = rest.filter(({ row }) => own.every((filter) => fits(filter, row)));
      return { ...each, lost, left: rest.length, alone: having(own).length };
    });
  };
  const say = (filter: Filter) => ({ key: filter.key, what: what(filter), answer: answer(filter), filter });
  const on = run(live.map((filter) => ({ ...say(filter), state: filter === worst?.filter ? 'bad' : filter.key === active && open ? 'now' : 'on' })));
  const off = value.filter((filter) => filter.off).map((filter): Shown => ({ ...say(filter), state: 'off', lost: [], left: 0, alone: having([filter]).length }));

  const sum = left.some(({ amount }) => amount !== undefined) ? money(left.reduce((total, { amount = 0 }) => total + amount, 0)) : undefined;
  const changed = set ? !same(set.filters, value) : value.length > 0;

  // A screen reader hears the answer once the question has stood still for a moment
  const [news, setNews] = useState('');
  const asked = useRef(false);
  const found = labels.found(print(left.length), count(entries.length));
  useEffect(() => {
    if (!asked.current) return;
    const later = setTimeout(() => setNews(found), 700);
    return () => clearTimeout(later);
  }, [found]);

  const change = (filters: Filter[]) => {
    if (same(filters, value)) return;
    asked.current = true;
    setOwnValue(filters);
    props.onChange?.(filters);
  };
  /** Changes a filter, or adds it when it is not there. */
  const edit = (key: string, patch: Partial<Filter>) =>
    change(value.some((filter) => filter.key === key) ? value.map((filter) => (filter.key === key ? { ...filter, ...patch } : filter)) : [...value, { key, value: 0, ...patch }]);
  const choose = (name: string | null, filters: Filter[]) => {
    if (name !== selected) {
      setOwnSelected(name);
      props.onSelect?.(name);
    }
    change(filters);
    setActive(undefined);
    setPanel(undefined);
  };
  const setOpen = (to: boolean) => {
    if (to === open) return;
    setOwnOpen(to);
    props.onOpenChange?.(to);
  };
  const keepSets = (next: FilterSet[]) => {
    setOwnSets(next);
    props.onSetsChange?.(next);
  };
  const inPanel = ['[role=dialog] [data-first]', '[role=dialog] [aria-pressed=true]', '[role=dialog] button'];

  return {
    root,
    title: props.title,
    label: props.label ?? props.title,
    labels,
    locale,
    fields,
    value,
    entries,
    left,
    on,
    off,
    sum,
    worst: worst && { ...say(worst.filter), back: worst.back },
    unused: fields.filter(({ key }) => !value.some((filter) => filter.key === key)),
    sets,
    set,
    selected,
    /** Sets can only be kept when the page has a place for them. */
    changed: changed && (props.sets ?? props.defaultSets) !== undefined,
    open,
    active,
    panel,
    news,
    found,
    find,
    print,
    count,
    money,
    read,
    sign: (key: string) => (find(key)?.type === 'money' ? sign() : undefined),
    printValue,
    options,
    word,
    what,
    answer,
    run,
    cell,
    passes: (filter: Filter, { row }: Entry) => fits(filter, row),
    isNumber,
    setActive,
    setPanel,
    setOpen,
    focus,
    at,
    /** How many of all rows have each answer. */
    tally: (key: string) => options(key).map((option) => ({ ...option, count: having([{ key, value: option.value }]).length })),
    /** How many rows are left with each answer, all other filters as they are. */
    leftWith: (key: string) => {
      const rest = having(live.filter((filter) => filter.key !== key));
      return options(key).map((option) => ({ ...option, count: rest.filter(({ row }) => fits({ key, value: option.value }, row)).length }));
    },
    edit,
    /** Closes what is open. The focus goes back to where it was opened. */
    close: () => {
      if (panel?.show === 'filter') focus(at(panel.key), '[data-others]');
      else if (panel?.show === 'more') focus('[data-others]');
      else focus(...(panel?.show === 'add' && panel.keys ? ['[data-stage] [data-opener=add]'] : []), `[data-opener=${panel?.show}]`, '[data-set][aria-pressed=true]');
      setPanel(undefined);
    },
    /** Opens what a filter can be changed to. */
    show: (key: string) => {
      setActive(key);
      setPanel({ show: 'filter', key });
      focus(...inPanel);
    },
    add: (key: string) => {
      const field = find(key);
      const numbers = entries.map(({ row }) => cell(row, key)).filter((each) => typeof each === 'number').sort((a, b) => a - b);
      const most = options(key).map((option) => ({ ...option, count: having([{ key, value: option.value }]).length })).sort((a, b) => b.count - a.count)[0];
      change([...value, { key, value: isNumber(key) ? (field?.start ?? numbers[Math.floor(numbers.length / 2)] ?? 0) : (most?.value ?? '') }]);
    },
    switchOn: (key: string) => {
      edit(key, { off: false });
      setActive(key);
      setPanel(undefined);
      focus(at(key), '[data-others]');
    },
    switchOff: (key: string) => {
      edit(key, { off: true });
      setPanel(undefined);
      focus(at(key));
    },
    takeOut: (key: string) => {
      const place = value.findIndex((filter) => filter.key === key);
      const rest = value.filter((filter) => filter.key !== key);
      change(rest);
      if (active === key) setActive(undefined);
      setPanel(undefined);
      focus(...[rest[place], rest[place - 1]].flatMap((next) => (next ? at(next.key) : [])), '[data-others]', '[data-opener=add]', '[data-add]');
    },
    takeAllOut: () => {
      change([]);
      setActive(undefined);
      setPanel(undefined);
      focus('[data-opener=add]', '[data-add]');
    },
    choose: ({ name, filters }: FilterSet) => choose(name, filters),
    back: () => {
      choose(selected, set?.filters ?? []);
      focus('[data-set][aria-pressed=true]');
    },
    /** Keeps the question under a name. A name that is there already gets the new question. */
    keep: (typed: string) => {
      const name = typed.trim();
      if (!name) return focus('[role=dialog] input');
      const old = sets.find((each) => each.name.toLowerCase() === name.toLowerCase());
      const kept = { name, filters: value };
      keepSets(old ? sets.map((each) => (each === old ? kept : each)) : [...sets, kept]);
      setOwnSelected(name);
      props.onSelect?.(name);
      setPanel(undefined);
      focus('[data-set][aria-pressed=true]');
    },
  };
}

/** The first letters of the first and the last word. */
export const initials = (name: string) => {
  const words = name.split(' ').filter(Boolean);
  return [words[0], words.length > 1 ? words[words.length - 1] : undefined].map((word) => (word ? [...word][0] : '')).join('');
};

/** The arrow keys, Home and End go through the buttons of a list. */
export function walk(event: KeyboardEvent<HTMLElement>, selector = 'button') {
  const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>(selector)];
  const now = buttons.indexOf(document.activeElement as HTMLElement);
  const to = { ArrowRight: now + 1, ArrowDown: now + 1, ArrowLeft: now - 1, ArrowUp: now - 1, Home: 0, End: buttons.length - 1 }[event.key];
  if (now < 0 || to === undefined) return;
  event.preventDefault();
  buttons[(to + buttons.length) % buttons.length]?.focus();
}

/** A server has no layout to measure. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;
