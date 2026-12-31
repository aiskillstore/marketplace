'use client';

import { EverydaySet } from './everyday';
import type { ButtonProps } from './shared';
import './sheet.css';

/** Sheet: the other actions share one frame. The main one stands in front. */
export function ButtonSheet(props: ButtonProps) {
  return <EverydaySet look="button-sheet" {...props} />;
}
