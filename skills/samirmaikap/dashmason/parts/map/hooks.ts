import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

/** A value the map keeps by itself, until its parent hands one in. */
export function useOwn<Value>(given: Value | undefined, start: Value, tell?: (value: Value) => void) {
  const [own, setOwn] = useState(start);
  const set = (value: Value) => {
    setOwn(value);
    tell?.(value);
  };
  return [given === undefined ? own : given, set] as const;
}

type Size = { width: number; height: number };

/** The size of an element, and what to assume before it is known. In a hidden tab it measures 0; then the last size stays until there is room again. */
export function useSize(element: RefObject<HTMLElement | null>, assumed: Size) {
  const [size, setSize] = useState(assumed);
  useEffect(() => {
    if (!element.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setSize({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) });
    });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [element]);
  return size;
}

/** How wide a text is, in pixels. */
export type Measure = (text: string, size: number, weight: number) => number;

/** About as wide as Figtree. Good enough for the server, and until the font is there. */
const guess: Measure = (text, size) => [...text].reduce((sum, letter) => sum + (/[\s.,:;'|ijl]/.test(letter) ? 0.28 : /[mwMW@%]/.test(letter) ? 0.88 : 0.57), 0) * size;

/** Measures words in the font of the element, once it has loaded. */
export function useMeasure(element: RefObject<HTMLElement | null>): Measure {
  const [measure, setMeasure] = useState<Measure>(() => guess);
  useEffect(() => {
    const begin = () => {
      const pen = document.createElement('canvas').getContext('2d');
      if (!pen || !element.current) return;
      const family = getComputedStyle(element.current).fontFamily;
      const known = new Map<string, number>();
      setMeasure(() => (text: string, size: number, weight: number) => {
        const key = `${size} ${weight} ${text}`;
        if (!known.has(key)) {
          pen.font = `${weight} ${size}px ${family}`;
          // All figures on the card are as wide as a nought, and large ones stand a little closer
          known.set(key, pen.measureText(text.replace(/\d/g, '0')).width * (size > 24 ? 0.985 : 1));
        }
        return known.get(key)!;
      });
    };
    document.fonts.ready.then(begin);
    document.fonts.addEventListener('loadingdone', begin);
    return () => document.fonts.removeEventListener('loadingdone', begin);
  }, [element]);
  return measure;
}

/** Breaks a text between its words into as few lines as fit, three at most. */
export function breakLines(text: string, fits: (line: string) => boolean) {
  const [first = '', ...words] = text.split(' ');
  const lines = [first];
  for (const word of words) {
    const longer = `${lines.at(-1)} ${word}`;
    if (lines.length === 3 || fits(longer)) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}
