'use client';

import { EverydayPie, Icon } from './everyday';
import type { Part, PieProps } from './shared';
import './two-tone.css';

const line = (part: Part) => (
  <>
    <span className="pie-label">
      <Icon part={part} />
      <span>{part.label}</span>
    </span>
    <span className="pie-value">
      <b className="pie-percent">{part.percent}</b>
      <span className="pie-amount">{part.amount}</span>
    </span>
  </>
);

const look = { className: 'pie-two-tone', inner: 72, outer: 114, gap: 3, corner: 4, line };

/** Two-tone: the name of every part in its own colour, joined to its share. */
export const PieTwoTone = (props: PieProps) => <EverydayPie {...props} look={look} />;
