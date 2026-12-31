'use client';

import { EverydayList } from './everyday';
import type { ListProps } from './shared';
import './sheet.css';

/** One sheet. The open entry comes forward with what is in it. */
export const ListSheet = (props: ListProps) => <EverydayList look="list-sheet" {...props} />;
