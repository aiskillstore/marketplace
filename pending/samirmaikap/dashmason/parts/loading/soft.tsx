'use client';

import { EverydayLoading } from './everyday';
import type { LoadingTableProps } from './shared';
import './soft.css';

/** Every row to come is a soft block with an empty round sign. */
export function LoadingSoft<Row>(props: LoadingTableProps<Row>) {
  return <EverydayLoading look="soft" {...props} />;
}
