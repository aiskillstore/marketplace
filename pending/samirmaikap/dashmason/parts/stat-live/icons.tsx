import type { ReactNode } from 'react';

const line = (path: string): ReactNode => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);

export const icons = {
  clock: line('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2'),
  people: line('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 0 1 0 6M18 14.5c2 .8 3 2.8 3 5.5'),
  bag: line('M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1'),
  key: line('M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8M11 12l8-8M15.5 7.5 18 10'),
  tick: line('M5 12.5l4.5 4.5L19 7.5'),
};
