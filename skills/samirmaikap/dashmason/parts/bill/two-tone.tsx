'use client';

import type { BillProps } from './data';
import { EverydayBill } from './everyday';
import './two-tone.css';

/** Two-tone: the money of each line in its own block, filled as far as it counts. */
export const BillTwoTone = (props: BillProps) => <EverydayBill look="bill-two-tone" {...props} />;
