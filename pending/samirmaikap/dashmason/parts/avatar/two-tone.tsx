'use client';

import { AvatarCard } from './card';
import type { AvatarProps } from './shared';
import './two-tone.css';

/** Faces side by side like tiles. The one you press is joined to the name. */
export function AvatarTwoTone(props: AvatarProps) {
  return <AvatarCard look="avatar-two-tone" {...props} />;
}
