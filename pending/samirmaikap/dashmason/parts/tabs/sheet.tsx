'use client';

import { EverydayTabs } from './everyday';
import type { TabsProps } from './shared';
import './sheet.css';

/** Tabs and page are one sheet. The open tab comes forward. */
export function TabsSheet(props: TabsProps) {
  return <EverydayTabs look="tabs-sheet" {...props} />;
}
