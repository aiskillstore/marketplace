'use client';

import { EverydayPie, plainLine } from './everyday';
import type { PieProps } from './shared';
import './sheet.css';

const look = { className: 'pie-sheet', inner: 0, outer: 112, gap: 4, corner: 3, line: plainLine };

/** Sheet: a full pie. The part you point at and its line come forward together. */
export const PieSheet = (props: PieProps) => <EverydayPie {...props} look={look} />;
