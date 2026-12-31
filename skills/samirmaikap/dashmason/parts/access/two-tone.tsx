'use client';

import type { AccessProps } from './shared';
import { Table } from './table';
import './two-tone.css';

/** The role is a block of colour, joined to what it may do. */
export function AccessTwoTone(props: AccessProps) {
  return <Table look="access-two-tone" {...props} />;
}
