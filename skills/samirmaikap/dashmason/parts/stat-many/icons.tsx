import type { ReactNode } from 'react';

const line = (path: string): ReactNode => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);

export const icons = {
  money: line('M12 3v18M16.5 7.5C16 6 14.3 5.3 12 5.3c-2.6 0-4.3 1.2-4.3 3.1 0 4.4 9 2.5 9 7.1 0 2-1.9 3.2-4.7 3.2-2.5 0-4.3-1-4.7-2.7'),
  bag: line('M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1'),
  card: line('M3.5 6.5h17v11h-17zM3.5 10.5h17M7 14.5h3'),
  people: line('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 0 1 0 6M18 14.5c2 .8 3 2.8 3 5.5'),
  chart: line('M4 20h16M7 16v-4M12 16V7M17 16v-6'),
  box: line('M12 3l8 4.2v9.6L12 21l-8-4.2V7.2zM4 7.2l8 4.3 8-4.3M12 11.5V21'),
  bell: line('M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10.5 21h3'),
  back: line('M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6'),
  person: line('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M5 20c0-3.5 3-6 7-6s7 2.5 7 6'),
  mail: line('M3.5 6h17v12h-17zM4 7l8 6 8-6'),
  key: line('M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8M11 12l8-8M15.5 7.5 18 10'),
  tick: line('M5 12.5l4.5 4.5L19 7.5'),
  minus: line('M5 12h14'),
  attention: line('M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0'),
};
