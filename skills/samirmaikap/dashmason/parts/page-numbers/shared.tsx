import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

/** How many entries came on one day. */
export type Day = { date: string; count: number };

export type PageNumbersProps = {
  /** How many entries the whole list has. */
  total: number;
  /** Entries on one page. Default: 10. */
  pageSize?: number;
  /** The page you are on. The first one is 1. With `more`, how many pages are on the screen. */
  value?: number;
  defaultValue?: number;
  /** Return a promise, and the bar shows that the page loads, or that it did not. "Try again" asks for the same page once more. */
  onChange?: (page: number) => void | Promise<unknown>;
  /** For a page that keeps track of loading by itself. */
  loading?: boolean;
  /** What went wrong, such as "Page 3 did not load". */
  error?: string;
  /** One button that adds entries under those that are there, in place of pages. Not in Soft, Sheet and Two-tone. */
  more?: boolean;
  /** For Days: the days of the whole list, in its order. */
  days?: Day[];
  /** For Ruler: the number of the entry at a place, such as the order number. The first place is 1. */
  numberAt?: (place: number) => number;
  /** With a title or with `children` the bar gets a card around it. */
  title?: string;
  /** The entries of the page. They turn pale while the next ones load. */
  children?: ReactNode;
  /** The name of the bar for a screen reader. Default: "Pages". */
  label?: string;
  locale?: string;
  labels?: Partial<Labels>;
};

/** Every word the bar adds to yours. Numbers arrive printed for the `locale`. */
const LABELS = {
  count: (total: number, printed: string) => (total === 1 ? '1 entry' : `${printed} entries`),
  all: (count: string) => `All ${count}`,
  range: (from: string, to: string) => `${from} to ${to}`,
  shortRange: (from: string, to: string) => `${from}–${to}`,
  of: (total: string) => `of ${total}`,
  page: (page: string, range: string) => `Page ${page}, ${range}`,
  pages: (from: string, to: string) => `Pages ${from} to ${to}`,
  allPages: 'All pages',
  onPage: 'Page',
  previous: 'Previous',
  next: 'Next',
  first: 'This is the first page',
  last: 'This is the last page',
  goTo: 'Go to page',
  before: (count: string) => `${count} before`,
  after: (count: string) => `${count} after`,
  more: (count: string) => `Show ${count} more`,
  left: (count: string) => `${count} left`,
  number: (printed: string) => printed,
  loading: 'Loading',
  failed: (page: string) => `Page ${page} did not load`,
  notLoaded: 'Did not load',
  retry: 'Try again',
  shortRetry: 'Retry',
};
export type Labels = typeof LABELS;

export type Pages = ReturnType<typeof usePages>;

/** What all designs have in common: the page you are on, what is on it, loading and failing. */
export function usePages(props: PageNumbersProps) {
  const { total, pageSize = 10, more = false, locale = 'en-US' } = props;
  const labels: Labels = { ...LABELS, ...props.labels };
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const inside = (page: number) => Math.min(pages, Math.max(1, page));
  const [own, setOwn] = useState(props.defaultValue ?? 1);
  const [work, setWork] = useState<'loading' | 'failed'>();
  const [moved, setMoved] = useState(false);
  const [pulled, setPulled] = useState<number>();
  const turn = useRef(0);

  const page = inside(pulled ?? props.value ?? own);
  const loading = pulled !== undefined || (props.loading ?? work === 'loading');
  const number = new Intl.NumberFormat(locale);
  const print = (value: number) => number.format(value);
  const first = (at: number) => (more ? 1 : Math.min(total, (at - 1) * pageSize + 1));
  const last = (at: number) => Math.min(total, at * pageSize);
  const span = (from: number, to: number, short = false) =>
    from === to ? print(from) : (short ? labels.shortRange : labels.range)(print(from), print(to));
  const range = (at: number, short?: boolean) => span(first(at), last(at), short);
  const name = (at: number) => labels.page(print(at), range(at));
  const count = labels.count(total, print(total));
  const error = loading ? undefined : (props.error ?? (work === 'failed' ? labels.failed(print(more ? page + 1 : page)) : undefined));

  return {
    page,
    pages,
    total,
    /** "142 entries", and "All 8 entries" where they are on one page. */
    count,
    whole: total > 1 ? labels.all(count) : count,
    pageSize,
    more,
    labels,
    locale,
    loading,
    error,
    print,
    first,
    last,
    span,
    range,
    name,
    /** What a screen reader hears once a press has done its work. */
    news: !moved || loading ? '' : (error ?? `${more ? range(page) : name(page)} ${labels.of(print(total))}`),
    /** Shows a page while the reader still pulls. */
    pull: (to: number) => setPulled(inside(to)),
    /** The page changes at once and its entries follow. Only the last press counts. */
    go: (to: number) => {
      const next = inside(to);
      const mine = ++turn.current;
      const answer = props.onChange?.(next);
      setMoved(true);
      setPulled(undefined);
      if (!(answer instanceof Promise)) {
        setOwn(next);
        setWork(undefined);
        return;
      }
      // More entries only count once they are there
      if (!more) setOwn(next);
      setWork('loading');
      answer.then(
        () => {
          if (turn.current !== mine) return;
          setOwn(next);
          setWork(undefined);
        },
        () => {
          if (turn.current === mine) setWork('failed');
        },
      );
    },
  };
}

/** A server has no layout to measure. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;
