import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, FocusEvent, ReactNode, RefObject } from 'react';
import { CROSS, LABELS } from './shared';
import type { AlertItem, AlertProps, Labels, Tone } from './shared';
import { edge } from './shapes';
import type { Box, Shape, Space } from './shapes';
import './page.css';

type Look = {
  look: string;
  art: (space: Space, item: AlertItem) => Shape[];
  /** The ground goes through the whole row, so the words of the row change their colour with it. */
  isWide?: boolean;
  /** All messages stand under the menu, and the name of what they are about wears their colour. */
  isPocket?: boolean;
  /** The sign of each tone, when the design shows one. */
  signs?: Record<Tone, ReactNode>;
  /** Stands below the messages in the menu. */
  foot?: ReactNode;
};

/** In its row, in the menu, or in the menu while nothing else on the page shows what it is about. */
type Spot = 'row' | 'menu' | 'alone';

type Time = { key: string; left: number; loud: number; phase: number; since: number };

type Page = Look & {
  root: RefObject<HTMLDivElement | null>;
  items: AlertItem[];
  spots: Record<string, Spot>;
  labels: Labels;
  /** The time that each message has left. It goes on when a message moves to another place. */
  times: Map<string, Time>;
  addPlace: (about: string, place: HTMLElement) => () => void;
  act: (item: AlertItem) => void;
  close: (item: AlertItem) => void;
  /** A button that comes up under the pointer does not take the second press of a double click. */
  isTooSoon: () => boolean;
};

const PageContext = createContext<Page | null>(null);

function usePage() {
  const page = useContext(PageContext);
  if (!page) throw new Error('AlertPlace and AlertRoom stand inside one of the designs, such as AlertCoin.');
  return page;
}

const FOREVER = Infinity;
/** Seconds until the first shout is over. */
const CALM = 6;
const GUARD = 600;
const secondsOf = ({ tone, seconds, action }: AlertItem) => (tone === 'now' ? FOREVER : (seconds ?? { done: action ? 10 : 5, open: 20, bad: FOREVER }[tone]));
const nameOf = (about: string) => `[data-alert-about="${CSS.escape(about)}"]`;
const rowOf = (place: Element) => place.closest('tr, [role="row"], li') ?? place.parentElement;

/** Your page, and the messages that stand in it. */
export function AlertPage({ look, art, isWide, isPocket, signs, foot, items, onAction, onClose, labels, children }: AlertProps & Look) {
  const root = useRef<HTMLDivElement>(null);
  const [places] = useState(() => new Map<string, HTMLElement>());
  const [times] = useState(() => new Map<string, Time>());
  const [spots, setSpots] = useState<Record<string, Spot>>({});
  const [changes, setChanges] = useState(0);
  const pressed = useRef(-GUARD);

  const addPlace = useCallback(
    (about: string, place: HTMLElement) => {
      places.set(about, place);
      setChanges((count) => count + 1);
      return () => {
        places.delete(about);
        setChanges((count) => count + 1);
      };
    },
    [places],
  );

  // A message keeps the place where it came up. It moves only when its row is no longer there.
  useLayoutEffect(() => {
    const next: Record<string, Spot> = {};
    for (const { id, about } of [...items].reverse()) {
      const place = about ? places.get(about) : undefined;
      const name = about ? root.current?.querySelector(nameOf(about)) : undefined;
      const isFree = !items.some((other) => other.id !== id && other.about === about && next[other.id] === 'row');
      const isShown = about === undefined || (place ? isPocket && isSeen(place) : !!name);
      const old = spots[id];
      if (old === 'alone' || (old === 'row' && place)) next[id] = old;
      else if (old === 'menu') next[id] = about === undefined || place || name ? 'menu' : 'alone';
      else if (place && !isPocket && isFree && isSeen(place)) next[id] = 'row';
      else next[id] = isShown ? 'menu' : 'alone';
    }
    if (JSON.stringify(next) !== JSON.stringify(spots)) setSpots(next);
    for (const id of times.keys()) if (!(id in next)) times.delete(id);
  }, [items, changes, spots, isPocket, places, times]);

  const focus = useReturnOfFocus(root, items);
  const page: Page = {
    ...{ look, art, isWide, isPocket, signs, foot, root, items, spots, times, addPlace },
    labels: { ...LABELS, ...labels },
    act: (item) => {
      pressed.current = performance.now();
      onAction?.(item);
    },
    close: (item) => onClose?.(item),
    isTooSoon: () => performance.now() - pressed.current < GUARD,
  };

  return (
    <PageContext value={page}>
      <div className={`alert-page ${look}`} ref={root} {...focus}>
        {children}
        <News items={items} labels={page.labels} />
      </div>
    </PageContext>
  );
}

/** Can somebody see the row now? */
function isSeen(place: HTMLElement) {
  const { top, bottom } = (rowOf(place) ?? place).getBoundingClientRect();
  return top >= 0 && bottom <= innerHeight;
}

/** Reads every message one time. A new line is added, so nothing is read twice. */
function News({ items, labels }: { items: AlertItem[]; labels: Labels }) {
  const lines = (isBad: boolean) =>
    items
      .filter(({ tone }) => (tone === 'bad') === isBad)
      .map(({ id, text, about, action }) => (
        <p key={`${id} ${text}`}>
          {text}
          {about && !text.includes(about) && `, ${about}`}
          {action && `. ${labels.key(action)}`}
        </p>
      ));
  return (
    <div className="alert-news">
      <div aria-live="polite">{lines(false)}</div>
      <div role="alert" aria-atomic="false">{lines(true)}</div>
    </div>
  );
}

/** F8 goes to the newest message, and Escape closes the one you stand in. When what you stood on goes away, you stand on what took its place. */
function useReturnOfFocus(root: RefObject<HTMLDivElement | null>, items: AlertItem[]) {
  const last = useRef<{ element: HTMLElement; about: string } | null>(null);
  const before = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const jump = (event: KeyboardEvent) => {
      const buttons = [...(root.current?.querySelectorAll<HTMLElement>('.alert-action') ?? [])];
      if (event.key !== 'F8' || !buttons.length) return;
      event.preventDefault();
      const order = items.flatMap(({ id }) => buttons.filter((button) => button.dataset.alertId === id));
      const active = document.activeElement;
      const at = order.findIndex((button) => button.closest('.alert-message')?.contains(active));
      if (at < 0 && active instanceof HTMLElement && active !== document.body) before.current = active;
      order[(at + 1) % order.length]?.focus();
    };
    document.addEventListener('keydown', jump);
    return () => document.removeEventListener('keydown', jump);
  }, [root, items]);

  useLayoutEffect(() => {
    if (!last.current || last.current.element.isConnected || document.activeElement !== document.body) return;
    const { about } = last.current;
    const here = [...(root.current?.querySelectorAll<HTMLElement>('[data-alert-for]') ?? [])].filter(({ dataset }) => dataset.alertFor === about);
    const message = here.find((element) => element.matches('.alert-message'));
    const place = here.find((element) => element.matches('.alert-place'));
    const from = before.current?.isConnected ? before.current : undefined;
    const next = message ?? from ?? place?.querySelector<HTMLElement>('button, a[href]') ?? place ?? root.current?.querySelector<HTMLElement>('.alert-room');
    if (!message) before.current = null;
    last.current = null;
    next?.focus({ preventScroll: true });
  });

  return {
    onFocus: ({ target }: FocusEvent<HTMLElement>) => {
      const about = target.closest<HTMLElement>('[data-alert-for]')?.dataset.alertFor;
      last.current = about === undefined ? null : { element: target, about };
    },
    onBlur: () => {
      last.current = null;
    },
  };
}

/** Stands in the last cell of a row, around what the cell shows. A message about this row takes its place. */
export function AlertPlace({ about, children }: { about: string; children?: ReactNode }) {
  const { items, spots, addPlace, isTooSoon } = usePage();
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (root.current ? addPlace(about, root.current) : undefined), [about, addPlace]);

  const all = items.filter((item) => item.about === about);
  const here = all.find(({ id }) => spots[id] === 'row');
  return (
    <div className="alert-place" ref={root} data-alert-for={about} tabIndex={-1} onClickCapture={(event) => !here && isTooSoon() && event.stopPropagation()}>
      {here ? <Message key={here.id} item={here} /> : !all.length && children}
    </div>
  );
}

/** The free room under your menu. A message stands here when its row is not in view, and when it is about an entry of the menu. */
export function AlertRoom() {
  const { items, spots, foot, close } = usePage();
  const root = useRef<HTMLDivElement>(null);
  const here = items.filter(({ id }) => spots[id] === 'menu' || spots[id] === 'alone');

  // When the menu is full, the oldest message that needs nothing makes room.
  useLayoutEffect(() => {
    const menu = root.current?.parentElement;
    if (!root.current || !menu || root.current.getBoundingClientRect().bottom <= menu.getBoundingClientRect().bottom + 1) return;
    const oldest = here.slice(1).findLast(({ tone }) => tone === 'done' || tone === 'open');
    if (oldest) close(oldest);
  });

  return (
    <div className="alert-room" ref={root} tabIndex={-1}>
      {here.map((item, index) => <Message key={item.id} item={item} isFirst={!index} inMenu />)}
      {foot}
    </div>
  );
}

function Message({ item, inMenu = false, isFirst = false }: { item: AlertItem; inMenu?: boolean; isFirst?: boolean }) {
  const { art, signs, spots, labels, times, act, close } = usePage();
  const root = useRef<HTMLDivElement>(null);
  const { id, tone, text, action, about = '' } = item;
  const lift = useId();

  const time = useTime(item, root);
  const places = usePlaces(item, root, inMenu, isFirst);
  const space = places && { ...places, ...time, tone, inMenu };
  useNamesInColour(item, root, space);

  const isClosed = tone === 'open' || tone === 'bad';
  const isStale = () => performance.now() - (times.get(id)?.since ?? 0) < GUARD;
  return (
    <div
      className="alert-message"
      ref={root}
      role="group"
      aria-label={about ? labels.about(about) : text}
      tabIndex={-1}
      data-tone={tone}
      data-alert-for={about}
      data-two-lines={(places && places.text.h > 24) || undefined}
      onKeyDown={(event) => event.key === 'Escape' && tone !== 'now' && close(item)}
    >
      {space && (
        <svg className="alert-art" style={{ left: -space.box.x, top: -space.box.y, '--lift': `url(#${lift})` } as CSSProperties} aria-hidden="true">
          {/* An SVG filter, because Safari leaves out what CSS does to a part of a drawing */}
          <filter id={lift} x={space.box.x - 20} y={space.box.y - 20} width={space.box.w + 40} height={space.box.h + 40} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feDropShadow className="alert-shade" dx="0" dy="1" stdDeviation="5" />
          </filter>
          <g>{art(space, item).map(([part, path], index) => <path key={index} data-part={part} d={path} />)}</g>
        </svg>
      )}
      {signs && <span className="alert-sign" aria-hidden="true">{item.icon ?? signs[tone]}</span>}
      <span className="alert-text">
        {text}
        {spots[id] === 'alone' && !text.includes(about) && <i>{about}</i>}
      </span>
      {(action || isClosed) && (
        <span className="alert-buttons">
          {action && <button className="alert-action" type="button" data-alert-id={id} onClick={() => !isStale() && act(item)}>{action}</button>}
          {isClosed && <button className="alert-close" type="button" aria-label={labels.close(text)} onClick={() => !isStale() && close(item)}>{CROSS}</button>}
        </span>
      )}
    </div>
  );
}

/** Runs only while somebody can see the message. It stands still while you point at it, stand in it with the keyboard, or look at another window. */
function useTime(item: AlertItem, root: RefObject<HTMLElement | null>) {
  const { times, close } = usePage();
  const [shown, setShown] = useState({ left: 1, loud: 1, phase: 0, isCalm: false });
  const { id, tone, text } = item;
  const all = secondsOf(item);
  const end = useRef(() => {});
  useEffect(() => {
    end.current = () => close(item);
  });

  useLayoutEffect(() => {
    // It begins again when the message changes, and goes on when only its place does.
    const key = `${tone} ${text}`;
    const old = times.get(id);
    const time = old?.key === key ? old : { key, left: all, loud: 1, phase: 0, since: performance.now() };
    times.set(id, time);

    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let last = performance.now();
    let frame = 0;
    const draw = () => {
      const isCalm = calm.matches;
      const part = (rest: number, seconds: number) => Math.max(0, (isCalm ? Math.ceil(rest) : rest) / seconds);
      const left = all === FOREVER ? 1 : part(time.left, all);
      const next = { left, loud: tone === 'done' ? left : part(time.loud * CALM, CALM), phase: isCalm ? 0 : time.phase, isCalm };
      setShown((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
    };
    const step = (now: number) => {
      // The first frame can carry a time from before the message came.
      const passed = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      if (tone === 'now') time.phase += passed * 4;
      else time.loud = Math.max(0, time.loud - passed / CALM);
      if (!root.current?.matches(':hover, :focus-visible, :has(:focus-visible)') && document.hasFocus()) time.left -= passed;
      draw();
      if (time.left <= 0) end.current();
      else frame = requestAnimationFrame(step);
    };
    draw();
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [id, tone, text, all, times, root]);

  return shown;
}

/** Measures where everything is, again when something moves. */
function usePlaces(item: AlertItem, root: RefObject<HTMLElement | null>, inMenu: boolean, isFirst: boolean) {
  const { root: page, items, isPocket } = usePage();
  const [places, setPlaces] = useState<Pick<Space, 'box' | 'text' | 'button' | 'entry' | 'columns'> | null>(null);

  useLayoutEffect(() => {
    const message = root.current;
    const text = message?.querySelector('.alert-text');
    const row = message && rowOf(message);
    if (!message || !text || !row) return;
    const place = message.parentElement;
    const host = inMenu ? message : row;
    const menu = place?.parentElement;
    const name = inMenu && isFirst && !isPocket && item.about ? menu?.querySelector(nameOf(item.about)) : undefined;
    const button = message.querySelector(inMenu || item.tone === 'done' ? '.alert-action' : '.alert-buttons');

    const measure = () => {
      const zero = host.getBoundingClientRect();
      const from = (part: Element | Range): Box => {
        const { left, top, width, height } = part.getBoundingClientRect();
        return { x: left - zero.left, y: top - zero.top, w: width, h: height };
      };
      const words = cellsOf(row, message).map((cell) => from(inkOf(cell)));
      const next = {
        box: from(message),
        text: from(inkOf(text)),
        button: button ? from(button) : null,
        entry: name ? from(name) : null,
        columns: inMenu
          ? []
          : words.map(({ x }, index): [number, number] => {
              const before = words[index - 1];
              if (!before) return [8, 0];
              const gap = Math.min(12, (x - before.x - before.w) / 2);
              return [x - gap, Math.max(0, Math.min(4, gap - 2))];
            }),
      };
      // A text of three lines needs a higher row.
      if (!inMenu && place) place.style.minHeight = `${next.text.h + 14}px`;
      setPlaces((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
    };

    measure();
    const observer = new ResizeObserver(measure);
    for (const part of [message, host, menu, name]) if (part) observer.observe(part);
    void document.fonts.ready.then(measure);
    return () => {
      observer.disconnect();
      if (place) place.style.minHeight = '';
    };
  }, [item, items, inMenu, isFirst, isPocket, page, root]);

  return places;
}

/** The words themselves, not the box around them. */
function inkOf(element: Element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range;
}

/** The cells of the row that show something, without the one that holds the message. */
const cellsOf = (row: Element, message: Element) => [...row.children].filter((cell): cell is HTMLElement => cell instanceof HTMLElement && !cell.contains(message) && !!cell.offsetWidth && !!cell.textContent);

/** The words that a message lies behind take the colour that can be read there. */
function useNamesInColour({ about, tone }: AlertItem, root: RefObject<HTMLElement | null>, space: Space | null) {
  const { root: page, isWide, isPocket } = usePage();
  const isJoined = !!space?.inMenu && !!about && (isPocket || !!space.entry);
  const start = space && isWide && !space.inMenu ? edge(space)[0] : FOREVER;
  const dry = space?.columns.filter(([x]) => x + 1 < start).length ?? 0;

  useLayoutEffect(() => {
    const name = isJoined && about ? page.current?.querySelector<HTMLElement>(nameOf(about)) : undefined;
    if (!name) return;
    name.dataset.alertTone = tone;
    // The mark around a number keeps off the words beside it.
    const { right } = inkOf(name).getBoundingClientRect();
    const gap = Math.min(...[...(rowOf(name)?.children ?? [])].map((cell) => inkOf(cell).getBoundingClientRect().left - right).filter((room) => room > 0), 14) - 4;
    name.style.setProperty('--alert-gap', `${Math.max(0, gap)}px`);
    return () => {
      delete name.dataset.alertTone;
      name.style.removeProperty('--alert-gap');
    };
  }, [isJoined, about, tone, page]);

  useLayoutEffect(() => {
    const row = root.current && isWide && rowOf(root.current);
    const cells = row && root.current ? cellsOf(row, root.current).slice(dry) : [];
    for (const cell of cells) cell.dataset.alertUnder = tone;
    return () => {
      for (const cell of cells) delete cell.dataset.alertUnder;
    };
  }, [dry, tone, isWide, root]);
}
