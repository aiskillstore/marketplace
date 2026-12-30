'use client';

import { EverydayAccordion } from './everyday';
import type { AccordionProps } from './shared';
import './two-tone.css';

/** The name in a block of colour, joined to its answer and its text. */
export function AccordionTwoTone(props: AccordionProps) {
  return <EverydayAccordion look="accordion-two-tone" {...props} />;
}
