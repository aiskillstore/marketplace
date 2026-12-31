'use client';

import { AvatarCard } from './card';
import type { AvatarProps } from './shared';
import './round.css';
import './soft.css';

/** Round faces that overlap. The one you press stands large above them. */
export function AvatarSoft(props: AvatarProps) {
  return <AvatarCard look="avatar-soft" {...props} />;
}
