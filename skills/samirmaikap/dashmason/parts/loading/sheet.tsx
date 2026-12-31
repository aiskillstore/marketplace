'use client';

import { EverydayLoading } from './everyday';
import type { LoadingTableProps } from './shared';
import './sheet.css';

/** The empty sheet is there at once. One line in front says what is going on. */
export function LoadingSheet<Row>(props: LoadingTableProps<Row>) {
  return <EverydayLoading look="sheet" {...props} />;
}
