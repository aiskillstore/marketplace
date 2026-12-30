'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent, ComponentProps, CSSProperties, FocusEvent, FormEvent, KeyboardEvent, ReactNode } from 'react';
import { createWords, isNumeric } from './data';
import type { FormItem, FormProps, FormValues } from './data';
import { useLetters } from './letters';
import './shared.css';

export type { FormItem, FormLabels, FormProps, FormValues } from './data';

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export type Question = FormItem & {
  value: string;
  isOpen: boolean;
  /** `bad` is a mistake, `open` the question somebody is on, `done` has an answer, `todo` has none. */
  state: 'bad' | 'open' | 'done' | 'todo';
  /** What is wrong, in words. */
  mistake?: string;
  placeholder: string;
  before: string;
  after: string;
  /** The answer as it reads, or the words that stand in its place. */
  text: string;
  /** The width of what stands in the field, in its own letter size. */
  length: number;
};

/** A value the form keeps by itself, until its parent hands one in. */
function useOwn<T>(given: T | undefined, start: T, tell?: (value: T) => void) {
  const [own, setOwn] = useState(start);
  const set = (value: T) => {
    setOwn(value);
    tell?.(value);
  };
  return [given === undefined ? own : given, set] as const;
}

const isBlank = (text = '') => !text.trim();

/** Everything a design needs: the questions with their answers and states, the words of the foot, and what happens. */
export function useForm(props: FormProps, { staysOpen = true, closes = false } = {}) {
  const { items, action, onSubmit, disabled = false } = props;
  const id = useId();
  const element = useRef<HTMLFormElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const letters = useLetters(element);
  const words = createWords(props);

  const [values, setValues] = useOwn(props.value, props.defaultValue ?? {}, props.onChange);
  const first = items.find(({ name }) => isBlank(values[name])) ?? items[0];
  const start = props.defaultOpen === undefined && staysOpen ? (first?.name ?? null) : (props.defaultOpen ?? null);
  const [open, setOpen] = useOwn<string | null>(props.open, start, props.onOpenChange);
  const [mistakes, setMistakes] = useState<Record<string, string | undefined>>({});
  /** The answers that changed since the form was last sent. A mistake found by the parent no longer speaks of them. */
  const [changed, setChanged] = useState<string[]>([]);
  const [missing, setMissing] = useState<string | null>(null);
  const [isSaved, setSaved] = useState(false);

  const questions = items.map((item): Question => {
    const value = values[item.name] ?? '';
    const mistake = mistakes[item.name] ?? (changed.includes(item.name) ? undefined : item.error);
    const isOpen = item.name === open;
    const before = words.before(item);
    const after = words.after(item);
    const placeholder = words.placeholder(item);
    return {
      ...item,
      value,
      mistake: mistake ?? (item.name === missing ? words.missing(item) : undefined),
      isOpen,
      state: mistake ? 'bad' : isOpen ? 'open' : isBlank(value) ? 'todo' : 'done',
      disabled: item.disabled || disabled,
      placeholder,
      before,
      after,
      text: value ? `${before}${value}${after}` : placeholder,
      length: letters(`${before}${value || placeholder}${after}`),
    };
  });

  const count = words.count(questions.filter(({ value }) => !isBlank(value)).length, items.length);
  const status = isSaved ? words.labels.saved : count;
  const problem = questions.find(({ state }) => state === 'bad') ?? questions.find(({ mistake }) => mistake);

  const change = (name: string, value: string, isRight = true) => {
    setValues({ ...values, [name]: value });
    setChanged([...changed, name]);
    if (isRight || isBlank(value)) setMistakes({ ...mistakes, [name]: undefined });
    setMissing(null);
    setSaved(false);
    if (name !== open) setOpen(name);
  };

  /** Answers that are set by hand, not typed. They are right, and no question opens. */
  const put = (answers: FormValues) => {
    const names = Object.keys(answers);
    setValues({ ...values, ...answers });
    setChanged([...changed, ...names]);
    setMistakes({ ...mistakes, ...Object.fromEntries(names.map((name) => [name, undefined])) });
    setMissing(null);
    setSaved(false);
  };

  const wrongIn = (item: FormItem, { value, validity, validationMessage }: Control) =>
    isBlank(value) || validity.valid ? undefined : words.wrong(item, validationMessage);

  return {
    id,
    element,
    button,
    letters,
    questions,
    title: props.title,
    labels: words.labels,
    words,
    disabled,
    action,
    status,
    message: problem?.mistake ?? status,
    staysOpen,
    hasProblem: Boolean(problem),
    isSaved,
    change,
    put,

    focus(name: string) {
      const control = element.current?.elements.namedItem(name);
      if (control instanceof HTMLElement) control.focus();
    },

    enter(name: string) {
      setMissing(null);
      setSaved(false);
      if (name !== open) setOpen(name);
    },

    leave(item: FormItem, control: Control) {
      setMistakes({ ...mistakes, [item.name]: wrongIn(item, control) });
      if (closes || !staysOpen) setOpen(null);
    },

    async submit(event: FormEvent<HTMLFormElement>) {
      const { elements } = event.currentTarget;
      const answers = questions.map((question) => ({ question, control: elements.namedItem(question.name) as Control }));
      const wrong = answers.find(({ question, control }) => wrongIn(question, control));
      const empty = answers.find(({ question }) => question.required && isBlank(question.value));
      const stop = wrong ?? empty;
      if (stop || onSubmit || !action) event.preventDefault();
      if (stop) {
        stop.control.focus();
        if (wrong) setMistakes({ ...mistakes, [wrong.question.name]: wrongIn(wrong.question, wrong.control) });
        else setMissing(stop.question.name);
        return;
      }
      setChanged([]);
      await onSubmit?.(event);
      setSaved(true);
      setOpen(null);
      // Nothing is open any more. From the button, the next press on a question opens it again
      if (element.current?.contains(document.activeElement)) button.current?.focus();
    },
  };
}

export type Form = ReturnType<typeof useForm>;

declare const process: { env: { NODE_ENV?: string } };

/** For the designs that are drawn for four questions. */
export function useFourOf(props: FormProps, design: string, { hasNumbers = false, ...options }: { closes?: boolean; hasNumbers?: boolean } = {}) {
  const count = props.items.length;
  const isMissing = hasNumbers && !props.items.slice(1, 3).every(isNumeric);
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' && count !== 4) console.warn(`${design} is made of 4 questions, but it got ${count}. It shows the first 4.`);
    if (process.env.NODE_ENV !== 'production' && isMissing) console.warn(`${design} sets its second and its third answer by hand. Give both questions the type "money" or "number".`);
  }, [count, design, isMissing]);
  return useForm({ ...props, items: props.items.slice(0, 4) }, options);
}

type CardProps = { form: Form; look: string; message?: string; style?: CSSProperties; children: ReactNode };

/** The card around every design: the title, the drawing, and the foot with the button. */
export function FormCard({ form, look, message = form.message, style, children }: CardProps) {
  return (
    <form ref={form.element} className={`form ${look}`} aria-labelledby={form.id} action={form.action} method="post" noValidate data-disabled={form.disabled} onSubmit={form.submit}>
      <h3 id={form.id} className="form-title">
        {form.title}
      </h3>
      <div className="form-stage" style={style}>
        {children}
      </div>
      <div className="form-foot">
        <p id={`${form.id}-message`} role="status" data-problem={form.hasProblem && message === form.message} data-count={!form.hasProblem && !form.isSaved}>
          {message}
        </p>
        <button ref={form.button} className="form-submit" disabled={form.disabled}>
          {form.labels.submit}
        </button>
      </div>
    </form>
  );
}

type FieldProps = {
  form: Form;
  question: Question;
  style?: CSSProperties;
  /** The answer may run over several lines. It is still one answer: Enter sends the form. */
  wraps?: boolean;
  /** The answer as plain words while another question is open. The field lies over the whole question, unseen. */
  closed?: ReactNode;
  /** What stands before the name, and what stands after the answer. */
  children?: ReactNode;
  end?: ReactNode;
};

/** The answer as plain words. */
export const Closed = ({ question }: { question: Question }) => (
  <span className="form-answer form-closed" aria-hidden="true">
    <span>{question.text}</span>
  </span>
);

/** The piece that a question lies on. */
export const Shape = ({ path }: { path: string }) => (
  <svg className="form-shape" aria-hidden="true">
    <path d={path} />
  </svg>
);

/** One question: its name, and the browser's own field. A press anywhere on it opens it. */
export function Field({ form, question, style, wraps, closed, children, end }: FieldProps) {
  const leave = (event: FocusEvent<HTMLLabelElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) form.leave(question, event.currentTarget.control as Control);
  };
  const id = `${form.id}-${question.name}`;
  return (
    <label
      className="form-field"
      data-type={question.options ? 'list' : question.type}
      data-state={question.state}
      data-open={question.isOpen}
      style={{ '--length': question.length, ...style } as CSSProperties}
      onFocus={() => form.enter(question.name)}
      onBlur={leave}
    >
      {children}
      <span id={id} className="form-label" title={question.label}>
        {question.label}
      </span>
      {!question.isOpen && closed}
      <span className="form-answer">
        {question.before && <span aria-hidden="true">{question.before}</span>}
        <Input form={form} question={question} wraps={wraps} />
        {question.after && <span aria-hidden="true">{question.after}</span>}
      </span>
      {end}
      {question.mistake && !form.staysOpen && (
        <span id={`${id}-mistake`} className="form-mistake">
          {question.mistake}
        </span>
      )}
    </label>
  );
}

/** A field that grows with its words. Where CSS cannot do that yet, as in Firefox, its height is set here. */
function Growing(props: ComponentProps<'textarea'>) {
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const element = field.current;
    if (!element || CSS.supports('field-sizing', 'content')) return;
    element.style.height = '0';
    element.style.height = `${element.scrollHeight}px`;
  }, [props.value]);
  return <textarea ref={field} rows={1} {...props} />;
}

const RULES = { money: '\\d+([.,]\\d{1,2})?', number: '\\d+', code: '[A-Za-z0-9\\-]+' };
const KEYBOARDS = { money: 'decimal', number: 'numeric' } as const;
const lookUp = <T extends object>(table: T, key = '') => table[key as keyof T] as T[keyof T] | undefined;

function Input({ form, question, wraps }: Pick<FieldProps, 'form' | 'question' | 'wraps'>) {
  const { name, type = 'text', value, options, required, disabled, placeholder, maxLength, pattern = lookUp(RULES, type), mistake } = question;
  const own = {
    className: 'form-input',
    name,
    required,
    disabled,
    'aria-labelledby': `${form.id}-${name}`,
    'aria-invalid': Boolean(mistake),
    'aria-describedby': mistake && (form.staysOpen ? `${form.id}-message` : `${form.id}-${name}-mistake`),
  };

  if (options) {
    return (
      <select {...own} value={value} data-empty={!value} onChange={(event) => form.change(name, event.target.value)}>
        <option value="" hidden>
          {placeholder}
        </option>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    );
  }

  const typed = {
    ...own,
    value,
    placeholder,
    maxLength,
    autoComplete: 'off',
    spellCheck: false,
    onChange: ({ target }: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      form.change(name, wraps ? target.value.replace(/\s*\n\s*/g, ' ') : target.value, target.validity.valid),
  };
  const send = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  };
  if (wraps) return <textarea {...typed} rows={1} onKeyDown={send} />;
  if (type === 'long') return form.staysOpen ? <textarea {...typed} rows={1} /> : <Growing {...typed} />;
  return <input {...typed} type={type === 'email' || type === 'tel' || type === 'url' ? type : 'text'} pattern={pattern} inputMode={lookUp(KEYBOARDS, type)} />;
}

/** A mistake is not only a colour. */
export const sign = (
  <svg className="form-sign" viewBox="0 0 80 80" aria-hidden="true">
    <circle cx="40" cy="40" r="40" fill="var(--ink)" />
    <path d="M34 16h12l-2 32h-8zM33.5 61a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0z" fill="var(--fill)" />
  </svg>
);
