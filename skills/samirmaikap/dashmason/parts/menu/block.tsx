import type { CSSProperties } from 'react';
import { Dots, Frame, Icon, Note, Question, ownerOf, useMenu, usePlace } from './shared';
import type { Menu, MenuProps } from './shared';
import { box, owner } from './shapes';
import type { Drawing, Plan, Stand } from './shapes';
import './shared.css';
import './block.css';

/** What one design adds to the block that a menu and its owner are drawn as. */
export type Way = {
  look: string;
  /** The width: the least, the room beside a name, and the most. */
  least: number;
  beside?: number;
  most?: number;
  plan: (stand: Stand) => Plan;
  draw: (stand: Stand, plan: Plan) => Drawing;
  /** The menu does not touch its owner, a neck does. */
  isApart?: boolean;
  /** The button is the tab of the menu, and a row lies behind it. */
  isTab?: boolean;
  /** The actions stand side by side. */
  isTiles?: boolean;
  hasIcons?: boolean;
};

type Place = {
  stand: Stand;
  /** How wide the button or the row is. */
  owner: number;
  /** On the page. */
  left: number;
  top: number;
  /** For every item: what of it has no room. */
  cut: ('name' | 'note' | undefined)[];
  /** The items with their note under the name. */
  two: number[];
  /** From the corner of what holds the lit shape to the menu. */
  lit: { left: number; top: number };
};

const EDGE = 8;

let pen: CanvasRenderingContext2D | null;
/** Words measured in the font of the button. */
function rulerOf(element: Element) {
  pen ??= document.createElement('canvas').getContext('2d');
  const { fontFamily } = getComputedStyle(element);
  const wide = (text: string, size: number, weight = 600) => {
    pen!.font = `${weight} ${size}px ${fontFamily}`;
    return pen!.measureText(text).width;
  };
  /** How many lines words take. A word that is wider than the room breaks anywhere. */
  const lines = (text: string, room: number, size: number, weight = 600) => {
    let count = 1;
    let used = 0;
    for (const word of text.split(' ')) {
      const width = wide(word, size, weight);
      const gap = used ? wide(' ', size, weight) : 0;
      if (used + gap + width <= room) used += gap + width;
      else {
        count += (used ? 1 : 0) + Math.ceil(width / room) - 1;
        used = width % room;
      }
    }
    return count;
  };
  return { wide, lines };
}

function measure(menu: Menu, way: Way, before: Place | undefined): Place {
  const { all, last, danger, words, row, items } = menu;
  const { least, beside, most = 372, isTab, isApart, isTiles } = way;
  const button = menu.root.current!.querySelector('button')!;
  const spot = button.getBoundingClientRect();
  const { wide, lines } = rulerOf(button);

  const names = all.map(({ label }) => wide(label, 16));
  const notes = all.map((_, at) => (menu.runOf(at) === 'busy' ? 20 : wide(menu.noteOf(at), 14)));
  const isUnder = (at: number) => (isTiles ? at !== last || names[at]! + notes[at]! + 22 > least - 70 : (isTab && at === last) || names[at]! + notes[at]! + 22 > 290);
  const both = (at: number, note: number) => (isUnder(at) ? Math.max(names[at]!, note) : names[at]! + (note && note + 22));
  // Room for everything an item may ever say, so the menu keeps its width while it is at work
  const largest = (at: number) => Math.max(notes[at]!, ...(all[at]!.onSelect ? [all[at]!.done ?? words.done, words.failed].map((text) => wide(text, 14)) : []));
  const width = Math.min(most, innerWidth - 2 * EDGE, Math.ceil(Math.max(least, ...(beside ? all.map((_, at) => both(at, largest(at)) + beside) : []))));

  const line = row ? ownerOf(menu).getBoundingClientRect() : spot;
  // Left of the buttons of the other rows, so the next one can be pressed at once. By itself: to the right, or to the left when there is no room
  const wish = row ? (isTab ? line.right : spot.left - 10) - width : spot.left + width > innerWidth - EDGE ? spot.right - width : spot.left;
  const left = Math.max(EDGE, Math.min(wish, innerWidth - EDGE - width));
  const from = Math.round((row && isTab ? spot.left : line.left) - left);
  const to = Math.round(line.right - left);

  const room = width - 56;
  // The question grows with its words, and so do its two answers
  const answer = danger && Math.max(...[danger.keep ?? words.keep, danger.label].map((text) => lines(text, room / 2 - 14, 15)));
  const asking = danger && 128 + 24 * (lines(danger.question, room, 17, 700) - 1) + 21 * (lines(danger.note ?? words.note, room, 15, 500) - 1) + Math.max(0, answer! * 18 - 32);
  const stand: Stand = {
    width,
    tall: 0,
    from,
    to,
    count: items.length,
    isUp: false,
    last: danger && { width: Math.min(Math.ceil(both(last, notes[last]!)), width - (isTab ? 90 : 40), innerWidth - EDGE - left - 52), isTwo: !!notes[last] },
    asking,
  };
  const need = way.plan(stand).height + 12;
  const isUp = before ? before.stand.isUp : innerHeight - line.bottom < need && line.top >= need;

  // The pressed button grows a little, so the menu does not touch the button beside it
  const air = row || isApart ? 0 : 6;
  const y = isUp ? line.top - air : line.bottom + air;
  const base = menu.root.current!.querySelector<HTMLElement>('.menu-lit')?.offsetParent?.getBoundingClientRect() ?? spot;
  const two = all.flatMap((_, at) => (notes[at] && isUnder(at) ? at : []));
  return {
    stand: { ...stand, tall: Math.round(line.height + air), isUp, asking: menu.isAsking ? asking : undefined },
    owner: line.width,
    left: left + scrollX,
    top: y + scrollY,
    two,
    cut: all.map(({ label }, at) => {
      const isTile = isTiles && at !== last;
      const isTwo = two.includes(at);
      const besideName = isTiles ? 70 : (beside ?? 0);
      const space = isTile ? (items.length % 2 && !at ? width : (width - 4) / 2) - 28 : at === last && isTab ? stand.last!.width : width - besideName - (isTwo || !notes[at] ? 0 : notes[at]! + 22);
      const rows = lines(label, space, 16);
      if (isTile ? lines(menu.noteOf(at), 86, 14, 500) > (rows > 1 ? 1 : 2) : isTwo && notes[at]! > space) return 'note';
      return rows > (isTwo && !isTile ? 1 : 2) ? 'name' : undefined;
    }),
    lit: { left: left - base.left, top: y - base.top },
  };
}

/** Open, the line you are on, not to be used now, or not to be taken back. */
function stateOf({ runOf, all, isAsking, last, isOn }: Menu, at: number) {
  const run = runOf(at);
  if (run) return run === 'failed' ? 'bad' : 'on';
  if (all[at]!.disabled) return 'off';
  if (isAsking ? at === last : isOn(at)) return at === last ? 'bad' : 'on';
  return 'open';
}

type ArtProps = { menu: Menu; way: Way; place: Place; plan: Plan; drawing: Drawing; half: 'owner' | 'menu' };

/** The whole drawing. Its upper half lies behind the button or the row, its lower half in the menu, and they meet at the edge between them. */
function Art({ menu, way, place, plan, drawing, half }: ArtProps) {
  const { isTab, isApart, isTiles } = way;
  const { stand } = place;
  const { width, tall, from, to, count, isUp } = stand;
  const { last } = menu;
  const id = `${menu.id}-${half}`;
  const isOwner = half === 'owner';
  const slot = (at: number) => (isUp ? count - 1 - at : at);

  const shell = isTab || isApart ? box(to - place.owner, -tall, place.owner, tall, isApart ? 18 : 12) : owner(stand);
  const parts = menu.items.map((_, at) => (
    <g key={at}>
      <path className="menu-part" data-state={stateOf(menu, at)} d={drawing.items[slot(at)]} />
      {drawing.joins?.[slot(at)]?.map((path, side) => {
        const beside = slot(slot(at) + (side ? 1 : -1));
        return path && stateOf(menu, at) === 'on' && stateOf(menu, beside) === 'open' ? <path key={side} className="menu-part" data-state="on" d={path} /> : null;
      })}
    </g>
  ));
  const danger = drawing.last && <path className="menu-part menu-part-last" data-state={stateOf(menu, last)} d={drawing.last} />;
  const body = <path className="menu-body" d={drawing.body} />;
  const isClipped = !isApart && !isTiles;
  // The shadow of a wide shape reaches this far
  const far = plan.height + 70;
  const cut = isOwner ? [-tall - 40, 0] : [-1.5, far];
  const left = Math.min(0, from) - 60;
  const around = { x: left, y: -tall - 60, width: Math.max(width, to) + 60 - left, height: tall + far + 60 };
  const [top, bottom] = isUp ? [-cut[1]!, -cut[0]!] : cut;

  return (
    <svg className="menu-art" width="1" height="1" aria-hidden="true" style={{ clipPath: `polygon(-900px ${top}px, 1500px ${top}px, 1500px ${bottom}px, -900px ${bottom}px)` }}>
      <defs>
        <clipPath id={`${id}-body`}>
          <path d={drawing.hole ?? drawing.body} />
        </clipPath>
        <clipPath id={`${id}-under`}>
          <path d={`M0 ${plan.end - 16}H${width}V${plan.end + 40}H0Z`} />
        </clipPath>
        <clipPath id={`${id}-ground`}>
          <path d={isOwner ? 'M-900-900H1500V1500H-900Z' : `M-900 0H1500V${far}H-900Z`} />
        </clipPath>
        {/* SVG filters, because Safari leaves out what CSS does to a part of a drawing */}
        <filter id={`${id}-shade`} {...around} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feDropShadow className="menu-shade" dx="0" dy="8" stdDeviation="14" />
        </filter>
        {isTab && (
          <filter id={`${id}-over`} {...around} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feDropShadow className="menu-shade-over" dx="0" dy="5" stdDeviation="3" />
          </filter>
        )}
      </defs>
      <g transform={isUp ? 'scale(1,-1)' : undefined}>
        <g clipPath={`url(#${id}-ground)`}>
          <g className="menu-ground" filter={`url(#${id}-shade)`}>
            {[shell, drawing.body, drawing.last, drawing.ground].map((path, at) => path && <path key={at} d={path} />)}
          </g>
        </g>
        {isOwner && (!isTab || menu.row) && <path className={isTab ? 'menu-behind' : 'menu-body'} d={shell} />}
        {isTab ? (
          <>
            {danger}
            {danger && (
              <g clipPath={`url(#${id}-under)`}>
                <g filter={`url(#${id}-over)`}>{body}</g>
              </g>
            )}
            {body}
          </>
        ) : (
          <>
            {body}
            {drawing.hole && <path className="menu-hole" d={drawing.hole} />}
            {drawing.rail && <path className="menu-spine" d={drawing.rail} />}
            {danger}
            {drawing.stub && stateOf(menu, last) === 'open' && <path className="menu-spine" d={drawing.stub} />}
          </>
        )}
        {isClipped ? <g clipPath={`url(#${id}-body)`}>{parts}</g> : parts}
        {drawing.cut && <path className="menu-hole" d={drawing.cut} />}
      </g>
    </svg>
  );
}

/** Corner, Rail, Folders, Waves, Nest and Fuse: the menu and what it belongs to are one drawn block. */
export function Block({ way, ...props }: MenuProps & { way: Way }) {
  const menu = useMenu(props, way.isTiles);
  const place = usePlace<Place>(menu, 'block', (before) => measure(menu, way, before));
  const { items, last, isAsking } = menu;
  const plan = place && way.plan(place.stand);
  const isUp = place?.stand.isUp;
  const art = place && plan && { menu, way, place, plan, drawing: way.draw(place.stand, plan) };

  const put = (box: Plan['last']): CSSProperties | undefined => box && { left: box.x, top: isUp ? -box.y - box.h : box.y, width: box.w, height: box.h };
  const item = (at: number, where: Plan['last']) => {
    const { label, icon } = menu.all[at]!;
    return (
      <button key={at} {...menu.itemProps(at)} className="menu-item" data-state={stateOf(menu, at)} data-last={at === last || undefined} data-many={items.length > 6 || undefined} data-two={place?.two.includes(at) || undefined} data-cut={place?.cut[at]} title={place?.cut[at] && `${label} ${menu.noteOf(at)}`.trim()} style={put(where)}>
        {way.hasIcons && icon && <Icon>{icon}</Icon>}
        <span className="menu-name">{label}</span>
        <Note menu={menu} at={at} />
      </button>
    );
  };
  const list = items.map((_, at) => item(at, plan?.items[isUp ? items.length - 1 - at : at]));
  const danger = menu.danger && (isAsking ? <Question key="question" menu={menu} style={put(plan?.question ?? plan?.last)} /> : item(last, plan?.last));

  return (
    <Frame
      menu={menu}
      look={`block menu-${way.look}`}
      button={
        <>
          {!menu.row && <span>{menu.word}</span>}
          <Dots />
        </>
      }
      lit={
        menu.isOpen && (
          <span className="menu-lit" style={place?.lit}>
            {art && <Art {...art} half="owner" />}
          </span>
        )
      }
      isUp={isUp}
      style={place && { left: place.left, top: place.top, width: place.stand.width }}
    >
      {art && <Art {...art} half="menu" />}
      {isUp ? [danger, ...list] : [...list, danger]}
    </Frame>
  );
}
