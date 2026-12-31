/* The icons of the demo, drawn by us. Use them or bring your own: any icon that takes its colour from `currentColor` fits. */

const line = (path: string) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);

export const icons = {
  card: line('M3.5 6.5h17v11h-17zM3.5 10.5h17M7 14.5h3'),
  box: line('M12 3l8 4.2v9.6L12 21l-8-4.2V7.2zM4 7.2l8 4.3 8-4.3M12 11.5V21'),
  web: line('M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M3 12h18M12 3c3 2.5 4 5.5 4 9s-1 6.5-4 9c-3-2.5-4-5.5-4-9s1-6.5 4-9'),
  bag: line('M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1'),
  mail: line('M3.5 6h17v12h-17zM4 7l8 6 8-6'),
  folder: line('M3.5 6h6l2 2.5h9V19h-17z'),
  back: line('M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6'),
  search: line('M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M15.5 15.5 20 20'),
  key: line('M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8M11 12l8-8M15.5 7.5 18 10'),
  bed: line('M4 19V6M4 16h16v3M20 16v-2a3 3 0 0 0-3-3H4M8 11V8.5h3V11'),
  cup: line('M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 9.5h1.5a2.5 2.5 0 0 1 0 5H16'),
  people: line('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 0 1 0 6M18 14.5c2 .8 3 2.8 3 5.5'),
  server: line('M4 5h16v6H4zM4 13h16v6H4zM7.5 8h.01M7.5 16h.01'),
};
