import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

export type SwitchStatus = 'rest' | 'working' | 'failed';

export type SwitchItem = {
  /** What the form gets while it is on. Every item needs its own. */
  value: string;
  label: string;
  /** Any icon that takes its colour from `currentColor`. */
  icon?: ReactNode;
  /** It stays as it is. Tab still reaches it, so that the reason in `hint` is heard. */
  disabled?: boolean;
  /** Why it is switched off, such as "Not in your plan". */
  hint?: string;
  /** The form cannot be sent before this one is on. */
  required?: boolean;
  /** What happens with this one now. Leave it out and it follows the promise of `onChange`. */
  status?: SwitchStatus;
};

export const defaultLabels = {
  on: 'On',
  off: 'Off',
  working: 'Saving…',
  failed: 'Not saved',
  /** Stand after `failed` where there is room. */
  stillOn: 'still on',
  stillOff: 'still off',
  /** Stands after `failed` in Soft, Sheet and Two-tone. */
  again: 'Try again',
};

export type SwitchLabels = typeof defaultLabels;

export type SwitchProps = {
  title: string;
  items: SwitchItem[];
  /** The name in the form. */
  name?: string;
  /** The values of all that are on. Give it together with `onChange` to steer from outside. */
  value?: string[];
  defaultValue?: string[];
  /** Gets the new list, and which one changed. Return a promise, and the switch says that it is being saved. If the promise fails, the switch goes back. */
  onChange?: (value: string[], changed: string) => unknown;
  labels?: Partial<SwitchLabels>;
};

/** Saving that is quicker than this shows no words at all, or they would only flicker. */
const QUICK = 200;

/** One switch, as the drawings see it. */
export type Shown = { item: SwitchItem; isOn: boolean; sign: 'on' | 'off' | 'working' | 'failed' | 'locked' };

/** What is on, what is being saved, and what the form knows of it. */
export function useSwitches({ items, name, value, defaultValue = [], onChange, ...props }: SwitchProps) {
  const labels = { ...defaultLabels, ...props.labels };
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  const [own, setOwn] = useState(defaultValue);
  const [statuses, setStatuses] = useState<Record<string, SwitchStatus>>({});
  const [news, setNews] = useState('');
  /** What is being saved now, and how it was before. */
  const runs = useRef(new Map<string, { wasOn: boolean }>());

  const isOn = (item: SwitchItem) => (value ?? own).includes(item.value);

  const flip = (item: SwitchItem) => {
    if (item.disabled) return;
    const mark = (status: SwitchStatus) => setStatuses((before) => ({ ...before, [item.value]: status }));
    const next = items.filter((other) => isOn(other) !== (other === item)).map((other) => other.value);
    // Pressed again while it is being saved: the last press counts, and if that one fails, what was saved last is true.
    const run = { wasOn: runs.current.get(item.value)?.wasOn ?? isOn(item) };
    const isLast = () => runs.current.get(item.value) === run;

    runs.current.set(item.value, run);
    setOwn(next);
    setNews('');
    mark('rest');

    const answer = onChange?.(next, item.value);
    if (!(answer instanceof Promise)) {
      runs.current.delete(item.value);
      return;
    }
    const timer = setTimeout(() => isLast() && mark('working'), QUICK);
    const end = (hasFailed: boolean) => {
      clearTimeout(timer);
      if (!isLast()) return;
      runs.current.delete(item.value);
      mark(hasFailed ? 'failed' : 'rest');
      if (!hasFailed) return;
      setOwn((now) => [...now.filter((one) => one !== item.value), ...(run.wasOn ? [item.value] : [])]);
      setNews(`${item.label}: ${labels.failed}, ${run.wasOn ? labels.stillOn : labels.stillOff}`);
    };
    answer.then(
      () => end(false),
      () => end(true),
    );
  };

  const start = useRef(defaultValue);
  useEffect(() => {
    const form = group.current?.closest('form');
    const reset = () => {
      runs.current.clear();
      setOwn(start.current);
      setStatuses({});
    };
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, []);

  return {
    id,
    group,
    labels,
    /** For a screen reader: what could not be saved. */
    news,

    shown: items.map((item): Shown => {
      const status = item.status ?? statuses[item.value] ?? 'rest';
      return { item, isOn: isOn(item), sign: item.disabled ? 'locked' : status !== 'rest' ? status : isOn(item) ? 'on' : 'off' };
    }),

    /** A real checkbox. The words stand in the elements with the ids `…-name` and `…-message`. */
    inputOf: (item: SwitchItem, index: number) => ({
      type: 'checkbox',
      role: 'switch',
      name,
      value: item.value,
      checked: isOn(item),
      required: item.required,
      'aria-disabled': item.disabled,
      'aria-labelledby': `${id}-${index}-name`,
      'aria-describedby': `${id}-${index}-message`,
      onChange: () => flip(item),
      // A browser gives a checkbox only the space bar, and Enter would send the form.
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        if (!event.repeat) flip(item);
      },
    }),
  };
}
