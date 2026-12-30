'use client';

import { Drawing, Field, List } from './pieces';
import { useTags } from './shared';
import type { TagsProps } from './shared';
import './nest.css';

/** A box in a box in a box. What is on lies inside the field, what you can add lies inside that. */
export function TagsNest(props: TagsProps) {
  const tags = useTags(props);
  return (
    <Drawing design="nest" tags={tags}>
      <Field tags={tags} />
      <div className="tags-nest-inside">
        <List tags={tags} show="on" empty />
        {tags.rest.length > 0 && <List tags={tags} show="off" />}
      </div>
    </Drawing>
  );
}
