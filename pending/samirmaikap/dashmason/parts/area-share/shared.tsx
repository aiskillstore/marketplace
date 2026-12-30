'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { fill, readShares } from './data';
import type { AreaShareProps } from './data';
import './shared.css';

export type { AreaShareProps, ShareLabels, SharePoint, ShareSeries } from './data';

/** Everything the designs need: the parts, their words, the part that is chosen, and the room there is. */
export function useAreaShare(props: AreaShareProps, smallest: number) {
  const id = useId();
  const [box, setBox] = useState<HTMLElement | null>(null);
  // Until the width is known, and on the server, the smallest one a chart is made for
  const [width, setWidth] = useState(smallest);
  const [own, setOwn] = useState(props.defaultSelected ?? null);

  useEffect(() => {
    if (!box) return;
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a size. The last one stays, so the chart is right in the moment the tab opens
      if (box.offsetWidth) setWidth(box.offsetWidth);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);

  const data = useMemo(() => readShares(props), [props]);
  const { parts, moments, largest, words } = data;
  const selected = props.selected === undefined ? own : props.selected;
  const last = moments.length - 1;

  /** The sentence about one part at one moment. The last one is compared with the first. */
  const story = (part: number, at = last) => {
    const { name, shares, percents } = parts[part]!;
    if (at !== last || !last) return fill(words.at, { name, when: moments[at]!.short });
    const label = percents[last] === percents[0] ? words.same : shares[last]! > shares[0]! ? words.up : words.down;
    return fill(label, { name, was: percents[0]!, then: moments[0]!.short });
  };
  return {
    ...data,
    props,
    id,
    setBox,
    width,
    last,
    /** The part that was pressed, or -1. */
    pressed: parts.findIndex(({ name }) => name === selected),
    /** The part that is in front when none was pressed. */
    largest,
    select: (part: number) => {
      const name = parts[part]?.name ?? null;
      setOwn(name);
      props.onSelect?.(name);
    },
    story,
    /** What a screen reader says of a part. */
    spoken: (part: number) => {
      const { name, percents } = parts[part]!;
      return fill(last ? words.spoken : words.spokenOnce, { name, share: percents[last]!, when: moments[last]!.short, was: percents[0]!, then: moments[0]!.short });
    },
  };
}

export type AreaShare = ReturnType<typeof useAreaShare>;

export function Card({ chart, className, children }: { chart: AreaShare; className: string; children: ReactNode }) {
  return (
    <section className={`area-share ${className}`} aria-labelledby={chart.id}>
      <div className="area-share-card">{children}</div>
    </section>
  );
}

export function Title({ chart }: { chart: AreaShare }) {
  return (
    <h3 id={chart.id} className="area-share-title">
      {chart.props.title}
    </h3>
  );
}

/** Words that change while you point. All the others lie invisible underneath, so the longest ones hold the room. */
export function Steady({ className, texts, children }: { className: string; texts: string[]; children: string }) {
  return (
    <p className={`area-share-steady ${className}`}>
      <span>{children}</span>
      {[...new Set(texts)].map((text) => (
        <span key={text} aria-hidden="true">
          {text}
        </span>
      ))}
    </p>
  );
}

/** Arrow keys, Home and End go from part to part. Every part is also a stop of Tab. */
export function walk(event: KeyboardEvent<HTMLElement>) {
  const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-part]')].sort((a, b) => Number(a.dataset.part) - Number(b.dataset.part));
  const i = buttons.findIndex((button) => button === event.target);
  const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: buttons.length - 1 }[event.key];
  if (i < 0 || to === undefined) return;
  event.preventDefault();
  buttons[(to + buttons.length) % buttons.length]!.focus();
}
