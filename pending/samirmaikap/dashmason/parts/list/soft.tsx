'use client';

import { EverydayList } from './everyday';
import type { ListProps } from './shared';
import './soft.css';

/** Every entry is a soft block. The open one shows what is in it. */
export const ListSoft = (props: ListProps) => <EverydayList look="list-soft" {...props} />;
