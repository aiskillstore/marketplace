'use client';

import { EverydayYear } from './everyday';
import type { YearDaysProps } from './shared';
import './soft.css';

/** Soft: every month is a soft block of small squares. */
export const YearDaysSoft = (props: YearDaysProps) => <EverydayYear {...props} className="year-days-soft" />;
