'use client';

import { EverydayTable, type TableProps } from './shared';
import './two-tone.css';

/** The first column is a block of colour. The colour shows how far the row is. */
export function TableTwoTone<Row extends object>(props: TableProps<Row>) {
  return <EverydayTable look="table-two-tone" {...props} />;
}
