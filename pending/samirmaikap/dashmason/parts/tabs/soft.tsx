'use client';

import { EverydayTabs } from './everyday';
import type { TabsProps } from './shared';
import './soft.css';

/** Soft blocks with the count in a round disc. The open one is outlined. */
export function TabsSoft(props: TabsProps) {
  return <EverydayTabs look="tabs-soft" {...props} />;
}
