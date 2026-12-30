import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode, RefObject } from 'react';

export type DropdownItem = {
  /** What `onChange` and a form get. */
  value: string;
  label: string;
  /** Soft, Sheet and Two-tone draw it. Any icon that takes its colour from `currentColor`. Without one they write the initials. */
  icon?: ReactNode;
};

export const defaultLabels = {
  empty: '{label} is still empty.',
  nothing: 'Nothing found',
};

export type DropdownLabels = typeof defaultLabels;

export type DropdownProps = {
  label: string;
  /** What you can choose from. A word alone is its own value. */
  items: (string | DropdownItem)[];
  /** The value of the chosen item. An empty string: nothing is chosen yet. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** What stands there while nothing is chosen. Default: "Choose one". */
  placeholder?: string;
  /** Soft: the icon of the field while the chosen item has none. */
  icon?: ReactNode;
  /** Soft, Sheet and Two-tone: a line to search in a long list, with these words in it, such as "Search customers". */
  search?: string;
  /** A line under the field. */
  hint?: string;
  /** What is wrong. It takes the place of `hint`. */
  error?: string;
  /** The name of the field in a form. */
  name?: string;
  /** A form does not go off while nothing is chosen. */
  required?: boolean;
  disabled?: boolean;
  labels?: Partial<DropdownLabels>;
};

/** A server has no layout to measure. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Without capitals and accents. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** A value the dropdown keeps by itself, until its parent hands one in. */
function useOwn<T>(given: T | undefined, start: T, tell?: (value: T) => void) {
  const [own, setOwn] = useState(start);
  const set = (value: T) => {
    setOwn(value);
    tell?.(value);
  };
  return [given === undefined ? own : given, set] as const;
}

/** Everything the twelve designs have in common: choosing, opening, keys, the search line and the form. */
export function useDropdown(props: DropdownProps) {
  const { label, disabled = false, placeholder = 'Choose one' } = props;
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const labels = { ...defaultLabels, ...props.labels };
  const items = props.items.map((item): DropdownItem => (typeof item === 'string' ? { value: item, label: item } : item));
  const [value, setValue] = useOwn(props.value, props.defaultValue ?? '', props.onChange);
  const [wanted, setOpen] = useOwn(props.open, props.defaultOpen ?? false, props.onOpenChange);
  const [at, setAt] = useState({ index: -1, byKey: false });
  const [typed, setTyped] = useState('');
  const [missing, setMissing] = useState(false);
  const letters = useRef({ text: '', time: 0 });
  const opened = useRef(false);
  // With nothing to choose from there is nothing to open
  const open = wanted && !disabled && items.length > 0;
  const chosen = items.findIndex((item) => item.value === value);
  const found = (text: string) => items.flatMap((item, index) => (plain(item.label).includes(plain(text.trim())) ? [index] : []));
  const seen = found(typed);
  const error = props.error ?? (missing && chosen < 0 ? labels.empty.replace('{label}', label) : undefined);

  const find = <E extends HTMLElement>(what: string) => root.current?.querySelector<E>(what);
  const focus = () => find('[data-field]')?.focus({ preventScroll: true });
  const show = (next: boolean, byKey = false) => {
    opened.current = next;
    letters.current.text = '';
    if (next !== open) setOpen(next);
    setTyped('');
    setAt({ index: next && byKey ? Math.max(0, chosen) : -1, byKey });
  };
  const take = (index: number) => {
    if (index !== chosen) setValue(items[index]!.value);
    show(false);
    focus();
  };

  useEffect(() => {
    if (!open) return;
    if (opened.current) {
      find<HTMLInputElement>('[data-search]')?.focus({ preventScroll: true });
      find('[data-list]')?.scrollIntoView({ block: 'nearest' });
      find('[data-list] [aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
    }
    const outside = ({ target }: PointerEvent) => !root.current?.contains(target as Node) && show(false);
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  useEffect(() => {
    if (at.byKey) find('[data-at]')?.scrollIntoView({ block: 'nearest' });
  }, [at]);

  // A form that is cleared clears this field too
  useEffect(() => {
    const form = find<HTMLSelectElement>('select')?.form;
    const reset = () => {
      setValue(props.defaultValue ?? '');
      setMissing(false);
    };
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  });

  /** The next item that begins with the letters typed in a row. The same letter again goes on to the one after it. */
  const jump = (letter: string, time: number) => {
    const text = time - letters.current.time < 600 ? letters.current.text + plain(letter) : plain(letter);
    letters.current = { text, time };
    const word = text === text.charAt(0).repeat(text.length) ? text.charAt(0) : text;
    const from = Math.max(at.index, open && at.index < 0 ? chosen : at.index) + (word.length > 1 ? 0 : 1);
    const hits = items.flatMap((item, index) => (plain(item.label).startsWith(word) ? [index] : []));
    return hits.find((index) => index >= from) ?? hits[0];
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const { key } = event;
    const step = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0;
    const isLetter = !props.search && key.length === 1 && key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (disabled || !items.length || (!open && !step && !isLetter)) return;
    let to: number | undefined;
    if (!open) {
      show(true, true);
      if (isLetter) to = jump(key, event.timeStamp);
    } else if (step) to = seen[Math.max(0, Math.min(seen.length - 1, seen.indexOf(at.index < 0 ? chosen : at.index) + step))];
    else if (isLetter) to = jump(key, event.timeStamp);
    else if (!props.search && (key === 'Home' || key === 'End')) to = key === 'Home' ? 0 : items.length - 1;
    else if (key === 'Escape' || key === 'Tab') {
      show(false);
      focus();
      if (key === 'Tab') return;
      event.stopPropagation();
    } else if (key === 'Enter' || (key === ' ' && !props.search)) {
      // With nothing reached yet the button closes by itself. The search line would send the form
      if (at.index >= 0) take(at.index);
      else if (!props.search) return;
    } else return;
    event.preventDefault();
    if (to !== undefined) setAt({ index: to, byKey: true });
  };

  return {
    id,
    root: root as RefObject<HTMLDivElement>,
    labels,
    label,
    items,
    seen,
    chosen,
    open,
    at,
    typed,
    text: items[chosen]?.label ?? placeholder,
    error,
    message: error ?? props.hint,
    /** For the element round the field and its list. */
    events: {
      onKeyDown,
      onBlur: ({ currentTarget, relatedTarget }: { currentTarget: Element; relatedTarget: EventTarget | null }) => open && relatedTarget && !currentTarget.contains(relatedTarget as Node) && show(false),
    },
    /** For the field. */
    toggle: ({ detail }: MouseEvent) => {
      if (disabled) return;
      focus();
      if (items.length) show(!open, !detail);
    },
    search(text: string) {
      setTyped(text);
      setAt({ index: text.trim() ? (found(text)[0] ?? -1) : -1, byKey: true });
    },
    field: {
      type: 'button',
      role: 'combobox',
      disabled,
      'data-field': '',
      'aria-haspopup': 'listbox',
      'aria-expanded': open,
      'aria-controls': open ? `${id}list` : undefined,
      'aria-activedescendant': open && !props.search && at.index >= 0 ? `${id}${at.index}` : undefined,
      'aria-labelledby': `${id}label ${id}value`,
      'aria-describedby': error || props.hint ? `${id}say` : undefined,
      'aria-invalid': error !== undefined,
      'aria-required': props.required,
    } as const,
    list: { id: `${id}list`, role: 'listbox', 'aria-labelledby': `${id}label`, onMouseDown: (event: MouseEvent) => event.preventDefault() } as const,
    option: (index: number) =>
      ({
        id: `${id}${index}`,
        role: 'option',
        'aria-selected': index === chosen,
        'data-at': (open && index === at.index) || undefined,
        'data-key': (open && index === at.index && at.byKey) || undefined,
        onClick: () => take(index),
        onPointerMove: () => index !== at.index && setAt({ index, byKey: false }),
        onPointerLeave: () => !at.byKey && setAt({ index: -1, byKey: false }),
      }) as const,
    /** What a form sees. Nobody else does. */
    native: (props.name || props.required) && (
      <select
        className="dropdown-native"
        aria-hidden="true"
        tabIndex={-1}
        name={props.name}
        required={props.required}
        disabled={disabled}
        value={chosen < 0 ? '' : value}
        onChange={(event) => setValue(event.target.value)}
        onInvalid={(event) => {
          event.preventDefault();
          setMissing(true);
          if (event.currentTarget.form?.querySelector(':invalid:not(fieldset)') === event.currentTarget) focus();
        }}
      >
        <option value="" />
        {items.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
    ),
  };
}
