'use client';

import { useState } from 'react';
import type { CSSProperties, FocusEvent, KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from 'react';
import { sentence } from './data';
import type { Task, TimePlanProps, Words } from './data';
import { CalendarIcon, ClockIcon, TickIcon } from './icons';
import { useTimePlan } from './shared';
import type { TimePlan } from './shared';
import './everyday.css';

type Look = {
  className: string;
  /** The start of a row: the icon of its state, and its name over how far it is. */
  row: (icon: ReactNode, text: ReactNode) => ReactNode;
  /** What stands on the line of today. */
  chip: (today: string, date: string) => ReactNode;
};

const icons = { done: <TickIcon />, running: <ClockIcon />, waiting: <CalendarIcon /> };

/** The narrowest scale of days, in pixels, on a narrow card, on a wide one, and on one from 900px. A long word in the names takes from it. */
const roomOf = (word: number) => {
  const more = clamp(word - 134, 0, 98);
  return { narrow: 183 - clamp(word * 0.94 - 102, 0, 44), wide: 316 - more, huge: 616 - more };
};
const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/** About how many pixels a short text of 14px takes. Signs of East Asia are twice as wide. */
const widthOf = (text: string) => [...text].reduce((width, sign) => width + (sign > '\u2e7f' ? 14 : 7), 0);

/** About how wide the longest word of all names is. */
const longestWord = (tasks: Task[]) => Math.ceil(Math.max(0, ...tasks.flatMap(({ name }) => name.split(/[\s-]+/)).map(widthOf)) * 1.27);

/** One scale of days for all rows. */
function scaleOf({ tasks, length, today }: TimePlan) {
  // A moment at the very end needs room, and so does today in a late plan
  const hasLateMoment = tasks.some(({ from, to }) => from === to && from > length * 0.92);
  const all = today >= length ? today + 3 : hasLateMoment ? length * 1.08 : length;
  // From date to date: so far that there are never many more than seven
  const step = [1, 2, 7, 14, 28, 91, 182, 364].find((days) => all / days <= 60 / 7) ?? Math.ceil(all / 7 / 364) * 364;
  const place = (day: number) => `${((day / all) * 100).toFixed(2)}%`;
  return { all, step, place };
}

type Scale = ReturnType<typeof scaleOf>;

/** The card that Soft, Sheet and Two-tone share: what counts now, and a row for every task. */
export function EverydayTimePlan(props: TimePlanProps & { look: Look }) {
  const { look, title } = props;
  const plan = useTimePlan(props);
  const { tasks, kept, taskAt, events, words } = plan;
  const [pointed, setPointed] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const find = (id?: string) => tasks.find((task) => task.id === id);
  const shown = find(pointed) ?? find(focused) ?? kept;
  const scale = scaleOf(plan);
  const word = longestWord(tasks);
  const hasTasks = tasks.length > 0;
  const hasToday = hasTasks && plan.today >= 0;

  const letGo = () => {
    setPointed(undefined);
    setFocused(undefined);
  };
  const handlers = {
    onClick(event: MouseEvent) {
      // After a press the card shows what is kept, also under the pointer
      if (taskAt(event.target)) letGo();
      events.onClick(event);
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.key === 'Escape') letGo();
      events.onKeyDown(event);
    },
    onPointerOver: ({ target }: PointerEvent) => setPointed(taskAt(target)?.id),
    onPointerLeave: () => setPointed(undefined),
    onFocus: ({ target }: FocusEvent) => setFocused(target.matches(':focus-visible') ? taskAt(target)?.id : undefined),
    onBlur: () => setFocused(undefined),
  };

  return (
    <section className={`time-plan time-plan-everyday ${look.className}`} aria-label={title} {...handlers}>
      <div className="time-plan-card" style={{ '--word': `${word}px` } as CSSProperties}>
        <h3 className="time-plan-title">{title}</h3>
        <Head words={shown?.words ?? words} all={[words, ...tasks.map((task) => task.words)]} />
        {hasToday && <Today plan={plan} scale={scale} chip={look.chip} />}
        <ul className="time-plan-list" role="list" aria-hidden={hasTasks ? undefined : true} style={{ '--step': scale.place(scale.step) } as CSSProperties}>
          {tasks.map((task) => {
            const isBack = shown && task !== shown && !shown.waitsFor.includes(task.index);
            return (
              <li key={task.id}>
                <button
                  type="button"
                  className={`time-plan-item is-${task.state}${task === shown ? ' is-on' : ''}${isBack ? ' is-back' : ''}`}
                  data-task={task.index}
                  aria-label={sentence(task.words)}
                  aria-pressed={task === kept}
                >
                  {look.row(
                    <span className="time-plan-icon" aria-hidden="true">
                      {icons[task.state]}
                    </span>,
                    <span className="time-plan-text">
                      <span className="time-plan-name">{task.name}</span>
                      <small className="time-plan-state">{task.progress}</small>
                    </span>,
                  )}
                  <span className="time-plan-value" aria-hidden="true">
                    <Way task={task} scale={scale} today={hasToday ? plan.today : undefined} />
                  </span>
                </button>
              </li>
            );
          })}
          {!hasTasks && <EmptyRows />}
        </ul>
        {hasTasks && <Days plan={plan} scale={scale} room={roomOf(word)} />}
      </div>
    </section>
  );
}

const Say = ({ words: { figure, lines } }: { words: Words }) => (
  <>
    <b className="time-plan-figure">{figure}</b>
    <span className="time-plan-line">{lines.join(', ')}</span>
  </>
);

/** Every text the head can show lies unseen in the same place, so the card is as high as the longest one and nothing jumps. */
const Head = ({ words, all }: { words: Words; all: Words[] }) => (
  <div className="time-plan-sum">
    {all.map((one, i) => (
      <div key={i} className="time-plan-room" aria-hidden="true">
        <Say words={one} />
      </div>
    ))}
    <div aria-live="polite">
      <Say words={words} />
    </div>
  </div>
);

/** The chip over the line of today. */
function Today({ plan: { today, dateOf, labels }, scale, chip }: { plan: TimePlan; scale: Scale; chip: Look['chip'] }) {
  const date = dateOf(today);
  // So far from both ends its middle has to stay
  const half = Math.max(56, widthOf(`${labels.today}, ${date}`) / 2 + 8);
  return (
    <div className="time-plan-top" aria-hidden="true">
      <span className="time-plan-chip" style={{ '--at': scale.place(today + 0.5), '--half': `${half}px` } as CSSProperties}>
        {chip(labels.today, date)}
      </span>
    </div>
  );
}

/** A task at its days, and the line of today. */
function Way({ task: { from, to, share, state }, scale: { place }, today }: { task: Task; scale: Scale; today?: number }) {
  return (
    <span className="time-plan-way">
      <span className={`time-plan-bar${from === to ? ' is-moment' : ''}`} style={{ '--at': place(from), '--long': place(to - from) } as CSSProperties}>
        {state === 'running' && <span className="time-plan-done" style={{ width: `${share}%` }} />}
      </span>
      {today !== undefined && <span className="time-plan-today" style={{ left: place(today + 0.5) }} />}
    </span>
  );
}

/** The dates under the scale. Where they would touch, only every second one stays, or every third. */
function Days({ plan: { dateOf }, scale: { all, step, place }, room }: { plan: TimePlan; scale: Scale; room: ReturnType<typeof roomOf> }) {
  const days = Array.from({ length: Math.ceil(all / step) }, (_, i) => i * step);
  const width = Math.max(...days.map((day) => widthOf(dateOf(day))));
  const everyNth = (room: number) => Math.ceil((width + 6) / ((step / all) * room));
  const every = Object.entries(room).map(([card, room]) => [card, everyNth(room)] as const);
  /** On which cards this date has no room. */
  const crowdedOn = (i: number) => every.flatMap(([card, nth]) => (i % nth ? [`is-crowded-${card}`] : [])).join(' ');
  // A date near the end would stick out of the card
  const last = Math.min(0.95, 1 - (width / 2 - 16) / room.narrow);
  return (
    <div className="time-plan-days" aria-hidden="true">
      {days.map(
        (day, i) =>
          day / all < last && (
            <span key={day} className={crowdedOn(i) || undefined} style={{ left: place(day) }}>
              {dateOf(day)}
            </span>
          ),
      )}
    </div>
  );
}

/** Without tasks three empty rows show where they will stand. */
const EmptyRows = () =>
  [0, 1, 2].map((row) => (
    <li key={row}>
      <div className="time-plan-item is-empty">
        <span className="time-plan-icon" />
        <span className="time-plan-label" />
        <span className="time-plan-value" />
      </div>
    </li>
  ));
