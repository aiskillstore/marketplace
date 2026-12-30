'use client';

import { EverydaySteps } from './everyday';
import type { StepsProps } from './shared';
import './soft.css';

/** Every step is a soft block. Its round icon turns deep with a tick when done. */
export function StepsSoft(props: StepsProps) {
  return <EverydaySteps look="steps-soft" {...props} />;
}
