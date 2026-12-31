'use client';

import { EverydayMenu } from './everyday';
import type { SideMenuProps } from './shared';
import './sheet.css';

/** Menu and page are one sheet. The open page comes forward. */
export function SideMenuSheet(props: SideMenuProps) {
  return <EverydayMenu look="side-menu-sheet" {...props} />;
}
