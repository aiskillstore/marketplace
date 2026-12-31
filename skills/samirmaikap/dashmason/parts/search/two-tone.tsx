'use client';

import { SearchCard } from './card';
import type { SearchProps } from './shared';
import './two-tone.css';

/** Two-tone: a filter is two joined blocks, what it is about and what you chose. */
export function SearchTwoTone<Row>(props: SearchProps<Row>) {
  return <SearchCard look="search-two-tone" {...props} />;
}
