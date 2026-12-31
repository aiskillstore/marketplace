import { useState } from 'react';
import type { CSSProperties, FocusEvent, PointerEvent, ReactNode } from 'react';
import type { Part, Trend } from './data';
import { Card, colourOf, Money, speak, useMadeOf } from './shared';
import type { MadeOf, MadeOfProps } from './shared';
import './everyday.css';

const trends: Record<Trend | 'empty' | 'more', string> = {
  up: 'M6 18 18 6M9 6h9v9',
  down: 'm6 6 12 12M18 9v9H9',
  same: 'M5 12h14',
  empty: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
};
const Sign = ({ name }: { name: keyof typeof trends }) => (
  <svg className={`made-sign is-${name}`} viewBox="0 0 24 24" aria-hidden="true">
    <path d={trends[name]} />
  </svg>
);

type Look = {
  className: string;
  /** What stands between the figure and the list. */
  chart?: (made: MadeOf, markOf: (part: Part) => { className: string; 'data-part': number }) => ReactNode;
  /** One line of the list. `amount`: how much it is, written short where the long one has no room beside the name. */
  line: (part: Part, amount: string) => ReactNode;
};

/** The card that Soft, Sheet and Two-tone share: the figure at the top, and a list of all parts. */
export function EverydayMadeOf(props: MadeOfProps & { look: Look }) {
  const { look } = props;
  const made = useMadeOf(props);
  const { parts, kept, total, partAt, events } = made;
  const [pointed, setPointed] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const find = (name?: string) => parts.find(({ label }) => label === name);
  const shown = find(pointed) ?? find(focused) ?? kept;

  const pointing = {
    onPointerOver: ({ target }: PointerEvent) => setPointed(partAt(target)?.label),
    onPointerLeave: () => setPointed(undefined),
    onFocus: ({ target }: FocusEvent) => setFocused(target.matches(':focus-visible') ? partAt(target)?.label : undefined),
    onBlur: () => setFocused(undefined),
  };
  const markOf = (part: Part) => ({ className: `${colourOf(part)}${part.holds.length ? ' is-rest' : ''}${part === shown ? ' is-on' : ''}`, 'data-part': part.index });
  const amount = (shown?.amount ?? total).long;
  const note = shown ? shown.note : made.note;
  // The figure at the top always has the long one
  const kind = parts.some(({ amount }) => amount.long.text.length > 13) ? 'brief' : 'long';
  const isWordy = [made, ...parts].some(({ note }) => note.length > 36);
  const trend = made.isEmpty ? 'empty' : (shown ?? made).trend;
  return (
    <Card made={{ ...made, events: { ...events, ...pointing } }} className={`made-everyday ${look.className}${shown ? ' has-shown' : ''}${kind === 'brief' ? ' is-long' : ''}${isWordy ? ' is-wordy' : ''}`}>
      <div className="made-head">
        <h3 className="made-title">{made.title}</h3>
        <p>{shown?.label ?? made.all}</p>
      </div>
      <p className="made-now" aria-live="polite" style={{ '--length': amount.text.length } as CSSProperties}>
        <Money amount={amount} />
        <span className="made-note">
          {trend && note && <Sign name={trend} />}
          {note}
        </span>
      </p>
      {look.chart?.(made, markOf)}
      <ul className="made-list" role="list">
        {parts.map((part) => {
          const { className, ...rest } = markOf(part);
          return (
            <li key={part.label}>
              <button type="button" className={`made-item ${className}`} aria-pressed={part === kept} aria-label={speak(part)} {...rest}>
                {look.line(part, part.amount[kind].text)}
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export const Icon = ({ part }: { part: Part }) => {
  const icon = part.icon ?? (part.holds.length > 0 && <Sign name="more" />);
  return (
    icon && (
      <span className="made-icon" aria-hidden="true">
        {icon}
      </span>
    )
  );
};

/** As long as the share of its part. */
export const Fill = ({ part }: { part: Part }) => <span className="made-fill" style={{ width: `${(part.share * 100).toFixed(2)}%` }} />;
