'use client';

import type { ReactNode } from 'react';
import type { TimePlanProps } from './data';
import { EverydayTimePlan } from './everyday';
import './soft.css';

const row = (icon: ReactNode, text: ReactNode) => (
  <>
    {icon}
    <span className="time-plan-label">{text}</span>
  </>
);

const chip = (today: string, date: string) => `${today}, ${date}`;

const look = { className: 'time-plan-soft has-bar-under', row, chip };

/** Soft: every task a pale block with a round icon, and its bar on the days. */
export function TimePlanSoft(props: TimePlanProps) {
  return <EverydayTimePlan {...props} look={look} />;
}
