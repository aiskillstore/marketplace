'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { Body, defaultLabels, Head, Icon, useAccordion } from './shared';
import type { AccordionProps } from './shared';
import './everyday.css';

/** The markup of Soft, Sheet and Two-tone. They differ only in their styles, `look` is the class name. */
export function EverydayAccordion({ look, ...props }: AccordionProps & { look: string }) {
  const { title, note, items, labels } = props;
  const { id, open, headProps, bodyProps } = useAccordion(props);
  const list = useSteadyHeight();

  return (
    <section className={`accordion-everyday ${look}`} aria-labelledby={id}>
      <Head id={id} title={title} note={note} />
      {items.length === 0 && <p className="accordion-none">{labels?.empty ?? defaultLabels.empty}</p>}
      <div ref={list} className="accordion-list">
        {items.map((item, index) => {
          const { value, label, detail, state, message, rows, content, action } = item;
          const isShort = message !== undefined && !rows && !content && !action;
          return (
            <div key={value} className="accordion-item" data-open={index === open || undefined}>
              <h4>
                <button className="accordion-head" {...headProps(index)}>
                  <span className="accordion-label">{label}</span>
                  <span className="accordion-detail">
                    {detail && <span>{detail}</span>}
                    {state === 'done' && <Icon className="accordion-tick" path="M5 12.5l4.5 4.5L19 7.5" />}
                    <Icon className="accordion-arrow" path="M6 9l6 6 6-6" />
                  </span>
                </button>
              </h4>
              <div className="accordion-fold">
                <div className="accordion-body" data-short={isShort || undefined} {...bodyProps(index)}>
                  <Body item={item} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** A server has no layout to measure. */
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Every section gets the height of the longest one, so the card keeps its height and nothing below it moves. */
function useSteadyHeight() {
  const list = useRef<HTMLDivElement>(null);

  const measure = () => {
    if (!list.current?.offsetWidth) return;
    list.current.style.setProperty('--room', '0px');
    const heights = [...list.current.querySelectorAll<HTMLElement>(':scope > * > .accordion-fold > .accordion-body')].map((body) => body.offsetHeight);
    list.current.style.setProperty('--room', `${Math.max(0, ...heights)}px`);
  };

  // The texts may change with every render
  useBeforePaint(measure);

  useEffect(() => {
    if (!list.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(list.current);
    return () => observer.disconnect();
  }, []);

  return list;
}
