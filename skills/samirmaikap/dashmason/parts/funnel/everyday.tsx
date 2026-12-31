'use client';

import type { CSSProperties, FocusEvent, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import type { Step } from './data';
import { Sample, stepAfter } from './shared';
import type { Funnel } from './shared';
import './everyday.css';

/** The card of Soft, Sheet and Two-tone: the share in large above, and one button for each step below. */
export function Panel({ chart, className, children }: { chart: Funnel; className: string; children: (step: Step, i: number) => ReactNode }) {
  const { steps, chosen, home, worst, pick, title, empty } = chart;

  const onPointerLeave = ({ currentTarget }: PointerEvent<HTMLElement>) => {
    // The one that has the keys is read again
    const focused = [...currentTarget.querySelectorAll('button')].findIndex((button) => button === document.activeElement);
    pick(focused < 0 ? null : focused);
  };
  const onBlur = ({ currentTarget, relatedTarget }: FocusEvent<HTMLElement>) => {
    if (!currentTarget.contains(relatedTarget)) pick(null);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const buttons = [...event.currentTarget.querySelectorAll('button')];
    const from = buttons.findIndex((button) => button === event.target);
    const to = event.key === 'Escape' ? home : stepAfter(event.key, from, steps.length);
    if (to === undefined) return;
    event.preventDefault();
    buttons[to]!.focus();
  };

  return (
    <section ref={chart.setCard} className={`funnel funnel-everyday ${className}`} aria-label={title}>
      <div className="funnel-panel">
        <h3 className="funnel-title">{title}</h3>
        {steps.length > 0 && (
          // The sentences of all steps lie in one place, so the card keeps its height whichever is seen
          <div className="funnel-head">
            {steps.map(({ share, sentence, count }, i) => (
              <div key={i} className={i === chosen ? 'is-chosen' : undefined}>
                <p className="funnel-share">{share}</p>
                <p className="funnel-sentence">{sentence.map(([text, weight], k) => (weight === 700 ? <b key={k}>{text}</b> : text))}</p>
                <p className="funnel-count">{count}</p>
              </div>
            ))}
          </div>
        )}
        {steps.length ? (
          <div className="funnel-steps" role="group" aria-label={title} onPointerLeave={onPointerLeave} onBlur={onBlur} onKeyDown={onKeyDown}>
            {steps.map((step, i) => (
              <button
                key={i}
                type="button"
                className={`funnel-step${i === worst ? ' is-worst' : ''}${i === chosen ? ' is-chosen' : ''}`}
                style={{ '--size': step.size, '--gone': step.gone } as CSSProperties}
                aria-label={step.spoken}
                tabIndex={i === chosen ? 0 : -1}
                onPointerEnter={() => pick(i)}
                onFocus={() => pick(i)}
                onClick={() => pick(i)}
              >
                {children(step, i)}
              </button>
            ))}
          </div>
        ) : (
          <p className="funnel-count">{empty}</p>
        )}
      </div>
      <Sample />
    </section>
  );
}

/** The name of a step. In front it is bold and wider, so its bold twin holds the room, and no row grows when it is chosen. */
export const Name = ({ children }: { children: string }) => (
  <span className="funnel-name">
    <span>{children}</span>
    <span className="funnel-twin">{children}</span>
  </span>
);

/** How many leave after a step, on the line to the next one. */
export const Loss = ({ step: { isLast, tag } }: { step: Step }) => (isLast ? null : <span className="funnel-loss">{tag}</span>);
