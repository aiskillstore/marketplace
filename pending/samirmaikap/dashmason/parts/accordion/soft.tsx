'use client';

import { EverydayAccordion } from './everyday';
import type { AccordionProps } from './shared';
import './soft.css';

/** Every section is a soft block. The open one is outlined. */
export function AccordionSoft(props: AccordionProps) {
  return <EverydayAccordion look="accordion-soft" {...props} />;
}
