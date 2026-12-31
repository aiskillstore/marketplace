'use client';

import type { CSSProperties } from 'react';
import { datesOf, roleOf } from './data';
import type { ProgressProps, Reading } from './data';
import { Card, Retry, useProgress } from './shared';
import type { Progress } from './shared';
import './everyday.css';

/** The list that Soft, Sheet and Two-tone share: the first job large, the others in a row each. */
export function JobList({ look, ...props }: ProgressProps & { look: string }) {
  const progress = useProgress(props);
  return (
    <Card progress={progress} look={`everyday progress-${look}`} title={props.title}>
      <ul className="progress-list" role="list">
        {progress.jobs.map((job) => (
          <Job key={job.item.label} progress={progress} job={job} />
        ))}
      </ul>
    </Card>
  );
}

function Job({ progress, job }: { progress: Progress; job: Reading }) {
  const { item, state } = job;
  const isMain = job.index === 0;
  const isBad = state === 'stopped' || state === 'over';
  const kind = [isMain && 'is-main', isBad && 'is-bad', state === 'done' && 'is-done'].filter(Boolean).join(' ');
  return (
    <li className={`progress-job ${kind}`}>
      <div className="progress-name">{item.label}</div>
      <div className="progress-body">
        {isMain ? (
          <p className="progress-figure">
            <span>
              <b>{job.figure}</b>
              {job.of}
            </span>
            {job.restLine && <span className="progress-left">{job.restLine}</span>}
          </p>
        ) : (
          <p className="progress-count">
            {(isBad || state === 'done') && <Mark isBad={isBad} />}
            {job.count}
          </p>
        )}
        <Bar job={job} />
        <Notes progress={progress} job={job} isMain={isMain} />
      </div>
    </li>
  );
}

/** What is done, what is in hand and what is left. For a measure the bar goes on past the limit, and what is over it stands behind the limit. */
function Bar({ job }: { job: Reading }) {
  const { state, isMeasure, item } = job;
  let [done, front] = [job.done, state === 'stopped' ? job.done : job.front];
  if (isMeasure) {
    const scale = Math.max(1.5 * item.limit!, item.value);
    [done, front] = [Math.min(item.value, item.limit!), item.value].map((amount) => Math.max(0, amount / scale)) as [number, number];
  }
  const kind = [state === 'counting' && 'is-counting', isMeasure && 'is-measure', front === 0 && state !== 'counting' && 'is-empty', done >= 1 && 'is-full'];
  return (
    <div
      className={['progress-bar', ...kind].filter(Boolean).join(' ')}
      style={{ '--done': `${+(done * 100).toFixed(3)}%`, '--front': `${+(front * 100).toFixed(3)}%` } as CSSProperties}
      tabIndex={-1}
      {...roleOf(job)}
    >
      <span className="progress-rest" />
      {(front > done || state === 'counting') && <span className="progress-active" />}
      {done > 0 && <span className="progress-done" />}
    </div>
  );
}

function Notes({ progress, job, isMain }: { progress: Progress; job: Reading; isMain: boolean }) {
  const { item, state, against } = job;
  if (state === 'stopped') {
    return (
      <div className="progress-notes">
        <span>{item.error}</span>
        <Retry progress={progress} job={job} />
      </div>
    );
  }
  const active = isMain && job.active;
  const dates = datesOf(job);
  if (!against && !active && !dates) return null;
  return (
    <div className="progress-notes">
      {against && <span>{against}</span>}
      {active && <span className="progress-now">{active}</span>}
      {dates && <span>{dates}</span>}
    </div>
  );
}

/** A tick for a job that is done, a warning for one that stopped or is over its limit. */
const Mark = ({ isBad }: { isBad: boolean }) => (
  <svg className="progress-mark" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d={isBad ? 'M12 6.5v6.5M12 17.3h.01' : 'm7.5 12.5 3 3 6-6.5'} />
  </svg>
);
