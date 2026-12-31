'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { clamp, defaultLabels, fill, readScale } from './data';
import type { Choice, Hand, SliderProps } from './data';
import './shared.css';

export type { Choice, SliderLabels, SliderProps } from './data';

/** Everything a slider knows and does, without its look. */
export function useSlider<V extends Choice>({ title, items, value, defaultValue, onChange, onShow, name, disabled, currency, locale, icon, labels }: SliderProps<V>) {
  const id = useId();
  const [own, setOwn] = useState<Choice | undefined>(defaultValue);
  const [held, setHeld] = useState<Hand>();
  const [news, setNews] = useState('');

  const chosen: Choice | undefined = value ?? own;
  const isOne = typeof (value ?? defaultValue) === 'number';
  const pair = typeof chosen === 'number' ? ([-Infinity, chosen] as const) : chosen;
  const scale = readScale({ items, currency, locale }, [Number.isFinite(pair?.[0]) ? pair![0] : 0, pair?.[1] ?? 0]);
  const { amounts, min, max } = scale;
  const from = clamp(pair?.[0] ?? min, min, max);
  const to = clamp(pair?.[1] ?? max, from, max);
  const isAll = from === min && to === max;

  const words = { ...defaultLabels, ...labels };
  const count = new Intl.NumberFormat(locale ?? 'en-US').format;
  const say = (label: keyof typeof words, more?: Record<string, string>) => fill(words[label], { things: words.things, ...more });
  const answer = (low: number, high: number) => {
    const inside = amounts.filter((amount) => amount >= low && amount <= high).length;
    const rest = inside ? say('of', { total: count(amounts.length) }) : say('noneHere');
    return { inside, figure: inside ? count(inside) : words.none, rest };
  };

  const change = (low: number, high: number) => {
    if (low === from && high === to) return;
    const next = isOne ? high : ([low, high] as [number, number]);
    // All of it stays all of it when more items come in
    setOwn(low === min && high === max ? undefined : next);
    onChange?.(next as Parameters<NonNullable<typeof onChange>>[0]);
  };
  const tell = (low: number, high: number) => {
    const { figure, rest } = answer(low, high);
    setNews(`${figure} ${rest}`);
  };

  // A form that is reset takes the slider along, as it does with every other field
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const form = box.current?.closest('form');
    const reset = () => {
      setOwn(defaultValue);
      setHeld(undefined);
    };
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  });

  return {
    ...scale,
    id,
    box,
    title,
    items,
    name,
    icon,
    from,
    to,
    isOne,
    /** Where the two ends of the stretch are on the scale, from 0 to 1. */
    ends: { from: from > min ? scale.share(from) : 0, to: to < max ? scale.share(to) : 1 },
    hands: (isOne ? ['to'] : ['from', 'to']) as Hand[],
    isAll,
    isOff: Boolean(disabled) || !amounts.length,
    held,
    setHeld,
    news,
    say,
    onShow,
    ...answer(from, to),
    labelOf: (hand: Hand) => words[isOne ? 'upTo' : hand],
    /** Moves one handle, as far as the other one. */
    move: (hand: Hand, amount: number) => (hand === 'from' ? change(clamp(scale.round(amount), min, to), to) : change(from, clamp(scale.round(amount), from, max))),
    /** An amount beyond the other handle takes that one along. */
    type(hand: Hand, amount: number) {
      const next = clamp(amount, min, max);
      const pair = hand === 'from' ? ([next, Math.max(next, to)] as const) : ([Math.min(next, from), next] as const);
      change(...pair);
      tell(...pair);
    },
    clear() {
      change(min, max);
      tell(min, max);
      setHeld(undefined);
    },
  };
}

export type Slider = ReturnType<typeof useSlider>;

/** The width of a box in pixels. Until it is known, and on the server, it is the one in the smallest card. */
export function useWidth(smallest: number) {
  const [box, ref] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(smallest);
  useEffect(() => {
    if (!box) return;
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a size. The last one stays, so the slider is right in the moment the tab opens
      if (box.offsetWidth) setWidth(box.offsetWidth);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);
  return [width, ref, box] as const;
}

/** How the pointer is read. A place is how far something is along the way of the slider, in pixels. */
export type Way = {
  /** The place next to a point. `start` is the point where the pull began. */
  placeOf: (x: number, y: number, start?: [number, number]) => number;
  amountAt: (place: number, hand: Hand) => number;
  middle: Record<Hand, number>;
};

/** Pulling a handle. It keeps the place where you took it, and a press on the bar brings the nearer one. */
export function usePull(slider: Slider, way: Way, { canPull = () => true, pullsText = false }: { canPull?: (target: Element) => unknown; pullsText?: boolean } = {}) {
  const pull = useRef<{ hand: Hand; shift: number; start: [number, number]; text?: HTMLElement } | null>(null);
  const { min, max, step, amounts, round, move, setHeld, isOff, isOne } = slider;

  const spot = (event: PointerEvent): [number, number] => {
    const { left, top } = event.currentTarget.getBoundingClientRect();
    return [event.clientX - left, event.clientY - top];
  };
  const moveTo = (hand: Hand, place: number) => {
    const amount = way.amountAt(place, hand);
    move(hand, amount <= min + step / 2 ? min : amount >= max - step / 2 ? max : amounts.includes(amount) ? amount : round(amount, step));
  };
  const hold = (box: Element, hand: Hand) => {
    setHeld(hand);
    box.querySelector<HTMLElement>(`[data-hand=${hand}] input`)?.focus({ preventScroll: true });
  };
  const end = () => {
    // Pressed without pulling: now you can type
    pull.current?.text?.focus();
    pull.current = null;
  };

  return {
    onPointerDown(event: PointerEvent) {
      const target = event.target as Element;
      const text = target.closest<HTMLElement>('.slider-amount');
      if (event.button || isOff || (text && (!pullsText || text.matches(':focus')))) return;
      const start = spot(event);
      const place = way.placeOf(...start);
      const taken = target.closest<HTMLElement>('[data-hand]')?.dataset.hand as Hand | undefined;
      if (!taken && !canPull(target)) return;
      event.preventDefault();
      target.setPointerCapture(event.pointerId);
      const hand = taken ?? (isOne || 2 * place > way.middle.from + way.middle.to ? 'to' : 'from');
      pull.current = { hand, shift: taken ? place - way.middle[hand] : 0, start, text: text ?? undefined };
      if (text) return;
      hold(event.currentTarget, hand);
      if (!taken) moveTo(hand, place);
    },
    onPointerMove(event: PointerEvent) {
      if (!pull.current) return;
      const { hand, shift, start, text } = pull.current;
      const [x, y] = spot(event);
      if (text) {
        if (Math.abs(x - start[0]) < 4) return;
        pull.current.text = undefined;
        hold(event.currentTarget, hand);
      }
      moveTo(hand, way.placeOf(x, y, start) - shift);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}

/** What you take, tab to and hear: the browser's own slider, without its look. `next` is for a slider that goes from item to item. */
export function Handle({ slider, hand, next, isUpright }: { slider: Slider; hand: Hand; next?: (amount: number, by: number) => number; isUpright?: boolean }) {
  const { id, name, from, to, min, max, step, isOff, move, setHeld, write, figure, rest } = slider;
  const amount = slider[hand];
  const onKeyDown = (event: KeyboardEvent) => {
    const steps = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 25, PageDown: -25 }[event.key];
    const end = { Home: min, End: max }[event.key];
    if (steps) move(hand, next ? next(amount, clamp(steps, -3, 3)) : amount + steps * step);
    else if (end !== undefined) move(hand, end);
    else return;
    event.preventDefault();
  };
  return (
    <input
      type="range"
      className="slider-range"
      name={name}
      min={hand === 'from' ? min : from}
      max={hand === 'from' ? to : max}
      step="any"
      value={amount}
      disabled={isOff}
      onChange={(event) => move(hand, Number(event.target.value))}
      onKeyDown={onKeyDown}
      onFocus={() => setHeld(hand)}
      aria-labelledby={`${id}title ${id}${hand}`}
      aria-valuetext={`${write(amount)}, ${figure} ${rest}`}
      aria-orientation={isUpright ? 'vertical' : undefined}
    />
  );
}

/** An amount you can type. Enter or leaving the field takes it, Escape brings the old one back, and letters change nothing. */
export function Amount({ slider, hand, text, style }: { slider: Slider; hand: Hand; text: string; style?: { fontSize: number } }) {
  const [draft, setDraft] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (draft === undefined && input.current?.matches(':focus')) input.current.select();
  }, [draft]);
  const take = () => {
    if (draft === undefined) return;
    setDraft(undefined);
    const amount = slider.read(draft);
    if (!Number.isNaN(amount)) slider.type(hand, amount);
  };
  return (
    <input
      ref={input}
      className="slider-amount"
      style={style}
      inputMode="decimal"
      autoComplete="off"
      disabled={slider.isOff}
      value={draft ?? text}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={(event) => {
        slider.setHeld(hand);
        event.target.select();
      }}
      onBlur={take}
      onKeyDown={(event) => {
        if (draft === undefined || !/^(Enter|Escape)$/.test(event.key)) return;
        event.preventDefault();
        if (event.key === 'Enter') take();
        else setDraft(undefined);
      }}
    />
  );
}

export function Card({ slider, look, held, aside, children }: { slider: Slider; look: string; held?: Hand; aside: ReactNode; children: ReactNode }) {
  const { id, box, title, isOne, isOff, isAll, inside, icon, news, say, clear, onShow } = slider;
  return (
    <div ref={box} className={`slider slider-${look}${isOne ? ' is-one' : ''}${isOff ? ' is-off' : ''}`} role="group" aria-labelledby={`${id}title`} data-held={held}>
      <div className="slider-card">
        <div className="slider-head">
          <h3 className="slider-title" id={`${id}title`}>
            {title}
          </h3>
          {aside}
        </div>
        {children}
        <div className="slider-foot">
          <button type="button" className="slider-clear" disabled={isOff} aria-disabled={isAll} onClick={() => isAll || clear()}>
            {say('clear')}
          </button>
          <button type="submit" className="slider-show" disabled={isOff || !inside} onClick={onShow}>
            {icon && (
              <span className="slider-icon" aria-hidden="true">
                {icon}
              </span>
            )}
            <span>{say('show')}</span>
          </button>
        </div>
        <p className="slider-news" role="status">
          {news}
        </p>
      </div>
    </div>
  );
}
