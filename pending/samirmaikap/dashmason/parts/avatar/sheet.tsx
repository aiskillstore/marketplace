'use client';

import { AvatarCard } from './card';
import type { AvatarProps } from './shared';
import './round.css';
import './sheet.css';

/** Everybody on one sheet. The one you press comes forward. */
export function AvatarSheet(props: AvatarProps) {
  return <AvatarCard look="avatar-sheet" {...props} />;
}
