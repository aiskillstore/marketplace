'use client';

import { MenuFrame } from './frame';
import type { SideMenuProps } from './shared';
import './nest.css';

/** One case with everything inside. Pages that belong together share a compartment. */
export function SideMenuNest(props: SideMenuProps) {
  return <MenuFrame look="side-menu-nest" {...props} />;
}
