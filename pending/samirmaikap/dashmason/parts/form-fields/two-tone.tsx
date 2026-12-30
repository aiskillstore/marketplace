'use client';

import { EverydayCard, Row, useEveryday } from './everyday';
import type { FormProps } from './shared';
import './two-tone.css';

/** Two-tone: the name in a block of colour, joined to the answer. */
export function FormTwoTone(props: FormProps) {
  const form = useEveryday(props);

  return (
    <EverydayCard form={form} look="form-two-tone">
      {form.questions.map((question) => (
        <Row key={question.name} form={form} question={question} />
      ))}
    </EverydayCard>
  );
}
