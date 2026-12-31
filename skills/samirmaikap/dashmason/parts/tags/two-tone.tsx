'use client';

import { EverydayTags } from './everyday';
import type { TagsProps } from './shared';
import './two-tone.css';

/** The block in front counts the tags. Every tag is joined to the cross that takes it off. */
export function TagsTwoTone(props: TagsProps) {
  return <EverydayTags look="tags-two-tone" {...props} />;
}
