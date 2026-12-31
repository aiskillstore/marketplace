'use client';

import { HeaderCard } from './card';
import type { HeaderProps } from './shared';
import './sheet.css';

/** Sheet: one sheet for the whole bar. What you open comes forward. */
export function HeaderSheet(props: HeaderProps) {
  return <HeaderCard look="header-sheet" {...props} />;
}
