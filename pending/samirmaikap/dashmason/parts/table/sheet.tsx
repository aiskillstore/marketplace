'use client';

import { EverydayTable, type TableProps } from './shared';
import './sheet.css';

/** One sheet with thin lines. A picked row comes forward. */
export function TableSheet<Row extends object>(props: TableProps<Row>) {
  return <EverydayTable look="table-sheet" {...props} />;
}
