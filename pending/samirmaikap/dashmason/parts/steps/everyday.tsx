'use client';

import type { CSSProperties } from 'react';
import { Body, Head, useSteps } from './shared';
import type { StepsProps } from './shared';
import './everyday.css';

/** The markup of Soft, Sheet and Two-tone. They differ only in their styles, `look` is the class name. */
export function EverydaySteps({ look, ...props }: StepsProps & { look: string }) {
  const { title, items } = props;
  const steps = useSteps(props);
  const { id, open, words, describe } = steps;

  return (
    <section className={`steps-everyday ${look}`} aria-labelledby={id}>
      <Head steps={steps} title={title} total={items.length} />
      {items.length === 0 && <p className="steps-none">{words.empty}</p>}
      <div className="steps-fit" style={{ '--count': items.length } as CSSProperties}>
        <ol className="steps-list" style={{ gridTemplateColumns: items.map(({ label }) => columnFor(label)).join(' ') }} {...steps.listProps}>
          {items.map((item, index) => {
            const { state, name, fact } = describe(index);
            return (
              <li key={item.value} className="steps-step" data-state={state} data-open={index === open || undefined}>
                <button className="steps-head" {...steps.headProps(index)}>
                  <span className="steps-icon" aria-hidden="true">
                    {state === 'done' ? <Sign path="M5 12.5l4.5 4.5L19 7.5" /> : state === 'error' ? <Sign path="M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0" /> : (item.icon ?? index + 1)}
                  </span>
                  <span className="steps-words">
                    <span className="steps-name">{name}</span> <span className="steps-fact">{fact || words.done}</span>
                    {state === 'done' && fact && <span className="steps-unseen"> {words.done}</span>}
                  </span>
                </button>
                <div className="steps-body" hidden={index !== open} {...steps.bodyProps(index)}>
                  <Body steps={steps} item={item} index={index} />
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/** Steps stand in equal columns. A name of more than eleven letters gets a little more room. */
const columnFor = (label: string) => `minmax(0, ${Math.min(1.5, Math.max(1, label.length / 11.5)).toFixed(2)}fr)`;

const Sign = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>
);
