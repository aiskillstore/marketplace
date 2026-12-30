'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { ComponentType, CSSProperties, KeyboardEvent, PointerEvent, ReactNode, RefObject } from 'react';
import { columnsOf, createWords, itemsOrEmpty, knownEntries, longestFigure, readItem, round } from './shared';
import type { Reading, StatItem, StatLayer, StatProps, Words } from './shared';
import './charts.css';

export type Size = { width: number; height: number };
/** The entry and the layer that somebody points at. */
type Spot = { index: number; layer: number };

/** What a design gets to draw one card. */
export type DrawingProps = {
  item: StatItem;
  reading: Reading;
  words: Words;
  size: Size;
  index: number;
  count: number;
  open: boolean;
  /** Given when the design shows the parts of a total. */
  layers?: StatLayer[];
  spot: Spot | null;
};

type ChartRowProps = StatProps & {
  /** The class name of the design. */
  look: string;
  /** The colours of each card, in order. After the last one they begin again. */
  grounds: ('deep' | 'sky' | 'ice' | 'ink' | 'card')[];
  /** The size of a card in a row of 1100 px. The server draws with it, the browser measures. */
  assumed: (index: number) => Size;
  Drawing: ComponentType<DrawingProps>;
  /** The drawing shows the icon itself. */
  iconInDrawing?: boolean;
  /** Where the design draws the parts of a total. Without it a total is drawn as one. */
  placeOf?: (size: Size, history: Reading['history'], layers: StatLayer[]) => Place;
  /** Figures of one group take the size that the longest of them needs. */
  group?: (index: number) => number;
  /** The figure that lies open. All others are buttons that open themselves. */
  open?: number;
  onOpen?: (index: number) => void;
  /** Something that stands between this card and the next. */
  between?: (index: number) => ReactNode;
};

/** A card narrower than this has no room for a drawing. */
const NARROWEST = 100;

/** The row that all designs with a drawing share. The design says how a card is drawn, and its stylesheet where it stands. */
export function ChartRow({ look, grounds, assumed, Drawing, iconInDrawing, placeOf, group = () => 0, open, onOpen, between, ...props }: ChartRowProps) {
  const words = createWords(props);
  const cards = itemsOrEmpty(props.items, words).map((item, index) => ({ item, reading: readItem(item, words), group: group(index) }));
  const longest = (among: typeof cards) => longestFigure(among.map(({ reading }) => reading));

  // A card that was opened is a new element, so it has to be given the focus that its button had.
  const row = useRef<HTMLUListElement>(null);
  const pressed = useRef(false);
  useEffect(() => {
    if (pressed.current) row.current?.querySelector<HTMLElement>('[data-open] > .stat-charts-card')?.focus();
    pressed.current = false;
  }, [open]);

  return (
    <div className={`stat-charts ${look}`}>
      <ul ref={row} className="stat-charts-row" role="list" aria-label={words.label} style={{ '--count': cards.length, '--columns': columnsOf(cards.length), '--longest': longest(cards) } as CSSProperties}>
        {cards.map((card, index) => (
          <Card
            key={index}
            {...card}
            index={index}
            count={cards.length}
            words={words}
            ground={card.reading.state === 'error' ? 'off' : grounds[index % grounds.length]}
            longest={longest(cards.filter((other) => other.group === card.group))}
            assumed={assumed(index)}
            Drawing={Drawing}
            iconInDrawing={iconInDrawing}
            placeOf={placeOf}
            open={index === open}
            onOpen={
              onOpen && index !== open
                ? () => {
                    pressed.current = true;
                    onOpen(index);
                  }
                : undefined
            }
          >
            {between?.(index)}
          </Card>
        ))}
      </ul>
    </div>
  );
}

type CardProps = Pick<DrawingProps, 'item' | 'reading' | 'words' | 'index' | 'count' | 'open'> &
  Pick<ChartRowProps, 'Drawing' | 'iconInDrawing' | 'placeOf'> & {
    ground?: string;
    longest: number;
    assumed: Size;
    onOpen?: () => void;
    children: ReactNode;
  };

function Card({ item, reading, words, index, count, ground, longest, assumed, Drawing, iconInDrawing, placeOf, open, onOpen, children }: CardProps) {
  const element = useRef<HTMLLIElement>(null);
  const size = useSize(element, assumed);
  const [spot, setSpot] = useState<Spot | null>(null);

  const { history } = reading;
  const last = history.length - 1;
  const layers = reading.chart === 'area' && placeOf && !onOpen ? item.layers : undefined;
  const area = layers && placeOf && { layers, count: history.length, width: size.width, ...areaOf(placeOf(size, history, layers), history) };
  const amounts = layers?.map((layer) => `${layer.label} ${words.value(layer.history[last] ?? 0, item)}`).join(', ');

  const content = (
    <>
      <Drawing item={item} reading={reading} words={words} size={size} index={index} count={count} open={open} layers={layers} spot={spot} />
      {item.icon && !iconInDrawing && (
        <span className="stat-charts-icon" aria-hidden="true">
          {item.icon}
        </span>
      )}
      <span className="stat-charts-words">
        <span className="stat-charts-name" title={item.label}>
          <span>{item.label}</span>
          {(item.href || onOpen) && <Arrow />}
        </span>{' '}
        <span className="stat-charts-figure" data-number={reading.isNumber}>
          {reading.figure}
        </span>{' '}
        {reading.text && (
          <span className="stat-charts-change">
            {reading.mark && <Mark name={reading.mark} />}
            <span>{reading.text}</span>
          </span>
        )}
      </span>
    </>
  );
  const card = { className: 'stat-charts-card', ...(area && pointing(area, spot, setSpot)) };

  return (
    <li ref={element} className="stat-charts-item" data-ground={ground} data-state={reading.state} data-chart={reading.chart} data-open={open || undefined} style={{ '--index': index, '--group': longest } as CSSProperties}>
      {onOpen ? (
        <button type="button" aria-expanded={false} onClick={onOpen} {...card}>
          {content}
        </button>
      ) : item.href ? (
        <a href={item.href} {...card}>
          {content}
        </a>
      ) : (
        <div {...((layers || open) && { tabIndex: layers ? 0 : -1, role: 'group', 'aria-label': item.label })} {...card}>
          {content}
        </div>
      )}
      {area && (
        <>
          <p className="stat-charts-hidden">{`${words.date(last, last + 1)} ${amounts}`.trim()}</p>
          <div role="status">{spot && <LayerNote item={item} words={words} area={area} spot={spot} />}</div>
        </>
      )}
      {children}
    </li>
  );
}

/** The figure that lies open. The row remembers it, or you steer it with `selected`. */
export function useSelected({ items, selected, defaultSelected = 0, onSelect }: StatProps) {
  const [own, setOwn] = useState(defaultSelected);
  const select = (index: number) => {
    setOwn(index);
    onSelect?.(index);
  };
  return [Math.max(0, Math.min(selected ?? own, items.length - 1)), select] as const;
}

/* ---- Pointing at a layer: with the mouse, or with the arrow keys and Escape ---- */

type LayeredArea = ReturnType<typeof areaOf> & { layers: StatLayer[]; count: number; width: number };

function pointing(area: LayeredArea, spot: Spot | null, setSpot: (spot: Spot | null) => void) {
  const { layers } = area;
  const last = { index: area.count - 1, layer: layers.length - 1 };
  const between = (value: number, highest: number) => Math.min(Math.max(value, 0), highest);

  return {
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const box = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      const index = between(Math.round((x - area.x(0)) / area.step), last.index);
      const layer = x < area.left ? -1 : layers.findIndex((_, at) => area.y(sumBelow(layers, at, index)) <= y);
      setSpot(layer < 0 ? null : { index, layer });
    },
    onPointerLeave: () => setSpot(null),
    onBlur: () => setSpot(null),
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.key === 'Escape') return setSpot(null);
      const [right, up] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, -1], ArrowUp: [0, 1] }[event.key] ?? [];
      if (right === undefined || up === undefined) return;
      event.preventDefault();
      // The first press lands on the newest entry.
      if (!spot) return setSpot({ index: last.index, layer: event.key === 'ArrowDown' ? last.layer : 0 });
      setSpot({ index: between(spot.index + right, last.index), layer: between(spot.layer + up, last.layer) });
    },
  };
}

function LayerNote({ item, words, area, spot }: { item: StatItem; words: Words; area: LayeredArea; spot: Spot }) {
  const layer = area.layers[spot.layer];
  if (!layer) return null;
  const across = round((area.x(spot.index) / area.width) * 100);
  const date = words.date(spot.index, area.count);

  return (
    // Moved back by its own share of the way, the note stays inside the card at both ends.
    <div className="stat-charts-note" style={{ left: `${across}%`, top: area.y(sumBelow(area.layers, spot.layer, spot.index)), translate: `${-across}% calc(-100% - 12px)` }}>
      {date ? `${layer.label}, ${date}` : layer.label} <strong>{words.value(layer.history[spot.index] ?? 0, item)}</strong>
    </div>
  );
}

/** The amount of one layer together with all the layers below it. */
function sumBelow(layers: StatLayer[], layer: number, index: number) {
  return layers.slice(0, layer + 1).reduce((sum, { history }) => sum + (history[index] ?? 0), 0);
}

/* ---- The drawings ---- */

export function Canvas({ size, children }: { size: Size; children: ReactNode }) {
  const id = useId();
  return (
    <svg className="stat-charts-drawing" viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none" style={{ '--over': `url(#${id})` } as CSSProperties} aria-hidden="true">
      {children}
      {/* An SVG filter, because Safari leaves out what CSS does to a part of a drawing. It stands last, because every second bar is counted */}
      <filter id={id} x="-20%" y="-20%" width="140%" height="140%" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
        <feDropShadow className="stat-charts-shade" dx="0" dy="2" stdDeviation="6" />
      </filter>
    </svg>
  );
}

type Point = { x: number; y: number };
/** Where an area stands: its two ends, its first and its last entry, its floor, and how high its highest entry rises. */
export type Place = { left: number; right: number; first: number; last: number; floor: number; rise: number };

/** Both the drawing of an area and the mouse need to know where an entry stands and how high an amount is. */
function areaOf({ left, first, last, floor, rise }: Place, history: Reading['history']) {
  const step = (last - first) / Math.max(1, history.length - 1);
  const top = highest(history);
  return {
    left,
    step,
    x: (index: number) => round(first + index * step),
    y: (value: number) => round(floor - (value / top) * rise),
  };
}

type AreaProps = Partial<Pick<DrawingProps, 'layers' | 'spot'>> & {
  history: Reading['history'];
  place: Place;
  /** Writes the dates on the floor. */
  words?: Words;
  /** The distance from the floor to the marks of a zero and of a missing entry. Default: 12, or above the dates. */
  lift?: number;
  dot?: number;
};

export function Area({ history, place, layers, spot, words, lift, dot = 9 }: AreaProps) {
  const { left, right, floor } = place;
  const area = areaOf(place, history);
  const known = knownEntries(history);
  const at = (value: number, index: number) => ({ x: area.x(index), y: area.y(value) });
  const total = known.map(({ value, index }) => at(value, index));
  const newest = known[known.length - 1];
  const names = namesOf(history, words);
  const low = floor - (lift ?? (names.some(Boolean) ? 38 : 12));

  const outline = (points: Point[]) => {
    const first = points[0];
    const last = points[points.length - 1];
    return first && last ? `M${left} ${first.y + 2}L${first.x} ${first.y}${smooth(points)}L${right} ${last.y}` : '';
  };
  const body = (points: Point[]) => `${outline(points)}V${floor}H${left}Z`;

  return (
    <>
      {layers ? (
        layers
          .map((_, layer) => (
            <path
              key={layer}
              className="stat-charts-layer"
              data-shade={(layer % 5) + 1}
              data-on={spot?.layer === layer || undefined}
              d={body(known.map(({ index }) => at(sumBelow(layers, layer, index), index)))}
            />
          ))
          .reverse()
      ) : (
        <>
          <path className="stat-charts-rim" d={body(total)} />
          <path className="stat-charts-body" d={body(total.map(({ x, y }) => ({ x, y: Math.min(floor, y + 8) })))} />
        </>
      )}
      <path className="stat-charts-ridge" d={outline(total)} />
      <Gaps history={history} x={area.x} y={low} />
      {dot > 0 && newest?.index === history.length - 1 && <circle className="stat-charts-dot" cx={area.x(newest.index)} cy={Math.min(area.y(newest.value), low)} r={dot} />}
      <Dates names={names} step={area.step} x={area.x} y={() => floor - 14} on={() => (layers ? 'layer' : 'body')} />
    </>
  );
}

/** Where the bars stand. A short history keeps the bars of a full week and stands at the right. */
export function barsOf(history: Reading['history'], left: number, width: number, gap = 4) {
  const places = Math.max(history.length, 7);
  // In a very long history the gaps get thinner together with the bars.
  const between = Math.min(places > 14 ? gap / 2 : gap, width / places / 2.2);
  const thick = (width - between * (places - 1)) / places;
  return { left, right: left + width, thick, step: thick + between, x: (index: number) => left + width - (history.length - 1 - index) * (thick + between) - thick / 2 };
}

type BarsProps = Pick<AreaProps, 'history' | 'words' | 'lift'> & {
  bars: ReturnType<typeof barsOf>;
  floor: number;
  rise: number;
  radius?: number;
};

export function Bars({ history, bars: { left, right, thick, step, x }, floor, rise, radius = 11, words, lift = 12 }: BarsProps) {
  const top = highest(history);
  const heights = history.map((value) => Math.max(0, ((value ?? 0) / top) * rise));
  const isLow = (index: number) => (heights[index] ?? 0) < 28;

  return (
    <>
      {knownEntries(history).map(({ index }) => {
        const now = index === history.length - 1;
        const height = heights[index] ?? 0;
        const y = floor - height;
        if (!height) return <circle key={index} className={now ? 'stat-charts-dot' : 'stat-charts-gap'} cx={round(x(index))} cy={floor - lift} r={now ? 7 : 3.5} />;
        return (
          <g key={index} className={now ? 'stat-charts-bar stat-charts-bar-now' : 'stat-charts-bar'}>
            <path d={column(x(index) - thick / 2, y, thick, height, radius)} />
            {now && <circle className="stat-charts-spot" cx={round(x(index))} cy={round(y + Math.min(thick, height) / 2)} r={round(Math.min(8, thick * 0.28))} />}
          </g>
        );
      })}
      <Gaps history={history} x={x} y={floor - lift} />
      <Dates
        names={namesOf(history, words)}
        step={step}
        x={x}
        left={left}
        right={right}
        y={(index) => floor - (isLow(index) ? Math.max(18, heights[index] ?? 0) + 9 : 14)}
        on={(index) => (isLow(index) ? 'ground' : index === history.length - 1 ? 'bar-now' : 'bar')}
      />
    </>
  );
}

type LineProps = Pick<AreaProps, 'history' | 'words' | 'lift' | 'dot'> & {
  /** The first and the last entry. */
  first: number;
  last: number;
  top: number;
  rise: number;
  floor: number;
  thickness?: number;
};

/** A line shows only the upper end of its scale, or a change of 2% would be flat. Nothing is filled below it, so nobody reads its height as an amount. */
export function Line({ history, first, last, top, rise, floor, thickness = 11, words, lift, dot = 9 }: LineProps) {
  const points = linePoints(history, first, last, top, rise);
  const newest = points[points.length - 1];
  const path = (by: number) => curve(points.map((point) => ({ ...point, y: point.y - by })));
  const step = (last - first) / (history.length - 1);
  const x = (index: number) => round(first + index * step);
  const names = namesOf(history, words);

  return (
    <>
      <path className="stat-charts-ribbon" d={path(0)} strokeWidth={thickness} />
      <path className="stat-charts-shine" d={path(thickness * 0.2)} strokeWidth={round(thickness * 0.24)} />
      <Gaps history={history} x={x} y={floor - (lift ?? (names.some(Boolean) ? 44 : 12))} />
      {newest?.index === history.length - 1 && <circle className="stat-charts-dot" cx={newest.x} cy={newest.y} r={dot} />}
      <Dates names={names} step={step} x={x} y={() => floor - 16} on={() => 'ground'} />
    </>
  );
}

/** The points of a line: the highest entry at `top`, the lowest a little above the end of the scale. */
export function linePoints(history: Reading['history'], first: number, last: number, top: number, rise: number) {
  const known = knownEntries(history);
  const values = known.map(({ value }) => value);
  const upper = Math.max(...values);
  const lower = Math.min(...values);
  const margin = (upper - lower) * 0.15;
  const end = lower < 0 ? lower - margin : Math.max(0, Math.min(upper * 0.87, lower - margin));
  const range = upper - end || 1;
  return known.map(({ value, index }) => ({ x: round(first + (index * (last - first)) / (history.length - 1)), y: round(top + (rise * (upper - value)) / range), index }));
}

type RingProps = { value: number | null; target?: number; centre: Point; radius: number; thickness: number; cap?: 'round' | 'butt'; dot?: number };

/** Half a ring that is full at the target. Past the target it is as long as the figure, and a line stands where the target is. */
export function Ring({ value, target = 0, centre, radius, thickness, cap = 'round', dot = 9 }: RingProps) {
  const reached = Math.max(0, value ?? 0);
  const full = Math.max(reached, target) || 1;

  const at = (angle: number, distance = radius) => `${round(centre.x - distance * Math.cos(angle))} ${round(centre.y - distance * Math.sin(angle))}`;
  const arc = (angle: number) => `M${at(0)}A${radius} ${radius} 0 0 1 ${at(angle)}`;
  const end = (reached / full) * Math.PI;
  const goal = (target / full) * Math.PI;
  // A ring with straight ends stands on the floor, and the dot stays above it.
  const lift = cap === 'butt' ? (dot + 6) / radius : 0;
  const place = Math.min(Math.max(end, lift), Math.PI - lift);
  const stroke = { strokeWidth: thickness, strokeLinecap: cap };

  return (
    <>
      <path className="stat-charts-track" d={arc(Math.PI)} {...stroke} />
      {reached > 0 && <path className="stat-charts-reached" d={arc(end)} {...stroke} />}
      {reached > target && <path className="stat-charts-goal" d={`M${at(goal, radius - thickness / 2 - 4)}L${at(goal, radius + thickness / 2 + 4)}`} />}
      {value !== null && <circle className="stat-charts-dot" cx={round(centre.x - radius * Math.cos(place))} cy={round(centre.y - radius * Math.sin(place))} r={dot} />}
    </>
  );
}

/** A drawing the size of a word, at the right end of a low row. */
export function Mini({ item, reading, size }: DrawingProps) {
  const { chart, history } = reading;
  const { width, height } = size;
  if (chart === 'target') return <Ring value={item.value} target={item.target} centre={{ x: width - 42, y: 52 }} radius={24} thickness={10} dot={5} />;
  if (chart === 'line') return <Line history={history} first={width - 76} last={width - 20} top={height / 2 - 9} rise={22} floor={height / 2 + 21} thickness={6} dot={6} />;
  return chart && <Bars history={history} bars={barsOf(history, width - 82, 67, 3)} floor={57} rise={43} radius={3} />;
}

/** An entry without a figure is a small ring on the floor, never a shape that looks like an amount. */
export function Gaps({ history, x, y }: { history: Reading['history']; x: (index: number) => number; y: number }) {
  return <>{history.map((value, index) => value === null && <circle key={index} className="stat-charts-gap" cx={round(x(index))} cy={y} r="3.5" />)}</>;
}

/** The week of a figure that could not be loaded. */
export function EmptyWeek({ left, right, y }: { left: number; right: number; y: number }) {
  return <Gaps history={Array(7).fill(null)} x={(index) => left + (index * (right - left)) / 6} y={y} />;
}

const namesOf = (history: Reading['history'], words?: Words) => history.map((_, index) => words?.date(index, history.length) ?? '');

type DatesProps = { names: string[]; step: number; x: (index: number) => number; y: (index: number) => number; on: (index: number) => string; left?: number; right?: number };

/** As many names as fit, and always the last one. Behind each lies a strip as dark as the part it stands on, for places where that part is too thin. */
function Dates({ names, step, x, y, on, left = 0, right = Infinity }: DatesProps) {
  const last = names.length - 1;
  const halfOf = (index: number) => (names[index]?.length ?? 0) * 3.7 + 1;
  // A name that is wider than the last bar moves away from the edge, and leaves out a name that it would touch.
  const end = Math.min(x(last), right - halfOf(last) - 7);
  const every = Math.ceil((Math.max(...names.map((name) => name.length)) * 8 + 8) / step);
  return names.map((name, index) => {
    if (!name || (last - index) % every) return null;
    if (index < last && (x(index) - halfOf(index) < left + 7 || end - x(index) < halfOf(last) + halfOf(index) + 5)) return null;
    const centre = index < last ? x(index) : end;
    const half = name.length * 4.4 - 4;
    return (
      <g key={index} className="stat-charts-date" data-on={on(index)}>
        <path d={`M${round(centre - half)} ${round(y(index) - 4.5)}h${round(2 * half)}`} />
        <text fontWeight={index === last ? 700 : 500} x={round(centre)} y={round(y(index))}>
          {name}
        </text>
      </g>
    );
  });
}

export const highest = (history: Reading['history']) => Math.max(0, ...knownEntries(history).map(({ value }) => value)) || 1;

/** A column with a round top. */
export function column(x: number, y: number, width: number, height: number, radius: number) {
  const corner = Math.min(radius, width / 2, height);
  return `M${round(x)} ${round(y + height)}V${round(y + corner)}a${round(corner)} ${round(corner)} 0 0 1 ${round(corner)} ${round(-corner)}H${round(x + width - corner)}a${round(corner)} ${round(corner)} 0 0 1 ${round(corner)} ${round(corner)}V${round(y + height)}Z`;
}

export const curve = (points: Point[]) => `M${points[0]?.x} ${round(points[0]?.y ?? 0)}${smooth(points)}`;

/** One smooth line through all points that never swings past one of them. */
function smooth(points: Point[]) {
  const slopes = points.slice(1).map((point, index) => (point.y - points[index]!.y) / (point.x - points[index]!.x));
  const tangent = (index: number) => {
    const before = slopes[index - 1];
    const after = slopes[index];
    if (before === undefined || after === undefined) return before ?? after ?? 0;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  };
  return points
    .slice(1)
    .map((point, index) => {
      const start = points[index]!;
      const third = (point.x - start.x) / 3;
      return `C${round(start.x + third)} ${round(start.y + third * tangent(index))} ${round(point.x - third)} ${round(point.y - third * tangent(index + 1))} ${round(point.x)} ${round(point.y)}`;
    })
    .join('');
}

/* ---- Small signs ---- */

const MARKS = {
  up: 'M10 14.5v-9M6 9l4-4 4 4',
  down: 'M10 5.5v9M6 11l4 4 4-4',
  same: 'M6 8h8M6 12h8',
  ok: 'm6 10.4 2.7 2.7L14 7.5',
  alert: 'M10 5.5v5M10 14.2v.1',
};

function Mark({ name }: { name: keyof typeof MARKS }) {
  return (
    <svg className="stat-charts-mark" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="10" />
      <path d={MARKS[name]} />
    </svg>
  );
}

function Arrow() {
  return (
    <svg className="stat-charts-arrow" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M5.5 2.5 11 8l-5.5 5.5" />
    </svg>
  );
}

/** The size of the element. In a hidden tab it measures 0; then the last size stays until there is room again. */
function useSize(element: RefObject<HTMLElement | null>, assumed: Size) {
  const [size, setSize] = useState(assumed);
  useEffect(() => {
    if (!element.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width >= NARROWEST) setSize({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) });
    });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [element]);
  return size;
}
