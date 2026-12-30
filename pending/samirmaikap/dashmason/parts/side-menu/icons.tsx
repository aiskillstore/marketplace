/* The icons of the demo, drawn by us. Use them or bring your own: any icon that takes its colour from `currentColor` fits. */

const draw = (path: string, strokeWidth: number) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>
);

/** For the six designs that are one shape with the page. */
export const lineIcons = {
  home: draw('M4 11l8-6.5 8 6.5M6 9.5V20h12V9.5', 1.9),
  orders: draw('M6 3.8h12v16.4l-3-2-3 2-3-2-3 2zM9.5 8.5h5M9.5 12.5h5', 1.9),
  products: draw('M4.2 5.7a1.5 1.5 0 0 1 1.5-1.5h5.6l8.6 8.6-7.1 7.1-8.6-8.6zM8.4 8.4h.01', 1.9),
  people: draw('M6 9a3 3 0 1 0 6 0a3 3 0 1 0-6 0M3.5 19c.8-3.2 3-4.8 5.5-4.8s4.7 1.6 5.5 4.8M15.5 6.5a3 3 0 0 1 0 5.6M17.5 14.5c1.6.6 2.6 2.1 3 4.5', 1.9),
  stock: draw('M8.4 4.2h7.2v7.2H8.4zM4.4 12.6h7.2v7.2H4.4zM12.4 12.6h7.2v7.2h-7.2z', 1.9),
  percent: draw('M18 6L6 18M5.5 8a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M13.5 16a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0', 1.9),
  chart: draw('M5 19v-7M10 19V6M15 19v-5M20 19V9', 1.9),
  card: draw('M5.5 6h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM3.5 10h17M15.5 14.5h2', 1.9),
  settings: draw('M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0', 1.9),
  calendar: draw('M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4', 1.9),
  mail: draw('M3.5 6h17v12h-17zM4 7l8 6 8-6', 1.9),
  file: draw('M6 3h8l4 4v14H6zM14 3v4h4', 1.9),
};

/** For Soft, Sheet and Two-tone, where they are smaller. */
export const boldIcons: typeof lineIcons = {
  home: draw('M4 11l8-7 8 7v9h-5v-6H9v6H4z', 2),
  orders: draw('M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1', 2),
  products: draw('M4 4h8l8 8-8 8-8-8zM8.5 8.5v.01', 2),
  people: draw('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 0 1 0 6M18 14.5c2 .8 3 2.8 3 5.5', 2),
  stock: draw('M12 3l8 4.2v9.6L12 21l-8-4.2V7.2zM4 7.2l8 4.3 8-4.3M12 11.5V21', 2),
  percent: draw('M18 6L6 18M5.5 8a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M13.5 16a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0', 2),
  chart: draw('M4 20h16M7 16v-4M12 16V7M17 16v-6', 2),
  card: draw('M3.5 6.5h17v11h-17zM3.5 10.5h17M7 14.5h3', 2),
  settings: draw('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1', 2),
  calendar: draw('M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4', 2),
  mail: draw('M3.5 6h17v12h-17zM4 7l8 6 8-6', 2),
  file: draw('M6 3h8l4 4v14H6zM14 3v4h4', 2),
};
