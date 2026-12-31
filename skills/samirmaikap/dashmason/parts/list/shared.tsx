import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FocusEvent, KeyboardEvent } from 'react';

/** Something that is in an entry, such as a product in an order. */
export type Part = {
  name: string;
  /** How many of them. Default: 1. */
  count?: number;
  /** Money for one of them. */
  price?: number;
};

export type ListItem = {
  /** Tells entries apart, and people read it: "#4829". */
  id: string;
  name: string;
  /** Money, or a text of yours, such as "3 nights". */
  amount?: number | string;
  /** When it came in, such as "4 min ago". */
  time?: string;
  /** What it needs, and the words on its button: "Pack 2 items". An entry without it needs nothing. */
  action?: string;
  /** What it says once that is done: "Packed". */
  result?: string;
  /** What went wrong, such as "Payment failed". The entry turns coral. */
  problem?: string;
  /** Said when it is open, such as "2 items" and "Austin, TX". */
  facts?: string[];
  parts?: Part[];
};

export type ListProps = {
  title: string;
  /** The newest first. */
  items: ListItem[];
  /** The ids of the entries that were dealt with here. Those have an "Undo". */
  value?: string[];
  defaultValue?: string[];
  onChange?: (ids: string[]) => void;
  /** The id of the open entry, or `null`. */
  open?: string | null;
  defaultOpen?: string | null;
  onOpenChange?: (id: string | null) => void;
  /** The name of the list for a screen reader. Default: the title. */
  label?: string;
  locale?: string;
  currency?: string;
  labels?: Partial<Labels>;
};

/** Every word the list adds to yours. Counts arrive printed for the `locale`. */
const LABELS = {
  left: (count: number, printed: string) => (count === 1 ? '1 needs you' : `${printed} need you`),
  allDone: 'All done',
  empty: 'Nothing here yet',
  emptyHint: 'New ones come in here',
  needs: 'Needs you',
  done: 'Done',
  undo: 'Undo',
  undone: 'Undone',
  of: (action: string, name: string) => `${action} for ${name}`,
  about: ({ id, facts = [] }: ListItem) => [id, ...facts].join(', '),
  more: (count: string) => `+${count}`,
  waiting: (count: string) => `${count} new`,
  arrived: (name: string, amount: string) => `New: ${[name, amount].filter(Boolean).join(', ')}`,
  choose: 'Press one to see it here.',
};
export type Labels = typeof LABELS;

export type Entry = ListItem & {
  state: 'todo' | 'bad' | 'done';
  open: boolean;
  /** It was dealt with here, so it can be brought back. */
  back: boolean;
  /** The amount as people read it. */
  sum: string;
  /** What it needs, or what was done. */
  say: string;
};

export type List = ReturnType<typeof useList>;

/** What all designs have in common: what needs you, what is open, what comes in, and the keys. `hold` lets new entries wait while somebody is busy. */
export function useList(props: ListProps, hold = false) {
  const { items, title, locale = 'en-US', currency = 'USD', onChange, onOpenChange } = props;
  const labels: Labels = { ...LABELS, ...props.labels };
  const root = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const told = useRef(new Set<string>());
  const [ownValue, setOwnValue] = useState(props.defaultValue ?? []);
  const [ownOpen, setOwnOpen] = useState(props.defaultOpen ?? null);
  const [seen, setSeen] = useState(() => items.map(({ id }) => id));
  const [at, setAt] = useState<string>();
  const [goal, setGoal] = useState<string[]>([]);
  const [last, setLast] = useState<{ id: string; came?: boolean }>();

  const handled = props.value ?? ownValue;
  const wanted = props.open === undefined ? ownOpen : props.open;
  const number = new Intl.NumberFormat(locale);
  const print = (count: number) => number.format(count);
  const money = (amount: number) => new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  const words = ({ amount = '' }: ListItem) => (typeof amount === 'number' ? money(amount) : amount);

  // What came in above the others waits, so that nothing moves under a hand
  const end = items.findLastIndex(({ id }) => seen.includes(id));
  const waits = ({ id }: ListItem, i: number) => i < end && !seen.includes(id);
  const waiting = items.filter(waits);
  const entries = items.filter((item, i) => !waits(item, i)).map((item): Entry => {
    const { id, action, result = labels.done, problem } = item;
    const back = action !== undefined && handled.includes(id);
    const state = back || !action ? 'done' : problem ? 'bad' : 'todo';
    return { ...item, state, back, open: id === wanted, sum: words(item), say: state === 'done' || !action ? result : action };
  });
  const open = entries.find((entry) => entry.open)?.id ?? null;
  const stop = [at, open, entries[0]?.id].find((id) => entries.some((entry) => entry.id === id));
  const needs = entries.filter(({ state }) => state !== 'done').length;
  const left = needs ? labels.left(needs, print(needs)) : entries.length ? labels.allDone : '';

  const show = (id: string | null) => {
    if (id !== null) setAt(id);
    if (id === open) return;
    setOwnOpen(id);
    onOpenChange?.(id);
  };
  const focus = (id: string, selector = '[data-row]') => setGoal([id, selector]);
  useBeforePaint(() => {
    const [id, selector] = goal;
    if (id && selector) list.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(id)}"] ${selector}`)?.focus({ preventScroll: selector !== '[data-row]' });
  }, [goal]);
  const change = (ids: string[]) => {
    setOwnValue(ids);
    onChange?.(ids);
  };

  const letIn = () => setSeen(items.map(({ id }) => id));
  useBeforePaint(() => {
    const late = items.filter(({ id }) => !seen.includes(id));
    if (!late.length) return;
    const element = root.current;
    const busy = hold && (open !== null || element?.matches(':hover') || element?.contains(document.activeElement));
    if (busy) setSeen(entries.map(({ id }) => id));
    else letIn();
    const first = late.find(({ id }) => items[0]?.id === id && !told.current.has(id));
    late.forEach(({ id }) => told.current.add(id));
    if (first) setLast({ id: first.id, came: true });
  }, [items]);

  const news = () => {
    const item = items.find(({ id }) => id === last?.id);
    if (!item) return '';
    if (last?.came) return labels.arrived(item.name, words(item));
    return `${handled.includes(item.id) ? (item.result ?? labels.done) : labels.undone}. ${left}`;
  };

  return {
    root,
    list,
    title,
    label: props.label ?? title,
    labels,
    entries,
    open,
    /** "4 need you" */
    left,
    print,
    money,
    /** The row that Tab goes to. */
    stop,
    /** "1 new", or nothing. */
    waiting: waiting.length ? labels.waiting(print(waiting.length)) : '',
    /** What a screen reader hears once a press has done its work. */
    news: news(),
    show,
    focus,
    come: () => {
      letIn();
      if (waiting[0]) focus(waiting[0].id);
    },
    /** It stays where it is, and the next one that needs you opens: first further down, then from the top. */
    deal: ({ id, back }: Entry) => {
      setLast({ id });
      if (back) {
        change(handled.filter((each) => each !== id));
        show(id);
        return focus(id);
      }
      const place = entries.findIndex((entry) => entry.id === id);
      const next = [...entries.slice(place + 1), ...entries.slice(0, place)].find(({ state }) => state !== 'done')?.id;
      change([...handled, id]);
      show(next ?? null);
      focus(next ?? id);
    },
    /** One Tab stop for all rows. The arrow keys go through them and stop at the ends. */
    keys: (across: boolean) => ({
      onFocus: ({ target }: FocusEvent) => setAt(target.closest<HTMLElement>('[data-key]')?.dataset.key),
      onKeyDown: (event: KeyboardEvent) => {
        const { key, target } = event;
        const button = target instanceof HTMLElement ? target.closest<HTMLElement>('button') : null;
        const id = button?.closest<HTMLElement>('[data-key]')?.dataset.key;
        const now = entries.findIndex((entry) => entry.id === id);
        if (!button || !id) return;
        const row = 'row' in button.dataset;
        const by = (steps: number) => entries[now + steps]?.id;
        const ways: Record<string, string | undefined> = {
          ArrowDown: by(1),
          ArrowUp: by(-1),
          Home: entries[0]?.id,
          End: entries.at(-1)?.id,
          ArrowLeft: across && row ? by(-1) : id,
          ArrowRight: across ? by(1) : undefined,
        };
        // A key that is held down must not run through the whole list
        if (key === 'Enter' && event.repeat) return event.preventDefault();
        if (key === 'Escape' && open !== null) {
          show(null);
          focus(id);
        } else if (key === 'ArrowRight' && !across && id === open) focus(id, '[data-do]');
        else if (ways[key]) focus(ways[key]);
        else if (!(key in ways)) return;
        event.preventDefault();
      },
    }),
  };
}

/** A server has no layout to measure. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** The two signs that say how an entry stands. */
const ICONS = {
  tick: 'M5 12.5l4.5 4.5L19 7.5',
  bad: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0',
};
export const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>
);
