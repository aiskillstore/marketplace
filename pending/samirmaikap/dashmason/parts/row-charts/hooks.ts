import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, RefObject } from 'react';
import { lerp } from './geometry';
import { guess, lettersWith } from './letters';
import type { Letters, Measure } from './letters';

/** A value the card keeps by itself, until its parent hands one in. */
export function useOwn<Value>(given: Value | undefined, start: Value, tell?: (value: Value) => void) {
  const [own, setOwn] = useState(start);
  const set = (value: Value) => {
    setOwn(value);
    tell?.(value);
  };
  return [given === undefined ? own : given, set] as const;
}

/** How wide an element is, and what to assume before that is known. In a hidden tab it measures 0; then the last width stays. */
export function useWidth(element: RefObject<HTMLElement | null>, assumed: number) {
  const [width, setWidth] = useState(assumed);
  useEffect(() => {
    if (!element.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [element]);
  return width;
}

/** Fits words into their room. Measures them in the font of the element, once it has loaded. */
export function useLetters(element: RefObject<HTMLElement | null>): Letters {
  const [measure, setMeasure] = useState<Measure>(() => guess);
  useEffect(() => {
    const begin = () => {
      const pen = document.createElement('canvas').getContext('2d');
      if (!pen || !element.current) return;
      const family = getComputedStyle(element.current).fontFamily;
      const known = new Map<string, number>();
      setMeasure(() => (word: string, weight: number) => {
        const key = `${weight} ${word}`;
        if (!known.has(key)) {
          pen.font = `${weight} 100px ${family}`;
          // All figures of the card are as wide as a nought
          known.set(key, pen.measureText(word.replace(/\d/g, '0')).width / 100);
        }
        return known.get(key)!;
      });
    };
    document.fonts.ready.then(begin);
    document.fonts.addEventListener('loadingdone', begin);
    return () => document.fonts.removeEventListener('loadingdone', begin);
  }, [element]);
  return useMemo(() => lettersWith(measure), [measure]);
}

/** Calls `step` with 0 to 1 within 0.42 seconds, or once with 1 for somebody who wants less motion. Returns what stops it. */
function run(step: (part: number) => void) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    step(1);
    return () => undefined;
  }
  const start = performance.now();
  const tick = (time: number) => {
    const part = Math.min(Math.max(time - start, 0) / 420, 1);
    step(1 - (1 - part) ** 3);
    if (part < 1) frame = requestAnimationFrame(tick);
  };
  let frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

/** Numbers that glide to where they belong. A new goal is reached from wherever they are. */
export function useGlide(goal: number[]) {
  const [now, setNow] = useState(goal);
  const at = useRef(goal);
  const key = goal.join();
  useEffect(() => {
    const from = at.current;
    const to = key ? key.split(',').map(Number) : [];
    const put = (next: number[]) => {
      at.current = next;
      setNow(next);
    };
    if (from.join() === key) return;
    if (from.length !== to.length) return put(to);
    return run((part) => put(part < 1 ? from.map((value, i) => lerp(value, to[i]!, part)) : to));
  }, [key]);
  return now.length === goal.length ? now : goal;
}

/** Goes from 0 to 1 whenever the cause changes. At the first drawing it is 1 already. */
export function useRise(cause: string) {
  const [state, setState] = useState({ cause, part: 1 });
  const before = useRef(cause);
  useEffect(() => {
    if (before.current === cause) return;
    before.current = cause;
    return run((part) => setState({ cause, part }));
  }, [cause]);
  return state.cause === cause ? state.part : 0;
}

/** The keys of a group of buttons that takes one press of Tab: arrows go to the next one, Home and End to the first and the last. */
export function walk(event: KeyboardEvent<HTMLElement>, go: (to: number) => void, isRound = true) {
  const buttons = [...event.currentTarget.querySelectorAll('button')];
  const [at, last] = [buttons.indexOf(event.target as HTMLButtonElement), buttons.length - 1];
  const [before, after] = isRound ? [at ? at - 1 : last, at < last ? at + 1 : 0] : [Math.max(at - 1, 0), Math.min(at + 1, last)];
  const to = { ArrowLeft: before, ArrowUp: before, ArrowRight: after, ArrowDown: after, Home: 0, End: last }[event.key];
  if (at < 0 || to === undefined) return;
  event.preventDefault();
  go(to);
  buttons[to]!.focus();
}
