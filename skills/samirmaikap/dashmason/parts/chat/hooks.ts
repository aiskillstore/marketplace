import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

/** A value the chat keeps by itself, until its parent hands one in. */
export function useOwn<Value>(given: Value | undefined, start: Value, tell?: (value: Value) => void) {
  const [own, setOwn] = useState(start);
  const set = (value: Value) => {
    setOwn(value);
    tell?.(value);
  };
  return [given === undefined ? own : given, set] as const;
}

type Sizes = { width: number; parts: Record<string, { width: number; height: number }> };

/** How wide the card is, and how large each element in it with a `data-part` is. The shapes are drawn around the words, so they have to know. */
export function useSizes(card: RefObject<HTMLElement | null>, assumed: number) {
  const [sizes, setSizes] = useState<Sizes>({ width: assumed, parts: {} });
  // Any change may have brought other words, so it looks again after each one
  useEffect(() => {
    const element = card.current;
    if (!element) return;
    const elements = [...element.querySelectorAll<HTMLElement>('[data-part]')];
    const observer = new ResizeObserver(() => {
      const width = element.offsetWidth;
      // In a hidden tab everything measures 0. Then the last sizes stay until there is room again
      if (!width) return;
      const parts = Object.fromEntries(elements.map((part) => [part.dataset.part, { width: part.offsetWidth, height: part.offsetHeight }]));
      setSizes((before) => (before.width === width && JSON.stringify(before.parts) === JSON.stringify(parts) ? before : { width, parts }));
    });
    [element, ...elements].forEach((part) => observer.observe(part));
    return () => observer.disconnect();
  });
  return sizes;
}

/** A list that begins at its end and stays there. While you read further up, new messages are only counted. */
export function useThread<Element extends HTMLElement>(count: number, isWriting = false) {
  const element = useRef<Element>(null);
  const isAtEnd = useRef(true);
  const known = useRef(count);
  const [below, setBelow] = useState(0);
  const toEnd = () => {
    if (element.current) element.current.scrollTop = element.current.scrollHeight;
    setBelow(0);
  };
  useEffect(() => {
    if (isAtEnd.current) toEnd();
    else if (count > known.current) setBelow((before) => before + count - known.current);
    known.current = count;
  }, [count, isWriting]);
  const onScroll = () => {
    const { scrollHeight, scrollTop, clientHeight } = element.current!;
    isAtEnd.current = scrollHeight - scrollTop - clientHeight < 30;
    if (isAtEnd.current) setBelow(0);
  };
  return { element, below, toEnd, onScroll };
}
