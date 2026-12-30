'use client';

import { EverydayFilters } from './everyday';
import type { FilterBarProps } from './shared';
import './two-tone.css';

/** A filter is two joined blocks: what it is about, and what was chosen. */
export const FilterBarTwoTone = <Row extends object>(props: FilterBarProps<Row>) => <EverydayFilters look="filter-bar-two-tone" {...props} />;
