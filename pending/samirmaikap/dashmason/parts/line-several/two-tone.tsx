'use client';

import type { Reading, Row } from './data';
import { EverydayLines, Icon } from './everyday';
import type { LineSeveralProps } from './shared';
import './two-tone.css';

const line = (row: Row, { brief, growth }: Reading) => (
  <>
    <span className="line-several-label">
      <Icon row={row} />
      <span title={row.name}>{row.name}</span>
    </span>
    <span className="line-several-figures">
      <b>{growth}</b>
      <span className="line-several-amount">{brief}</span>
    </span>
  </>
);

const look = { className: 'line-several-two-tone', line };

/** Two-tone: each series is a block in its own colour, joined to its amount. */
export const LineSeveralTwoTone = (props: LineSeveralProps) => <EverydayLines {...props} look={look} />;
