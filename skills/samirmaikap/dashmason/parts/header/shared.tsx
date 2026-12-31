import { useEffect, useId, useRef, useState } from 'react';
import type { ComponentProps, FocusEvent, KeyboardEvent, MouseEvent, ReactElement, ReactNode, RefObject } from 'react';

/** Something to press: a link with `href`, otherwise a button. */
export type HeaderItem = {
  label: string;
  href?: string;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
};

export type HeaderResult = HeaderItem & {
  /** What stands before the label, such as an order number. */
  code?: string;
  /** What stands at the end. A number is written as money, a string as it is. */
  value?: number | string;
};

export type HeaderNoticeItem = HeaderItem & {
  /** What stands at the end. A number is written as "2 left", a string as it is. */
  value?: number | string;
};

export type HeaderSearch = {
  /** Also the name of the field for a screen reader. */
  placeholder?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Enter was pressed and there is no result to open. */
  onSubmit?: (value: string) => void;
  /** What matches the words in the field. An empty list says that nothing does. Leave it out while you are still looking. */
  results?: HeaderResult[];
};

export type HeaderNotice = {
  count: number;
  /** What there is so much of. With `count: 4` and "low stock" the header says "4 low stock". */
  label: string;
  items: HeaderNoticeItem[];
  /** What the header says when `count` is 0, such as "All in stock". Default: `count` and `label`. */
  emptyText?: string;
};

export type HeaderUser = {
  name: string;
  /** An address, or your own element. Without a picture the header writes the initials. */
  picture?: string | ReactElement;
  /** A line about the person, such as "Owner". */
  note?: string;
  items: HeaderItem[];
};

/** What can be open. One at a time. */
export type HeaderPlace = 'search' | 'notice' | 'user';

export const defaultLabels = {
  search: 'Search',
  back: 'Back to {page}',
  left: '{count} left',
  found: '{count} found',
  more: '{count} more. Keep typing',
  noResult: 'Nothing found',
  noNotice: 'Nothing to look at',
};

export type HeaderLabels = typeof defaultLabels;

export type HeaderProps = {
  /** The name of the page. */
  title: string;
  /** A short line beside it, such as "Updated 2 min ago". */
  note?: string;
  /** The way back to the page above this one. */
  back?: { label: string; href: string; onClick?: HeaderItem['onClick'] };
  search?: HeaderSearch;
  notice?: HeaderNotice;
  user?: HeaderUser;
  /** The one thing to do on this page. `short` takes the place of `label` in a narrow header. `icon` is any sign that takes its colour from `currentColor`. */
  action?: HeaderItem & { short?: string; icon?: ReactNode };
  open?: HeaderPlace | null;
  defaultOpen?: HeaderPlace | null;
  onOpenChange?: (open: HeaderPlace | null) => void;
  /** Default: `en-US`. Always the same on the server and in the browser. */
  locale?: string;
  /** Default: `USD`. */
  currency?: string;
  /** Your words for the texts that the header writes itself. */
  labels?: Partial<HeaderLabels>;
  /** The page. It lies under the header. */
  children?: ReactNode;
};

export const fill = (label: string, name: string, text: string | number) => label.replace(`{${name}}`, () => String(text));

/** The first letters of the first and the last name. */
export function initials(name: string) {
  const names = name.trim().split(/\s+/);
  return [names[0], names.length > 1 ? names[names.length - 1] : ''].map((part) => [...(part ?? '')][0] ?? '').join('').toUpperCase();
}

type Options = {
  /** The number of lines that the list of results may have. */
  most: number;
  /** The field is a button until you open it. */
  small?: boolean;
};

/** What is open, what is typed, and all keys. `root` is the element round all of it. */
export function useHeader({ search, open, defaultOpen = null, onOpenChange, locale = 'en-US', currency = 'USD', ...props }: HeaderProps, root: RefObject<HTMLElement | null>, { most, small = false }: Options) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const [ownValue, setOwnValue] = useState(search?.defaultValue ?? '');
  const [active, setActive] = useState(0);
  /** What takes the focus as soon as the panel is there. Safari leaves a pressed button without it, and then Escape goes nowhere. */
  const next = useRef<'first' | 'last' | 'field' | 'opener' | null>(null);

  const labels = { ...defaultLabels, ...props.labels };
  const value = search?.value ?? ownValue;
  const results = value.trim() ? search?.results : undefined;
  const lines = results && (results.length > most ? results.slice(0, most - 1) : results);
  const wanted = open === undefined ? ownOpen : open;
  const shown = wanted === 'search' && !results && !small ? null : wanted;

  const setOpen = (place: HeaderPlace | null) => {
    if (place === wanted) return;
    if (open === undefined) setOwnOpen(place);
    onOpenChange?.(place);
  };

  const opener = () => root.current?.querySelector<HTMLElement>('[data-open] [data-opener]');
  const rows = () => [...(root.current?.querySelectorAll<HTMLElement>('[data-open] [data-panel] :is(a, button)') ?? [])];
  const close = () => {
    opener()?.focus();
    setOpen(null);
  };

  const write = (text: string) => {
    if (search?.value === undefined) setOwnValue(text);
    search?.onChange?.(text);
    setActive(0);
    setOpen(text.trim() || small ? 'search' : null);
  };

  useEffect(() => {
    if (next.current === 'field') field.current?.focus();
    else if (next.current === 'opener') opener()?.focus();
    else if (next.current) rows().at(next.current === 'first' ? 0 : -1)?.focus();
    next.current = null;
  });

  useEffect(() => {
    if (!shown) return;
    const press = ({ target }: Event) => {
      if (!root.current?.querySelector('[data-open]')?.contains(target as Node)) setOpen(null);
    };
    document.addEventListener('pointerdown', press);
    return () => document.removeEventListener('pointerdown', press);
  });

  const pressKey = (place: HeaderPlace) => (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (event.key === 'Escape' && shown === place) {
      event.preventDefault();
      return close();
    }
    if (place === 'search') {
      if (!step || !results) return;
      event.preventDefault();
      if (shown !== place) return setOpen(place);
      if (lines?.length) setActive((active + step + lines.length) % lines.length);
      return;
    }
    if (event.key === 'Tab' && place === 'user' && shown === place) return close(); // Tab goes on from the button
    const all = shown === place ? rows() : [];
    const at = all.findIndex((row) => row === event.target);
    const to = step ? at + step : { Home: 0, End: -1 }[event.key];
    if (to === undefined || (!step && at < 0)) return;
    event.preventDefault();
    if (all.length) return all.at(at < 0 ? (step === 1 ? 0 : -1) : to % all.length)?.focus();
    next.current = step === 1 ? 'first' : 'last';
    setOpen(place);
  };

  return {
    field,
    labels,
    shown,
    value,
    lines,
    hidden: results && lines ? results.length - lines.length : 0,
    active,
    setActive,
    setOpen,
    close,
    write,
    money: (amount: number | string) => (typeof amount === 'string' ? amount : new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount)),
    number: (count: number) => new Intl.NumberFormat(locale).format(count),
    panel: (place: HeaderPlace) => `${id}${place}`,

    /** Goes on the element that holds a button and what it opens. */
    place: (place: HeaderPlace) => ({
      'data-open': shown === place || undefined,
      onKeyDown: pressKey(place),
      onBlur: ({ currentTarget, relatedTarget }: FocusEvent) => {
        if (shown === place && relatedTarget && !currentTarget.contains(relatedTarget)) setOpen(null);
      },
    }),

    toggle(place: HeaderPlace) {
      if (shown === place) return close();
      next.current = place === 'search' ? 'field' : place === 'user' ? 'first' : 'opener';
      setOpen(place);
    },

    /** Enter in the field: opens the line it stands on, or hands the words over. */
    submit() {
      const row = shown === 'search' && lines?.length ? root.current?.querySelector<HTMLElement>('[data-open] [aria-selected=true]') : null;
      if (row) row.click();
      else search?.onSubmit?.(value);
    },
  };
}

export type Header = ReturnType<typeof useHeader>;

/** A link with `href`, otherwise a button. */
export function Press({ item: { href, onClick }, onPress, ...props }: { item: Omit<HeaderItem, 'label'>; onPress?: () => void } & Pick<ComponentProps<'a'>, 'className' | 'role' | 'id' | 'tabIndex' | 'aria-selected' | 'onPointerMove' | 'onPointerDown' | 'children'>) {
  const press = (event: MouseEvent<HTMLElement>) => {
    onClick?.(event);
    onPress?.();
  };
  return href === undefined ? <button type="button" onClick={press} {...(props as ComponentProps<'button'>)} /> : <a href={href} onClick={press} {...props} />;
}

/** The words you typed are underlined. */
export function Match({ text, value }: { text: string; value: string }) {
  const words = value.trim();
  const at = text.toLowerCase().indexOf(words.toLowerCase());
  if (at < 0 || !words) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + words.length)}</mark>
      {text.slice(at + words.length)}
    </>
  );
}
