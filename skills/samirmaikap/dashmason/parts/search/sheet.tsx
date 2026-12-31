'use client';

import { SearchCard } from './card';
import type { SearchProps } from './shared';
import './sheet.css';

/** Sheet: search line, filters and rows are one sheet. The line you type in comes forward. */
export function SearchSheet<Row>(props: SearchProps<Row>) {
  return <SearchCard look="search-sheet" {...props} />;
}
