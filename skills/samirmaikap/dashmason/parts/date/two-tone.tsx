'use client';

import { EverydayDates } from './everyday';
import type { DateProps } from './shared';
import './two-tone.css';

/** Two-tone: From, To, month and time are blocks joined into one piece. */
export const DateTwoTone = (props: DateProps) => <EverydayDates props={props} look="date-two-tone" />;
