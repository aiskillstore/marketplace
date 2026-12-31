'use client';

import type { ReactNode } from 'react';
import type { TimePlanProps } from './data';
import { EverydayTimePlan } from './everyday';
import './sheet.css';

const row = (icon: ReactNode, text: ReactNode) => (
  <>
    {icon}
    <span className="time-plan-label">{text}</span>
  </>
);

const chip = (today: string, date: string) => `${today}, ${date}`;

const look = { className: 'time-plan-sheet has-bar-under', row, chip };

/** Sheet: one sheet with the weeks ruled in. The task you choose comes forward. */
export function TimePlanSheet(props: TimePlanProps) {
  return <EverydayTimePlan {...props} look={look} />;
}
