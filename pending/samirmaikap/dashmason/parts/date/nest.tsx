'use client';

import type { DateProps } from './data';
import { Calendar, DateCard, Days, Fields, Head, Stretch, useDates } from './shared';
import './nest.css';

/** A box in a box. The field holds the month, the month holds your days, your days hold the day you are on. */
export function DateNest(props: DateProps) {
  const dates = useDates(props);
  return (
    <DateCard dates={dates} look="date-nest">
      <Fields dates={dates} />
      <Calendar dates={dates}>
        <Head dates={dates} />
        <Days dates={dates}>
          <Stretch dates={dates} width={dates.width - 32} radius={11} />
        </Days>
      </Calendar>
    </DateCard>
  );
}
