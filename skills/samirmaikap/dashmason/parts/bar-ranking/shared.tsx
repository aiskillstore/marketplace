'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { readRanking } from './data';
import type { BarRankingProps } from './data';
import './shared.css';

export type { BarRankingProps, RankingLabels, RankingPoint, RankingSeries } from './data';

/** Everything the designs need: the rows, their words and the one that is in front. */
export function useRanking(props: BarRankingProps, { showsAll = false } = {}) {
  const id = useId();
  const { rows, say } = useMemo(() => readRanking(props), [props]);
  const [picked, setPicked] = useState(0);
  const [isOpen, setOpen] = useState(false);

  const limit = Math.max(1, props.limit ?? 7);
  // A button for one single row would take the room of that row
  const more = showsAll || rows.length <= limit + 1 ? 0 : rows.length - limit;
  const shown = more && !isOpen ? rows.slice(0, limit) : rows;
  return {
    id,
    title: props.title,
    rows,
    /** The rows that can be seen. */
    shown,
    say,
    /** The row in front. */
    at: picked < shown.length ? picked : 0,
    pick: (to: number) => setPicked(to),
    more,
    isOpen,
    toggle: () => setOpen(!isOpen),
  };
}

export type Ranking = ReturnType<typeof useRanking>;

type Piece = { ranking: Ranking };

/** `mark` is a state of the whole card that the styles ask for. */
export function Card({ ranking, className, mark, children }: Piece & { className: string; mark?: string; children: ReactNode }) {
  return (
    <section className={`bar-ranking ${className}`} data-mark={mark} aria-labelledby={ranking.id}>
      <div className="bar-ranking-card">{children}</div>
    </section>
  );
}

export function Title({ ranking }: Piece) {
  return (
    <h3 id={ranking.id} className="bar-ranking-title">
      {ranking.title}
    </h3>
  );
}

export function Empty({ ranking }: Piece) {
  return (
    <p className="bar-ranking-empty">
      <b>{ranking.say('empty')}</b>
      {ranking.say('hint')}
    </p>
  );
}

/** Opens and closes the rest of a long list. */
export function More({ ranking }: Piece) {
  const { more, isOpen, toggle, say } = ranking;
  if (!more) return null;
  return (
    <button type="button" className="bar-ranking-more" aria-expanded={isOpen} onClick={toggle}>
      <span>{isOpen ? say('less') : say('more', { count: more })}</span>
      <Arrow d="M4 7l5 5 5-5" />
    </button>
  );
}

export function Arrow({ d }: { d: string }) {
  return (
    <svg className="bar-ranking-arrow" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/** What every row has in common as a button. Pressing it or walking to it with the keys brings it to the front, and all rows together take one press of Tab. */
export function buttonOf({ shown, at, pick }: Ranking, i: number, focus?: FocusOptions) {
  return {
    type: 'button' as const,
    'aria-label': shown[i]!.spoken,
    'aria-pressed': i === at,
    tabIndex: i === at ? 0 : -1,
    onClick: () => pick(i),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const last = shown.length - 1;
      const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: last }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      const next = Math.max(0, Math.min(last, to));
      pick(next);
      event.currentTarget.parentElement!.querySelectorAll<HTMLElement>('[aria-pressed]')[next]!.focus(focus);
    },
  };
}

type Ruler = {
  text: string;
  /** The styles set the same letters for it as for the words themselves. */
  size?: string;
  /** Used until it is measured: pixels per letter. */
  perLetter?: number;
};

/**
 * How much room there is, and how large each text is in the font that is really there. Every text stands once more, invisible, in a ruler,
 * and is measured again when a font arrives or the words change. Put `rulers` where the room is to be measured.
 * Until then, and on the server, it guesses for a card of 480 px.
 */
export function useRulers(texts: Ruler[]) {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [measured, setMeasured] = useState<{ words: string; sizes: { width: number; height: number }[] }>();
  const words = texts.map(({ text }) => text).join('\n');

  useEffect(() => {
    if (!node) return;
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a size. The last one stays, so the drawing is right in the moment the tab opens
      if (!node.offsetWidth) return;
      setMeasured({
        words,
        sizes: [node, ...node.children].map((one) => {
          const { width, height } = one.getBoundingClientRect();
          return { width, height };
        }),
      });
    });
    for (const one of [node, ...node.children]) observer.observe(one);
    return () => observer.disconnect();
  }, [node, words]);

  const sizes = measured?.words === words ? measured.sizes : undefined;
  return {
    room: measured?.sizes[0]!.width ?? 480,
    sizeOf: (i: number) => sizes?.[i + 1] ?? { width: (texts[i]?.text.length ?? 0) * (texts[i]?.perLetter ?? 8.4), height: 20 },
    rulers: (
      <span ref={setNode} className="bar-ranking-rulers" aria-hidden="true">
        {texts.map(({ text, size }, i) => (
          <i key={i} data-size={size} data-text={text} />
        ))}
      </span>
    ),
  };
}
