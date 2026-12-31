import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

/** How wide a text is, measured in its own letter size. All digits count as equally wide, unless the design sets them otherwise. */
export type Letters = (text: string, weight?: number, isTabular?: boolean) => number;

/** On the server, and until the letters have arrived. */
const guess: Letters = (text) => text.length * 0.53;

export function useLetters(element: RefObject<HTMLElement | null>) {
  const [letters, setLetters] = useState<Letters>(() => guess);

  useEffect(() => {
    const pen = document.createElement('canvas').getContext('2d');
    const measure = () => {
      if (!pen || !element.current) return;
      const { fontFamily } = getComputedStyle(element.current);
      setLetters(() => (text: string, weight = 600, isTabular = true) => {
        pen.font = `${weight} 100px ${fontFamily}`;
        return pen.measureText(isTabular ? text.replace(/\d/g, '0') : text).width / 100;
      });
    };
    measure();
    document.fonts.addEventListener('loadingdone', measure);
    return () => document.fonts.removeEventListener('loadingdone', measure);
  }, [element]);

  return letters;
}

/** The width of an element. The server draws with the assumed one. */
export function useWidth(element: RefObject<HTMLElement | null>, assumed: number) {
  const [width, setWidth] = useState(assumed);

  useEffect(() => {
    if (!element.current) return;
    const observer = new ResizeObserver(([entry]) => {
      // In a closed tab nothing has a width. The last one stays
      if (entry?.contentRect.width) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [element]);

  return width;
}
