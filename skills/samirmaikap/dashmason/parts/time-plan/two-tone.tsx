'use client';

import type { ReactNode } from 'react';
import type { TimePlanProps } from './data';
import { EverydayTimePlan } from './everyday';
import './two-tone.css';

const row = (icon: ReactNode, text: ReactNode) => (
  <span className="time-plan-label">
    {icon}
    {text}
  </span>
);

const chip = (today: string, date: string) => (
  <>
    <b>{today}</b>
    <span>{date}</span>
  </>
);

const look = { className: 'time-plan-two-tone', row, chip };

/** Two-tone: every task a block in the colour of its state, joined to the days it takes. */
export function TimePlanTwoTone(props: TimePlanProps) {
  return <EverydayTimePlan {...props} look={look} />;
}
