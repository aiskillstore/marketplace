import { Fragment, useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent, ReactNode, Ref } from 'react';
import { defaultLabels, useStatus } from './shared';
import type { ButtonItem, ButtonProps, ButtonStatus } from './shared';
import './set.css';

declare const process: { env: { NODE_ENV?: string } };

/** The height of one button. Every shape is worked out from it. */
export const HEIGHT = 48;

export type Kind = 'main' | 'second' | 'quiet' | 'more';

/** `split`: the last bit has come off and is a button of its own. */
export type Stage = 'rest' | 'pressed' | 'working' | 'split';

/** What a button is drawn with. Every path begins at the corner of its box. */
export type Shape = {
  /** The button in its own colour. */
  ground?: string;
  /** The part that the light has reached, or all of it once the work is done. */
  light?: string;
  /** The last bit: Undo or Try again. */
  last?: string;
  /** A part in a second shade, and the same for the last bit. */
  shade?: string;
  lastShade?: string;
  /** The light is cut off here, in px from the left. */
  lightTo?: number;
  /** The ground begins here, or it would shine through as a thin dark line where the light covers it. */
  groundFrom?: number;
  /** The light keeps this far away from a point. */
  hole?: { x: number; y: number; radius: number };
};

export type Box = {
  x: number;
  y: number;
  width: number;
  height: number;
  /** The width of the drawing, where it reaches further than the box. */
  faceWidth?: number;
  /** Where the words begin. Without it they stand in the middle. */
  textX?: number;
  /** The middle of the words, where that is not the middle of the box. */
  middleX?: number;
  middleY?: number;
  /** The icon stands above the words. */
  upright?: boolean;
  /** Where the light waits for the answer, and where the last bit begins. */
  cut?: number;
  /** The middle of the words Undo and Try again. */
  last?: { x: number; y?: number };
  /** `x` is how far the light is. */
  draw: (stage: Stage, x: number) => Shape;
};

/** What a drawing has to make room for. All widths in px. */
export type Plan = {
  kinds: Kind[];
  /** The label of each button. */
  names: number[];
  /** The longest of the words for at work, done and failed. */
  news: number;
  /** Undo or Try again, with the space round it. */
  last: number;
  /** The longest words of the main button on two lines. */
  twoLines: number;
  /** The place that the buttons stand in, and the padding of the card round it. */
  width: number;
  padding: number;
  corner: number;
  /** Something can stand beside the buttons. */
  company: boolean;
};

export type Layout = {
  /** Less width than this is not enough. */
  need: number;
  height: number;
  /** Without it the set is as wide as its place. */
  width?: number;
  /** The words of the main button wrap at this width. */
  wrap?: number;
  /** The buttons stand beside what the card says, and not under it. */
  beside?: boolean;
  boxes: Box[];
};

export type Drawing = {
  /** The size of the words on the main button in a set. */
  size?: number;
  icons?: boolean;
  /** Can only be drawn with all four buttons. */
  four?: boolean;
  set: (plan: Plan) => Layout;
  /** One button that stands alone. */
  alone: (kind: Kind, plan: Plan) => Box;
};

type SetProps = ButtonProps & { look: string; drawing: Drawing };

/** The set that the eight drawings share. A drawing says where the buttons stand and which shape they have. */
export function ButtonSet({ look, drawing, ...props }: SetProps) {
  const { label, children, onUndo, padding = 0 } = props;
  const items = props.items.slice(0, 4);
  const labels = { ...defaultLabels, ...props.labels };
  const { place, room } = useRoom();
  const { status, press, undo } = useStatus(props);
  const light = useLight(status);
  const [held, setHeld] = useState(false);
  const [undone, setUndone] = useState(false);
  const [hushed, setHushed] = useState(false);
  const main = useRef<HTMLElement>(null);

  const count = props.items.length;
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return;
    if (count > 4) console.warn(`The button set "${look}" shows up to four buttons and got ${count}.`);
    else if (drawing.four && count > 1 && count < 4) console.warn(`The button set "${look}" is drawn for four buttons, or for one alone, and got ${count}. All other sets take the same props and any number up to four.`);
  }, [look, drawing, count]);

  const first = items[0];
  if (!first) return <>{children}</>;

  const alone = items.length === 1;
  const kinds: Kind[] = alone ? [first.iconOnly ? 'more' : (first.kind ?? 'main')] : items.map(({ iconOnly }, index) => kindAt(index, iconOnly && index === items.length - 1));
  const size = (!alone && drawing.size) || 15;
  const { layout, limits } = arrange(drawing, alone, {
    kinds,
    names: items.map((item, index) => room.measure(item.label, index ? 15 : size)),
    news: Math.max(...[labels.working, labels.done, labels.failed].map((text) => room.measure(text, size))),
    last: Math.max(room.measure(labels.undo, 15), room.measure(labels.again, 15)) + 26,
    twoLines: Math.max(...[first.label, labels.working, labels.done, labels.failed].map((text) => onTwoLines(text, (part) => room.measure(part, size)))) + 1,
    width: room.width,
    padding,
    corner: room.corner,
    company: Boolean(children),
  });

  const now = light.status;
  const busy = now === 'working' || now === 'done';
  const splits = now === 'failed' || (now === 'done' && Boolean(onUndo));

  return (
    <div
      ref={place}
      className={`button-place button-${look}`}
      data-alone={alone || undefined}
      data-icons={drawing.icons}
      data-beside={layout.beside || undefined}
      data-hushed={hushed || undefined}
      style={{ '--padding': `${padding}px`, '--size': `${size}px` } as CSSProperties}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setHushed(true);
        // A key that is held down presses once.
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
      }}
      onBlur={() => setHushed(false)}
      onPointerLeave={() => setHushed(false)}
    >
      {children && <div className="button-text">{children}</div>}
      <div className="button-set" role={alone ? undefined : 'group'} aria-label={alone ? undefined : label} style={{ width: layout.width, height: layout.height }}>
        {layout.boxes.map((box, index) => {
          const item = items[index]!;
          const kind = kinds[index]!;
          const isFirst = index === 0;
          const state = isFirst ? now : 'rest';
          const shape = drawAt(box, state, { pressed: isFirst && held, splits, reach: light.reach, start: kind === 'main' ? 44 : 20 });
          const words = state === 'rest' ? item.label : labels[state];
          const icon = kind === 'more' ? (item.icon ?? <Dots />) : drawing.icons && ({ rest: item.icon, working: item.icon, done: <Sign name="done" />, failed: <Sign name="failed" /> })[state];
          const face = { box, icon, words: kind === 'more' ? undefined : words, short: limits?.[index ? 'others' : state === 'rest' ? 'name' : 'news'], wrap: isFirst ? layout.wrap : undefined };

          return (
            <Fragment key={index}>
              <Pressable
                button={isFirst ? main : undefined}
                item={item}
                box={box}
                kind={kind}
                state={state}
                below={layout.height - box.y + 8}
                onClick={(event) => {
                  if (item.disabled || (isFirst && (busy || light.isFresh()))) return event.preventDefault();
                  if (!isFirst) return item.onClick?.(event);
                  setUndone(false);
                  press(event);
                }}
                onHold={(on) => setHeld(on && isFirst && now === 'rest' && !item.disabled)}
              >
                <Face {...face} name="ground" shape={shape.ground} shade={shape.shade} from={shape.groundFrom} />
                <Face {...face} name="light" shape={shape.light} shade={shape.shade} to={shape.lightTo} hole={shape.hole} />
                <Ring box={box} shape={state === 'done' || state === 'failed' ? shape.light : shape.ground} />
              </Pressable>
              {shape.last && (
                <button
                  type={state === 'failed' ? (item.type ?? 'button') : 'button'}
                  className="button-one"
                  data-kind="last"
                  data-state={state}
                  aria-label={`${state === 'failed' ? labels.again : labels.undo}, ${words}`}
                  style={frameOf(box)}
                  onClick={(event) => {
                    if (light.isFresh()) return event.preventDefault();
                    // This button goes away now, so the main one takes the cursor.
                    main.current?.focus();
                    if (state === 'failed') return void press(event);
                    undo();
                    setUndone(true);
                  }}
                >
                  <Face
                    name="ground"
                    box={{ ...box, textX: undefined, middleX: box.last?.x ?? ((box.cut ?? 0) + box.width) / 2 + 1, middleY: box.last?.y ?? box.middleY }}
                    shape={shape.last}
                    shade={shape.lastShade}
                    icon={drawing.icons && <Sign name={state === 'failed' ? 'again' : 'undo'} />}
                    words={state === 'failed' ? labels.again : labels.undo}
                  />
                  <Ring box={box} shape={shape.last} />
                </button>
              )}
            </Fragment>
          );
        })}
      </div>
      <p className="button-hidden" role="status">
        {now === 'rest' ? undone && labels.undone : labels[now]}
      </p>
    </div>
  );
}

const kindAt = (index: number, iconOnly?: boolean): Kind => (iconOnly ? 'more' : ((['main', 'second', 'quiet'] as const)[index] ?? 'more'));

/** At which width words end in dots: the label of the main button, what follows on it, and the labels of the others. */
type Limits = { name: number; news: number; others: number };

/** Lays the buttons out. Where the place is too narrow, the longest words are cut until everything fits. */
function arrange(drawing: Drawing, alone: boolean, plan: Plan): { layout: Layout; limits?: Limits } {
  if (alone) {
    const box = drawing.alone(plan.kinds[0]!, plan);
    return { layout: { need: box.width, width: box.width, height: box.height, boxes: [box] } };
  }
  const layout = drawing.set(plan);
  if (layout.need <= plan.width) return { layout };

  const cut = ({ name, news, others }: Limits) =>
    drawing.set({ ...plan, names: plan.names.map((width, index) => Math.min(width, index ? others : name)), news: Math.min(plan.news, news), twoLines: Math.min(plan.twoLines, news) });
  const longest = (limitsFor: (width: number) => Limits) => {
    let [fits, tooLong] = [24, 2 * plan.width];
    while (tooLong - fits > 1) {
      const middle = (fits + tooLong) / 2;
      if (cut(limitsFor(middle)).need > plan.width) tooLong = middle;
      else fits = middle;
    }
    return Math.floor(fits);
  };
  const others = longest((width) => ({ name: width, news: width, others: width }));
  // Where the others are what makes it tight, the main button still has room for its own words.
  const news = longest((width) => ({ name: others, news: width, others }));
  const name = longest((width) => ({ name: width, news, others }));
  const limits = { name, news, others };
  return { layout: cut(limits), limits };
}

/** The narrowest that some words can be on two lines. */
function onTwoLines(text: string, measure: (part: string) => number) {
  const words = text.split(' ');
  return Math.min(...words.map((_, index) => Math.max(measure(words.slice(0, index).join(' ')), measure(words.slice(index).join(' ')))));
}

type Moment = { pressed: boolean; splits: boolean; reach: number; start: number };

function drawAt(box: Box, state: ButtonStatus, { pressed, splits, reach, start }: Moment): Shape {
  if (state === 'rest') return box.draw(pressed ? 'pressed' : 'rest', start);
  if (state === 'working') return box.draw('working', Math.max(start, (box.cut ?? box.width - 16) * reach));
  if (box.cut && splits) return box.draw('split', box.cut);
  const { ground, shade } = box.draw('rest', 0);
  return { light: ground, shade };
}

const frameOf = ({ x, y, width, height }: Box): CSSProperties => ({ left: x, top: y, width, height });

/* ---- Pieces ---- */

type PressableProps = {
  button?: Ref<HTMLElement>;
  item: ButtonItem;
  box: Box;
  kind: Kind;
  state: ButtonStatus;
  /** How far under the top of the button the reason hangs: under the whole set, so it covers no other button. */
  below: number;
  onClick: (event: MouseEvent<HTMLElement>) => void;
  onHold: (on: boolean) => void;
  children: ReactNode;
};

function Pressable({ button, item, box, kind, state, below, onClick, onHold, children }: PressableProps) {
  const id = useId();
  const reason = item.disabled && item.hint;
  const shared = {
    className: 'button-one',
    'data-kind': kind,
    'data-state': state,
    'data-off': item.disabled || undefined,
    'aria-label': item.label,
    'aria-disabled': item.disabled || state === 'working' || state === 'done' || undefined,
    'aria-expanded': item.open,
    'aria-describedby': reason ? id : undefined,
    style: frameOf(box),
    onClick,
    onPointerDown: () => onHold(true),
    onPointerUp: () => onHold(false),
    onPointerCancel: () => onHold(false),
    onPointerLeave: () => onHold(false),
  };
  const content = (
    <>
      {children}
      {reason && (
        <span id={id} role="tooltip" className="button-hint" style={{ top: below }}>
          {reason}
        </span>
      )}
    </>
  );

  return item.href && !item.disabled ? (
    <a ref={button as Ref<HTMLAnchorElement>} href={item.href} {...shared}>
      {content}
    </a>
  ) : (
    <button ref={button as Ref<HTMLButtonElement>} type={item.type ?? 'button'} {...shared}>
      {content}
    </button>
  );
}

type FaceProps = {
  name: 'ground' | 'light';
  box: Box;
  shape?: string;
  shade?: string;
  from?: number;
  to?: number;
  hole?: Shape['hole'];
  icon?: ReactNode;
  words?: string;
  /** The words end in dots at this width, or wrap at that one. */
  short?: number;
  wrap?: number;
};

const clip = (shape: string) => ({ clipPath: `path("${shape}")` });

/** The words are written on the ground and on the light, so they change their colour exactly where the light ends. */
function Face({ name, box, shape, shade, from = 0, to, hole, icon, words, short, wrap }: FaceProps) {
  if (!shape) return null;
  const mask =
    (from > 0 && `linear-gradient(90deg, transparent ${Math.floor(from)}px, currentColor ${Math.floor(from)}px)`) ||
    (hole && `radial-gradient(circle at ${hole.x}px ${hole.y}px, transparent ${hole.radius}px, currentColor ${hole.radius + 0.7}px)`) ||
    undefined;

  return (
    <span className={`button-face button-${name}`} style={{ ...clip(shape), width: to ?? box.faceWidth, maskImage: mask }} aria-hidden="true">
      {shade && <span className="button-shade" style={{ ...clip(shade), width: box.width }} />}
      <span className="button-words" data-middle={box.textX === undefined || undefined} data-upright={box.upright || undefined} style={{ left: box.textX ?? box.middleX ?? box.width / 2, top: box.middleY ?? box.height / 2 }}>
        {icon && <span className="button-icon">{icon}</span>}
        {words && (
          <span className="button-word" style={wrap ? { width: wrap } : { maxWidth: short }} data-wrap={wrap ? true : undefined}>
            {words}
          </span>
        )}
      </span>
    </span>
  );
}

/** The keyboard ring follows the drawing, just inside its edge. */
function Ring({ box, shape = '' }: { box: Box; shape?: string }) {
  return (
    <svg className="button-ring" style={{ ...clip(shape), width: box.faceWidth }} aria-hidden="true">
      <path d={shape} />
      <path d={shape} />
    </svg>
  );
}

const Dots = () => (
  <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor">
    <circle cx="4" cy="10" r="2" />
    <circle cx="10" cy="10" r="2" />
    <circle cx="16" cy="10" r="2" />
  </svg>
);

const SIGNS = {
  done: 'm5 12.8 4.6 4.6L19 7.6',
  failed: 'M12 5.5v8M12 18.2v.1',
  undo: 'M5 4.5V10h5.5M5.4 9.8a7.6 7.6 0 1 1-.6 5.2',
  again: 'M19 4.5V10h-5.5M18.6 9.8a7.6 7.6 0 1 0 .6 5.2',
};

const Sign = ({ name }: { name: keyof typeof SIGNS }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={SIGNS[name]} />
  </svg>
);

/* ---- The place and its words: guessed on the server, measured in the browser ---- */

type Room = { width: number; corner: number; measure: (text: string, size: number) => number };

const guessed: Room = { width: 480, corner: 20, measure: (text, size) => Math.ceil(text.length * size * 0.52) };

function useRoom() {
  const place = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(guessed);

  useEffect(() => {
    const element = place.current;
    const pen = document.createElement('canvas').getContext('2d');
    if (!element || !pen) return;
    const look = () => {
      // In a closed tab nothing has a size. The last one stays until the tab opens.
      if (!element.clientWidth) return;
      const { fontFamily, borderBottomRightRadius } = getComputedStyle(element);
      setRoom({
        width: element.clientWidth,
        corner: parseFloat(borderBottomRightRadius),
        measure(text, size) {
          pen.font = `600 ${size}px ${fontFamily}`;
          return Math.ceil(pen.measureText(text).width);
        },
      });
    };
    const observer = new ResizeObserver(look);
    observer.observe(element);
    // A font that arrives late has other widths.
    document.fonts.addEventListener('loadingdone', look);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', look);
    };
  }, []);

  return { place, room };
}

/* ---- The light ---- */

/** The way to the end, and the way back when it failed. */
const FORWARD = 1400;
const BACK = 320;
/** So long after a change a press does nothing: it is the second half of a double click. */
const DEAF = 600;

type Light = { status: ButtonStatus; reach: number };

/** What is drawn of the status. The light runs while it works, waits at the end for the answer, and runs back before the button says that it failed. */
function useLight(status: ButtonStatus) {
  const [light, setLight] = useState<Light>({ status, reach: 1 });
  const drawn = useRef(light);
  const changed = useRef(-DEAF);

  useEffect(() => {
    const before = drawn.current;
    if (before.status === status && before.reach === 1) return;
    const draw = (next: Light) => setLight((drawn.current = next));
    const arrive = () => {
      if (status !== 'working') changed.current = performance.now();
      draw({ status, reach: 1 });
    };

    const wasWorking = before.status === 'working';
    const moves = status === 'working' || (status === 'failed' && wasWorking);
    if (!moves || matchMedia('(prefers-reduced-motion: reduce)').matches) return arrive();

    const from = wasWorking ? before.reach : 0;
    const to = status === 'working' ? 1 : 0;
    const start = performance.now();
    let frame = 0;
    const step = () => {
      const part = Math.min(1, (performance.now() - start) / (to ? FORWARD : BACK));
      if (part === 1) return arrive();
      draw({ status: 'working', reach: from + (to - from) * (1 - (1 - part) ** 3) });
      frame = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, [status]);

  return { ...light, isFresh: () => performance.now() - changed.current < DEAF };
}
