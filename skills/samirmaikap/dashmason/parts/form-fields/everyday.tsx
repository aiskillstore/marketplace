import type { CSSProperties, ReactNode } from 'react';
import { Field, FormCard, useForm } from './shared';
import type { Form, FormProps, Question } from './shared';
import './everyday.css';

/** Only the question that you are in is open, and each mistake stands under its own field. */
export const useEveryday = (props: FormProps) => useForm(props, { staysOpen: false });

export function EverydayCard({ form, look, children }: { form: Form; look: string; children: ReactNode }) {
  return (
    <FormCard form={form} look={`form-everyday ${look}`} message={form.status}>
      {children}
    </FormCard>
  );
}

type RowProps = { form: Form; question: Question; hasTick?: boolean; style?: CSSProperties; children?: ReactNode };

/** A question with what belongs behind its answer: two buttons for a number, an arrow for a list, a tick when it is done. */
export function Row({ form, question, hasTick, style, children }: RowProps) {
  const { type, options, state } = question;
  const isTicked = hasTick && state === 'done';
  const end = (options || type === 'number' || isTicked) && (
    <span className="form-end">
      {options && <Line path="M6 9l6 6 6-6" />}
      {type === 'number' && !options && <Stepper form={form} question={question} />}
      {isTicked && (
        <span className="form-tick">
          <Line path="M5 12.5l4.5 4.5L19 7.5" />
        </span>
      )}
    </span>
  );
  return (
    <Field form={form} question={question} style={style} end={end}>
      {children}
    </Field>
  );
}

function Stepper({ form, question: { name, value, disabled } }: RowProps) {
  const step = (by: number) => form.change(name, String(Math.max(0, (Number.parseInt(value, 10) || 0) + by)));
  return (
    <>
      <button type="button" className="form-step" aria-label={form.labels.less} disabled={disabled} onClick={() => step(-1)}>
        <Line path="M5 12h14" />
      </button>
      <button type="button" className="form-step" aria-label={form.labels.more} disabled={disabled} onClick={() => step(1)}>
        <Line path="M5 12h14M12 5v14" />
      </button>
    </>
  );
}

export const Line = ({ path }: { path: string }) => (
  <svg className="form-line" viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);
