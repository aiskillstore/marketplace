'use client';

import type { CSSProperties } from 'react';
import { pile } from './data';
import { Field, FormCard, useForm } from './shared';
import type { FormProps } from './shared';
import './nest.css';

/** Nest: each question sits inside the one before it, and the open one has more room. */
export function FormNest(props: FormProps) {
  const form = useForm(props);
  const { tops } = pile(form.questions, 56, 96, 68);

  return (
    <FormCard form={form} look="form-nest" style={{ height: 36 + 70 * form.questions.length }}>
      {form.questions.map((question, index) => (
        <Field key={question.name} form={form} question={question} style={{ '--depth': index, top: tops[index] } as CSSProperties} />
      ))}
    </FormCard>
  );
}
