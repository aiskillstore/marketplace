'use client';

import { EverydayMenu } from './everyday';
import type { SideMenuProps } from './shared';
import './two-tone.css';

/** The icon in a block of colour, joined to the name. */
export function SideMenuTwoTone(props: SideMenuProps) {
  return <EverydayMenu look="side-menu-two-tone" {...props} />;
}
