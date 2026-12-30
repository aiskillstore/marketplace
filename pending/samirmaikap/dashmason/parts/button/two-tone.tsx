'use client';

import { EverydaySet } from './everyday';
import type { ButtonProps } from './shared';
import './two-tone.css';

/** Two-tone: the icon in a block of colour, joined to the word. */
export function ButtonTwoTone(props: ButtonProps) {
  return <EverydaySet look="button-two-tone" {...props} />;
}
