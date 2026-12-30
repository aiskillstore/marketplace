import { useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { capital, fill } from './data';
import type { Data, LineSeveralProps, Moment, Reading, Row } from './data';
import { widthOf } from './drawing';
import { Card, Choice, colourOf, inOrder, useChoices, useLineSeveral, useWidth } from './shared';
import type { LineSeveralChart } from './shared';
import './everyday.css';

/** The height of the drawing, as in everyday.css. */
const HEIGHT = 200;
/** An icon at the end of a line, with the space to the next one. */
const ICON = 27;

type Look = {
  className: string;
  /** The words of one series in the list. */
  line: (row: Row, reading: Reading) => ReactNode;
};

/** The card that Soft, Sheet and Two-tone share: the chosen series in front, all lines under it, and a list of all series beside or below. */
export function EverydayLines({ look, ...props }: LineSeveralProps & { look: Look }) {
  const chart = useLineSeveral(props);
  const { id, moments, rows, labels, chosen, say } = chart;
  const last = moments.length - 1;
  const [pointed, setPointed] = useState<number>();
  const at = Math.min(pointed ?? last, last);
  const range = [...new Set([moments[0]?.long, moments[last]?.long])];
  const choices = useChoices(chart);
  // The one that ends highest comes first, as in the drawing
  const listed = useMemo(() => [...rows].sort((a, b) => endOf(b) - endOf(a) || a.index - b.index), [rows]);
  const reading = chosen && say(chosen, at);
  // The longest words hold their room, so nothing jumps while you point
  const longest = useMemo(() => {
    const all = rows.flatMap((row) => moments.map((_, i) => say(row, i)));
    const widest = (texts: string[]) => texts.reduce((a, b) => (widthOf(b, 14) > widthOf(a, 14) ? b : a), '');
    return { value: widest(all.map(({ value }) => value)), sentence: widest(all.map(({ sentence }) => sentence)) };
  }, [rows, moments]);

  return (
    <Card chart={chart} className={`line-several-everyday ${look.className}`}>
      <header className="line-several-top">
        <h3 id={id}>{chart.title}</h3>
        {chosen && <p>{range.length > 1 ? fill(labels.range, { from: range[0]!, to: range[1]! }) : range[0]}</p>}
      </header>
      <div className="line-several-columns">
        <div className="line-several-main">
          <div className={`line-several-front ${chosen ? colourOf(chosen) : ''}`}>
            {chosen && <Icon row={chosen} />}
            {chosen && (
              <span className="line-several-label">
                <span title={chosen.name}>{chosen.name}</span>
                <span>, {moments[at]!.long}</span>
              </span>
            )}
            <b style={{ '--length': longest.value.length || 1 } as CSSProperties}>{reading ? reading.value : labels.empty}</b>
            <span className="line-several-sentence" data-longest={longest.sentence && `– – ${longest.sentence}`}>
              <span>
                {reading && reading.trend !== 0 && <Arrow up={reading.trend > 0} />}
                {reading ? capital(reading.sentence) : labels.wait}
              </span>
            </span>
          </div>
          <div className="line-several-box">{chosen && <Plot chart={chart} at={at} point={setPointed} />}</div>
        </div>
        <div className="line-several-rows" {...choices}>
          {listed.map((row) => (
            <Choice key={row.name} chart={chart} row={row} at={at < 0 ? undefined : at} className="line-several-row">
              {look.line(row, say(row, at))}
            </Choice>
          ))}
        </div>
      </div>
    </Card>
  );
}

const endOf = ({ known, last }: Row) => (known.length ? last : -Infinity);

/** All lines on one scale. The months are one slider, so the keys, the focus and touch are those of the browser. */
function Plot({ chart, at, point }: { chart: LineSeveralChart; at: number; point: (at?: number) => void }) {
  const { rows, moments, numbers, labels, chosen, choose, say } = chart;
  const [width, setPlot] = useWidth(200);
  const plot = useRef<HTMLDivElement | null>(null);
  const { lines, ends, rules, low, xOf, yOf } = useMemo(() => draw(chart), [rows, moments]);
  const ticks = useMemo(() => pickTicks(moments, xOf, width), [moments, xOf, width]);
  const last = moments.length - 1;
  const gutter = Math.ceil(Math.max(0, ...rules.map(({ value }) => widthOf(numbers.scale(value), 13)))) + 4;
  const hasIcons = ends.length <= HEIGHT / ICON;
  const placeOf = (i: number) => ({ '--x': `${xOf(i)}%` }) as CSSProperties;

  /** The closest moment to a place on the screen. */
  const momentAt = (clientX: number) => {
    const { left, width } = plot.current!.getBoundingClientRect();
    const x = ((clientX - left) / (width || 1)) * 100;
    return moments.reduce((best, _, i) => (Math.abs(xOf(i) - x) < Math.abs(xOf(best) - x) ? i : best), 0);
  };
  const chooseClosest = (clientY: number) => {
    const y = clientY - plot.current!.getBoundingClientRect().top;
    const near = lines.filter(({ row }) => row.values[at] !== null).map(({ row }) => ({ row, far: Math.abs(yOf(row.values[at]!) - y) }));
    choose(near.sort((a, b) => a.far - b.far)[0]?.row);
  };

  return (
    <div
      className="line-several-plot"
      ref={(element) => {
        plot.current = element;
        setPlot(element);
      }}
      style={{ ...placeOf(at), '--gutter': `${gutter}px`, '--word': `${widthOf(moments[at]!.short, 14, true)}px` } as CSSProperties}
      onPointerMove={({ clientX }) => point(momentAt(clientX))}
      onPointerLeave={({ currentTarget }) => !currentTarget.querySelector(':focus-visible') && point(undefined)}
    >
      {rules.map(({ value, y }) => (
        <i key={value} className={`line-several-rule${value === 0 && low < 0 ? ' is-zero' : ''}`} style={{ top: y }}>
          {(value !== 0 || low < 0) && <span>{numbers.scale(value)}</span>}
        </i>
      ))}
      <i className="line-several-guide" />
      <svg viewBox={`0 0 100 ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
        {inOrder(lines, chosen).map(({ row, path }) => (
          <path key={row.name} className={`line-several-line ${colourOf(row)}${row === chosen ? ' is-on' : ''}`} d={path} />
        ))}
      </svg>
      {hasIcons && (
        <svg className="line-several-ties" viewBox={`0 0 16 ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
          {ends.map(({ row, from, y }) => (
            <path key={row.name} className={`line-several-line ${colourOf(row)}${row === chosen ? ' is-on' : ''}`} d={`M0 ${from}C8 ${from} 8 ${y} 16 ${y}`} />
          ))}
        </svg>
      )}
      {hasIcons &&
        ends.map(({ row, y }) => (
          <span key={row.name} className={`line-several-end ${colourOf(row)}${row === chosen ? ' is-on' : ''}`} style={{ top: y }} aria-hidden="true" onClick={() => choose(row)}>
            <Icon row={row} />
          </span>
        ))}
      {lines.map(
        ({ row }) => row.values[at] !== null && <i key={row.name} className={`line-several-dot ${colourOf(row)}${row === chosen ? ' is-on' : ''}`} style={{ top: yOf(row.values[at]!) }} />,
      )}
      <div className="line-several-ticks" aria-hidden="true">
        {moments.map(({ time, short }, i) => {
          const isNear = (Math.abs(xOf(i) - xOf(at)) * width) / 100 < (widthOf(short, 14) + widthOf(moments[at]!.short, 14)) / 2 + 12;
          return (i === at || (ticks.has(i) && !isNear)) && (
            <span key={time} className={i === at ? 'is-on' : undefined} style={placeOf(i)}>
              {short}
            </span>
          );
        })}
      </div>
      <input
        type="range"
        min={0}
        max={last}
        value={at}
        aria-label={labels.time}
        aria-valuetext={`${moments[at]!.long}: ${rows.map((row) => `${row.name} ${say(row, at).value}`).join(', ')}`}
        onChange={({ target }) => point(Number(target.value))}
        onBlur={() => point(undefined)}
        onClick={({ clientY, detail }) => detail && chooseClosest(clientY)}
      />
    </div>
  );
}

export const Icon = ({ row }: { row: Row }) => (
  <span className="line-several-icon" aria-hidden="true">
    {row.icon ?? [...row.name][0]?.toUpperCase()}
  </span>
);

const Arrow = ({ up }: { up: boolean }) => (
  <svg className="line-several-arrow" viewBox="0 0 24 24" aria-hidden="true">
    <path d={up ? 'M6 18L18 6M9 6h9v9' : 'M6 6l12 12M18 9v9H9'} />
  </svg>
);

/** Name with amount, and the growth at the right. */
export const plainLine = (row: Row, { value, brief, growth }: Reading) => (
  <>
    <Icon row={row} />
    <span className="line-several-label">
      <span title={row.name}>{row.name}</span>
      <span className="line-several-amount">{value.length > 11 ? brief : value}</span>
    </span>
    <b>{growth}</b>
  </>
);

/** The next round number above a value. */
function roundUp(value: number): number {
  if (value <= 0) return 0;
  const size = 10 ** Math.floor(Math.log10(value));
  return ([1, 1.2, 1.6, 2, 3, 4, 5, 6, 8].find((step) => step * size >= value) ?? 10) * size;
}

/** The lines on a scale that always holds zero, and where the icon of each one stands. x counts in percent, y in pixels. */
function draw({ rows, moments, values }: Data) {
  const [low, high] = [-roundUp(-Math.min(0, ...values)), roundUp(Math.max(0, ...values))];
  const isFlat = low === high;
  const yOf = (value: number) => (isFlat ? HEIGHT : ((high - value) / (high - low)) * HEIGHT);
  const span = moments.at(-1)?.step ?? 0;
  const xOf = (i: number) => (span ? ((moments[i]?.step ?? 0) / span) * 100 : 100);
  const lines = rows.filter(({ known }) => known.length).map((row) => ({ row, path: roundLine(row.known.map((i) => [xOf(i), yOf(row.values[i]!)])) }));

  // Icons that would touch step apart. The line goes on to where its icon stands
  const ends = lines.map(({ row }) => ({ row, from: yOf(row.last), y: yOf(row.last) })).sort((a, b) => a.from - b.from || a.row.index - b.row.index);
  ends.forEach((end, i) => i && (end.y = Math.max(end.y, ends[i - 1]!.y + ICON)));
  ends.reduceRight((floor, end) => (end.y = Math.min(end.y, floor)) - ICON, HEIGHT);

  const marks = isFlat ? [0] : low ? (high ? [high, 0, low] : [0, low / 2, low]) : [high, high / 2, 0];
  return { lines, ends, low, xOf, yOf, rules: marks.map((value) => ({ value, y: yOf(value) })).filter(({ value, y }) => !value || Math.abs(y - yOf(0)) > 16) };
}

/** A round line that never swings above or below its points. */
function roundLine(points: [x: number, y: number][]): string {
  const climbs = points.slice(1).map(([x, y], i) => (y - points[i]![1]) / (x - points[i]![0]));
  const slopes = points.map((_, i) => {
    const [before, after] = [climbs[i - 1], climbs[i]];
    if (before === undefined || after === undefined) return before ?? after ?? 0;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  const [x, y] = points[0]!;
  // One number alone is a round spot
  if (points.length === 1) return `M${x} ${y}h.01`;
  return points.slice(1).reduce((path, [x, y], i) => {
    const [fromX, fromY] = points[i]!;
    const third = (x - fromX) / 3;
    return `${path}C${fromX + third} ${fromY + slopes[i]! * third} ${x - third} ${y - slopes[i + 1]! * third} ${x} ${y}`;
  }, `M${x} ${y}`);
}

/** The times that are written: every one, or every second, third and so on, so that they never touch. */
function pickTicks(moments: Moment[], xOf: (i: number) => number, width: number): Set<number> {
  const room = Math.max(...moments.map(({ short }) => short.length)) * 8 + 16;
  const fits = (step: number) => {
    const chosen = moments.map((_, i) => i).filter((i) => i % step === 0);
    return chosen.slice(1).every((i, k) => ((xOf(i) - xOf(chosen[k]!)) / 100) * width >= room);
  };
  let step = 1;
  while (step < moments.length && !fits(step)) step++;
  return new Set(moments.map((_, i) => i).filter((i) => i % step === 0));
}
