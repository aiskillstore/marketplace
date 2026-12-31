'use client';

import { EverydayYear } from './everyday';
import type { LineYearProps } from './shared';
import './sheet.css';

/** Sheet: the three months you choose come forward out of the sheet. */
export const LineYearSheet = (props: LineYearProps) => <EverydayYear {...props} className="line-year-sheet" />;
