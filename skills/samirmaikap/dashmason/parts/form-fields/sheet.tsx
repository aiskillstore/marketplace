'use client';

import { EverydayCard, Row, useEveryday } from './everyday';
import type { FormProps } from './shared';
import './sheet.css';

/** Sheet: one clean sheet. The line you are in turns light blue and comes forward. */
export function FormSheet(props: FormProps) {
  const form = useEveryday(props);

  return (
    <EverydayCard form={form} look="form-sheet">
      {form.questions.map((question) => (
        <Row key={question.name} form={form} question={question} hasTick />
      ))}
    </EverydayCard>
  );
}
