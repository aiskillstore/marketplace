'use client';

import { EverydayFilters } from './everyday';
import type { FilterBarProps } from './shared';
import './soft.css';

/** Every filter is a soft block. Its round icon is deep while the filter is on. */
export const FilterBarSoft = <Row extends object>(props: FilterBarProps<Row>) => <EverydayFilters look="filter-bar-soft" {...props} />;
