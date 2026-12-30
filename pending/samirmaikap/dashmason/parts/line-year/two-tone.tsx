'use client';

import { EverydayYear } from './everyday';
import type { LineYearProps } from './shared';
import './two-tone.css';

/** Two-tone: every three months are a block of the chart, joined to their sum. */
export const LineYearTwoTone = (props: LineYearProps) => <EverydayYear {...props} className="line-year-two-tone" />;
