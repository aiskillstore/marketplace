import { useId, useMemo, useState } from 'react';
import type { FocusEvent, KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from 'react';
import { defaultLabels, readParts } from './data';
import type { Part, PieProps } from './data';
import './shared.css';

export type { Part, PieItem, PieLabels, PieProps } from './data';

/** What all designs share: the parts, and which one is shown. `leads`: at rest the largest part is shown. */
export function usePie(props: PieProps, leads = false) {
  const { title, period, items, format, currency, locale, selected, defaultSelected = null, onSelect } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const id = useId();
  const { parts, total } = useMemo(() => readParts({ items, format, currency, locale }), [items, format, currency, locale]);
  const drawn = useMemo(() => parts.filter(({ share }) => share > 0), [parts]);

  const [own, setOwn] = useState(defaultSelected);
  const [pointed, setPointed] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const find = (name?: string | null) => parts.find(({ label }) => label === name);
  const kept = find(selected === undefined ? own : selected);
  const largest = leads ? [...drawn].sort((a, b) => b.share - a.share)[0] : undefined;
  const shown = find(pointed) ?? find(focused) ?? kept ?? largest;

  /** The part an event belongs to, in the drawing or in the list. */
  const partAt = (target: EventTarget) => parts[Number((target as Element).closest('[data-part]')?.getAttribute('data-part') ?? -1)];
  const events = {
    onPointerOver: ({ target }: PointerEvent) => setPointed(partAt(target)?.label),
    onPointerLeave: () => setPointed(undefined),
    onFocus: ({ target }: FocusEvent) => setFocused(target.matches(':focus-visible') ? partAt(target)?.label : undefined),
    onBlur: () => setFocused(undefined),
    onClick({ target }: MouseEvent) {
      const part = partAt(target);
      if (!part) return;
      const next = part === kept ? null : part.label;
      setOwn(next);
      onSelect?.(next);
    },
  };

  // One part alone is the whole
  const whole = !drawn.length ? labels.empty : parts.length > 1 ? labels.all.replace('{count}', String(parts.length)) : parts[0]!.label;
  return { id, title, period, parts, drawn, total, whole, kept, shown, events };
}

export type Pie = ReturnType<typeof usePie>;

/** Each part has a colour of its own, up to ten. */
export const colourOf = ({ index }: Part) => `is-${(index % 10) + 1}`;

/** What makes a shape in the drawing a part of the chart. `kind` adds its own class. */
export const mark = ({ shown }: Pie, part: Part, kind = '') => ({
  className: `pie-part ${colourOf(part)}${shown && shown !== part ? ' is-off' : ''}${shown === part ? ' is-on' : ''} ${kind}`.trim(),
  'data-part': part.index,
});

export function Card({ pie, className, children }: { pie: Pie; className: string; children: ReactNode }) {
  return (
    <section className={`pie ${className}`} aria-labelledby={pie.id} {...pie.events}>
      <div className="pie-card">{children}</div>
    </section>
  );
}

export function Title({ pie }: { pie: Pie }) {
  return (
    <h3 id={pie.id} className="pie-title">
      {pie.title}
    </h3>
  );
}

/** One button for each part. The arrow keys walk along them. */
export function List({ pie, className, children }: { pie: Pie; className: string; children: (part: Part) => ReactNode }) {
  return (
    <ul className={className} role="list" data-count={pie.parts.length} onKeyDown={walk}>
      {pie.parts.map((part) => (
        <li key={part.label}>
          <button
            type="button"
            className={`pie-item ${colourOf(part)}${pie.shown === part ? ' is-on' : ''}`}
            data-part={part.index}
            aria-pressed={pie.kept === part}
            aria-label={`${part.label}, ${part.percent}, ${part.amount}`}
          >
            {children(part)}
          </button>
        </li>
      ))}
    </ul>
  );
}

function walk(event: KeyboardEvent<HTMLUListElement>) {
  const buttons = [...event.currentTarget.querySelectorAll('button')];
  const at = buttons.findIndex((button) => button === event.target);
  const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: -1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  buttons.at(next % buttons.length)?.focus();
}
