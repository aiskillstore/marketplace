'use client';

import { EverydayPie, plainLine } from './everyday';
import type { PieProps } from './shared';
import './soft.css';

const look = { className: 'pie-soft', inner: 80, outer: 114, gap: 4, corner: 12, line: plainLine };

/** Soft: a round ring with the figure in the middle. Every part is a soft block. */
export const PieSoft = (props: PieProps) => <EverydayPie {...props} look={look} />;
