'use client';

import { EverydayDates } from './everyday';
import type { DateProps } from './shared';
import './soft.css';

/** Soft: the days you choose are one round band with a deep day at both ends. */
export const DateSoft = (props: DateProps) => <EverydayDates props={props} look="date-soft" />;
