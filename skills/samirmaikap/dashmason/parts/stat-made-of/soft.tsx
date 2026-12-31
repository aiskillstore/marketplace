'use client';

import type { CSSProperties } from 'react';
import type { Part } from './data';
import { EverydayMadeOf, Icon } from './everyday';
import type { MadeOf, MadeOfProps } from './shared';
import './soft.css';

/** One bar, and every part is a block as wide as its share. */
const chart = ({ parts }: MadeOf, markOf: (part: Part) => { className: string; 'data-part': number }) => (
  <div className="made-bar" aria-hidden="true">
    {parts
      .filter(({ share }) => share > 0)
      .map((part) => {
        const { className, ...rest } = markOf(part);
        return <span key={part.label} className={`made-block ${className}`} style={{ '--share': part.share * 100 } as CSSProperties} {...rest} />;
      })}
  </div>
);

const line = (part: Part) => (
  <>
    <Icon part={part} />
    <span className="made-label">
      {part.label}
      <span className="made-amount">{part.amount.long.text}</span>
    </span>
    <b className="made-percent">{part.percent}</b>
  </>
);

const look = { className: 'made-soft', chart, line };

/** Soft: one bar of soft blocks over the list. The part you are on is the figure. */
export function MadeOfSoft(props: MadeOfProps) {
  return <EverydayMadeOf {...props} look={look} />;
}
