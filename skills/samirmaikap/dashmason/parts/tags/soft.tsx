'use client';

import { EverydayTags } from './everyday';
import type { TagsProps } from './shared';
import './soft.css';

/** The round sign says it: a tick is on, a plus can be added. */
export function TagsSoft(props: TagsProps) {
  return <EverydayTags look="tags-soft" {...props} />;
}
