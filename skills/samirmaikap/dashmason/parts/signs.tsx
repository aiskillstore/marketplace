/* What the example data shows as signs. Bring your own: any icon that takes its colour from `currentColor` fits. */

/** A sign from the lines of its drawing. `area` is filled with a light tint. Without `size` it is as large as its place. */
export const sign = (lines: string, area?: string, size?: number) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {area && <path d={area} fill="currentColor" fillOpacity="0.2" stroke="none" />}
    <path d={lines} />
  </svg>
);

/** Names and values below each other, for the room beside a calendar. */
export const facts = (items: Record<string, string>) => (
  <dl className="dashboard-facts">
    {Object.entries(items).map(([name, value]) => (
      <div key={name}>
        <dt>{name}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);
