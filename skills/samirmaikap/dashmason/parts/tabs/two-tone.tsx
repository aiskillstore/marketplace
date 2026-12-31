'use client';

import { EverydayTabs } from './everyday';
import type { TabsProps } from './shared';
import './two-tone.css';

/** The name in a block of colour, joined to its count. */
export function TabsTwoTone(props: TabsProps) {
  return <EverydayTabs look="tabs-two-tone" {...props} />;
}
