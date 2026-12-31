'use client';

import { EverydayMenu } from './everyday';
import type { SideMenuProps } from './shared';
import './soft.css';

/** Quiet names with round icons. The open page is a white block. */
export function SideMenuSoft(props: SideMenuProps) {
  return <EverydayMenu look="side-menu-soft" {...props} />;
}
