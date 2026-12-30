'use client';

import type { AccessProps } from './shared';
import { Table } from './table';
import './sheet.css';

/** One sheet for everybody. The role or the area in front is light blue. */
export function AccessSheet(props: AccessProps) {
  return <Table look="access-sheet" {...props} />;
}
