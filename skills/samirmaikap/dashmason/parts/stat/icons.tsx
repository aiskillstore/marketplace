/* The icons of the demo, drawn by us. Use them or bring your own: any icon that takes its colour from `currentColor` fits. */

const line = (path: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>
);

/** A line with a light tint inside the shape. */
const tinted = (shape: string, path: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={shape} fill="currentColor" fillOpacity="0.2" />
    <path d={path} />
  </svg>
);

export const lineIcons = {
  money: line('M12 3v18M16.5 7.5C16 6 14.3 5.3 12 5.3c-2.6 0-4.3 1.2-4.3 3.1 0 4.4 9 2.5 9 7.1 0 2-1.9 3.2-4.7 3.2-2.5 0-4.3-1-4.7-2.7'),
  bag: line('M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1'),
  average: line('M4 20h16M7 16v-4M12 16V7M17 16v-6'),
  back: line('M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6'),
  bed: line('M4 19V6M4 16h16v3M20 16v-2a3 3 0 0 0-3-3H4M8 11V8.5h3V11'),
  key: line('M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8M11 12l8-8M15.5 7.5 18 10'),
  people: line('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 0 1 0 6M18 14.5c2 .8 3 2.8 3 5.5'),
  leave: line('M13 4H6v16h7M10 12h11M17 8l4 4-4 4'),
  card: line('M3.5 6.5h17v11h-17zM3.5 10.5h17M7 14.5h3'),
};

export const tintedIcons: typeof lineIcons = {
  money: tinted('M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18Z', 'M14.9 9.3c-.5-1-1.6-1.6-2.9-1.6-1.7 0-2.9.8-2.9 2.1 0 3 5.9 1.5 5.9 4.5 0 1.3-1.3 2.1-3 2.1-1.5 0-2.6-.6-3.1-1.7M12 6v12'),
  bag: tinted('M5.3 8h13.4l1.1 10.9a1.9 1.9 0 0 1-1.9 2.1H6.1a1.9 1.9 0 0 1-1.9-2.1z', 'M8.7 11V7a3.3 3.3 0 0 1 6.6 0v4'),
  average: tinted('M5.5 3.5h13v17.2l-2.2-1.7-2.1 1.7-2.2-1.7-2.2 1.7-2.1-1.7-2.2 1.7z', 'M9 8.3h6M9 12.3h4'),
  back: tinted('M0 0', 'M4.2 9.5h10.6a5 5 0 0 1 0 10H9.5M8.7 5 4.2 9.5l4.5 4.5'),
  bed: tinted('M3.5 11.5h14a3 3 0 0 1 3 3V17h-17z', 'M3.5 6v14M20.5 17v3M7.5 11.5V8.3h3.8v3.2'),
  key: tinted('M8 11.3a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 1 0 0-8.4Z', 'm11 12.5 8.3-8.3M15.3 8.2l2.9 2.9'),
  people: tinted('M9 4.2a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 1 0 0-7.2ZM2.8 20c0-3.5 2.6-5.8 6.2-5.8s6.2 2.3 6.2 5.8z', 'M16 4.7a3.6 3.6 0 0 1 0 6.4M18.2 14.8c2 .8 3 2.7 3 5.2'),
  leave: tinted('M13 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H13z', 'M10.5 12H21M17.3 8.3 21 12l-3.7 3.7'),
  card: tinted('M5 6h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 6Z', 'M3.5 10.3h17M7 14.5h3'),
};
