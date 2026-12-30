import { useMemo, useState } from 'react';
import type { CSSProperties, MouseEvent, PointerEvent } from 'react';
import type { Year } from './data';
import { calmCurve, clamp, lineAlong, spread, tidy, widthOf } from './drawing';
import type { Point } from './drawing';
import { Card, Choice, useChoices, useLineYear, useWidth } from './shared';
import type { LineYearChart, LineYearProps } from './shared';
import './everyday.css';

/** The drawing is 1200 wide, 100 for each month. */
const MONTH = 100;
const YEAR = 12 * MONTH;
const HEIGHT = 180;
/** Free space over the highest point. */
const TOP = 14;
/** A height in the drawing. In a narrow card the drawing is less high. */
const percent = (y: number) => `${tidy((y / HEIGHT) * 100)}%`;
const centreOf = (place: number) => (place + 0.5) * MONTH;

/** The card that Soft, Sheet and Two-tone share: the chosen time in front, and under it a chart that stands on its four buttons. */
export function EverydayYear({ className, ...props }: LineYearProps & { className: string }) {
  const chart = useLineYear(props, 3);
  const { id, title, labels, known, values, before, names, quarters, chosen, numbers, compare, write, monthName, open } = chart;
  const [pointed, point] = useState<number>();
  const [width, box] = useWidth(300);
  const group = useChoices(chart);
  const isEmpty = !known.length;

  const quarter = quarters[chosen]!;
  const place = pointed === undefined ? undefined : clamp(pointed, known[0] ?? 0, known.at(-1) ?? 0);
  const front =
    place === undefined
      ? { when: quarter.long, value: quarter.value, ...compare(quarter.value, quarter.before, quarter.isOpen) }
      : { when: monthName(place), value: values[place]!, ...compare(values[place]!, before?.[place], place === open) };

  // The longest words hold their room, so nothing jumps while you point
  const longest = useMemo(() => {
    const amounts = [...quarters.map(({ value }) => value), ...values].map(write);
    const sentences = [...quarters.map(({ value, before, isOpen }) => compare(value, before, isOpen)), ...values.map((value, i) => compare(value, before?.[i], i === open))];
    const widest = (texts: string[]) => texts.reduce((a, b) => (widthOf(b, 14) > widthOf(a, 14) ? b : a), '');
    return { amount: widest(amounts), sentence: widest(sentences.map(({ sentence, trend }) => (trend ? `– – ${sentence}` : sentence))) };
  }, [quarters]);

  // The sums in full, if there is room for all of them, else shorter and shorter
  const isNarrow = width < 480;
  const room = width / 4 - (isNarrow ? 16 : 36);
  const sums = quarters.flatMap(({ value }) => (value === null ? [] : [value]));
  const brief = [numbers.value, numbers.brief, numbers.rough].find((write) => sums.every((sum) => widthOf(write(sum), isNarrow ? 15 : 17, true) <= room)) ?? numbers.bare;

  return (
    <Card chart={chart} className={`line-year-everyday ${className}`}>
      <header className="line-year-top">
        <h3 id={id}>{title}</h3>
        {!isEmpty && (
          <p>
            <span>
              <i />
              {names[0]}
            </span>
            {before && (
              <span className="is-before">
                <i />
                {names[1]}
              </span>
            )}
          </p>
        )}
      </header>
      <div className="line-year-front">
        <span className="line-year-icon">
          <Calendar />
        </span>
        <div>
          {!isEmpty && <span className="line-year-when">{front.when}</span>}
          <b style={{ '--length': (isEmpty ? labels.empty : longest.amount).length } as CSSProperties}>{isEmpty ? labels.empty : write(front.value)}</b>
          {(isEmpty || longest.sentence) && (
            <span className="line-year-sentence" data-longest={isEmpty ? undefined : longest.sentence}>
              <span>
                {front.trend !== 0 && <Arrow up={front.trend > 0} />}
                {isEmpty ? labels.wait : front.sentence}
              </span>
            </span>
          )}
        </div>
      </div>
      <div className="line-year-year" ref={box}>
        <div className="line-year-columns" {...(!isEmpty && group)}>
          {quarters.map(({ index, name, value, before, isOpen, long }) => {
            const words = (
              <>
                <span className="line-year-ground" />
                <span className="line-year-name">
                  <span>
                    {name[0]} <span>{name[1]}</span>
                  </span>
                  <b>{value === null ? '–' : brief(value)}</b>
                </span>
              </>
            );
            if (isEmpty)
              return (
                <div key={index} className="line-year-column">
                  {words}
                </div>
              );
            const label = [long, write(value), compare(value, before, isOpen).sentence].filter(Boolean).join(', ');
            return (
              <Choice key={index} chart={chart} choice={index} className="line-year-column" label={label}>
                {words}
              </Choice>
            );
          })}
        </div>
        {!isEmpty && <Plot chart={chart} pointed={place} point={point} />}
      </div>
    </Card>
  );
}

/** Both years on one scale that begins at zero. The months are one slider, so the keys, the focus and touch are those of the browser. */
function Plot({ chart, pointed, point }: { chart: LineYearChart; pointed?: number; point: (place?: number) => void }) {
  const { known, chosen, choose, values, before, short, open, labels, monthName, write, compare } = chart;
  const { zero, yOf, area, main, pale, other } = useMemo(() => draw(chart), [chart.quarters]);
  const [first, last] = [known[0]!, known.at(-1)!];
  const at = pointed ?? last;
  const isOn = (quarter: number) => (quarter === chosen ? ' is-on' : '');
  const placeAt = ({ currentTarget, clientX }: PointerEvent | MouseEvent) => {
    const { left, width } = currentTarget.getBoundingClientRect();
    return clamp(Math.floor(((clientX - left) / (width || 1)) * 12), 0, 11);
  };
  const dots = [
    { value: before?.[at], className: 'is-before' },
    { value: values[at], className: 'is-main' },
  ];

  return (
    <div
      className="line-year-plot"
      style={{ '--x': `${tidy(centreOf(at) / (YEAR / 100))}%` } as CSSProperties}
      onPointerMove={(event) => point(placeAt(event))}
      onPointerLeave={({ currentTarget }) => !currentTarget.querySelector(':focus-visible') && point(undefined)}
    >
      <i className="line-year-zero" style={{ top: percent(zero) }} />
      <svg viewBox={`0 0 ${YEAR} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
        <path className="line-year-area" d={area} />
        {other.map(({ quarter, path }) => (
          <path key={quarter} className={`line-year-line is-before${isOn(quarter)}`} d={path} />
        ))}
        {main && <path className="line-year-line" d={main} />}
        {pale && <path className={`line-year-line is-pale${isOn(Math.floor(open / 3))}`} d={pale} />}
      </svg>
      {pointed !== undefined && (
        <>
          <i className="line-year-guide" />
          {dots.map(({ value, className }) => value != null && <i key={className} className={`line-year-dot ${className}`} style={{ top: percent(yOf(value)) }} />)}
          <span className="line-year-tag" aria-hidden="true">
            {short[at]}
          </span>
        </>
      )}
      <input
        type="range"
        min={first}
        max={last}
        value={at}
        aria-label={labels.time}
        aria-valuetext={[monthName(at), write(values[at]!), compare(values[at]!, before?.[at], at === open).sentence].filter(Boolean).join(', ')}
        onChange={({ target }) => point(Number(target.value))}
        onFocus={({ target }) => target.matches(':focus-visible') && point(at)}
        onBlur={() => point(undefined)}
        onClick={(event) => event.detail && choose(Math.floor(placeAt(event) / 3))}
      />
    </div>
  );
}

function draw({ values, before, known, open }: Year) {
  const all = [...values, ...(before ?? [])].filter((value) => value !== null);
  const [low, high] = [Math.min(0, ...all), Math.max(0, ...all)];
  // Below zero the line needs a little room under its lowest point
  const scale = (HEIGHT - TOP - (low ? 6 : 0)) / (high - low || 1);
  const yOf = (value: number) => (high === low ? HEIGHT : TOP + (high - value) * scale);
  const pointsOf = (line: (number | null)[]) => line.flatMap((value, place): Point[] => (value === null ? [] : [[centreOf(place), yOf(value)]]));

  const main = calmCurve(pointsOf(values));
  const [from, to] = [centreOf(known[0]!), centreOf(known.at(-1)!)];
  const zero = yOf(0);
  // The month that is not over begins halfway after the one before
  const cut = !known.includes(open) ? YEAR : open === known[0] ? 0 : open * MONTH;

  // The year before in four pieces, so that the one in the chosen column can have a colour of its own
  const others = pointsOf(before ?? []);
  const old = others.length ? calmCurve(others) : undefined;
  const other = [0, 1, 2, 3].flatMap((quarter) => {
    const [a, b] = [Math.max(others[0]?.[0] ?? YEAR, quarter * 3 * MONTH), Math.min(others.at(-1)?.[0] ?? 0, (quarter + 1) * 3 * MONTH)];
    return old && a <= b ? [{ quarter, path: lineAlong(old, a, b, 5) }] : [];
  });
  return {
    zero,
    yOf,
    area: to > from ? `M${from} ${zero}L${spread(from, to, 5).map((x) => `${x} ${main(x).toFixed(2)}`).join('L')}L${to} ${zero}Z` : '',
    main: cut > from && lineAlong(main, from, Math.min(to, cut), 5),
    pale: cut <= to && lineAlong(main, Math.max(from, cut), to, 5),
    other,
  };
}

const Calendar = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4" />
  </svg>
);

const Arrow = ({ up }: { up: boolean }) => (
  <svg className="line-year-arrow" viewBox="0 0 24 24" aria-hidden="true">
    <path d={up ? 'M6 18L18 6M9 6h9v9' : 'M6 6l12 12M18 9v9H9'} />
  </svg>
);
