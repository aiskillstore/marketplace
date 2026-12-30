'use client';

import { DropdownCard } from './card';
import type { DropdownProps } from './shared';
import './sheet.css';

/** The field comes forward in light blue and the list hangs under it. */
export function DropdownSheet(props: DropdownProps) {
  return <DropdownCard look="dropdown-sheet" {...props} />;
}
