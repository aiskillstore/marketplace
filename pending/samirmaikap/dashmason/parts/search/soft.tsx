'use client';

import { SearchCard } from './card';
import type { SearchProps } from './shared';
import './soft.css';

/** Soft: soft blocks with round icons. Every filter that is on is a small block of its own. */
export function SearchSoft<Row>(props: SearchProps<Row>) {
  return <SearchCard look="search-soft" {...props} />;
}
