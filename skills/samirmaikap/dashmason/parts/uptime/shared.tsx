'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { readUptime } from './data';
import type { Piece, UptimeProps } from './data';
import { fix, shorten, widthOf } from './drawing';
import './shared.css';

export type { UptimeFault, UptimeLabels, UptimeProps, UptimeService } from './data';

/** Until the width is known, and on the server, the smallest one a chart is made for. */
const smallest = 340;

/** A text with all that a drawing writes. Its width says how much wider your font is than Figtree. */
const sample = 'Days without a fault 82 of 90, 99.94% 335 min Oct';

/** What the drawings and the everyday designs need: the days, the room there is, and how wide a text gets. */
export function useUptime(props: UptimeProps) {
  const id = useId();
  const [card, setCard] = useState<HTMLElement | null>(null);
  const [{ width, stretch }, setRoom] = useState({ width: smallest, stretch: 1 });

  useEffect(() => {
    if (!card) return;
    const measure = () => {
      const text = card.querySelector<SVGTextElement>('.uptime-sample text');
      // In a closed tab nothing has a size. The last one stays, so the chart is right in the moment the tab opens
      if (!card.offsetWidth) return;
      setRoom((was) => {
        const now = { width: card.offsetWidth, stretch: text ? Math.max(0.8, text.getComputedTextLength() / widthOf(sample, 100)) : 1 };
        return was.width === now.width && Math.abs(was.stretch - now.stretch) < 0.001 ? was : now;
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    // The font can come after the first drawing
    const { fonts } = card.ownerDocument;
    fonts.addEventListener('loadingdone', measure);
    return () => {
      observer.disconnect();
      fonts.removeEventListener('loadingdone', measure);
    };
  }, [card]);

  const data = useMemo(() => readUptime(props), [props]);
  const wide = useCallback((text: string, size: number) => widthOf(text, size) * stretch, [stretch]);
  return { data, id, setCard, width, wide };
}

export type Chart = ReturnType<typeof useUptime>;

/** Out of sight, to measure your font. */
export const Sample = () => (
  <svg className="uptime-sample" aria-hidden="true">
    <text>{sample}</text>
  </svg>
);

/** The one that an arrow key, Home or End leads to. After the last one comes the first. */
export const pieceAfter = (key: string, i: number, count: number) =>
  ({ ArrowRight: (i + 1) % count, ArrowDown: (i + 1) % count, ArrowLeft: (i + count - 1) % count, ArrowUp: (i + count - 1) % count, Home: 0, End: count - 1 })[key];

type Motion = {
  /** How much of the colour that says "look here" each piece has, from 0 to 1. */
  coral: number[];
  /** How far a pressed fault has grown. A little more than 1 on the way. */
  grow: number[];
  /** How far the card has turned to what is pressed, from 0 to 1. */
  open: number;
};

/** Moves to what is pressed. It takes 420 ms, and no time for a reader who asked for less movement. */
function useMotion(count: number, pressed: number, longest: number) {
  const [shown, setShown] = useState<Motion>();
  const last = useRef<Motion>(undefined);
  const end = useMemo((): Motion => {
    const all = Array.from({ length: count }, (_, i) => i);
    return { coral: all.map((i) => Number(i === (pressed < 0 ? longest : pressed))), grow: all.map(() => 1), open: Number(pressed >= 0) };
  }, [count, pressed, longest]);

  useEffect(() => {
    const show = (motion: Motion) => {
      last.current = motion;
      setShown(motion);
    };
    const from = last.current;
    // New numbers, such as another month, do not move
    const isSame = from?.coral.length === count && from.open === end.open && end.coral.every((value, i) => value === from.coral[i]);
    if (from?.coral.length !== count || isSame || matchMedia('(prefers-reduced-motion: reduce)').matches) return show(end);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const time = Math.min(1, Math.max(0, now - start) / 420);
      const part = 1 - (1 - time) ** 3;
      const bounce = 1 + 1.6 * (time - 1) ** 3 + 0.6 * (time - 1) ** 2;
      const between = (a: number, b: number) => a + (b - a) * part;
      show(time < 1 ? { coral: end.coral.map((value, i) => between(from.coral[i]!, value)), grow: end.grow.map((_, i) => (i === pressed ? 0.35 + 0.65 * bounce : 1)), open: between(from.open, end.open) } : end);
      if (time < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [end, count, pressed]);

  return shown?.coral.length === count ? shown : end;
}

/** All a design needs to draw. */
export type Scene = Chart['data'] & {
  id: string;
  /** The width of the card, and what stays free at its sides. */
  width: number;
  pad: number;
  wide: Chart['wide'];
  /** All that can be pressed, service by service and day by day. */
  pieces: Piece[];
};

/** What is pressed right now, or undefined, and what was pressed before. */
export type State = Motion & { pressed?: Piece; before?: Piece };

type Box = { left: number; top: number; width: number; height: number };

export type Drawing = {
  /** Of the whole card. */
  height: number;
  shapes: ReactNode;
  words: ReactNode;
  /** Around each piece: here is the ring of the one that has the keys. */
  spots: Box[];
};

type CardProps<Plan> = {
  chart: Chart;
  className: string;
  /** The times without a fault can be pressed too. */
  hasRuns?: boolean;
  /** Everything that stays the same while something is pressed. */
  plan: (scene: Scene) => Plan;
  draw: (scene: Scene, plan: Plan, state: State) => Drawing;
};

/** The card of the three drawings: one picture, and one button for each piece that can be pressed. */
export function Card<Plan>({ chart, className, hasRuns = false, plan, draw }: CardProps<Plan>) {
  const { data, id, setCard, width, wide } = chart;
  const [picked, setPicked] = useState({ pressed: -1, before: -1, stop: 0 });

  const scene = useMemo((): Scene => {
    const pieces = data.services.flatMap(({ breaks, runs }) => (hasRuns ? [...breaks, ...runs].sort((a, b) => a.from - b.from) : breaks));
    return { ...data, id, width, pad: width < 400 ? 20 : 24, wide, pieces };
  }, [data, id, width, wide, hasRuns]);
  const planned = useMemo(() => (scene.services.length ? plan(scene) : undefined), [scene, plan]);

  const { pieces } = scene;
  const count = pieces.length;
  // New numbers can have fewer pieces
  const pressed = picked.pressed < count ? picked.pressed : -1;
  const stop = picked.stop < count ? picked.stop : 0;
  const motion = useMotion(count, pressed, data.longest ? pieces.indexOf(data.longest) : -1);
  const drawing = planned && draw(scene, planned, { ...motion, pressed: pieces[pressed], before: pieces[picked.before] });

  const press = (i: number) => setPicked(i < 0 || i === pressed ? { ...picked, pressed: -1 } : { pressed: i, before: i, stop: i });
  const onClick = ({ target, currentTarget, detail }: MouseEvent<HTMLElement>) => {
    const at = (target as Element).closest('[data-piece]')?.getAttribute('data-piece');
    if (!at) return;
    press(Number(at));
    // The keys go on from here, and a press with the mouse leaves no ring
    if (detail) currentTarget.querySelectorAll('button')[Number(at)]!.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      if (pressed >= 0) event.preventDefault();
      return press(-1);
    }
    const buttons = [...event.currentTarget.querySelectorAll('button')];
    const to = pieceAfter(event.key, buttons.indexOf(event.target as HTMLButtonElement), count);
    if (to === undefined) return;
    event.preventDefault();
    if (to !== pressed) press(to);
    buttons[to]!.focus();
  };

  return (
    <section ref={setCard} className={`uptime uptime-card ${className}`} aria-label={data.title}>
      {drawing ? (
        <div className="uptime-plot" role="group" dir="ltr" aria-label={data.summary} style={{ height: fix(drawing.height) }} onClick={onClick} onKeyDown={onKeyDown}>
          <svg aria-hidden="true">
            {drawing.shapes}
            {drawing.words}
          </svg>
          {pieces.map(({ spoken, minutes }, i) => {
            const { left, top, width, height } = drawing.spots[i]!;
            const style = { left: fix(left), top: fix(top), width: fix(width), height: fix(height) };
            return <button key={i} type="button" data-piece={i} className={minutes ? undefined : 'is-run'} style={style} aria-label={spoken} aria-pressed={i === pressed} tabIndex={i === stop ? 0 : -1} />;
          })}
        </div>
      ) : (
        <div className="uptime-plot" role="note" aria-label={data.summary} style={{ height: 128 }}>
          <svg aria-hidden="true">
            <Word x={scene.pad} y={42} size={17}>
              {shorten(data.title, width - 2 * scene.pad, (text) => wide(text, 17))}
            </Word>
            <Word x={scene.pad} y={72} size={20} fill={colours.muted}>
              {data.empty}
            </Word>
          </svg>
        </div>
      )}
      <Sample />
    </section>
  );
}

export const colours = { text: 'var(--ui-text)', muted: 'var(--ui-muted)', card: 'var(--ui-card)', coral: 'var(--ui-c4)', onCoral: 'var(--ui-on-c4)' };

/** The colour of a service. The first four are your four blues, the next four stand one step beside them. */
export const colourOf = (service: number) => `var(--service-${(service % 8) + 1})`;
/** Words on that colour. */
export const onColourOf = (service: number) => `var(--on-${service % 2 ? 'light' : 'deep'})`;
/** A fault has the colour of another service, light on a deep one and deep on a light one, so that it is seen on its own. */
export const faultColourOf = (service: number) => colourOf(3 - (service % 4));
export const onFaultColourOf = (service: number) => onColourOf(service + 1);

export const mix = (from: string, to: string, part: number) => (part <= 0 ? from : part >= 1 ? to : `color-mix(in oklab, ${from}, ${to} ${fix(part * 100)}%)`);

type WordProps = { x: number; y: number; size: number; weight?: number; fill?: string; align?: 'start' | 'middle' | 'end'; children: string };

/** A word. `y` is the line it stands on. */
export const Word = ({ x, y, size, weight = 600, fill = colours.text, align = 'start', children }: WordProps) => (
  <text x={fix(x)} y={fix(y)} textAnchor={align} style={{ fontSize: fix(size), fontWeight: weight, fill, letterSpacing: size > 24 ? '-0.02em' : undefined }}>
    {children}
  </text>
);

type LightProps = { id: string; colour: string; shine?: number; shade?: number };

/** `shine` and `shade`: how much lighter and how much darker the sides of a round shape get. Less of it where a word lies, and `shine` 0 under white words. */
const lightStyle = ({ colour, shine, shade }: Omit<LightProps, 'id'>) => ({ '--of': colour, '--shine': shine, '--shade': shade }) as CSSProperties;

/** The light on a round column. */
export const ColumnLight = ({ id, shine = 0.12, shade = 0.76, ...rest }: LightProps) => (
  <linearGradient id={id} style={lightStyle({ ...rest, shine, shade })}>
    <stop offset="0" className="uptime-edge" />
    <stop offset="0.26" className={shine ? 'uptime-shine' : 'uptime-sheen'} />
    <stop offset="0.55" className="uptime-full" />
    <stop offset="1" className="uptime-shade" />
  </linearGradient>
);

/** The light on a ball. */
export const BallLight = ({ id, shine = 0.34, shade = 0.7, ...rest }: LightProps) => (
  <radialGradient id={id} cx="0.36" cy="0.3" r="0.82" style={lightStyle({ ...rest, shine, shade })}>
    <stop offset="0" className={shine ? 'uptime-shine' : 'uptime-sheen'} />
    <stop offset="0.42" className="uptime-full" />
    <stop offset="1" className="uptime-shade" />
  </radialGradient>
);

/** A soft shadow as an SVG filter, because Safari leaves out what CSS does to a part of a drawing. */
export const Shadow = ({ id, down = 0, blur, isForSmall }: { id: string; down?: number; blur: number; isForSmall?: boolean }) => (
  // The shadow of a small shape reaches out to several times its size
  <filter id={id} {...(isForSmall ? { x: '-200%', y: '-200%', width: '500%', height: '500%' } : { x: '-40%', y: '-40%', width: '180%', height: '180%' })} colorInterpolationFilters="sRGB">
    <feDropShadow className="uptime-shadow" dx="0" dy={down} stdDeviation={blur} />
  </filter>
);

/** Makes a flat dark shape soft. */
export const Soft = ({ id, blur }: { id: string; blur: number }) => (
  <filter id={id} x="-50%" y="-200%" width="200%" height="500%">
    <feGaussianBlur stdDeviation={blur} />
  </filter>
);
