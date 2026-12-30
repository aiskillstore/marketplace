'use client';

import { EverydayPages } from './everyday';
import type { PageNumbersProps } from './shared';
import './sheet.css';

/** The pages are the foot of the sheet. The one you are on comes forward. */
export const PageNumbersSheet = (props: PageNumbersProps) => <EverydayPages look="page-numbers-sheet" {...props} />;
