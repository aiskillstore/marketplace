'use client';

import { EverydayAccordion } from './everyday';
import type { AccordionProps } from './shared';
import './sheet.css';

/** One sheet. The open section comes forward with its text. */
export function AccordionSheet(props: AccordionProps) {
  return <EverydayAccordion look="accordion-sheet" {...props} />;
}
