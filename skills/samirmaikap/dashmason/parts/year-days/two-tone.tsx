'use client';

import { EverydayYear } from './everyday';
import type { YearDaysProps } from './shared';
import './two-tone.css';

/** Two-tone: the name of every month is a block of colour, joined to its days. */
export const YearDaysTwoTone = (props: YearDaysProps) => <EverydayYear {...props} className="year-days-two-tone" />;
