'use client';

import { EverydaySteps } from './everyday';
import type { StepsProps } from './shared';
import './two-tone.css';

/** One bar in blocks that fills up, each joined to its step. */
export function StepsTwoTone(props: StepsProps) {
  return <EverydaySteps look="steps-two-tone" {...props} />;
}
