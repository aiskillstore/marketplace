import './icons.css';
/* The signs of the main button and the person of the demo, drawn by us. Use them or bring your own: any sign that takes its colour from `currentColor` fits. */

const sign = (path: string, strokeWidth: number) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>
);

export const icons = {
  plus: sign('M4 12h16M12 4v16', 3.2),
  tick: sign('m4 12.5 5.5 5.5L20 6.5', 3),
};

/** A person, in place of a photo. */
export const person = (
  <svg className="demo-person" viewBox="-32 -32 64 64" preserveAspectRatio="xMidYMid slice">
    <g>
      <path className="demo-c5" d="M-15 14C-19-2-17-19 0-19S19-2 15 14Z" />
      <path className="demo-c4" d="M-25 40C-25 22-14 16 0 16S25 22 25 40Z" />
      <path className="demo-skin" d="M-5 8H5V17A5 5 0 0 1-5 17Z" />
      <ellipse className="demo-skin" cy="-1" rx="10.5" ry="12.5" />
      <path className="demo-c5" d="M-11.5-2C-10-12-2-13 3-13C2-8-5-4-11.5-2ZM11.5-1C11-8 7-12 2-13.5C6-16 13-13 11.5-1Z" />
    </g>
  </svg>
);
