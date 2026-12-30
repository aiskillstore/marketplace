'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';

export type StepItem = {
  /** What `selected` and `onSelect` call this step, such as "label". */
  value: string;
  /** The name of the step, as something to do: "Ship". */
  label: string;
  /** The name once it is done: "Shipped". Default: the same as `label`. */
  doneLabel?: string;
  /** The main fact that a finished step still shows, such as "$312.40". */
  detail?: string;
  /** Any icon that takes its colour from `currentColor`. Pocket, Parcel, Soft, Sheet and Two-tone show it. */
  icon?: ReactNode;
  /** One sentence that stands large. */
  message?: string;
  /** Anything else that belongs in the step. */
  content?: ReactNode;
  /** The button of the step. It is there while the step is now. */
  action?: StepAction;
  /** What went wrong, in one sentence. It stands in place of `message` while the step is now, and the step stands out. */
  error?: string;
};

export type StepAction = {
  label: string;
  icon?: ReactNode;
  /** Without it the button finishes the step. With it the button only calls this, and you finish the step with `value`. */
  onClick?: () => void;
  disabled?: boolean;
};

export const defaultLabels = {
  empty: 'No steps',
  now: 'Now',
  /** The first step to come, in Fan and Drum. */
  next: 'Next',
  todo: 'To come',
  done: 'Done',
  failed: 'Failed',
  progress: (done: number, total: number) => `${done} of ${total} done`,
};

export type StepsLabels = typeof defaultLabels;

export type StepsProps = {
  /** The heading of the card. */
  title: string;
  items: StepItem[];
  /** How many steps are done, when you keep it yourself. The next one is now. */
  value?: number;
  /** How many steps are done at the start. */
  defaultValue?: number;
  /** Called with the new number when somebody finishes a step. */
  onChange?: (value: number) => void;
  /** The step you look at, when you keep it yourself. Steps to come cannot be opened. */
  selected?: string;
  /** The step you look at in the beginning. Default: the one that is now. */
  defaultSelected?: string;
  onSelect?: (value: string) => void;
  /** Your words for the texts that the card writes itself. */
  labels?: Partial<StepsLabels>;
};

/** A second press this soon is a double press. */
const DOUBLE = 500;

/** How far the steps are, which one is open, the keys, and what a screen reader needs. The same for every design. */
export function useSteps({ items, value, defaultValue = 0, onChange, selected, defaultSelected, onSelect, labels }: StepsProps) {
  const id = useId();
  const [ownValue, setOwnValue] = useState(defaultValue);
  const done = Math.max(0, Math.min(value ?? ownValue, items.length));
  /** The step that is now. When all are done, the last one. */
  const current = Math.min(done, items.length - 1);
  // Looking back ends when the steps move on
  const [looked, setLooked] = useState({ step: defaultSelected, at: done });
  const wanted = selected ?? (looked.at === done ? looked.step : undefined);
  const found = items.findIndex((item) => item.value === wanted);
  const open = found < 0 || found > current ? current : found;
  const words = { ...defaultLabels, ...labels };
  const pressed = useRef<{ at: number; button?: Element }>({ at: -DOUBLE });

  function show(index: number) {
    const step = items[index]?.value;
    if (step === undefined || index === open || index > current) return;
    setLooked({ step, at: done });
    onSelect?.(step);
  }

  function press(event: MouseEvent<HTMLElement>, action: StepAction) {
    if (action.disabled) return;
    pressed.current = { at: event.timeStamp, button: action.onClick ? undefined : event.currentTarget };
    if (action.onClick) return action.onClick();
    setOwnValue(done + 1);
    onChange?.(done + 1);
  }

  // The button has gone with its step, so the keyboard goes on at the next one
  useEffect(() => {
    const { button } = pressed.current;
    if (!button) return;
    pressed.current.button = undefined;
    const at = document.activeElement;
    if (!at || at === document.body || at === button) document.getElementById(`${id}-head-${current}`)?.focus({ preventScroll: true });
  }, [done, id, current]);

  // Another button can land under the same pointer, so a double press must not do two steps
  const stopDouble = (event: MouseEvent) => {
    if (event.detail < 1 || event.timeStamp - pressed.current.at >= DOUBLE) return;
    event.preventDefault();
    event.stopPropagation();
  };

  function onKeyDown(event: KeyboardEvent, index: number) {
    const steps: Record<string, number> = { ArrowUp: index - 1, ArrowLeft: index - 1, ArrowDown: index + 1, ArrowRight: index + 1, Home: 0, End: current };
    const next = steps[event.key];
    if (next === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    document.getElementById(`${id}-head-${Math.max(0, Math.min(next, current))}`)?.focus();
  }

  /** What a step is called and what it says about itself when `count` steps are done. */
  function describe(index: number, count = done) {
    const { label, doneLabel = label, detail = '', error } = items[index]!;
    if (index < count) return { state: 'done' as const, name: doneLabel, fact: detail };
    if (index > count) return { state: 'todo' as const, name: label, fact: words.todo };
    return error ? { state: 'error' as const, name: label, fact: words.failed } : { state: 'now' as const, name: label, fact: words.now };
  }

  return {
    id,
    done,
    open,
    words,
    show,
    describe,
    listProps: { onClickCapture: stopDouble, onMouseDownCapture: stopDouble },
    headProps: (index: number) => ({
      type: 'button' as const,
      id: `${id}-head-${index}`,
      disabled: index > done,
      'aria-expanded': index === open,
      'aria-controls': `${id}-body-${index}`,
      'aria-current': index === done ? ('step' as const) : undefined,
      onClick: () => show(index),
      onKeyDown: (event: KeyboardEvent) => onKeyDown(event, index),
    }),
    bodyProps: (index: number) => ({
      id: `${id}-body-${index}`,
      role: 'region',
      'aria-labelledby': `${id}-head-${index}`,
    }),
    actionProps: (action: StepAction) => ({
      type: 'button' as const,
      'aria-disabled': action.disabled,
      onClick: (event: MouseEvent<HTMLElement>) => press(event, action),
    }),
  };
}

export type Steps = ReturnType<typeof useSteps>;

export function Head({ steps: { id, done, words }, title, total }: { steps: Steps; title: string; total: number }) {
  return (
    <header className="steps-top">
      <h3 id={id}>{title}</h3>
      <p role="status">{total > 0 && words.progress(done, total)}</p>
    </header>
  );
}

/** What stands in a step. `set` may set the words of the message in its own way. */
export function Body({ steps, item, index, set = (message) => message }: { steps: Steps; item: StepItem; index: number; set?: (message: string) => ReactNode }) {
  const isNow = index === steps.done;
  const { action, content } = item;
  const message = (isNow && item.error) || item.message;
  return (
    <>
      <div className="steps-text">
        {message && <p className="steps-message">{set(message)}</p>}
        {content && <div className="steps-content">{content}</div>}
      </div>
      {action && (
        <button className="steps-action" data-hidden={!isNow || undefined} {...steps.actionProps(action)}>
          {action.icon && (
            <span className="steps-action-icon" aria-hidden="true">
              {action.icon}
            </span>
          )}
          <span className="steps-action-label">{action.label}</span>
        </button>
      )}
    </>
  );
}
