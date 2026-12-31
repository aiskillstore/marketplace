'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ComponentProps, KeyboardEvent, ReactNode, RefObject } from 'react';
import { defaultLabels, readFigures } from './data';
import type { Figure, ManyProps } from './data';
import { round } from './geometry';
import type { Size } from './geometry';
import type { Tone } from './paint';
import { isLarge } from './words';
import type { Place } from './words';
import './shared.css';

export type { ManyItem, ManyLabels, ManyProps } from './data';

/** The figures in words, and which of them has the word. */
export function useMany(props: ManyProps) {
  const id = useId();
  const [own, setOwn] = useState(props.defaultSelected ?? 0);
  const [hasMoved, setHasMoved] = useState(false);
  // Laying the figures out takes its time, so it is done again only when a word has changed
  const text = JSON.stringify(readFigures(props));
  const figures = useMemo(() => JSON.parse(text) as Figure[], [text]);

  const selected = props.selected ?? own;
  return {
    id,
    figures,
    label: props.label ?? 'Key figures',
    /** What is said when there are no figures. */
    none: props.labels?.none ?? defaultLabels.none,
    open: figures[selected] ? selected : 0,
    /** Somebody has pressed a figure. From then on what is new comes in softly. */
    hasMoved,
    pick(figure: number) {
      setHasMoved(true);
      setOwn(figure);
      props.onSelect?.(figure);
    },
  };
}

export type Many = ReturnType<typeof useMany>;

/** The width of an element, rounded down to 16 pixels. While it changes the drawing is only scaled, and as soon as it stands still the figures are laid out again. On the server it is 1040. */
function useWidth(element: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(1040);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isFirst = true;
    const observer = new ResizeObserver(([entry]) => {
      // In a closed tab nothing has a size, so the last one stays
      if (!entry?.contentRect.width) return;
      const next = Math.max(320, Math.floor(entry.contentRect.width / 16) * 16);
      clearTimeout(timer);
      if (isFirst) setWidth(next);
      else timer = setTimeout(() => setWidth(next), 120);
      isFirst = false;
    });
    if (element.current) observer.observe(element.current);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [element]);
  return width;
}

type CardProps = {
  many: Many;
  className: string;
  /** The drawing for a plate of this width. */
  children: (width: number) => ReactNode;
};

export function Card({ many, className, children }: CardProps) {
  const card = useRef<HTMLElement>(null);
  const width = useWidth(card);
  return (
    <section ref={card} className={`stat-many ${className}`} aria-label={many.label}>
      {many.figures.length ? children(width) : <p className="stat-many-plate stat-many-none">{many.none}</p>}
    </section>
  );
}

/** One button for each figure. All of them together take one press of Tab, and the arrow keys walk from one to the next. */
export function useWalk({ open, pick }: Many, figures: number[]) {
  const [last, setLast] = useState(0);
  const stop = Math.min(last, figures.length - 1);

  const walk = (event: KeyboardEvent<HTMLElement>, i: number) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      return pick(0);
    }
    const end = figures.length - 1;
    const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: end }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(end, to));
    event.currentTarget.parentElement!.querySelectorAll('button')[next]!.focus();
    // At the last one an arrow goes nowhere, and the word stays where it is
    if (figures[next] !== open && (next !== i || figures[i])) pick(figures[next]!);
  };

  return {
    /** The button where Tab stops. */
    stop,
    button: (i: number) => ({
      type: 'button' as const,
      tabIndex: i === stop ? 0 : -1,
      // A second press gives the word back to the first figure
      onClick: () => pick(figures[i] === open ? 0 : figures[i]!),
      onFocus: () => setLast(i),
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => walk(event, i),
    }),
  };
}

/** A text that comes in softly when it is new on a card that somebody uses. */
function Text({ hasMoved, ...props }: { hasMoved: boolean } & ComponentProps<'text'>) {
  const [isLate] = useState(hasMoved);
  return <text data-late={isLate || undefined} {...props} />;
}

/** The words of one figure in its shape. */
function Words({ value, place: { x, y, size, lines }, hasMoved }: { value: string; place: Place; hasMoved: boolean }) {
  const [small, step] = isLarge(size) ? [16, 25] : [13, 20];
  const top = y + (size * 0.72 - step * lines.length) / 2;
  const nth = (line: string, i: number) => lines.slice(0, i).filter((other) => other === line).length;
  return (
    <g className="stat-many-words" style={{ transform: `translate(${round(x)}px, ${round(top)}px)` }}>
      <Text hasMoved={hasMoved} className="stat-many-value" style={{ fontSize: size }}>
        {value}
      </Text>
      {lines.map((line, i) => (
        <Text key={`${line} ${nth(line, i)}`} hasMoved={hasMoved} style={{ fontSize: small, transform: `translateY(${step * (i + 1)}px)` }}>
          {line}
        </Text>
      ))}
    </g>
  );
}

/** One shape of a plate with its figure. */
export type Piece = {
  /** The place of the figure in `items`. */
  figure: number;
  path: string;
  tone: Tone;
  place: Place;
  /** Where it answers to the pointer. */
  clip: string;
  ring: string;
};

type PlateProps = {
  many: Many;
  size: Size;
  pieces: Piece[];
  /** The order in which the pieces are drawn. The last one lies on top. */
  order: number[];
  /** Lens: the round middle. Its shape lies over the pieces, and its words over the drawing. */
  middle?: { shape: ReactNode; words: ReactNode };
};

/** The drawing with its words, and the buttons over it. */
export function Plate({ many, size: { width, height }, pieces, order, middle }: PlateProps) {
  const { id, figures, label, open, hasMoved } = many;
  const { stop, button } = useWalk(many, pieces.map(({ figure }) => figure));
  const ring = pieces[stop];

  return (
    <div className="stat-many-plate" style={{ '--unit': `calc(100cqw / ${width})` } as CSSProperties}>
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <Shadow id={`${id}shadow`} dy={2} blur={8} strength={0.3} />
        {order.map((i) => {
          const { figure, path, tone, place } = pieces[i]!;
          return (
            <g key={i} data-tone={tone}>
              <path className="stat-many-piece" d={path} filter={`url(#${id}shadow)`} />
              <Words key={figure} value={figures[figure]!.value} place={place} hasMoved={hasMoved} />
            </g>
          );
        })}
        {middle?.shape}
        {ring && <path className="stat-many-ring" data-tone={ring.tone} d={ring.ring} />}
      </svg>
      {middle?.words}
      <div className="stat-many-buttons" role="group" aria-label={label}>
        {pieces.map(({ figure, clip }, i) => (
          <button key={i} {...button(i)} aria-pressed={middle ? undefined : figure === open} aria-label={figures[figure]!.spoken} style={{ clipPath: clip }} />
        ))}
      </div>
    </div>
  );
}

/** The shadow of a shape on what lies under it. An SVG filter, because Safari leaves out what CSS does to a part of a drawing. */
export function Shadow({ id, dy, blur, strength }: { id: string; dy: number; blur: number; strength: number }) {
  return (
    <filter id={id} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
      <feDropShadow className="stat-many-shadow" dx={0} dy={dy} stdDeviation={blur} floodOpacity={strength} />
    </filter>
  );
}
