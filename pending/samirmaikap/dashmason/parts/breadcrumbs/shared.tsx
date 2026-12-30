import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode, RefObject } from 'react';

export type Page = {
  label: string;
  href: string;
  /** Any icon that takes its colour from `currentColor`. Shown by all but Window and Drawers. */
  icon?: ReactNode;
};

export type Crumb = Page & {
  /** How many things are on that page. Shown by the page headers. */
  count?: number | string;
  /** The pages on the same level, this one included. Drawers shows them in a list. */
  beside?: Page[];
};

/** A page before or after this one in its list. */
export type Neighbour = Page & {
  /** Two short lines under its name, such as a customer and a sum. Shown by Grip and Narrow. */
  note?: string;
  value?: string;
};

export type BreadcrumbsProps = {
  /** The pages from the first one down to the open page, which comes last. */
  items: Crumb[];
  /** The name of the page in large letters. Without it the page headers show the last label, and the others the path alone. */
  title?: string;
  /** A line under the title, and a sum or another short value at its end. */
  note?: string;
  value?: string;
  /** Two or three facts under that line. Shown by Grip and Narrow. */
  facts?: { label: string; value: string }[];
  /** Beside the title or below it, such as a button. */
  children?: ReactNode;
  /** The pages before and after this one in its list. Shown by Window, Grip and Narrow. Of several the nearest comes first: at the end of the list Grip shows two on one side. */
  before?: Neighbour | Neighbour[];
  after?: Neighbour | Neighbour[];
  /** For a router. With it a plain click no longer loads a page. */
  onNavigate?: (href: string) => void;
  /** How a count is written. Default: `en-US`. */
  locale?: string;
  labels?: Partial<BreadcrumbsLabels>;
};

const LABELS = {
  path: 'Where you are',
  /** The button for the pages that have no room. `{count}` is filled in. */
  more: '{count} more',
  /** The same for a screen reader. */
  morePages: '{count} more pages',
  /** `{page}` is filled in. */
  beside: 'Pages beside {page}',
  before: 'Before this one: {page}',
  after: 'After this one: {page}',
  /** The rest of the list for a screen reader, in Narrow. Both are filled in. */
  rest: '{count} more in {page}',
};
export type BreadcrumbsLabels = typeof LABELS;

export const wordsOf = (labels?: Partial<BreadcrumbsLabels>): BreadcrumbsLabels => ({ ...LABELS, ...labels });

/** One neighbour, several or none, as a list. */
export const listOf = (pages: Neighbour | Neighbour[] = []) => [pages].flat();

/** Follows a link, or leaves it to the router. A new tab or window is not for the router. */
export const follow = (href: string, onNavigate: BreadcrumbsProps['onNavigate']) => (event: MouseEvent) => {
  if (!onNavigate || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  onNavigate(href);
};

/** Draws again when the element gets another width, or when the letters have come in. */
export function useRedraw(ref: RefObject<HTMLElement | null>) {
  const [, draw] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const again = () => draw((count) => count + 1);
    const watch = new ResizeObserver(again);
    watch.observe(ref.current);
    document.fonts.addEventListener('loadingdone', again);
    return () => {
      watch.disconnect();
      document.fonts.removeEventListener('loadingdone', again);
    };
  }, [ref]);
}

/** A page that is folded away while it has the keyboard hands it to the button it is behind now. */
export function keepFocus(frame: HTMLElement) {
  const holder = document.activeElement;
  if (frame.contains(holder) && holder?.closest('[hidden]')) frame.querySelector<HTMLElement>('.breadcrumbs-more button')?.focus();
}

type OpenerProps = {
  /** What a screen reader calls the button. */
  label: string;
  pages: Page[];
  /** The page of the list that is part of the path. */
  current?: string;
  onNavigate: BreadcrumbsProps['onNavigate'];
  className?: string;
  style?: CSSProperties;
  at?: number;
  /** What the button shows. */
  children: ReactNode;
};

/** A button with a list of pages under it. The list stands right after its button, so Tab goes from the one into the other. */
export function Opener({ label, pages, current, onNavigate, className, style, at, children }: OpenerProps) {
  const [isOpen, setOpen] = useState(false);
  const [isEntering, setEntering] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);

  // Under the middle of the words, or at the left end of the whole piece. Never wider than the path
  useLayoutEffect(() => {
    const frame = button.current?.closest('.breadcrumbs')?.getBoundingClientRect();
    const words = button.current?.querySelector('[data-words]');
    const piece = (words ?? button.current?.closest('li'))?.getBoundingClientRect();
    if (!frame || !piece || !list.current) return;
    list.current.style.maxWidth = `${frame.width}px`;
    const width = list.current.offsetWidth;
    const left = (words ? (piece.left + piece.right - width) / 2 : piece.left) - frame.left;
    list.current.style.left = `${Math.max(0, Math.min(left, frame.width - width))}px`;
    list.current.style.top = `${piece.bottom - frame.top}px`;
  });

  useEffect(() => {
    if (!isOpen) return;
    const leave = ({ target }: PointerEvent) => {
      if (target instanceof Node && !button.current?.parentElement?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', leave);
    return () => document.removeEventListener('pointerdown', leave);
  }, [isOpen]);

  // The first page gets the keyboard once the list is there
  useEffect(() => {
    if (!isEntering) return;
    list.current?.querySelector('a')?.focus();
    setEntering(false);
  }, [isEntering]);

  const onKeyDown = (event: KeyboardEvent) => {
    const links = [...(list.current?.querySelectorAll('a') ?? [])];
    const from = links.findIndex((link) => link === event.target);
    if (event.key === 'Escape' && isOpen) {
      setOpen(false);
      button.current?.focus();
    } else if (event.key === 'ArrowDown' && from < 0) {
      event.preventDefault();
      setOpen(true);
      setEntering(true);
    } else if (from >= 0) {
      const to = { ArrowDown: from + 1, ArrowUp: from - 1, Home: 0, End: links.length - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      (to < 0 ? button.current : links[Math.min(to, links.length - 1)])?.focus();
    }
  };

  return (
    <div
      className="breadcrumbs-opener"
      onKeyDown={onKeyDown}
      onBlur={({ currentTarget, relatedTarget }) => {
        if (relatedTarget && !currentTarget.contains(relatedTarget)) setOpen(false);
      }}
    >
      <button ref={button} type="button" className={className} style={style} data-at={at} aria-expanded={isOpen} aria-label={label} onClick={() => setOpen(!isOpen)}>
        {children}
      </button>
      {isOpen && (
        <ul ref={list} className="breadcrumbs-list" role="list">
          {pages.map((page) => (
            <li key={page.href}>
              <a
                href={page.href}
                aria-current={page.href === current || undefined}
                onClick={(event) => {
                  setOpen(false);
                  follow(page.href, onNavigate)(event);
                }}
              >
                {page.icon && <Icon>{page.icon}</Icon>}
                {page.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const Icon = ({ children }: { children: ReactNode }) => (
  <span className="breadcrumbs-icon" aria-hidden="true">
    {children}
  </span>
);

const DRAWINGS = {
  left: 'M10 3.5L5.5 8L10 12.5',
  right: 'M6 3.5L10.5 8L6 12.5',
  down: 'M3.5 6L8 10.5L12.5 6',
  dots: 'M3.6 8h.01M8 8h.01M12.4 8h.01',
};

/** The few signs that belong to the path itself. */
export const Sign = ({ name }: { name: keyof typeof DRAWINGS }) => (
  <svg className={`breadcrumbs-sign breadcrumbs-sign-${name}`} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={DRAWINGS[name]} />
  </svg>
);
