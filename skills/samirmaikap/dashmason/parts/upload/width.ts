import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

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
