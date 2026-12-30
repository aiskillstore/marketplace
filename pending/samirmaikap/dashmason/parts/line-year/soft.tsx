'use client';

import { EverydayYear } from './everyday';
import type { LineYearProps } from './shared';
import './soft.css';

/** Soft: the chart stands on four soft blocks, one for every three months. */
export const LineYearSoft = (props: LineYearProps) => <EverydayYear {...props} className="line-year-soft" />;
