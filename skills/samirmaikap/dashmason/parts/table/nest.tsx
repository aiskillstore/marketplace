'use client';

import { DrawnTable } from './drawn';
import type { TableProps } from './shared';
import './nest.css';

/** The headings hold the rows, and the rows hold the one you picked. */
export function TableNest<Row extends object>(props: TableProps<Row>) {
  return <DrawnTable look="table-nest" {...props} />;
}
