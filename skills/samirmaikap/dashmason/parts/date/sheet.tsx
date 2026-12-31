'use client';

import { EverydayDates } from './everyday';
import type { DateProps } from './shared';
import './sheet.css';

/** Sheet: the days you choose come forward over the edges of the sheet. */
export const DateSheet = (props: DateProps) => <EverydayDates props={props} look="date-sheet" />;
