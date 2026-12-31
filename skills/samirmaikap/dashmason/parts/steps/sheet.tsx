'use client';

import { EverydaySteps } from './everyday';
import type { StepsProps } from './shared';
import './sheet.css';

/** All steps on one sheet. The one you look at comes forward. */
export function StepsSheet(props: StepsProps) {
  return <EverydaySteps look="steps-sheet" {...props} />;
}
