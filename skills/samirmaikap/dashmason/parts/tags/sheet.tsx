'use client';

import { EverydayTags } from './everyday';
import type { TagsProps } from './shared';
import './sheet.css';

/** Field and suggestions are one sheet. The field you are in comes forward. */
export function TagsSheet(props: TagsProps) {
  return <EverydayTags look="tags-sheet" {...props} />;
}
