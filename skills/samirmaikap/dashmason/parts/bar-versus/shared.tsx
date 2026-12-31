'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { readBars } from './data';
import type { BarVersusProps, Reading } from './data';
import { widest, widthOf } from './drawing';
import './shared.css';

export type { BarPoint, BarSeries, BarVersusLabels, BarVersusProps } from './data';

/** Everything the pieces below need: the bars, their words, the room there is and the bar somebody picks. `start`: the width it is drawn with before the real one is known, and on the server. */
export function useBarVersus(props: BarVersusProps, start = 292) {
  const id = useId();
  const [plot, setPlot] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(start);
  const [picked, pick] = useState<number | null>(null);

  useEffect(() => {
    if (!plot) return;
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a size. The last one stays, so the chart is right in the moment the tab opens
      if (plot.offsetWidth) setWidth(plot.offsetWidth);
    });
    observer.observe(plot);
    return () => observer.disconnect();
  }, [plot]);

  const data = useMemo(() => readBars(props), [props]);
  const chosen = picked !== null && picked < data.bars.length ? picked : null;
  return {
    ...data,
    props,
    id,
    setPlot,
    width,
    /** The bar somebody picked, or null. */
    picked: chosen,
    pick,
    /** The bar that is lit. */
    at: chosen ?? data.rest,
  };
}

export type BarVersus = ReturnType<typeof useBarVersus>;

type Piece = { chart: BarVersus };

export function Card({ chart, className, children }: Piece & { className: string; children: ReactNode }) {
  return (
    <section className={`bar-versus ${className}`} aria-label={chart.props.title}>
      <div className="versus-card">{children}</div>
    </section>
  );
}

type SteadyProps = { as?: 'p' | 'h3' | 'b' | 'span'; className: string; texts: string[]; children: string; icon?: ReactNode };

/** Words that change with the bar. The longest ones lie invisible underneath and hold the room. */
export function Steady({ as: Tag = 'p', className, texts, children, icon }: SteadyProps) {
  const longest = texts.reduce((a, b) => (widthOf(b, 1) > widthOf(a, 1) ? b : a), '');
  return (
    <Tag className={`versus-steady ${className}${icon === undefined ? '' : ' has-icon'}`} data-longest={longest} style={{ '--length': longest.length || 1 } as CSSProperties}>
      <span>
        {icon}
        {children}
      </span>
    </Tag>
  );
}

const arrows = { up: 'M6 18L18 6M9 6h9v9', down: 'M6 6l12 12M18 9v9H9' };

/** 'Up 4.3% on last week', with an arrow. */
export function Change({ chart, reading, hasArrow }: Piece & { reading: Reading; hasArrow?: boolean }) {
  const arrow = reading.way ? (
    <svg className="versus-arrow" viewBox="0 0 24 24" aria-hidden="true">
      <path d={reading.way > 0 ? arrows.up : arrows.down} />
    </svg>
  ) : null;
  return (
    <Steady className="versus-change" texts={[chart.total, ...chart.bars].map(({ change }) => change)} icon={hasArrow ? arrow : undefined}>
      {reading.change}
    </Steady>
  );
}

export function Empty({ chart, height }: Piece & { height: number | string }) {
  return (
    <p className="versus-empty" style={{ height }}>
      {chart.empty}
    </p>
  );
}

/** How many pixels the longest of these words needs, over all bars together. */
export const roomFor = ({ total, bars }: BarVersus, textOf: (reading: Reading) => string, size: number) => widest([total, ...bars].map(textOf), size);

/** Where the keys go from bar `i`, or undefined for a key that does nothing here. */
export const stepOf = ({ key }: KeyboardEvent<HTMLElement>, i: number, count: number) => {
  const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: count - 1 }[key];
  return to === undefined ? undefined : Math.max(0, Math.min(count - 1, to));
};
