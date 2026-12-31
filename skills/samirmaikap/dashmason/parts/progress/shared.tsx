'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { readItem, wordsOf } from './data';
import type { ProgressProps, Reading } from './data';
import './shared.css';

export type { ProgressItem, ProgressLabels, ProgressProps } from './data';

/** The jobs in words and numbers, the button "Try again" and what a screen reader is told. */
export function useProgress(props: ProgressProps) {
  const id = useId();
  const words = wordsOf(props);
  const jobs = props.items.map((item, index) => readItem(item, index, props.locale, words));
  const [trying, setTrying] = useState<string[]>([]);
  const [news, setNews] = useState('');
  const pressed = useRef<{ label: string; bar: HTMLElement | null }>(null);

  const now = jobs.map(({ item: { label, error }, state }) => ({ label, error, state, isTrying: trying.includes(label) }));
  const before = useRef(now);
  useEffect(() => {
    const told = now.flatMap(({ label, error, state, isTrying }) => {
      const was = before.current.find((job) => job.label === label);
      if (!was || (was.state === state && !(was.isTrying && !isTrying))) return [];
      if (state === 'stopped') return [`${label}: ${words.stopped}. ${error}`];
      if (was.state === state) return [];
      return state === 'done' ? [`${label}: ${words.done}`] : was.state === 'stopped' ? [`${label}: ${words.moving}`] : [];
    });
    before.current = now;
    if (told.length) setNews(told.join('. '));
    // The button is gone when the job moves again. Its place on the keyboard goes to the bar
    const job = pressed.current;
    if (job && now.some(({ label, state }) => label === job.label && state !== 'stopped')) {
      if (document.activeElement === document.body) job.bar?.focus({ preventScroll: true });
      pressed.current = null;
    }
  });

  return {
    id,
    props,
    words,
    jobs,
    news,
    trying,
    async retry({ item, index }: Reading, event: MouseEvent<HTMLElement>) {
      const { label } = item;
      if (trying.includes(label)) return;
      pressed.current = { label, bar: event.currentTarget.closest('.progress-job')!.querySelector<HTMLElement>('[role]') };
      setTrying((all) => [...all, label]);
      setNews(`${label}: ${words.trying}`);
      try {
        await props.onRetry?.(item, index);
      } finally {
        setTrying((all) => all.filter((other) => other !== label));
      }
    },
  };
}

export type Progress = ReturnType<typeof useProgress>;

export function Card({ progress, look, title, children }: { progress: Progress; look: string; title?: string; children: ReactNode }) {
  const { id, props, words, jobs, news } = progress;
  return (
    <section className={`progress progress-${look}`} aria-labelledby={title && id}>
      <div className="progress-card">
        <header className="progress-head">
          {title && (
            <h3 id={id} className="progress-title">
              {title}
            </h3>
          )}
          {props.hint && <p className="progress-hint">{props.hint}</p>}
        </header>
        {jobs.length ? children : <p className="progress-empty">{words.empty}</p>}
        <p className="progress-news" role="status">
          {news}
        </p>
      </div>
    </section>
  );
}

export function Retry({ progress, job }: { progress: Progress; job: Reading }) {
  if (!progress.props.onRetry) return null;
  const isTrying = progress.trying.includes(job.item.label);
  const word = isTrying ? progress.words.trying : progress.words.retry;
  return (
    <button
      type="button"
      className="progress-retry"
      aria-label={`${word}, ${job.item.label}`}
      aria-disabled={isTrying || undefined}
      onClick={(event) => progress.retry(job, event)}
    >
      {word}
    </button>
  );
}
