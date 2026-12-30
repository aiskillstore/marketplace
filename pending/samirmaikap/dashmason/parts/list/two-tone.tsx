'use client';

import { EverydayList } from './everyday';
import type { ListProps } from './shared';
import './two-tone.css';

/** The icon in a block of colour says what the entry needs from you. */
export const ListTwoTone = (props: ListProps) => <EverydayList look="list-two-tone" {...props} />;
