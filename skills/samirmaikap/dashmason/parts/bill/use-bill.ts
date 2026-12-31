import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { addUp, amountOf, wordsFor } from './data';
import type { BillItem, BillProps, BillValue } from './data';
import { useOwn } from './hooks';

/** What just happened, or what is being chosen. The head says so. */
export type Notice = { of: 'added' | 'removed'; id: string; name: string } | { of: 'discount' } | { of: 'adding' };

/** The `selected` of the discount. */
export const DISCOUNT = 'discount';

export type BillState = ReturnType<typeof useBill>;

/** What a bill does, without how it looks. */
export function useBill(props: BillProps, card: RefObject<HTMLElement | null>) {
  const { catalog = [], discount, disabled = false, onChange } = props;
  const words = wordsFor(props);
  const { labels, money } = words;
  const [value, setValue] = useOwn<BillValue>(props.value, props.defaultValue ?? { items: [] }, (next) => onChange?.(next, addUp(next, props, words)));
  const [selected, setSelected] = useOwn(props.selected, props.defaultSelected ?? null, props.onSelect);
  const [isOpen, setIsOpen] = useOwn(props.open, props.defaultOpen ?? true, props.onOpenChange);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [page, setPage] = useState(0);
  const [said, setSaid] = useState('');
  const past = useRef<BillValue[]>([]);
  /** The field that is being typed in. All its letters are one step back. */
  const typing = useRef('');
  const next = useRef<string[]>([]);

  const { items, hasDiscount = true } = value;
  const find = (id: string | null) => items.find((item) => item.id === id);

  // The keys go on at the first of these that is there
  useEffect(() => {
    const names = next.current;
    next.current = [];
    for (const name of names) {
      const element = card.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(name)}"]`);
      if (element) return element.focus({ preventScroll: true });
    }
  });
  const goTo = (...names: string[]) => {
    next.current = names;
  };

  const select = (id: string | null) => {
    if (id !== selected) setSelected(id);
  };
  const change = (after: BillValue, saying: string, { step = '', shows = null }: { step?: string; shows?: Notice | null } = {}) => {
    if (disabled) return;
    if (!step || step !== typing.current) past.current = [...past.current.slice(-49), value];
    typing.current = step;
    setValue(after);
    setNotice(shows);
    setSaid(`${saying}. ${labels.total} ${money(addUp(after, props, words).total)}`);
  };
  const setItem = (item: BillItem, step?: string) => {
    const price = item.price === null ? labels.missing : money(amountOf(item, words));
    change({ ...value, items: items.map((other) => (other.id === item.id ? item : other)) }, `${item.name}, ${words.number(item.quantity)}, ${price}`, { step });
  };
  const remove = (item: BillItem) => {
    change({ ...value, items: items.filter((other) => other !== item) }, labels.removed(item.name), { shows: { of: 'removed', id: item.id, name: item.name } });
    if (selected === item.id) select(null);
    goTo('undo');
  };

  return {
    ...words,
    items,
    sums: addUp(value, props, words),
    discount,
    hasDiscount,
    catalog,
    isLocked: disabled,
    selected: selected === DISCOUNT || find(selected) ? selected : null,
    isOpen,
    notice,
    page,
    said,
    goTo,
    find,
    remove,
    select(id: string | null) {
      select(id);
      setNotice(null);
      typing.current = '';
    },
    /** One more or one less. At nothing left the line goes out. */
    step(item: BillItem, by: number) {
      const quantity = Number((item.quantity + by).toFixed(2));
      if (quantity) setItem({ ...item, quantity });
      else remove(item);
    },
    /** Takes what was typed, and says whether it was a number. */
    typeQuantity(item: BillItem, text: string) {
      const quantity = words.read(text);
      if (!quantity) return false;
      setItem({ ...item, quantity }, `quantity ${item.id}`);
      return true;
    },
    typePrice(item: BillItem, text: string) {
      const price = words.read(text);
      if (price !== null && !(price >= 0)) return false;
      setItem({ ...item, price }, `price ${item.id}`);
      return true;
    },
    /** Puts back what stood in a field before it was typed in. */
    revert() {
      const before = typing.current && past.current.pop();
      typing.current = '';
      if (before) setValue(before);
    },
    add(item: BillItem) {
      const there = find(item.id);
      const after = there ? items.map((other) => (other === there ? { ...there, quantity: there.quantity + 1 } : other)) : [...items, item];
      change({ ...value, items: after }, labels.added(item.name), { shows: { of: 'added', id: item.id, name: item.name } });
      setPage(0);
      goTo(item.id);
    },
    /** Puts back a line that was taken out, among the lines it stood between. */
    putBack(item: BillItem, after: BillItem[]) {
      change({ ...value, items: after }, labels.added(item.name));
    },
    switchDiscount(on: boolean) {
      change({ ...value, hasDiscount: on }, on ? labels.discount : labels.discountOff, { shows: on ? null : { of: 'discount' } });
      select(null);
      goTo(on ? 'add' : 'discount on');
    },
    undo() {
      const before = past.current.pop();
      if (!before || disabled) return;
      const gone = notice?.of === 'removed' ? notice.id : (selected ?? '');
      typing.current = '';
      setValue(before);
      setNotice(null);
      setSaid(`${labels.undone}. ${labels.total} ${money(addUp(before, props, words).total)}`);
      goTo(gone, 'add');
    },
    /** Closes whatever the head shows. */
    close() {
      typing.current = '';
      select(null);
      setNotice(null);
      goTo(selected ?? '', 'add');
    },
    showCatalog(isShown: boolean) {
      select(null);
      setNotice(isShown ? { of: 'adding' } : null);
      goTo(isShown ? 'first' : 'add');
    },
    turnPage() {
      setPage(page + 1);
      select(null);
      goTo('rest');
    },
    /** The small form opens at the line that was pressed. */
    unfold(id: string | null) {
      setIsOpen(true);
      if (!disabled) select(id);
      goTo('fold');
    },
    fold() {
      setIsOpen(false);
      select(null);
      setNotice(null);
      goTo('fold');
    },
  };
}
