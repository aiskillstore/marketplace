'use client';

import type { Part } from './data';
import { EverydayMadeOf, Fill, Icon } from './everyday';
import type { MadeOfProps } from './shared';
import './two-tone.css';

const line = (part: Part, amount: string) => (
  <>
    <span className="made-label">
      <Icon part={part} />
      <span>{part.label}</span>
    </span>
    <span className="made-value">
      <Fill part={part} />
      <b className="made-percent">{part.percent}</b>
      <span className="made-amount">{amount}</span>
    </span>
  </>
);

const look = { className: 'made-two-tone', line };

/** Two-tone: every name in its own colour, joined to a bar as long as its share. */
export function MadeOfTwoTone(props: MadeOfProps) {
  return <EverydayMadeOf {...props} look={look} />;
}
