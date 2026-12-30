'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { readHour } from './data';
import type { LiveProps, Moment } from './data';
import './shared.css';

export type { LiveItem, LiveLabels, LiveProps } from './data';

const MINUTE = 60_000;

/** The full minutes that went by since `now`. It looks at the clock again at every full minute, also after the computer slept. */
function usePassed(now: string) {
  const [passed, setPassed] = useState({ now, minutes: 0 });
  useEffect(() => {
    const began = Date.now() - (Date.parse(now) % MINUTE || 0);
    let timer: ReturnType<typeof setTimeout>;
    const look = () => {
      const since = Date.now() - began;
      setPassed({ now, minutes: Math.floor(since / MINUTE) });
      timer = setTimeout(look, MINUTE - (since % MINUTE));
    };
    look();
    return () => clearTimeout(timer);
  }, [now]);
  return passed.now === now ? passed.minutes : 0;
}

/** Everything the drawings need: the hour in words, and the moment somebody picked. */
export function useLive(props: LiveProps, isEach?: (count: number) => boolean) {
  const id = useId();
  const passed = usePassed(props.now);
  const hour = useMemo(() => readHour(props, passed, isEach), [props, passed, isEach]);
  const [own, setOwn] = useState(props.defaultSelected ?? null);
  const [stop, setStop] = useState<string | null>(null);

  const { moments } = hour;
  const selected = props.selected === undefined ? own : props.selected;
  const placeOf = (id: string | null) => (id === null ? -1 : moments.findIndex(({ ids }) => ids.includes(id)));
  const at = placeOf(selected);
  const last = placeOf(stop);
  return {
    ...hour,
    id,
    title: props.title,
    /** The place of the picked moment, or -1. */
    at,
    /** The place where Tab stops: where somebody was last, else the picked one, else the newest. */
    stop: last >= 0 ? last : at >= 0 ? at : moments.length - 1,
    standOn: (moment: Moment) => setStop(moment.id),
    pick(moment: Moment | null) {
      setOwn(moment?.id ?? null);
      props.onSelect?.(moment?.id ?? null);
    },
  };
}

export type Live = ReturnType<typeof useLive>;

export function Card({ live, className, style, children }: { live: Live; className: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <section className={`stat-live ${className}`} aria-labelledby={live.id} style={style}>
      <div className="stat-live-card">{children}</div>
    </section>
  );
}

type MomentsProps = {
  live: Live;
  /** Where a moment answers to the pointer. */
  place: (moment: Moment, i: number) => CSSProperties;
  /** What stands on the button. */
  inside?: (moment: Moment, i: number) => ReactNode;
  onRead?: (i: number) => void;
};

/** One button for every moment, from the oldest to the newest. All of them together take one press of Tab, and the arrow keys walk through the hour. */
export function Moments({ live, place, inside, onRead }: MomentsProps) {
  const { moments, at, stop, pick, standOn, id } = live;

  const walk = (event: KeyboardEvent<HTMLElement>, i: number) => {
    if (event.key === 'Escape' && at >= 0) {
      event.preventDefault();
      return pick(null);
    }
    const to = { ArrowRight: i + 1, ArrowUp: i + 1, ArrowLeft: i - 1, ArrowDown: i - 1, Home: 0, End: moments.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(moments.length - 1, to));
    event.currentTarget.parentElement!.querySelectorAll('button')[next]!.focus();
    pick(moments[next]!);
  };

  return (
    <div className="stat-live-moments" role="group" aria-labelledby={id} onPointerLeave={onRead && (() => onRead(-1))}>
      {moments.map((moment, i) => (
        <button
          key={moment.ids[0]}
          type="button"
          className="stat-live-moment"
          style={place(moment, i)}
          aria-pressed={i === at}
          aria-label={moment.spoken}
          tabIndex={i === stop ? 0 : -1}
          onClick={() => pick(i === at ? null : moment)}
          onFocus={() => standOn(moment)}
          onKeyDown={(event) => walk(event, i)}
          onPointerEnter={onRead && (() => onRead(i))}
        >
          {inside?.(moment, i)}
        </button>
      ))}
    </div>
  );
}

/** The newest one: who it was, how much, and how long ago. What is not known is left out, and the time takes its place. */
export function Newest({ live }: { live: Live }) {
  const { newest, labels } = live;
  if (!newest) return <b>{labels.empty}</b>;
  const { label, value, time, age, ago } = newest;
  return (
    <>
      <b className="stat-live-who" title={label || undefined}>
        {label || value || time}
      </b>
      {label && value ? (
        <>
          <span>{value},</span> <span>{ago ? age : age.toLowerCase()}</span>
        </>
      ) : (
        <span>{age}</span>
      )}
    </>
  );
}

/** The shadow of a shape on what lies under it. An SVG filter, because Safari leaves out what CSS does to a part of a drawing. */
export function Shadow({ id, dx = 0, dy = 0, blur }: { id: string; dx?: number; dy?: number; blur: number }) {
  return (
    <filter id={id} x="-60%" y="-60%" width="220%" height="220%" colorInterpolationFilters="sRGB">
      <feDropShadow className="stat-live-shadow" dx={dx} dy={dy} stdDeviation={blur} />
    </filter>
  );
}

/** Many pieces on each other throw less shadow each. */
export const calmOf = (count: number) => Math.min(1, Math.sqrt(10 / Math.max(1, count)));

/** How many steps of the wave lie before piece `i`, counted from the newest. The whole wave takes the same time for few and for many. */
export const beatOf = (i: number, count: number) => i * (count > 9 ? 9 / count : 1);

/** The colour of a piece, from 0 for the newest to `count - 1` for the oldest. More than ten take steps in between. */
export function toneOf(i: number, count: number) {
  if (count <= 10 || i < 2) return `var(--tone-${i})`;
  const place = 1 + ((i - 1) * 8) / (count - 2);
  const tone = Math.min(9, Math.floor(place + 0.001));
  const part = Math.round((place - tone) * 100) / 100;
  if (part < 0.02) return `var(--tone-${tone})`;
  return `oklch(from var(--tone-${tone}) calc(l + ${part} * var(--tone-step)) ${tone === 1 ? `calc(c * ${1 + part * 0.6})` : 'c'} h)`;
}
