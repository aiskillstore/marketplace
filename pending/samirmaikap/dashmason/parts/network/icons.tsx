/* The icons of the demo, drawn by us. Use them or bring your own: any icon that takes its colour from `currentColor` fits. */

const icon = (path: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>
);

export const icons = {
  bag: icon('M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1'),
  people: icon('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 0 1 0 6M18 14.5c2 .8 3 2.8 3 5.5'),
  stall: icon('M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-5h4v5'),
  star: icon('M12 4l2.5 5 5.5.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.5-.8z'),
  tag: icon('M4 4h8l8 8-8 8-8-8zM8.5 8.5v.01'),
  list: icon('M8 6h12M8 12h12M8 18h12M4 6v.01M4 12v.01M4 18v.01'),
  card: icon('M3.5 6.5h17v11h-17zM3.5 10.5h17M7 14.5h3'),
  box: icon('M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9'),
  printer: icon('M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z'),
  truck: icon('M3 6h11v10H3zM14 10h4l3 3v3h-7M7.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4'),
  phone: icon('M6 4h4l1.5 4-2 1.5a11 11 0 0 0 5 5l1.5-2 4 1.5v4a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-2'),
  globe: icon('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3c3 3 3.5 6 3.5 9s-.5 6-3.5 9c-3-3-3.5-6-3.5-9S9 6 12 3'),
  key: icon('M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8M11 12l8-8M16 7l3 3'),
  bell: icon('M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10.5 21h3'),
  code: icon('M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14'),
  mail: icon('M3.5 6h17v12h-17zM4 7l8 6 8-6'),
};
