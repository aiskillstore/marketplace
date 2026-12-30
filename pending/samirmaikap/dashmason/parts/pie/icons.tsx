/* The icons of the demo, drawn by us. Use them or bring your own: any icon that takes its colour from `currentColor` fits. */

const icon = (path: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>
);

export const icons = {
  bag: icon('M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1'),
  truck: icon('M3 6h11v10H3zM14 10h4l3 3v3h-7M7.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4'),
  people: icon('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 0 1 0 6M18 14.5c2 .8 3 2.8 3 5.5'),
  heart: icon('M12 20C5 15.5 3.5 12 3.5 9a4.3 4.3 0 0 1 8.5-1.2A4.3 4.3 0 0 1 20.5 9c0 3-1.5 6.5-8.5 11z'),
  stall: icon('M4 9l1.5-5h13L20 9M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9M5.5 12.5V20h13v-7.5'),
  bed: icon('M4 19V6M4 16h16v3M20 16v-2a3 3 0 0 0-3-3H4M8 11V8.5h3V11'),
  key: icon('M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8M11 12l8-8M15.5 7.5 18 10'),
  card: icon('M3.5 6.5h17v11h-17zM3.5 10.5h17M7 14.5h3'),
};
