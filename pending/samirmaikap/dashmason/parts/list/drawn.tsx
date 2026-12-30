import { Fragment, useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useBeforePaint, useList } from './shared';
import type { Entry, List, ListProps, Part } from './shared';
import { box, fillOf } from './shapes';
import type { Place, Room, Shape } from './shapes';
import './drawn.css';

export type Design = {
  /** The class names. */
  look: string;
  /** Default: one piece for each entry, where it stands. */
  draw?: (room: Room) => Shape[];
  /** The shape under "1 new", from `x` to the right end. */
  tab: (x: number, width: number, room: Room) => Shape[];
  /** The open entry shows what is in it. Under this width all entries lie one under the other. */
  wide?: number;
  /** The entries stand side by side, so the left and right arrows go through them. */
  across?: boolean;
  /** Said while nothing is open. */
  choose?: boolean;
  /** The grid that the entries stand in, and the place of each. */
  lay?: (entries: Entry[], room: Room) => { grid: CSSProperties; places?: CSSProperties[] };
  /** What the style has to know about the room. */
  fit?: (room: Room, entries: Entry[]) => CSSProperties;
};

/** Heading, entries and the drawing behind them. A design says how its shapes run. */
export function DrawnList({ design, ...props }: ListProps & { design: Design }) {
  const id = useId();
  const list = useList(props, true);
  const { entries, labels, open } = list;
  const [hot, setHot] = useState<string>();
  const { room, tab, top, glide } = useRoom(list, design.wide !== undefined);
  const wide = design.wide !== undefined && room !== undefined && room.width >= design.wide && entries.length > 0;
  const laid = wide ? design.lay?.(entries, room) : undefined;
  const fitted = wide ? design.fit?.(room, entries) : undefined;
  const own = wide || design.wide === undefined ? design.draw : undefined;
  const shapes = room ? (own?.(room) ?? pieces(room, 16)) : [];

  return (
    <section
      ref={list.root}
      className={`list-drawn ${design.look}`}
      aria-label={list.label}
      // Styles that several designs share go by what a design can do
      data-wide={wide ? [design.across && 'across', design.choose && 'choose'].filter(Boolean).join(' ') : undefined}
      data-drawn={room !== undefined || undefined}
    >
      <header>
        <h3 title={list.title}>{list.title}</h3>
        <p>{list.left}</p>
        {list.waiting && <button ref={top} type="button" data-new onClick={list.come}>{list.waiting}</button>}
      </header>
      <div data-box style={fitted}>
        <svg aria-hidden="true" data-glide={glide || undefined} style={{ '--over': `url(#${id})` } as CSSProperties}>
          {/* An SVG filter, because Safari leaves out what CSS does to a part of a drawing */}
          <filter id={id} x="-20%" y="-20%" width="140%" height="140%" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feDropShadow dx="0" dy="1" stdDeviation="4" />
          </filter>
          {room && tab !== undefined && design.tab(tab, room.width, room).map(({ fill, d, over }, i) => <path key={`tab ${i}`} data-fill={fill} data-over={over} d={d} />)}
          {shapes.map(({ fill, d, row, over, ground }, i) => {
            const entry = row === undefined ? undefined : entries[row];
            return <path key={entry?.id ?? `ground ${i}`} data-fill={fill} data-over={over} data-ground={ground} data-hot={(entry && entry.id === hot && !entry.open) || undefined} d={d} />;
          })}
        </svg>
        <ul
          ref={list.list}
          style={laid?.grid}
          onMouseOver={({ target }) => setHot(target instanceof Element ? target.closest<HTMLElement>('[data-key]')?.dataset.key : undefined)}
          onMouseLeave={() => setHot(undefined)}
          {...list.keys(design.across ?? false)}
        >
          {entries.map((entry, i) => <Row key={entry.id} list={list} entry={entry} rich={design.wide !== undefined} style={laid?.places?.[i]} />)}
          {entries.length === 0 && (
            <li data-none>
              <p data-name>{labels.empty}</p>
              <p data-say>{labels.emptyHint}</p>
            </li>
          )}
        </ul>
        {design.choose && wide && open === null && <p data-choose>{labels.choose}</p>}
      </div>
      <p role="status">{list.news}</p>
    </section>
  );
}

/** A press opens it. What it needs turns into the button in the same place, so nothing moves. */
function Row({ list, entry, rich, style }: { list: List; entry: Entry; rich: boolean; style?: CSSProperties }) {
  const { labels } = list;
  const { id, name, sum, time, say, state, open, back, problem, action, facts = [], parts = [] } = entry;

  return (
    <li data-key={id} data-state={state} data-open={open || undefined} style={style}>
      <button
        type="button"
        data-row
        tabIndex={id === list.stop ? 0 : -1}
        aria-current={open || undefined}
        onClick={({ detail }) => {
          list.show(id);
          // Without a mouse the next press does what it needs
          list.focus(id, !detail && action ? '[data-do]' : undefined);
        }}
      >
        <span data-line>
          <span data-name>{name}</span>{' '}
          <span data-sum style={{ '--letters': sum.length } as CSSProperties}>{sum}</span>
        </span>{' '}
        <span data-line>
          <span data-say title={rich ? say : undefined}>
            <span data-hidden>{state === 'done' ? labels.done : labels.needs}: </span>
            {(state === 'bad' && problem) || say}
          </span>{' '}
          <span data-time title={rich ? time : undefined}>{time}</span>
        </span>
        {rich && (
          <>
            <span data-number aria-hidden="true">{id}</span>
            {open && (
              <span data-inside>
                {parts.length > 0 && <Parts list={list} parts={parts} />}
                {facts.length > 0 && (
                  <span data-facts>
                    {facts.map((fact, i) => <Fragment key={fact}>{i > 0 && <i>, </i>}<span>{fact}</span></Fragment>)}
                  </span>
                )}
              </span>
            )}
          </>
        )}
      </button>
      {open && action && (
        <button type="button" data-do data-back={back || undefined} title={back ? undefined : action} aria-label={labels.of(back ? labels.undo : action, name)} onClick={() => list.deal(entry)}>
          {back ? labels.undo : action}
        </button>
      )}
    </li>
  );
}

const MOST = 3;
/** The lines that the longest entry shows. All get the room for them, so nothing moves when another one opens. */
export const mostParts = (entries: Entry[]) => Math.max(0, ...entries.map(({ parts = [] }) => Math.min(parts.length, MOST)));
/** What is in it, each with its money, and "+4" for what finds no room. */
function Parts({ list: { labels, print, money }, parts }: { list: List; parts: Part[] }) {
  const shown = parts.length > MOST ? MOST - 1 : parts.length;
  return (
    <span data-parts>
      {parts.slice(0, shown).map(({ name, count = 1, price }, i) => (
        <span key={i} data-part>
          {' '}<span>{count > 1 ? `${name}\u00a0×\u00a0${print(count)}` : name}</span>{' '}
          {price !== undefined && <b>{money(price * count)}</b>}
        </span>
      ))}
      {parts.length > shown && <span data-part><span> {labels.more(print(parts.length - shown))} </span></span>}
    </span>
  );
}

/** One piece for each entry, where it stands. Those at the edge have the round corners of the whole. */
const pieces = ({ width, height, rows }: Room, out: number): Shape[] =>
  rows.map((row, i) => {
    const { x, y, w, h } = row;
    const [left, right, top, bottom] = [x < 1, x + w > width - 2, y < 1, y + h > height - 2];
    const corner = (...sides: boolean[]) => (sides.every(Boolean) ? out : 8);
    return { fill: fillOf(row), d: box(x, y, x + w, y + h, [corner(left, top), corner(right, top), corner(right, bottom), corner(left, bottom)]), row: i };
  });
/** The tab of Mosaic, Desk and Shelf. */
export const pill = (x: number, width: number): Shape[] => [{ fill: 'todo', d: box(x, -36, width, -4, 12) }];

const GLIDE = 280;
type Measured = Omit<Room, 'rows'> & { tab?: number; rows: Omit<Room['rows'][number], 'state' | 'open'>[] };

/** Where the entries stand. A change of state glides, a new width or another number of entries does not. */
function useRoom({ list, entries }: List, rich: boolean) {
  const [measured, setMeasured] = useState<Measured>();
  const top = useRef<HTMLButtonElement>(null);
  const before = useRef<Measured['rows']>([]);
  const state = JSON.stringify(entries.map(({ id, state: is, open }) => [id, is, open]));
  const ids = entries.map(({ id }) => id).join('\n');
  const [rest, setRest] = useState({ state, ids });
  // Known while the change is drawn, because the browser has to find the transition together with the new shape
  const glide = rest.state !== state && rest.ids === ids;

  const measure = () => {
    const element = list.current;
    if (!element) return [];
    const rows = [...element.children].flatMap((row) =>
      row instanceof HTMLElement
        ? { x: row.offsetLeft, y: row.offsetTop, w: row.offsetWidth, h: row.offsetHeight, sum: row.querySelector<HTMLElement>('[data-sum]')?.offsetWidth ?? 0 }
        : [],
    );
    const inside = element.querySelector<HTMLElement>('[data-inside]');
    const from = (inside?.closest<HTMLElement>('[data-key]')?.offsetTop ?? 0) + (inside?.offsetTop ?? 0);
    const words = [...(inside?.children ?? [])].reduce((sum, child) => sum + (child instanceof HTMLElement ? child.offsetHeight : 0), 0);
    const next: Measured = { width: element.clientWidth, height: element.offsetHeight, tab: top.current?.offsetLeft, rows, panel: [from, from + (inside?.offsetHeight ?? 0)], words };
    setMeasured((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    return rows;
  };
  useBeforePaint(() => {
    const old = before.current;
    before.current = measure();
    if (!glide || !rich || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    before.current.forEach(({ x, y }, i) => {
      const [dx, dy] = [(old[i]?.x ?? x) - x, (old[i]?.y ?? y) - y];
      if (dx || dy) list.current?.children[i]?.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: GLIDE, easing: 'cubic-bezier(.3,.8,.3,1)' });
    });
  });
  useEffect(() => {
    if (rest.state === state) return;
    const timer = window.setTimeout(() => setRest({ state, ids }), glide ? GLIDE + 40 : 0);
    return () => window.clearTimeout(timer);
  }, [state]);
  useEffect(() => {
    const observer = new ResizeObserver(() => void (before.current = measure()));
    if (list.current) observer.observe(list.current);
    document.fonts.addEventListener('loadingdone', measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', measure);
    };
  }, []);

  const rows = measured?.rows.flatMap((place, i): Place | [] => {
    const { state: is = 'none', open = false } = entries[i] ?? {};
    return entries.length && !entries[i] ? [] : { ...place, state: is, open };
  });
  return { room: measured && rows && { ...measured, rows }, tab: measured?.tab, top, glide };
}
