'use client';

import { HeaderCard } from './card';
import type { HeaderProps } from './shared';
import './soft.css';

/** Soft: soft blocks with round icons. What you open is outlined, and its list lies under it. */
export function HeaderSoft(props: HeaderProps) {
  return <HeaderCard look="header-soft" {...props} />;
}
