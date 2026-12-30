'use client';

import type { BillProps } from './data';
import { EverydayBill } from './everyday';
import './sheet.css';

/** Sheet: one sheet. The bar beside each price shows what costs the most. */
export const BillSheet = (props: BillProps) => <EverydayBill look="bill-sheet" {...props} />;
