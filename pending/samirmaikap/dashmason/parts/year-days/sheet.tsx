'use client';

import { EverydayYear } from './everyday';
import type { YearDaysProps } from './shared';
import './sheet.css';

/** Sheet: the month of the chosen day comes forward out of the sheet. */
export const YearDaysSheet = (props: YearDaysProps) => <EverydayYear {...props} className="year-days-sheet" />;
