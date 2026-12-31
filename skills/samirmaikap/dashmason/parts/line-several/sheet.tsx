'use client';

import { EverydayLines, plainLine } from './everyday';
import type { LineSeveralProps } from './shared';
import './sheet.css';

const look = { className: 'line-several-sheet', line: plainLine };

/** Sheet: the series you choose comes forward, and so does the time you point at. */
export const LineSeveralSheet = (props: LineSeveralProps) => <EverydayLines {...props} look={look} />;
