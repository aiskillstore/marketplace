'use client';

import { useMemo, useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { readPlan } from './data';
import type { Task, TimePlanProps } from './data';
import './shared.css';

export type { TimePlanLabels, TimePlanProps, TimePlanTask } from './data';

/** What all designs share: the plan as numbers and words, and which task is pressed. */
export function useTimePlan(props: TimePlanProps) {
  const { title, tasks, today, locale, labels, selected, defaultSelected = null, onSelect } = props;
  const plan = useMemo(() => readPlan({ title, tasks, today, locale, labels }), [title, tasks, today, locale, labels]);
  const [own, setOwn] = useState(defaultSelected);
  const id = selected === undefined ? own : selected;
  const kept = plan.tasks.find((task) => task.id === id);

  const keep = (task?: Task) => {
    const next = task?.id ?? null;
    setOwn(next);
    onSelect?.(next);
  };
  /** The task an event belongs to, in the drawing or in a list. */
  const taskAt = (target: EventTarget) => plan.tasks[Number((target as Element).closest('[data-task]')?.getAttribute('data-task') ?? -1)];
  const events = {
    onClick({ target }: MouseEvent) {
      const task = taskAt(target);
      if (task) keep(task === kept ? undefined : task);
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.key === 'Escape' && kept) keep();
      else walk(event);
    },
  };
  return { ...plan, plan, kept, taskAt, events };
}

export type TimePlan = ReturnType<typeof useTimePlan>;

/** The arrow keys, Home and End go from task to task. After the last one comes the first. */
function walk(event: KeyboardEvent<HTMLElement>) {
  const buttons = [...event.currentTarget.querySelectorAll('button')];
  const at = buttons.findIndex((button) => button === event.target);
  const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: -1 }[event.key];
  if (at < 0 || next === undefined) return;
  event.preventDefault();
  buttons.at(next % buttons.length)?.focus({ preventScroll: true });
}
