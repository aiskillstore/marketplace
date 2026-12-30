'use client';

import { DropdownCard } from './card';
import type { DropdownProps } from './shared';
import './two-tone.css';

/** Icon and name are joined blocks. The chosen one has the deep icon. */
export function DropdownTwoTone(props: DropdownProps) {
  return <DropdownCard look="dropdown-two-tone" {...props} />;
}
