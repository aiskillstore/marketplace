import { useState } from 'react';
import { useBeforePaint } from './shared';
import type { Bar, Shown } from './shared';

/** Everything a design needs to draw itself. */
export type Room = Bar & {
  /** The width of the drawing in px. */
  width: number;
  narrow: boolean;
  /** Begins every id of the drawing. */
  id: string;
  /** How wide a text is. */
  measure: (text: string, size: number, weight?: number) => number;
  /** Rows few enough to show each one. */
  few: boolean;
  /** A press on a filter, or on the filters that stand together. */
  press: (shown: Pick<Shown, 'key' | 'list'>) => void;
  /** From the one line to the whole drawing. */
  enlarge: () => void;
  /** Adds a filter and opens it. */
  put: (key: string) => void;
  /** A press on "Add filter": in the head, or in the drawing with what is not in it yet. */
  pressAdd: (keys?: string[]) => void;
};

/** "Total is over $50. 4 orders left" */
export const sentence = ({ labels, count }: Bar, { what, answer, state, left }: Shown) =>
  `${what} ${answer}. ${state === 'off' ? labels.off : labels.left(count(left))}`;

/** What finds no room goes together as "4 more filters", first in the row. The one that is being changed always stands alone. */
export function fold({ on, run, labels, print }: Room, most: number, choose = (own: number) => on.slice(-own)) {
  if (on.length <= most) return on;
  let alone = choose(most - 1);
  const special = on.find(({ state }) => state !== 'on');
  if (special && !alone.some(({ key }) => key === special.key)) alone = [special, ...alone.slice(1)];
  const apart = (shown: Shown) => alone.some(({ key }) => key === shown.key);
  const list = on.filter((shown) => !apart(shown));
  const [what, answer] = labels.otherFilters(print(list.length));
  return run([{ key: 'more', list, what, answer, state: 'on' }, ...on.filter(apart)]);
}

/** The filters of the one line: as many as have room, each at least `each` px wide. */
export const foldLine = (room: Room, each: number, used: number, most = Infinity) =>
  fold(room, Math.min(most, Math.max(2, Math.floor((room.width - used) / each))));

/** The width of the drawing and of words in its font. A server has neither, so there it is 1044 px and an estimate. */
export function useRoom(root: Bar['root']) {
  const [room, setRoom] = useState({ width: 1044, font: '', fonts: 0 });
  useBeforePaint(() => {
    const element = root.current;
    if (!element) return;
    const look = () => {
      const { paddingLeft, paddingRight, fontFamily } = getComputedStyle(element);
      setRoom(({ fonts }) => ({ fonts, font: fontFamily, width: element.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) || 1044 }));
    };
    const loaded = () => setRoom((old) => ({ ...old, fonts: old.fonts + 1 }));
    look();
    const observer = new ResizeObserver(look);
    observer.observe(element);
    document.fonts.addEventListener('loadingdone', loaded);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', loaded);
    };
  }, [root]);
  return { width: room.width, measure: (text: string, size: number, weight = 500) => wide(text, size, weight, room.font) };
}

let pen: CanvasRenderingContext2D | null | undefined;
function wide(text: string, size: number, weight: number, font: string) {
  if (font && pen === undefined) pen = document.createElement('canvas').getContext('2d');
  if (!font || !pen) return text.length * size * 0.56;
  pen.font = `${weight} ${size}px ${font}`;
  return pen.measureText(text).width;
}

/** Shortens a text until it fits. */
export function cut({ measure }: Room, text: string, size: number, weight: number, most: number) {
  if (measure(text, size, weight) <= most) return text;
  let short = text;
  while (short.length > 1 && measure(`${short}…`, size, weight) > most) short = short.slice(0, -1);
  return `${short.trimEnd()}…`;
}
