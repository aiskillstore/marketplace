'use client';

import { useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

export type TabItem = {
  /** What `value` and `onChange` call this tab, such as "unpaid". */
  value: string;
  /** The name on the tab. */
  label: string;
  /** How many things the page holds. A tab with 0 turns pale. */
  count?: number;
  /** Any icon that takes its colour from `currentColor`. Stage, Tiles and a narrow Arc show it. */
  icon?: ReactNode;
  /** The page behind the tab. */
  content?: ReactNode;
  /** Words in place of the page when there is no `content`. */
  emptyText?: string;
};

export const defaultLabels = {
  empty: 'Nothing here',
};

export type TabsLabels = typeof defaultLabels;

export type TabsProps = {
  /** The heading of the card. */
  title: string;
  /** A short line beside the heading. */
  note?: string;
  /** The name of the row of tabs for a screen reader. Default: the title. */
  label?: string;
  items: TabItem[];
  /** The open tab, when you keep it yourself. */
  value?: string;
  /** The tab that is open at the start. Default: the first one. */
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Default: `en-US`. Always the same on the server and in the browser. */
  locale?: string;
  /** Your words for the texts that the card writes itself. */
  labels?: Partial<TabsLabels>;
};

/** Which tab is open, the keys, and what a screen reader needs. The same for every design. */
export function useTabs({ items, value, defaultValue, onChange, labels }: TabsProps, vertical = false) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const [own, setOwn] = useState(defaultValue);
  const open = Math.max(0, items.findIndex((item) => item.value === (value ?? own)));

  /** Opens a tab and puts the focus on it. */
  function go(index: number) {
    const next = items[index]?.value;
    if (next !== undefined && index !== open) {
      setOwn(next);
      onChange?.(next);
    }
    list.current?.querySelectorAll<HTMLElement>('[role=tab]')[index]?.focus();
  }

  function onKeyDown(event: KeyboardEvent) {
    const last = items.length - 1;
    const before = open ? open - 1 : last;
    const after = open < last ? open + 1 : 0;
    const steps: Record<string, number> = { ArrowLeft: before, ArrowRight: after, Home: 0, End: last };
    if (vertical) Object.assign(steps, { ArrowUp: before, ArrowDown: after });
    const next = steps[event.key];
    if (next === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    go(next);
  }

  return {
    id,
    open,
    go,
    /** What stands in a page without content, or in a card without tabs. */
    emptyText: (item?: TabItem) => item?.emptyText ?? labels?.empty ?? defaultLabels.empty,
    listProps: { ref: list, role: 'tablist', 'aria-orientation': vertical ? ('vertical' as const) : undefined, onKeyDown },
    tabProps: (index: number) => ({
      type: 'button' as const,
      role: 'tab',
      id: `${id}-tab-${index}`,
      'aria-selected': index === open,
      'aria-controls': `${id}-page-${index}`,
      tabIndex: index === open ? 0 : -1,
      onClick: () => go(index),
    }),
    pageProps: (index: number) => ({
      role: 'tabpanel',
      id: `${id}-page-${index}`,
      'aria-labelledby': `${id}-tab-${index}`,
      tabIndex: 0,
    }),
  };
}

export function Head({ id, title, note }: { id: string; title: string; note?: string }) {
  return (
    <header className="tabs-head">
      <h3 id={id}>{title}</h3>
      {note && <p>{note}</p>}
    </header>
  );
}
