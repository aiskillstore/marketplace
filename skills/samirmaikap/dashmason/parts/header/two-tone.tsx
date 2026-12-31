'use client';

import { HeaderCard } from './card';
import type { HeaderProps } from './shared';
import './two-tone.css';

/** Two-tone: the icon in a block of colour, joined to the search, the count or the name. */
export function HeaderTwoTone(props: HeaderProps) {
  return <HeaderCard look="header-two-tone" {...props} />;
}
