import { useEffect, useState } from 'react';
import type { FocusEvent, MouseEvent, PointerEvent, ReactNode } from 'react';

export type MenuItem = {
  label: string;
  href: string;
  /** Any icon that takes its colour from `currentColor`. Folded in, it is all that is seen. */
  icon: ReactNode;
  /** What waits there. A zero is not shown. */
  badge?: number | string;
  /** What the badge counts, such as "to fulfil". Only heard by a screen reader. */
  badgeLabel?: string;
};

export type MenuGroup = {
  /** Only heard by a screen reader. */
  label?: string;
  items: MenuItem[];
};

/** A shop, a company or a person. */
export type MenuFace = {
  name: string;
  /** One or two letters. Default: the first letters of the name. */
  short?: string;
};

export type SideMenuProps = {
  brand: MenuFace & {
    /** Stands in place of the letters. */
    logo?: ReactNode;
  };
  /** Pages that belong together stand in one group. */
  groups: MenuGroup[];
  /** The `href` of the open page, when your page or router keeps it. */
  current?: string;
  /** The `href` of the page that is open at the start, when the menu keeps it by itself. */
  defaultCurrent?: string;
  /** For a router. With it a plain click no longer loads a page. */
  onNavigate?: (href: string) => void;
  user?: MenuFace & {
    /** The address of a picture, in place of the letters. */
    picture?: string;
    /** A second line, such as "Owner". Shown by Soft, Sheet and Two-tone. */
    note?: string;
  };
  /** Folded in, the menu shows its icons only. */
  folded?: boolean;
  defaultFolded?: boolean;
  onFoldedChange?: (folded: boolean) => void;
  /** How a badge is written. Default: `en-US`. */
  locale?: string;
  labels?: Partial<SideMenuLabels>;
  /** The page. */
  children?: ReactNode;
};

const LABELS = {
  menu: 'Pages',
  fold: 'Fold in',
  unfold: 'Fold out',
  /** Said by a screen reader after a press. */
  folded: 'Menu folded in',
  unfolded: 'Menu folded out',
};
export type SideMenuLabels = typeof LABELS;

/** A value the menu keeps by itself, until its parent hands one in. */
function useOwn<T>(given: T | undefined, start: T, tell?: (value: T) => void) {
  const [own, setOwn] = useState(start);
  const set = (value: T) => {
    setOwn(value);
    tell?.(value);
  };
  return [given === undefined ? own : given, set] as const;
}

/** What is open, whether the menu is folded in, and which name is shown beside it. */
export function useSideMenu(props: SideMenuProps) {
  const { onNavigate } = props;
  const [current, setCurrent] = useOwn(props.current, props.defaultCurrent ?? '', onNavigate);
  const [folded, setFolded] = useOwn(props.folded, props.defaultFolded ?? false, props.onFoldedChange);
  const [said, setSaid] = useState('');
  const labels: SideMenuLabels = { ...LABELS, ...props.labels };

  return {
    current,
    folded,
    labels,
    said,
    turn() {
      setSaid(folded ? labels.unfolded : labels.folded);
      setFolded(!folded);
    },
    open: (href: string) => (event: MouseEvent) => {
      // A new tab or window is not for the router
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (onNavigate) event.preventDefault();
      setCurrent(href);
    },
  };
}

/** The element whose name is shown beside the menu, because it is cut or because the menu is folded in. */
export function usePointed() {
  const [pointed, point] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!pointed) return;
    const leave = ({ key }: KeyboardEvent) => key === 'Escape' && point(null);
    document.addEventListener('keydown', leave);
    return () => document.removeEventListener('keydown', leave);
  }, [pointed]);

  return {
    pointed,
    point,
    /** For everything that has a name. */
    named: {
      onPointerEnter: ({ currentTarget }: PointerEvent<HTMLElement>) => point(currentTarget),
      // The name itself belongs to its row
      onPointerLeave: ({ relatedTarget }: PointerEvent<HTMLElement>) => !(relatedTarget instanceof Element && relatedTarget.matches('.side-menu-tip')) && point(null),
      onFocus: ({ currentTarget }: FocusEvent<HTMLElement>) => currentTarget.matches(':focus-visible') && point(currentTarget),
      onBlur: () => point(null),
    },
  };
}

export function Face({ name, short, logo, picture }: MenuFace & { logo?: ReactNode; picture?: string }) {
  const letters = name.split(/\s+/).map(([letter]) => letter).slice(0, 2).join('');
  return (
    <span className="side-menu-face" aria-hidden="true">
      {picture ? <img src={picture} alt="" /> : (logo ?? short ?? letters)}
    </span>
  );
}

/** What waits, and what it counts for a screen reader. Folded in there is room for two digits, and a word becomes a dot. */
export function Badge({ item, folded, locale = 'en-US' }: { item: MenuItem; folded: boolean; locale?: string }) {
  const { badge, badgeLabel } = item;
  if (!badge) return null;
  const text = typeof badge === 'number' ? new Intl.NumberFormat(locale).format(badge) : badge;
  const short = typeof badge === 'number' ? (badge > 99 ? '99+' : text) : badge.length > 2 ? '•' : badge;
  const isShort = folded && short !== text;
  return (
    <span className="side-menu-badge">
      <span aria-hidden={isShort || undefined}>{isShort ? short : text}</span>
      <span className="side-menu-hidden">
        {isShort && text} {badgeLabel}
      </span>
    </span>
  );
}

export const FoldIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6.5 5h11A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-9A2.5 2.5 0 0 1 6.5 5ZM9.5 5v14" />
  </svg>
);
