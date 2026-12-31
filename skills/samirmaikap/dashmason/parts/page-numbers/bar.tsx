import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode, RefObject } from 'react';
import { Arrow, Dots } from './parts';
import type { Bar, PageList, Part, State } from './parts';
import { useBeforePaint, usePages } from './shared';
import type { PageNumbersProps } from './shared';
import './bar.css';

/** A drawing that is not needed is `false`. */
type Shape = false | [state: State | 'off' | 'flap', path: string];

/** Where the bar is, for a drawing: `x` to `e` is the page you are on, `start` and `end` are as wide as Previous and Next. */
export type Frame = Bar & { parts: Part[]; x: number; e: number; start: number; end: number; previous: boolean; next: boolean };

export type Drawing = {
  /** Behind the parts. */
  back?: Shape[];
  /** The shape of one part. */
  part: (part: Part, at: number) => string;
  /** Over the parts. */
  front?: Shape[];
};

export type Design = {
  /** The class name of the design. */
  look: string;
  /** Which parts there are, and where they stand. */
  lay: (bar: Bar) => Part[];
  draw: (frame: Frame) => Drawing;
  /** Something of its own over the bar. */
  over?: (frame: Frame) => ReactNode;
};

const HEIGHT = 44;
const percent = (part: number, whole: number) => `${((100 * part) / whole).toFixed(4)}%`;

/** The bar of Folders, Waves, Nest, Headline, Days, Slide, Ruler and Corner. A design says which parts there are and draws them. */
export function PagesBar({ look, lay, draw, over, ...props }: Design & PageNumbersProps) {
  const pages = usePages(props);
  const { page, more, labels, loading, error, print, last, go, news } = pages;
  const nav = useRef<HTMLElement>(null);
  const { width, measure } = useRoom(nav);
  const [open, setOpen] = useState<{ part: string; list: PageList }>();
  const toHere = useRef(false);

  // After a press on a page its button is gone, and the page you are on takes the focus
  useBeforePaint(() => {
    if (!toHere.current) return;
    toHere.current = false;
    nav.current?.querySelector<HTMLElement>('[aria-current]')?.focus({ preventScroll: true });
  });

  const big = width >= 600;
  const one = pages.pages === 1;
  const moreRoom = Math.ceil(measure(labels.more(print(last(page + 1) - last(page))))) + (big ? 58 : 36);
  const bar: Bar = {
    ...pages,
    width,
    measure,
    big,
    one,
    ends: one ? [0, 0] : more ? [0, moreRoom] : big ? [44, Math.max(88, Math.ceil(measure(labels.next)) + 54)] : [30, 30],
  };
  const parts = lay(bar);
  const at = parts.findIndex(({ state }) => state === 'here');
  const here = parts[at];
  if (!here) return null;
  const [first, final] = [parts[0] ?? here, parts[parts.length - 1] ?? here];
  const frame: Frame = {
    ...bar,
    parts,
    x: here.x,
    e: here.x + here.w,
    start: first.key === 'previous' ? first.w : first.x,
    end: final.key === 'next' ? final.w : width - final.x - final.w,
    previous: page > 1 && !more,
    next: page < pages.pages,
  };
  const { back = [], part: shape, front = [] } = draw(frame);
  const failed = error !== undefined && !more;
  const paint = (state: State | 'off' | 'flap') => (state === 'here' && failed ? 'bad' : state);

  const turn = (to: number) => {
    toHere.current = true;
    setOpen(undefined);
    go(to);
  };

  const press = ({ key, list, page: to, state }: Part) => {
    if (failed && state === 'here') turn(page);
    else if (list) setOpen({ part: key, list: list() });
    else if (key === 'previous' || key === 'next') { if (!(more && loading)) go(to ?? page); }
    else if (to !== undefined && to !== page) turn(to);
  };

  const layer = (shapes: Shape[]) =>
    shapes.some(Boolean) && (
      <svg viewBox={`0 0 ${width} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
        {shapes.map((each, i) => each && <path key={i} data-state={paint(each[0])} d={each[1]} />)}
      </svg>
    );
  const gone = (side: 'previous' | 'next') => (
    <button type="button" data-end={side} data-state="off" aria-disabled="true" aria-label={side === 'previous' ? labels.first : labels.last} style={{ width: percent(side === 'previous' ? frame.start : frame.end, width) }}>
      {side === 'next' && big && <span>{labels.next}</span>}
      <Arrow to={side} />
    </button>
  );

  const { title, children } = props;
  return (
    <section className={`page-numbers-bar ${look}`} data-card={title !== undefined || children !== undefined || undefined}>
      {title !== undefined && (
        <header>
          <h3>{title}</h3>
          <p>{pages.count}</p>
        </header>
      )}
      {children !== undefined && <div aria-busy={!more && (loading || failed)}>{children}</div>}
      <nav
        ref={nav}
        aria-label={props.label ?? 'Pages'}
        data-slim={!big || undefined}
        data-more={more || undefined}
        data-one={one || undefined}
        data-failed={failed || undefined}
      >
        {layer(back)}
        {!one && !more && page === 1 && gone('previous')}
        {parts.map((part, i) => {
          const { key, x, w, state, say, content, list } = part;
          const current = state === 'here';
          const common = {
            'data-state': paint(state),
            'data-alt': (Math.abs(i - at) % 2 === 0 && !current) || undefined,
            'data-end': key === 'previous' || key === 'next' ? key : undefined,
            style: { left: percent(x, width), width: percent(w, width), '--near': parts.length - Math.abs(i - at) } as CSSProperties,
          };
          const inside = (
            <>
              <svg data-shape viewBox={path`${x} 0 ${w} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true"><path d={shape(part, i)} /></svg>
              {current && failed ? <span>{measure(labels.retry) + 14 > w ? labels.shortRetry : labels.retry}</span> : content}
              {current && loading && !more && <Dots />}
            </>
          );
          if (say === undefined) return <div key={key} {...common}>{inside}</div>;
          return (
            <button
              key={key}
              type="button"
              {...common}
              aria-label={current && failed ? `${error}. ${labels.retry}` : list && current ? `${say}. ${labels.allPages}` : say}
              aria-current={current && !more ? 'page' : undefined}
              aria-haspopup={list && !(current && failed) ? 'dialog' : undefined}
              aria-expanded={list && !(current && failed) ? open?.part === key : undefined}
              aria-disabled={(more && loading && !current) || undefined}
              data-loading={(current && loading && !more) || undefined}
              onClick={() => press(part)}
            >
              {inside}
            </button>
          );
        })}
        {!one && !more && page === pages.pages && gone('next')}
        {layer(front)}
        {over?.(frame)}
        {open && (
          <Pop
            key={open.list.name}
            list={open.list}
            part={parts.find(({ key }) => key === open.part) ?? here}
            width={width}
            nav={nav}
            onOpen={(list) => setOpen({ part: open.part, list })}
            onPick={(to) => (to === page ? setOpen(undefined) : turn(to))}
            onClose={() => setOpen(undefined)}
          />
        )}
      </nav>
      <p role="status">{news}</p>
    </section>
  );
}

/** The width of the bar and of words in its font. A server has neither, so there it is 672 px and an estimate. */
function useRoom(nav: RefObject<HTMLElement | null>) {
  const [room, setRoom] = useState({ width: 672, font: '', fonts: 0 });
  useBeforePaint(() => {
    const element = nav.current;
    if (!element) return;
    const look = () => setRoom(({ fonts }) => ({ fonts, width: element.clientWidth || 672, font: getComputedStyle(element).fontFamily }));
    const loaded = () => setRoom((old) => ({ ...old, fonts: old.fonts + 1 }));
    look();
    const observer = new ResizeObserver(look);
    observer.observe(element);
    document.fonts.addEventListener('loadingdone', loaded);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', loaded);
    };
  }, [nav]);
  return { width: room.width, measure: (text: string, size = 15, weight = 600) => wide(text, size, weight, room.font) };
}

let pen: CanvasRenderingContext2D | null | undefined;
/** All digits are as wide as a 0, on the page too. */
function wide(text: string, size: number, weight: number, font: string) {
  const digits = text.replace(/\d/g, '0');
  if (!font) return digits.length * size * 0.56;
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return digits.length * size * 0.56;
  pen.font = `${weight} ${size}px ${font}`;
  return pen.measureText(digits).width;
}

const GAP = 8;

/** The pages behind a part, grown out of it. A press outside or Escape closes it. */
function Pop({ list, part, width, nav, onOpen, onPick, onClose }: {
  list: PageList;
  part: Part;
  width: number;
  nav: RefObject<HTMLElement | null>;
  onOpen: (list: PageList) => void;
  onPick: (page: number) => void;
  onClose: () => void;
}) {
  const pop = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ up: true, left: 0, top: 0 });
  const [w, h] = list.cell;
  const columns = Math.max(1, Math.min(list.columns, list.items.length, Math.floor((width - 2 * GAP) / w)));
  const size = { w: columns * w + 2 * GAP, h: Math.ceil(list.items.length / columns) * h + 2 * GAP };
  const x = Math.max(0, Math.min(width - size.w, part.x + part.w / 2 - size.w / 2));

  useBeforePaint(() => {
    const element = pop.current;
    const box = nav.current?.getBoundingClientRect();
    if (!element || !box) return;
    const up = box.top > size.h + 16 || box.top > innerHeight - box.bottom;
    setPlace({ up, left: box.left + scrollX, top: (up ? box.top - size.h - GAP : box.bottom + GAP) + scrollY });
    if (element.matches(':popover-open')) return;
    element.showPopover();
    (element.querySelector<HTMLElement>('button[data-state=here]') ?? element.querySelector('button'))?.focus({ preventScroll: true });
  }, [nav, size.h, width]);
  useEffect(() => {
    // The list moves with the page, but not with a part of the page that scrolls by itself
    const away = ({ target }: Event) => target !== document && (target as Node).contains(nav.current) && pop.current?.hidePopover();
    document.addEventListener('scroll', away, true);
    return () => document.removeEventListener('scroll', away, true);
  }, [nav]);

  const walk = (event: KeyboardEvent<HTMLDivElement>) => {
    const cells = [...event.currentTarget.querySelectorAll('button')];
    const now = cells.findIndex((cell) => cell === document.activeElement);
    const steps: Record<string, number> = { ArrowRight: now + 1, ArrowLeft: now - 1, ArrowDown: now + columns, ArrowUp: now - columns, Home: 0, End: cells.length - 1 };
    const to = steps[event.key];
    if (to === undefined && event.key !== 'Tab') return;
    event.preventDefault();
    if (to === undefined) pop.current?.hidePopover();
    else cells[to]?.focus();
  };

  // The neck goes from the list into the part, round where the two meet
  const left = Math.max(part.x + 4, x) - x;
  const right = Math.min(part.x + part.w - 4, x + size.w) - x;
  const [inLeft, inRight] = [left > 20, right < size.w - 20];
  const foot = size.h + GAP + 10;
  const neck = `M${inLeft ? left - 9 : left} ${size.h - 16}V${size.h}${inLeft ? `Q${left} ${size.h} ${left} ${size.h + 9}` : ''}V${foot}H${right}V${inRight ? `${size.h + 9}Q${right} ${size.h} ${right + 9} ${size.h}` : size.h}V${size.h - 16}Z`;
  const body = box(0, 0, size.w, size.h, 14, 14, inRight ? 14 : 0, inLeft ? 14 : 0);
  const tab = list.items.findIndex(({ state }) => state === 'here');

  return (
    <div
      ref={pop}
      popover="auto"
      role="dialog"
      aria-label={list.name}
      data-pop={place.up ? 'up' : 'down'}
      style={{ left: place.left + x, top: place.top, width: size.w, height: size.h, '--columns': columns, '--cell': `${h}px` } as CSSProperties}
      onKeyDown={walk}
      onToggle={({ newState }) => newState === 'closed' && onClose()}
    >
      <svg data-halo width={size.w} height={size.h} aria-hidden="true"><path d={body} /><path d={neck} /></svg>
      <svg data-state={part.state} width={size.w} height={size.h} aria-hidden="true"><path d={body} /><path d={neck} /></svg>
      <div>
        {list.items.map((item, i) => (
          <button
            key={i}
            type="button"
            data-state={item.state}
            aria-label={item.say}
            aria-current={item.state === 'here' && 'page' in item ? 'page' : undefined}
            tabIndex={i === Math.max(0, tab) ? 0 : -1}
            onClick={() => ('page' in item ? onPick(item.page) : onOpen(item.list()))}
          >
            <span>{item.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const round = (value: number) => +value.toFixed(2);

/** A box with four round corners, clockwise from the top left. */
export function box(x: number, y: number, w: number, h: number, a: number, b = a, c = a, d = a) {
  const most = Math.min(w, h) / 2;
  const [p = 0, q = 0, r = 0, s = 0] = [a, b, c, d].map((corner) => Math.min(corner, most));
  const [right, bottom] = [x + w, y + h];
  return path`M${x + p} ${y}H${right - q}Q${right} ${y} ${right} ${y + q}V${bottom - r}Q${right} ${bottom} ${right - r} ${bottom}H${x + s}Q${x} ${bottom} ${x} ${bottom - s}V${y + p}Q${x} ${y} ${x + p} ${y}Z`;
}

/** Writes a path with at most two digits after the point, so that a server and a browser write the same one. */
export const path = (words: TemplateStringsArray, ...values: (number | string)[]) =>
  words.reduce((all, word, i) => all + (typeof values[i - 1] === 'number' ? round(values[i - 1] as number) : values[i - 1]) + word);
