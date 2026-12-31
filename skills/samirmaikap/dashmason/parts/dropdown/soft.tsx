'use client';

import { DropdownCard } from './card';
import type { DropdownProps } from './shared';
import './soft.css';

/** The list opens inside the same outline. Every choice has a round icon. */
export function DropdownSoft(props: DropdownProps) {
  return <DropdownCard look="dropdown-soft" {...props} />;
}
