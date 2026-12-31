'use client';

import type { CSSProperties } from 'react';
import { EmptyFrame } from './frame';
import { useEmpty } from './shared';
import type { EmptyProps } from './shared';
import './everyday.css';

type Props = EmptyProps & {
  look: string;
  /** The large number: how many are here, which is none, or how many the button brings back. */
  number?: 'here' | 'next';
};

/** The empty card that Soft, Sheet and Two-tone share. The stylesheet of the design does the rest. */
export function EverydayEmpty({ look, number, ...props }: Props) {
  const empty = useEmpty(props);
  const { message, hint, link, icon = <Sign name={link ? 'copy' : 'go'} /> } = props;
  return (
    <EmptyFrame look={`${look} empty-everyday`} empty={empty}>
      <div className="empty-everyday-block">
        {number === 'here' && <Large count={empty.number(empty.here.count)} />}
        <div className="empty-everyday-reason">
          <h4>{message}</h4>
          {hint && <p>{hint}</p>}
          {link && (
            <p className="empty-everyday-link" ref={empty.address}>
              {link.replace(/^https?:\/\//, '')}
            </p>
          )}
        </div>
        <div className="empty-everyday-way">
          {number === 'next' && empty.shows && <Large count={empty.number(empty.next.count)} unit={empty.unitOf(empty.next)} />}
          <button type="button" className="empty-button" onClick={empty.press}>
            <span className="empty-everyday-icon" aria-hidden="true">
              {empty.copy === 'copied' ? <Sign name="done" /> : icon}
            </span>
            <span className="empty-everyday-action">{empty.action}</span>
          </button>
        </div>
      </div>
    </EmptyFrame>
  );
}

const Large = ({ count, unit }: { count: string; unit?: string }) => (
  <p className="empty-everyday-number" aria-hidden={!unit} style={{ '--letters': count.length } as CSSProperties}>
    <b>{count}</b> {unit}
  </p>
);

const SIGNS = {
  go: 'm9 6 6 6-6 6',
  clear: 'm7 7 10 10M17 7 7 17',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  done: 'm5 12.5 4.5 4.5L19 7.5',
};

const Sign = ({ name }: { name: keyof typeof SIGNS }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={SIGNS[name]} />
  </svg>
);
