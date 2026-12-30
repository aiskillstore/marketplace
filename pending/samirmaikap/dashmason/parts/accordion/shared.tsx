'use client';

import { useId, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

export type AccordionItem = {
  /** What `open` and `onOpenChange` call this section, such as "payment". */
  value: string;
  /** The name of the section. */
  label: string;
  /** The main fact, which a closed section still shows, such as "$312.40". */
  detail?: string;
  /** "todo" turns the section pale until somebody has done something in it. "done" gives it a tick in Soft, Sheet and Two-tone. */
  state?: 'done' | 'todo';
  /** One sentence that stands large. */
  message?: string;
  /** Names and values, one pair under the other. */
  rows?: AccordionRow[];
  /** Anything else that belongs in the section. */
  content?: ReactNode;
  /** The one thing to do in this section. */
  action?: AccordionAction;
};

export type AccordionRow = {
  label: string;
  value: string;
  /** The row stands out, for a sum. */
  total?: boolean;
};

export type AccordionAction = {
  /** The words on the button. Change them together with `done`. */
  label: string;
  onClick?: () => void;
  /** It is done, so the words stand there without a button. */
  done?: boolean;
};

export const defaultLabels = {
  empty: 'Nothing here',
};

export type AccordionLabels = typeof defaultLabels;

export type AccordionProps = {
  /** The heading of the card. */
  title: string;
  /** A short line beside the heading. */
  note?: string;
  items: AccordionItem[];
  /** The open section, when you keep it yourself. One is always open. */
  open?: string;
  /** The section that is open at the start. Default: the first one. */
  defaultOpen?: string;
  onOpenChange?: (value: string) => void;
  /** Your words for the texts that the card writes itself. */
  labels?: Partial<AccordionLabels>;
};

/** Which section is open, the keys, and what a screen reader needs. The same for every design. */
export function useAccordion({ items, open: given, defaultOpen, onOpenChange }: AccordionProps, sideways = false) {
  const id = useId();
  const [own, setOwn] = useState(defaultOpen);
  const open = Math.max(0, items.findIndex((item) => item.value === (given ?? own)));

  function show(index: number) {
    const next = items[index]?.value;
    if (next === undefined || index === open) return;
    setOwn(next);
    onOpenChange?.(next);
  }

  function onKeyDown(event: KeyboardEvent, index: number) {
    const last = items.length - 1;
    const before = index ? index - 1 : last;
    const after = index < last ? index + 1 : 0;
    const steps: Record<string, number> = { ArrowUp: before, ArrowDown: after, Home: 0, End: last };
    if (sideways) Object.assign(steps, { ArrowLeft: before, ArrowRight: after });
    const next = steps[event.key];
    if (next === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    document.getElementById(`${id}-head-${next}`)?.focus();
  }

  return {
    id,
    open,
    show,
    headProps: (index: number) => ({
      type: 'button' as const,
      id: `${id}-head-${index}`,
      'aria-expanded': index === open,
      'aria-controls': `${id}-body-${index}`,
      // One section is always open, so pressing the open one does nothing
      'aria-disabled': index === open || undefined,
      onClick: () => show(index),
      onKeyDown: (event: KeyboardEvent) => onKeyDown(event, index),
    }),
    bodyProps: (index: number) => ({
      id: `${id}-body-${index}`,
      role: 'region',
      'aria-labelledby': `${id}-head-${index}`,
    }),
  };
}

export function Head({ id, title, note }: { id: string; title: string; note?: string }) {
  return (
    <header className="accordion-top">
      <h3 id={id}>{title}</h3>
      {note && <p>{note}</p>}
    </header>
  );
}

/** What stands in an open section. */
export function Body({ item: { message, rows, content, action } }: { item: AccordionItem }) {
  return (
    <>
      {message && <p className="accordion-message">{message}</p>}
      {rows && (
        <dl className="accordion-rows">
          {rows.map((row, index) => (
            <div key={index} data-total={row.total}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {content && <div className="accordion-content">{content}</div>}
      {action && <Action {...action} />}
    </>
  );
}

/** The button of a section. It stays a button when it is done, so the keyboard does not lose its place. */
export function Action({ label, onClick, done, isSaid }: AccordionAction & { isSaid?: boolean }) {
  return (
    <button type="button" className="accordion-action" data-done={done} data-said={isSaid || undefined} aria-disabled={done} onClick={done ? undefined : onClick}>
      {done && <Icon className="accordion-action-tick" path="M5 12.5l4.5 4.5L19 7.5" />}
      <span className="accordion-action-label">{label}</span>
    </button>
  );
}

export function Icon({ path, className }: { path: string; className: string }) {
  return (
    <span className={className} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={path} />
      </svg>
    </span>
  );
}
