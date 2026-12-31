import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react';
import { boxOf, clamp, distance, middleOf, shapePath, short, tidy, touches } from './geometry';
import type { Point } from './geometry';
import { addUp, countItems, createWords, largest, readPlaces } from './data';
import type { MapProps, Place, Tone, Words } from './data';
import { layOut } from './everyday-layout';
import type { Layout, Look } from './everyday-layout';
import { breakLines, useMeasure, useOwn, useSize } from './hooks';
import type { Measure } from './hooks';
import { usa } from './land';
import { gather } from './spots';
import type { Spot } from './spots';
import './everyday.css';

/** The map in a card of 1100 px. The server draws with it, the browser measures. */
const ASSUMED = { width: 700, height: 560 };
/** The space between the land and the edge. */
const EDGE = 28;
/** How near the map can come. One press comes twice as near. */
const NEAREST = 16;
/** Longer lines in the bubble are broken. */
const LONGEST = 224;

/** The map with its list that Soft, Sheet and Two-tone share. Press a place in either. Nearer, the map can be pulled. */
export function EverydayMap({ look, ...props }: MapProps & { look: Look }) {
  const { items, land = usa, title, note } = props;
  const words = createWords(props);
  const { labels, value } = words;
  const places = useMemo(() => readPlaces([...items].sort((a, b) => b.value - a.value), land), [items, land]);
  const { project } = places;
  // What needs somebody comes first, then the highest value
  const listed = [...places.known, ...places.missing].sort((a, b) => Number(toneOf(b) === 'bad') - Number(toneOf(a) === 'bad') || b.value - a.value);
  const [picked, setPicked] = useOwn<string | null>(props.selected, props.defaultSelected === undefined ? (largest(places.known)?.key ?? null) : props.defaultSelected, props.onSelect);
  const [pointed, setPointed] = useState<string[]>([]);
  /** The point in the middle in miles, when the map is near. */
  const [near, setNear] = useState<{ zoom: number; center: Point } | null>(null);

  const map = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const pull = useRef<{ from: Point; center: Point; hasMoved: boolean } | null>(null);
  const { width, height } = useSize(map, ASSUMED);
  const measure = useMeasure(map);

  const shore = boxOf(places.shore);
  const { zoom, center } = near ?? { zoom: 1, center: middleOf(shore) };
  const scale = Math.min((width - 2 * EDGE) / (shore.right - shore.left), (height - 2 * EDGE) / (shore.bottom - shore.top)) * zoom;
  const at = ([x, y]: Point): Point => [width / 2 + (x - center[0]) * scale, height / 2 + (y - center[1]) * scale];

  const window = { left: -16, top: -16, right: width + 16, bottom: height + 36 };
  const spots = gather(places.known, { at: (position) => at(project(position)), window }, { picked, nearest: look.nearest, others: labels.others }).filter(({ isSeen }) => isSeen);
  const place = listed.find(({ key }) => key === picked);
  const hasBubble = place && (place.missing || spots.some(({ isPicked }) => isPicked));
  const said = place && hasBubble ? describe(place, words, measure, look) : undefined;
  const layout = layOut(spots, { look, width, height, measure, value, highest: places.highest, bubble: said });

  const pick = (key: string | null) => {
    if (key === picked) return;
    setPicked(key);
    const position = listed.find((other) => other.key === key && !other.missing)?.position;
    if (!near || !position) return;
    const [x, y] = at(project(position));
    if (x < 40 || x > width - 40 || y < 50 || y > height - 50) setNear({ zoom, center: project(position) });
  };
  const zoomBy = (times: number, to?: Point) => {
    const next = clamp(zoom * times, 1, NEAREST);
    const own = place?.position && !place.missing ? project(place.position) : undefined;
    setNear(next === 1 ? null : { zoom: next, center: to ?? (near ? center : (own ?? center)) });
  };
  /** So near that its places part. */
  const open = ({ places: together }: Spot) => {
    const points = together.map(({ position }) => project(position!));
    const least = Math.min(...points.flatMap((a, i) => points.slice(i + 1).map((b) => distance(a, b))));
    const times = Math.max(2, 34 / (least * scale));
    zoomBy(2 ** Math.ceil(Math.log2(times)), [0, 1].map((axis) => points.reduce((sum, point) => sum + point[axis]!, 0) / points.length) as Point);
  };

  // The line of what you picked is always in sight
  useEffect(() => {
    const row = list.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row) list.current!.scrollTop = clamp(list.current!.scrollTop, row.offsetTop + row.offsetHeight + 6 - list.current!.clientHeight, row.offsetTop - 6);
  }, [picked]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const rows = [...(list.current?.querySelectorAll<HTMLElement>('button') ?? [])];
    const index = rows.findIndex((row) => row === event.target);
    const to = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: -1 }[event.key];
    if (event.key === 'Escape' && near) setNear(null);
    else if (event.key === 'Escape') pick(null);
    else if ('+='.includes(event.key)) zoomBy(2);
    else if (event.key === '-') zoomBy(0.5);
    else if (index >= 0 && to !== undefined) {
      const row = rows.at(to % rows.length)!;
      row.focus();
      pick(row.dataset.key!);
    } else return;
    event.preventDefault();
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    pull.current = near && !event.button && !isOn(event, 'button, .map-everyday-bubble') ? { from: [event.clientX, event.clientY], center, hasMoved: false } : null;
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const { from, center: start, hasMoved } = pull.current ?? {};
    if (!from || !start || !event.buttons) return;
    const [x, y] = [event.clientX - from[0], event.clientY - from[1]];
    if (!hasMoved && Math.hypot(x, y) < 5) return;
    pull.current!.hasMoved = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    setNear({ zoom, center: [clamp(start[0] - x / scale, shore.left, shore.right), clamp(start[1] - y / scale, shore.top, shore.bottom)] });
  };
  const onClick = (event: MouseEvent<HTMLElement>) => {
    if (pull.current?.hasMoved || isOn(event, 'button, .map-everyday-bubble')) return;
    const key = (event.target as Element).closest<HTMLElement>('[data-spot]')?.dataset.spot;
    const spot = spots.find((other) => other.key === key);
    if (spot && spot.places.length > 1) return open(spot);
    pick(!spot || key === picked ? null : key!);
    [...(list.current?.children ?? [])].forEach((row) => row instanceof HTMLElement && row.dataset.key === key && row.focus({ preventScroll: true }));
  };

  return (
    <div className={`map-everyday ${look.name}`}>
      <section className="map-everyday-card" aria-label={title} data-near={near ? true : undefined} onKeyDown={onKeyDown} onPointerLeave={() => setPointed([])}>
        <div className="map-everyday-top">
          <h3>{title}</h3>
          <p className="map-everyday-sum">{value(addUp(listed))}</p>
          <p className="map-everyday-note">{[labels.count(countItems(listed)), note].filter(Boolean).join(', ')}</p>
        </div>

        {listed.length > 0 ? (
          <div ref={list} className="map-everyday-list" role="group" aria-label={title}>
            {listed.map((row, i) => (
              <Row key={row.key + row.missing} place={row} words={words} isPicked={row.key === picked} isPointed={pointed.includes(row.key)} isStop={place ? row === place : i === 0} pick={pick} point={setPointed} />
            ))}
          </div>
        ) : (
          <div className="map-everyday-empty">
            <span className="map-everyday-sign" aria-hidden="true">
              <Icon path={PIN} />
            </span>
            <span>{labels.empty}</span>
          </div>
        )}

        <div ref={map} className="map-everyday-map" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onClick={onClick}>
          <svg className="map-everyday-land" aria-hidden="true">
            <path d={shapePath(tidy(places.shore.map(at), 7), 12 * Math.min(zoom, 4))} />
          </svg>
          <div aria-hidden="true">
            <Marks spots={spots} layout={layout} look={look} value={value} pointed={pointed} point={setPointed} />
            {said && layout.bubble && (
              <div className="map-everyday-bubble" data-side={layout.bubble.side} data-tone={toneOf(place!)} style={{ left: short(layout.bubble.box.left), top: short(layout.bubble.box.top), width: said.width }}>
                <b className="map-everyday-head">{said.name.join('\n')}</b>
                <div className="map-everyday-body">
                  <span className="map-everyday-sum">{said.figure}</span>
                  {said.lines.join('\n')}
                </div>
                {layout.bubble.tail && <i style={{ left: short(layout.bubble.tail[0]), top: short(layout.bubble.tail[1]) }} />}
              </div>
            )}
          </div>
          {listed.length > 0 && (
            <div className="map-everyday-zoom">
              <button type="button" aria-label={labels.nearer} aria-disabled={zoom === NEAREST} onClick={() => zoomBy(2)}>
                <Icon path="M5 12h14M12 5v14" />
              </button>
              <button type="button" aria-label={labels.further} aria-disabled={zoom === 1} onClick={() => zoomBy(0.5)}>
                <Icon path="M5 12h14" />
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

/** The words of the bubble in lines, and the room they need. */
function describe(place: Place, { labels, value, facts }: Words, measure: Measure, look: Look) {
  const { key, missing } = place;
  const fits = (size: number, weight: number) => (line: string) => measure(line, size, weight) <= LONGEST;
  const figure = value(place.value);
  const name = breakLines(key, fits(16, 600));
  const lines = [...(missing ? [labels[missing]] : []), ...facts(place)].flatMap((text) => breakLines(text, fits(15, 500)));
  const widest = Math.max(measure(figure, 26, 700), ...name.map((line) => measure(line, 16, 600)), ...lines.map((line) => measure(line, 15, 500)));
  return { figure, name, lines, width: Math.ceil(widest) + 32, height: look.bubble + 22 * name.length + 32 + 21 * lines.length };
}

const isOn = ({ target }: { target: EventTarget }, query: string) => target instanceof Element && target.closest(query) !== null;

/** How far a place is. With several items it is the one with the highest value that counts, unless one needs somebody. */
const toneOf = ({ missing, alert, items }: Place): Tone => (missing || alert ? 'bad' : (items[0]?.state?.tone ?? 'open'));

const PIN = 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5';

const Icon = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);

/** The icon of a place, or how many items it has. */
function Sign({ place: { items, missing, alert } }: { place: Place }) {
  if (items.length > 1) return <b>{items.length}</b>;
  return missing ? <Icon path="M12 5v8M12 18v.01" /> : (alert ?? items[0])?.state?.icon;
}

type RowProps = { place: Place; words: Words; isPicked: boolean; isPointed: boolean; /** Tab stops here. */ isStop: boolean; pick: (key: string | null) => void; point: (keys: string[]) => void };

function Row({ place, words: { labels, value, aloud }, isPicked, isPointed, isStop, pick, point }: RowProps) {
  const { key, items, missing, alert } = place;
  const note = missing ? labels[missing] : items.length > 1 ? labels.count(items.length) : (alert?.state?.name ?? items[0]?.label);
  return (
    <button
      type="button"
      className="map-everyday-row"
      data-key={key}
      data-tone={toneOf(place)}
      data-pointed={isPointed || undefined}
      title={`${key}, ${note}`}
      aria-label={aloud(place)}
      aria-pressed={isPicked}
      tabIndex={isStop ? 0 : -1}
      onClick={() => pick(isPicked ? null : key)}
      onPointerEnter={() => point([key])}
    >
      <span className="map-everyday-head">
        <span className="map-everyday-sign">
          <Sign place={place} />
        </span>
        <span className="map-everyday-place">{key}</span>
      </span>
      <span className="map-everyday-body">
        <b>{value(place.value)}</b>
        <span className="map-everyday-note">{note}</span>
      </span>
    </button>
  );
}

type MarksProps = { spots: Spot[]; layout: Layout; look: Look; value: Words['value']; pointed: string[]; point: (keys: string[]) => void };

/** The marks, and over them the names that found room. */
function Marks({ spots, layout: { marks, names, bubble }, look, value, pointed, point }: MarksProps) {
  const own = ({ key, places, isBad, isPicked }: Spot) => ({
    key,
    'data-spot': key,
    'data-tone': isBad ? 'bad' : places.length > 1 ? 'open' : toneOf(places[0]!),
    'data-picked': isPicked || undefined,
    'data-pointed': places.some((place) => pointed.includes(place.key)) || undefined,
    onPointerEnter: () => point(places.map((place) => place.key)),
    onPointerLeave: () => point([]),
  });
  return (
    <>
      {spots.map((spot) => {
        const mark = marks.get(spot.key)!;
        const isCovered = bubble && touches(bubble.box, mark);
        const { key, ...rest } = own(spot);
        return (
          <span key={key} {...rest} className="map-everyday-mark" style={{ left: short(spot.point[0]), top: short(spot.point[1]) }}>
            <i style={{ width: short(mark.right - mark.left) }}>{!look.hasValues && !isCovered && (spot.count > 1 ? <b>{spot.count}</b> : look.hasIcons && <Sign place={spot.places[0]!} />)}</i>
          </span>
        );
      })}
      {spots.map((spot) => {
        const name = names.get(spot.key);
        const { key, ...rest } = own(spot);
        return (
          name && (
            <span key={key} {...rest} className="map-everyday-name" style={{ left: short(name.box.left), top: short(name.box.top) }}>
              <b>{spot.name}</b>
              {name.hasValue && <span>{value(spot.value)}</span>}
            </span>
          )
        );
      })}
    </>
  );
}
