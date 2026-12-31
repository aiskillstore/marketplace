'use client';

import { EverydayFilters } from './everyday';
import type { FilterBarProps } from './shared';
import './sheet.css';

/** Sets, filters and rows are one sheet. Every filter has its own place on it. */
export const FilterBarSheet = <Row extends object>(props: FilterBarProps<Row>) => <EverydayFilters look="filter-bar-sheet" {...props} />;
