'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { readWeek } from './data';
import type { BusyHoursProps, Hour } from './data';
import { widthOf } from './drawing';
import './shared.css';

export type { BusyHoursLabels, BusyHoursPoint, BusyHoursProps, BusyHoursSeries } from './data';

/** Until the width is known, and on the server, the smallest one a chart is made for. */
const smallest = 340;

/** A text with all that a drawing writes. Its width says how much wider your font is than Figtree. */
const sample = 'Sat 13:00 1,234,567 orders 1 PM';

/** Everything the designs need: the week, the room there is, and the hour that is chosen. */
export function useBusyHours(props: BusyHoursProps) {
  const [card, setCard] = useState<HTMLElement | null>(null);
  const [{ width, stretch }, setRoom] = useState({ width: smallest, stretch: 1 });
  const [picked, pick] = useState<Pick<Hour, 'day' | 'hour'> | null>(null);

  useEffect(() => {
    if (!card) return;
    const measure = () => {
      const text = card.querySelector<SVGTextElement>('.busy-hours-sample text');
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

  // The ring belongs to the keys. After a press the browser may still show it, because a key came before
  const [hasPointer, setPointer] = useState(false);
  const hands = { onPointerDownCapture: () => setPointer(true), onKeyDownCapture: () => setPointer(false), 'data-pointer': hasPointer || undefined };

  const week = useMemo(() => readWeek(props), [props]);
  /** How many pixels a text needs in your font, in bold. */
  const wide = useCallback((text: string, size: number) => widthOf(text, size) * stretch, [stretch]);

  return {
    week,
    setCard,
    width,
    wide,
    /** One hour is always chosen, at first the busiest one. Undefined when there is nothing at all. */
    chosen: week.best && (week.days[picked?.day ?? -1]?.hours[picked?.hour ?? -1] ?? week.days[week.best.day]!.hours[week.best.hour]!),
    /** null leads back to the busiest hour. */
    pick,
    /** For the card: whether a pointer or the keys were used last. */
    hands,
  };
}

export type BusyHours = ReturnType<typeof useBusyHours>;

/** Out of sight, to measure your font. */
export const Sample = () => (
  <svg className="busy-hours-sample" aria-hidden="true">
    <text>{sample}</text>
  </svg>
);
