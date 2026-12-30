'use client';

import type { BillProps } from './data';
import { EverydayBill } from './everyday';
import './soft.css';

/** Soft: soft blocks. The further a line is filled, the more it adds to the bill. */
export const BillSoft = (props: BillProps) => <EverydayBill look="bill-soft" {...props} />;
