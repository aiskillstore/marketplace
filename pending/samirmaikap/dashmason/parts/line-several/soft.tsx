'use client';

import { EverydayLines, plainLine } from './everyday';
import type { LineSeveralProps } from './shared';
import './soft.css';

const look = { className: 'line-several-soft', line: plainLine };

/** Soft: every line ends in the icon of its series. The one you choose is thick. */
export const LineSeveralSoft = (props: LineSeveralProps) => <EverydayLines {...props} look={look} />;
