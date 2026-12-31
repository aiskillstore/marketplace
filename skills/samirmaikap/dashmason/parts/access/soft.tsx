'use client';

import type { AccessProps } from './shared';
import { Table } from './table';
import './soft.css';

/** Every role is a soft block. The one in front rises, with its people on top. */
export function AccessSoft(props: AccessProps) {
  return <Table look="access-soft" {...props} />;
}
