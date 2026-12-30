'use client';

import { EverydayTable, type TableProps } from './shared';
import './soft.css';

/** Every row is a soft block. Its round icon shows how far it is. */
export function TableSoft<Row extends object>(props: TableProps<Row>) {
  return <EverydayTable look="table-soft" {...props} />;
}
