const ICONS = {
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  tick: 'M5 12.5l4.5 4.5L19 7.5',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
};

export const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);
