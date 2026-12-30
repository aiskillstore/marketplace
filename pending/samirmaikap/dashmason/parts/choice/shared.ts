import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

export type ChoiceItem = {
  /** What the form gets. Every item needs its own. */
  value: string;
  label: string;
  /** A short word beside the label, such as "qty 2". On an item that is switched off: why. */
  hint?: string;
  price?: number;
  disabled?: boolean;
};

export const defaultLabels = {
  all: 'Select all',
  total: 'Total',
  /** How many are picked. Beside "Select all", and as the total of a list without prices. */
  count: (picked: number, all: number) => `${picked} of ${all}`,
  /** What a form says when nothing is picked and something has to be. */
  none: 'Pick at least one item',
};

export type ChoiceLabels = typeof defaultLabels;

export type ChoiceProps = {
  title: string;
  items: ChoiceItem[];
  /** Several can be picked: boxes, "Select all" and a total. Without it only one can be picked. */
  multiple?: boolean;
  /** The name in the form. */
  name?: string;
  /** The values that are picked. Give it together with `onChange` to steer from outside. */
  value?: string[];
  defaultValue?: string[];
  onChange?: (value: string[]) => void;
  /** A form cannot be sent before something is picked. */
  required?: boolean;
  /** Switches off everything. */
  disabled?: boolean;
  /** What is wrong, in your words. */
  error?: string;
  /** The words of the button under several boxes. It sends the form. Without it there is no button. */
  action?: string;
  /** Any icon that takes its colour from `currentColor`. Shown by Soft, Sheet and Two-tone. */
  actionIcon?: ReactNode;
  labels?: Partial<ChoiceLabels>;
  locale?: string;
  currency?: string;
};

/** What is picked, what it costs, and what the form knows of it. */
export function useChoice(props: ChoiceProps) {
  const { items, multiple = false, name, value, defaultValue = [], onChange, required = false, disabled, locale = 'en-US', currency = 'USD' } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  const [own, setOwn] = useState(defaultValue);
  const [isMissing, setMissing] = useState(false);

  const picked = value ?? own;
  const isPicked = (item: ChoiceItem) => picked.includes(item.value);
  const isOff = (item: ChoiceItem) => Boolean(disabled || item.disabled);
  const chosen = items.filter(isPicked);
  const open = items.filter((item) => !isOff(item));
  const share = open.length && open.filter(isPicked).length / open.length;
  const first = items.findIndex((item) => !isOff(item));
  const lacks = required && !chosen.length;

  const change = (isNowPicked: (item: ChoiceItem) => boolean) => {
    const next = items.filter(isNowPicked).map((item) => item.value);
    setOwn(next);
    setMissing(false);
    onChange?.(next);
  };

  // A browser knows "at least one" for radios only. For boxes the first one that can be picked carries it.
  useEffect(() => {
    if (multiple) group.current?.querySelectorAll<HTMLInputElement>('input[value]').forEach((input, index) => input.setCustomValidity(lacks && index === first ? labels.none : ''));
  });

  const start = useRef(defaultValue);
  useEffect(() => {
    const form = group.current?.closest('form');
    const reset = () => {
      setOwn(start.current);
      setMissing(false);
    };
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, []);

  const money = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const hasPrices = items.some(({ price }) => price !== undefined);
  const totalOf = (list: ChoiceItem[]) => (hasPrices ? money.format(list.reduce((sum, { price = 0 }) => sum + price, 0)) : labels.count(list.length, items.length));
  const priceOf = ({ price }: ChoiceItem) => (price === undefined ? '' : money.format(price));
  const dearest = Math.max(...items.map(({ price = 0 }) => price));

  return {
    id,
    group,
    labels,
    multiple,
    isPicked,
    isOff,
    priceOf,
    lacks,
    chosen,
    /** How much of what can be picked is picked, from 0 to 1. */
    share,
    count: hasPrices ? labels.count(open.filter(isPicked).length, open.length) : '',
    total: totalOf(chosen),
    /** The widest that the total can get. */
    widest: multiple ? totalOf(items) : hasPrices ? money.format(dearest) : '',
    error: props.error ?? (isMissing ? labels.none : undefined),

    /** Shows the mistake in the drawing instead of the browser's own bubble. */
    showMissing(event: FormEvent<HTMLInputElement>) {
      if (!multiple) return;
      event.preventDefault();
      setMissing(true);
      const input = event.currentTarget;
      if (input.form?.querySelector('input:invalid, select:invalid, textarea:invalid') === input) input.focus();
    },

    inputOf: (item: ChoiceItem) => ({
      type: multiple ? 'checkbox' : 'radio',
      name: name ?? (multiple ? undefined : id),
      value: item.value,
      checked: isPicked(item),
      disabled: isOff(item),
      required: required && !multiple,
      onChange: () => change((other) => (other === item ? !multiple || !isPicked(item) : multiple && isPicked(other))),
    }),

    inputOfAll: {
      type: 'checkbox',
      checked: share === 1,
      disabled: !open.length,
      // Only a script can say that a box is partly on.
      ref: (input: HTMLInputElement | null) => void (input && (input.indeterminate = share > 0 && share < 1)),
      onChange: () => change((item) => (isOff(item) ? isPicked(item) : share < 1)),
    },
  };
}

/** What a drawing needs to know about the place and the words. It is read again after every change, and when the size or the font changes. */
export function useMeasured<T>(read: (place: HTMLElement) => T) {
  const place = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<T>();

  const look = () => {
    // In a closed tab nothing has a size. The last one stays until the tab opens.
    if (!place.current?.offsetWidth) return;
    const next = read(place.current);
    setMeasured((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
  };
  const latest = useRef(look);
  useBrowserEffect(() => {
    latest.current = look;
    look();
  });

  useEffect(() => {
    const again = () => latest.current();
    const observer = new ResizeObserver(again);
    if (place.current) observer.observe(place.current);
    document.fonts.addEventListener('loadingdone', again);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', again);
    };
  }, []);

  return { place, measured };
}

/** Before the browser paints. On a server there is nothing to measure. */
const useBrowserEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;
