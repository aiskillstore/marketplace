import type { CSSProperties, ReactNode } from 'react';
import { onCircle, round, slicePath } from './geometry';
import { Card, List, mark, Title, usePie } from './shared';
import type { Part, PieProps } from './shared';
import './everyday.css';

type Look = {
  className: string;
  inner: number;
  outer: number;
  gap: number;
  corner: number;
  /** One line of the list. */
  line: (part: Part) => ReactNode;
};

/** The card that Soft, Sheet and Two-tone share: the drawing, and a list of all parts beside or under it. */
export function EverydayPie({ look, ...props }: PieProps & { look: Look }) {
  const { className, inner, outer, line } = look;
  // Without a hole there is no room for the total in the middle. It stands at the top, and the largest part comes forward
  const pie = usePie(props, !inner);
  const { shown, total, whole, period } = pie;
  const figure = shown?.percent ?? total;
  return (
    <Card pie={pie} className={`pie-everyday ${className}`}>
      <div className="pie-head">
        <Title pie={pie} />
        <p>{[period, inner ? '' : total].filter(Boolean).join(', ')}</p>
      </div>
      <div className="pie-body">
        <div className="pie-round">
          <svg className="pie-drawing" viewBox="-120 -120 240 240" aria-hidden="true">
            {pie.drawn.map((part) => {
              const { path, line } = slicePath(part, look);
              const [x, y] = onCircle((part.from + part.to) / 2, 9);
              const style = { strokeWidth: line, '--x': `${round(x)}px`, '--y': `${round(y)}px` } as CSSProperties;
              return <path key={part.label} {...mark(pie, part)} fillRule="evenodd" style={style} d={path} />;
            })}
            {!pie.drawn.length && <circle className="pie-none" r={inner ? (inner + outer) / 2 : outer / 2} style={{ strokeWidth: inner ? outer - inner : outer }} />}
          </svg>
          {inner > 0 && (
            <div className="pie-middle">
              <p className="pie-figure" style={{ '--length': figure.length } as CSSProperties}>
                {figure}
              </p>
              <p className="pie-name pie-words">{shown?.label ?? whole}</p>
            </div>
          )}
        </div>
        <List pie={pie} className="pie-list">
          {line}
        </List>
      </div>
    </Card>
  );
}

export const Icon = ({ part }: { part: Part }) => (
  <span className="pie-icon" aria-hidden="true">
    {part.icon}
  </span>
);

/** Icon, name with amount, and the share at the right. */
export const plainLine = (part: Part) => (
  <>
    <Icon part={part} />
    <span className="pie-label">
      {part.label}
      <span className="pie-amount">{part.amount}</span>
    </span>
    <b className="pie-percent">{part.percent}</b>
  </>
);
