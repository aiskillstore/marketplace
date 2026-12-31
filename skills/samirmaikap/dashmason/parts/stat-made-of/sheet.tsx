'use client';

import type { Part } from './data';
import { EverydayMadeOf, Fill, Icon } from './everyday';
import type { MadeOfProps } from './shared';
import './sheet.css';

const line = (part: Part, amount: string) => (
  <>
    <Fill part={part} />
    <Icon part={part} />
    <span className="made-label">{part.label}</span>
    <span className="made-amount">{amount}</span>
    <b className="made-percent">{part.percent}</b>
  </>
);

const look = { className: 'made-sheet', line };

/** Sheet: every line is filled as far as its share. The one you are on comes forward. */
export function MadeOfSheet(props: MadeOfProps) {
  return <EverydayMadeOf {...props} look={look} />;
}
