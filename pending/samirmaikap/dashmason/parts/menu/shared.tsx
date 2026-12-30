import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent as Pointing, ReactNode } from 'react';

export type MenuItem = {
  label: string;
  /** Any icon that takes its colour from `currentColor`. Shown by Corner, Rail, Soft, Sheet and Two-tone. */
  icon?: ReactNode;
  /** With a promise the menu stays open and shows that it is at work, then `done`. Without one it closes at once. */
  onSelect?: () => void | Promise<unknown>;
  /** What stands beside the name when the promise has answered, such as `Printed`. */
  done?: string;
  /** It cannot be used now. It can still be reached, so that its `hint` can be read. */
  disabled?: boolean;
  /** A few words beside the name, such as why it cannot be used. */
  hint?: string;
};

export type MenuDanger = MenuItem & {
  /** Asked before it happens. */
  question: string;
  /** Under the question. */
  note?: string;
  /** The button that leaves everything as it is. */
  keep?: string;
};

export type MenuProps = {
  /** What the menu belongs to, such as `order #4827`. Said by a screen reader. */
  title: string;
  /** What can be done, at least one. */
  items: MenuItem[];
  /** The one that cannot be taken back. It stands apart at the end and asks first. */
  danger?: MenuDanger;
  /** The word on the button. Default: `More`. */
  label?: string;
  /** For a table or a list: the button is three dots, and the whole `tr` or `li` around it lights up with the menu. */
  row?: boolean;
  disabled?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  labels?: Partial<MenuLabels>;
};

const LABELS = {
  more: 'More',
  /** The button, for a screen reader. `{label}` and `{title}` are filled in. */
  button: '{label} for {title}',
  note: 'This cannot be undone.',
  keep: 'Leave it',
  working: 'At work',
  done: 'Done',
  failed: 'Try again',
};
export type MenuLabels = typeof LABELS;

/** An open menu closes this long after the work is done. */
const READ = 1100;
const NONE = -1;

/** Everything the nine menus do, without how they look. Side by side: the arrows up and down go to the tile above or below. */
export function useMenu({ title, items, danger, label, row = false, disabled, open, defaultOpen = false, onOpenChange, labels }: MenuProps, isSideBySide = false) {
  const words = { ...LABELS, ...labels };
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const [own, setOwn] = useState(defaultOpen);
  const [on, setOn] = useState(NONE);
  const [isByKey, setByKey] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const [run, setRun] = useState<{ at: number; state: 'busy' | 'done' | 'failed' }>();
  const [news, setNews] = useState('');
  const next = useRef('');
  // The question goes away under the mouse: that is not leaving the menu
  const isStaying = useRef(false);

  const all: MenuItem[] = danger ? [...items, danger] : items;
  const last = danger ? items.length : NONE;
  const isOpen = (open ?? own) && items.length > 0;
  const isBusy = run?.state === 'busy';
  const word = label ?? words.more;
  const find = (key: string) => root.current?.querySelector<HTMLElement>(`[data-key="${key}"]`);

  const setOpen = (value: boolean) => {
    if (!value) next.current = '';
    setOwn(value);
    setOn(NONE);
    setAsking(false);
    if (run?.state === 'done') setRun(undefined);
    onOpenChange?.(value);
  };
  const close = () => setOpen(false);

  const enter = (key: string, byKey: boolean) => {
    next.current = key;
    setByKey(byKey);
    setOpen(true);
  };
  useEffect(() => {
    // Not there yet: this is still the effect of the drawing before
    const found = isOpen && next.current && find(next.current);
    if (!found) return;
    next.current = '';
    if (found.dataset.at) setOn(Number(found.dataset.at));
    found.focus({ preventScroll: true });
  });

  useEffect(() => {
    if (!isOpen) return;
    const leave = ({ target }: PointerEvent) => {
      if (target instanceof Node && !root.current?.contains(target)) close();
    };
    document.addEventListener('pointerdown', leave);
    return () => document.removeEventListener('pointerdown', leave);
  });

  useEffect(() => {
    if (run?.state !== 'done') return;
    const timer = setTimeout(() => (isOpen ? close() : setRun(undefined)), READ);
    return () => clearTimeout(timer);
  }, [run]);

  const act = (at: number) => {
    const { label: name, done, onSelect } = all[at]!;
    const work = onSelect?.();
    if (!(work instanceof Promise)) return close();
    setAsking(false);
    setNews('');
    setRun({ at, state: 'busy' });
    next.current = `item ${at}`;
    const settle = (state: 'done' | 'failed', result: string) => () => {
      setRun({ at, state });
      setNews(`${name}: ${result}`);
    };
    work.then(settle('done', done ?? words.done), settle('failed', words.failed));
  };

  const ask = (value: boolean) => {
    isStaying.current = true;
    setAsking(value);
    next.current = value ? 'keep' : `item ${last}`;
  };

  const press = (at: number) => {
    const state = run?.at === at && run.state;
    if (isBusy || state === 'done' || all[at]!.disabled) return;
    if (at === last && state !== 'failed') ask(true);
    else act(at);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const { key, currentTarget } = event;
    const stops = [...currentTarget.querySelectorAll<HTMLElement>('[role=menuitem]')];
    const from = stops.findIndex((stop) => stop === document.activeElement);
    const end = stops.length - 1;
    if (key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setByKey(true);
      return isAsking ? ask(false) : close();
    }
    if (key === 'Tab') {
      find('button')?.focus();
      return close();
    }
    if (key === 'Enter' || key === ' ') return setByKey(true);
    let to: HTMLElement | undefined;
    if (isSideBySide && !isAsking && from >= 0 && (key === 'ArrowDown' || key === 'ArrowUp')) to = beyond(stops, stops[from]!, key === 'ArrowUp');
    else if (key === 'ArrowDown' || key === 'ArrowRight') to = stops[from === end ? 0 : from + 1];
    else if (key === 'ArrowUp' || key === 'ArrowLeft') to = stops[from <= 0 ? end : from - 1];
    else if (key === 'Home' || key === 'End') to = stops[key === 'End' ? end : 0];
    else if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const same = stops.filter((stop) => (stop.ariaLabel ?? stop.textContent)!.toLowerCase().startsWith(key.toLowerCase()));
      to = same.find((stop) => stops.indexOf(stop) > from) ?? same[0];
    } else return;
    event.preventDefault();
    if (!to || isBusy) return;
    setByKey(true);
    if (to.dataset.at) setOn(Number(to.dataset.at));
    to.focus();
  };

  return {
    root,
    id,
    title,
    words,
    row,
    word,
    items,
    danger,
    all,
    last,
    isOpen,
    isAsking,
    news,
    /** What stands beside the name of an item. */
    noteOf: (at: number) => (run?.at === at ? { busy: '', done: all[at]!.done ?? words.done, failed: words.failed }[run.state] : (all[at]!.hint ?? '')),
    runOf: (at: number) => (run?.at === at ? run.state : undefined),
    isOn: (at: number) => on === at && !isAsking,
    button: {
      type: 'button' as const,
      'data-key': 'button',
      'data-busy': isBusy || undefined,
      disabled: disabled || !items.length,
      'aria-label': words.button.replace('{label}', word).replace('{title}', title),
      'aria-haspopup': 'menu' as const,
      'aria-expanded': isOpen,
      'aria-controls': isOpen ? id : undefined,
      onClick: ({ detail }: { detail: number }) => (isOpen ? close() : enter(detail ? 'menu' : 'item 0', !detail)),
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === 'Escape' && isOpen) close();
        if (isOpen || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
        event.preventDefault();
        enter(event.key === 'ArrowDown' ? 'item 0' : `item ${items.length - 1}`, true);
      },
    },
    list: {
      id,
      role: 'menu',
      tabIndex: -1,
      'data-key': 'menu',
      'aria-label': title,
      onKeyDown,
      onPointerLeave: ({ currentTarget }: Pointing<HTMLElement>) => {
        if (isStaying.current || isAsking || isByKey || isBusy || on === NONE) return;
        setOn(NONE);
        currentTarget.focus({ preventScroll: true });
      },
    },
    itemProps: (at: number) => ({
      type: 'button' as const,
      role: 'menuitem',
      tabIndex: -1,
      'data-key': `item ${at}`,
      'data-at': at,
      'data-on': (on === at && !isAsking) || undefined,
      'data-ring': (on === at && !isAsking && isByKey) || undefined,
      'data-run': run?.at === at ? run.state : undefined,
      'aria-label': all[at]!.label,
      'aria-describedby': `${id}-${at}`,
      'aria-disabled': all[at]!.disabled || undefined,
      onClick: () => press(at),
      onPointerMove: ({ currentTarget }: Pointing<HTMLElement>) => {
        isStaying.current = false;
        if (isAsking || isBusy || (on === at && !isByKey)) return;
        setOn(at);
        setByKey(false);
        currentTarget.focus({ preventScroll: true });
      },
    }),
    keep: { type: 'button' as const, role: 'menuitem', tabIndex: -1, 'data-key': 'keep', onClick: () => ask(false) },
    sure: { type: 'button' as const, role: 'menuitem', tabIndex: -1, 'data-key': 'sure', onClick: () => act(last) },
  };
}
export type Menu = ReturnType<typeof useMenu>;

/** The nearest one in the row above or below, and round at the ends. */
function beyond(stops: HTMLElement[], from: HTMLElement, isUp: boolean) {
  const { top, bottom, left } = from.getBoundingClientRect();
  const all = stops.map((stop) => ({ stop, box: stop.getBoundingClientRect() }));
  const ahead = all.filter(({ box }) => (isUp ? box.bottom <= top + 1 : box.top >= bottom - 1));
  const rest = ahead.length ? ahead : all;
  const y = Math[isUp ? 'max' : 'min'](...rest.map(({ box }) => box.top));
  const line = rest.filter(({ box }) => Math.abs(box.top - y) < 2);
  return (line.find(({ box }) => box.left <= left + 1 && box.right > left + 1) ?? line[0]!).stop;
}

/** The row around the button, or else the button itself. */
export const ownerOf = (menu: Menu) => (menu.row ? (menu.root.current!.closest<HTMLElement>('tr, li') ?? menu.root.current!) : menu.root.current!);

/** Where the open menu stands. Measured after every drawing, and again when the page moves under it. */
export function usePlace<Place>(menu: Menu, look: string, measure: (before: Place | undefined) => Place) {
  const [place, setPlace] = useState<Place>();
  const [, draw] = useState(0);
  const { isOpen } = menu;

  useLayoutEffect(() => {
    const found = isOpen ? measure(place) : undefined;
    if (JSON.stringify(found) !== JSON.stringify(place)) setPlace(found);
  });

  useLayoutEffect(() => {
    if (!isOpen || !menu.row) return;
    const { dataset } = ownerOf(menu);
    dataset.menuRow = look;
    return () => {
      delete dataset.menuRow;
    };
  }, [isOpen, menu.row]);

  useEffect(() => {
    if (!isOpen) return;
    const again = () => draw((count) => count + 1);
    addEventListener('resize', again);
    addEventListener('scroll', again, { capture: true, passive: true });
    document.fonts.addEventListener('loadingdone', again);
    return () => {
      removeEventListener('resize', again);
      removeEventListener('scroll', again, { capture: true });
      document.fonts.removeEventListener('loadingdone', again);
    };
  }, [isOpen]);

  return isOpen ? place : undefined;
}

type FrameProps = {
  menu: Menu;
  look: string;
  /** What the button shows. */
  button: ReactNode;
  /** Behind the button or the row while the menu is open. */
  lit?: ReactNode;
  isUp?: boolean;
  /** Where the menu stands on the page. */
  style?: CSSProperties;
  children: ReactNode;
};

/** The button and, while it is open, its menu. A row that opens a page on a click must not do so from in here. */
export function Frame({ menu, look, button, lit, isUp, style, children }: FrameProps) {
  return (
    <span ref={menu.root} className={`menu menu-${look}`} data-row={menu.row || undefined} data-open={menu.isOpen || undefined} data-up={isUp || undefined} onClick={(event) => event.stopPropagation()}>
      {lit}
      <button {...menu.button} className="menu-button">
        {button}
      </button>
      <span className="menu-hidden" role="status">
        {menu.news}
      </span>
      {menu.isOpen && (
        <Popover menu={menu} style={style}>
          {children}
        </Popover>
      )}
    </span>
  );
}

/** Above everything on the page, so that no scrolling box cuts it off. */
function Popover({ menu, style, children }: { menu: Menu; style?: CSSProperties; children: ReactNode }) {
  const list = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const { current } = list;
    current!.showPopover();
    // Taken away with the keyboard inside, it hands it back to its button
    return () => {
      if (current!.contains(document.activeElement)) menu.root.current?.querySelector('button')?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <span ref={list} className="menu-list" popover="manual" style={style} {...menu.list}>
      {children}
    </span>
  );
}

/** The question before what cannot be taken back. */
export function Question({ menu, style }: { menu: Menu; style?: CSSProperties }) {
  const { id, words } = menu;
  const danger = menu.danger!;
  return (
    <span className="menu-question" role="group" aria-labelledby={`${id}-question`} aria-describedby={`${id}-note`} style={style}>
      <span className="menu-asked">
        <b id={`${id}-question`}>{danger.question}</b>
        <span id={`${id}-note`}>{danger.note ?? words.note}</span>
      </span>
      <span className="menu-answers">
        <button {...menu.keep} className="menu-keep">
          {danger.keep ?? words.keep}
        </button>
        <button {...menu.sure} className="menu-sure">
          {danger.label}
        </button>
      </span>
    </span>
  );
}

/** What stands beside a name: a few words, or three dots at work. */
export function Note({ menu, at }: { menu: Menu; at: number }) {
  const isBusy = menu.runOf(at) === 'busy';
  return (
    <span className="menu-note" id={`${menu.id}-${at}`}>
      {isBusy ? (
        <>
          <Dots />
          <span className="menu-hidden">{menu.words.working}</span>
        </>
      ) : (
        menu.noteOf(at)
      )}
    </span>
  );
}

export const Dots = () => (
  <svg className="menu-dots" width="20" height="6" viewBox="0 0 20 6" aria-hidden="true">
    <circle cx="3" cy="3" r="2.2" />
    <circle cx="10" cy="3" r="2.2" />
    <circle cx="17" cy="3" r="2.2" />
  </svg>
);

export const Icon = ({ children }: { children: ReactNode }) => (
  <span className="menu-icon" aria-hidden="true">
    {children}
  </span>
);
