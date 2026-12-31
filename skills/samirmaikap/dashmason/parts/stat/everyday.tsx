import type { CSSProperties } from 'react';
import { columnsOf, createWords, itemsOrEmpty, knownEntries, longestFigure, readItem, round } from './shared';
import type { Reading, StatItem, StatProps, Words } from './shared';

/** The row that Soft, Sheet and Two-tone share. `look` begins every class name, and the stylesheet of the design does the rest. */
export function EverydayRow({ look, ...props }: StatProps & { look: string }) {
  const words = createWords(props);
  const cards = itemsOrEmpty(props.items, words).map((item) => ({ item, reading: readItem(item, words) }));
  const columns = columnsOf(cards.length);

  return (
    <div className={look}>
      <ul
        className={`${look}-row`}
        role="list"
        aria-label={words.label}
        data-columns={columns}
        style={{ '--columns': columns, '--length': longestFigure(cards.map(({ reading }) => reading)) } as CSSProperties}
      >
        {cards.map(({ item, reading }, index) => (
          <li key={index} className={`${look}-card`} data-state={reading.state}>
            <div className={`${look}-head`}>
              {item.icon && (
                <span className={`${look}-icon`} aria-hidden="true">
                  {item.icon}
                </span>
              )}
              {item.href ? (
                <a className={`${look}-name`} href={item.href}>
                  {item.label}
                </a>
              ) : (
                <span className={`${look}-name`}>{item.label}</span>
              )}
            </div>
            <div className={`${look}-body`}>
              <p className={`${look}-figure`} data-number={reading.isNumber}>
                {reading.figure}
              </p>
              {reading.text && (
                <p className={`${look}-change`}>
                  {reading.mark && <Mark name={reading.mark} />}
                  <span>{reading.text}</span>
                  {reading.state === 'attention' && <span className={`${look}-hidden`}>. {words.labels.attention}</span>}
                </p>
              )}
              <Chart look={look} item={item} reading={reading} words={words} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const MARKS = {
  up: 'M6 18 18 6M9 6h9v9',
  down: 'm6 6 12 12M18 9v9H9',
  same: 'M5 12h14',
  ok: 'm5 12.5 4.5 4.5L19 7.5',
  alert: 'M12 5v8M12 18v.01',
};

function Mark({ name }: { name: keyof typeof MARKS }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={MARKS[name]} />
    </svg>
  );
}

type ChartProps = { look: string; item: StatItem; reading: Reading; words: Words };

const WIDTH = 240;
const HEIGHT = 76;
/** The space between two bars, as a part of the width of a bar. */
const GAP = 5 / 12;

function Chart({ look, item, reading, words }: ChartProps) {
  const { chart, history } = reading;
  if (!chart) return null;
  if (chart === 'target') return <TargetBar look={look} item={item} words={words} />;

  const known = knownEntries(history);
  const values = known.map(({ value }) => value);
  const lowest = Math.min(0, ...values);
  const range = Math.max(0, ...values) - lowest || 1;
  const y = (value: number) => round(HEIGHT - ((value - lowest) / range) * (HEIGHT - 12));
  const summary = known.map(({ value, index }) => `${words.date(index, history.length)} ${words.value(value, item)}`.trim());

  return (
    <svg className={`${look}-chart`} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${item.label}: ${summary.join(', ')}`}>
      {chart === 'bars' ? <Bars look={look} history={history} y={y} /> : <Line look={look} history={history} y={y} filled={chart === 'area'} />}
    </svg>
  );
}

type DrawingProps = { look: string; history: Reading['history']; y: (value: number) => number };

function Bars({ look, history, y }: DrawingProps) {
  // A short history keeps the bars of a full week and stands at the right.
  const places = Math.max(history.length, 7);
  const width = (WIDTH - 12) / (places + (places - 1) * GAP);
  const step = width * (1 + GAP);

  return (
    <>
      {knownEntries(history).map(({ value, index }) => {
        const height = value > 0 ? HEIGHT - y(value) : 3;
        return (
          <rect
            key={index}
            className={index === history.length - 1 ? `${look}-bar ${look}-bar-now` : `${look}-bar`}
            x={round(6 + (places - history.length + index) * step)}
            y={round(HEIGHT - height)}
            width={round(width)}
            height={round(height)}
            rx={round(value > 0 ? Math.min(6, width / 2) : 1.5)}
          />
        );
      })}
    </>
  );
}

function Line({ look, history, y, filled }: DrawingProps & { filled: boolean }) {
  const x = (index: number) => round(10 + (index * (WIDTH - 20)) / (history.length - 1));
  const points = knownEntries(history).map(({ value, index }) => ({ x: x(index), y: y(value), index }));
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;

  const line = points.reduce((path, point, index) => {
    const before = points[index - 1];
    if (!before) return `M${point.x} ${point.y}`;
    const middle = round((before.x + point.x) / 2);
    return `${path}C${middle} ${before.y} ${middle} ${point.y} ${point.x} ${point.y}`;
  }, '');
  const right = round(Math.min(8, HEIGHT - last.y));
  const left = round(Math.min(8, HEIGHT - first.y));

  return (
    <>
      {filled && <path className={`${look}-area`} d={`${line}V${HEIGHT - right}q0 ${right} ${-right} ${right}H${first.x + left}q${-left} 0 ${-left} ${-left}Z`} />}
      <path className={`${look}-line`} d={line} />
      {last.index === history.length - 1 && <circle className={`${look}-dot`} cx={last.x} cy={Math.min(last.y, HEIGHT - 8)} r="6" />}
    </>
  );
}

/** A bar that is full at the target. Past the target the bar is as long as the figure, and a line stands where the target is. */
function TargetBar({ look, item, words }: Omit<ChartProps, 'reading'>) {
  const target = item.target ?? 0;
  const value = Math.max(0, item.value ?? 0);
  const full = Math.max(value, target) || 1;
  const percent = (part: number) => `${round((part / full) * 100)}%`;

  return (
    <div className={`${look}-chart ${look}-target`} aria-hidden="true">
      <div className={`${look}-scale`}>
        <span>{words.value(0, { ...item, digits: 0 })}</span>
        <span style={{ right: `min(${percent(full - target)}, 60%)` }}>{words.value(target, item)}</span>
      </div>
      <div className={`${look}-track`}>
        <div className={`${look}-reached`} style={{ width: percent(value) }} />
        {value > target && <div className={`${look}-goal`} style={{ left: percent(target) }} />}
      </div>
    </div>
  );
}
