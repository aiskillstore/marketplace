'use client';

import { EverydaySet } from './everyday';
import type { ButtonProps } from './shared';
import './soft.css';

/** Soft: every button has a round icon. The main one is deep blue. */
export function ButtonSoft(props: ButtonProps) {
  return <EverydaySet look="button-soft" {...props} />;
}
