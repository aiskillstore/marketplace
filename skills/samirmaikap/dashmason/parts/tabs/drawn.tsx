'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Head, useTabs } from './shared';
import type { TabsProps } from './shared';
import type { Box } from './shapes';
import './drawn.css';

/** What a drawing is made from. All sizes are in pixels. */
export type Room = {
  /** The beginning of every id that the drawing needs. */
  id: string;
  width: number;
  /** The card is small, so the drawing takes its narrow form. */
  narrow: boolean;
  /** The place of the open tab. */
  open: number;
  tabs: TabWords[];
  /** The height of the tallest page. The card keeps this height whichever tab is open. */
  page: number;
};

export type TabWords = {
  label: string;
  /** The count as it is written. Empty when there is nothing to count. */
  count: string;
  state: 'open' | 'closed' | 'empty';
  /** How wide the name is by itself, and together with the count. */
  nameWidth: number;
  width: number;
};

export type Drawing = {
  /** The box of each button. `turn` is in degrees. A drawing that writes the names itself says with `cut` which ones it shortened. */
  tabs: (Box & { turn?: number; cut?: boolean })[];
  /** The box of the page. */
  page: Box;
  height: number;
  /** The shapes of the tabs, from the back to the front. */
  shapes: { tab: number; path: string; lighter?: boolean }[];
  /** The open tab and its page, as one shape in front of the others. */
  sheet: string;
  /** One shape behind all others. */
  back?: string;
  /** The tabs are too low for their usual words. */
  low?: boolean;
  /** Names that the drawing writes itself. */
  words?: ReactNode;
  /** The box for a large icon of the open tab. */
  emblem?: Box;
};

type Options = {
  look: string;
  draw: (room: Room) => Drawing;
  /** The tabs show their icons. */
  icons?: boolean;
  /** When the tabs stand under each other. The keys up and down work then too. */
  vertical?: 'always' | 'narrow';
  /** Draws the line for keyboard users along the shape of the tab. */
  ring?: boolean;
};

const NARROW = 520;
/** A card this small has no room for a drawing. */
const NARROWEST = 200;
/** Pages are at least five lines high, so the shapes keep their form around a short text. */
const LEAST_PAGE = 150;
/** The space between a name and its count, as in drawn.css. */
const GAP = 8;

/** A server has no layout to measure. */
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** The card of the ten drawn designs. `draw` places everything, and this places the words, the shapes and the pages there. */
export function DrawnTabs({ look, draw, icons, vertical, ring, ...props }: TabsProps & Options) {
  const { title, note, label = title, items, locale = 'en-US' } = props;
  const numbers = new Intl.NumberFormat(locale, { notation: 'compact' });
  const counts = items.map(({ count }) => (count ? numbers.format(count) : ''));
  const [measured, size] = useSize(items.map((item) => item.label), counts);
  const narrow = size.width < NARROW;
  const { id, open, go, emptyText, listProps, tabProps, pageProps } = useTabs(props, vertical === 'always' || (vertical === 'narrow' && narrow));

  if (items.length === 0) {
    return (
      <section className={`tabs-drawn tabs-${look}`} aria-labelledby={id}>
        <Head id={id} title={title} note={note} />
        <p className="tabs-none">{emptyText()}</p>
      </section>
    );
  }

  const tabs = items.map((item, index): TabWords => {
    const { name, count } = size.tabs[index] ?? { name: 0, count: 0 };
    return {
      label: item.label,
      count: counts[index] ?? '',
      state: index === open ? 'open' : item.count === 0 ? 'empty' : 'closed',
      nameWidth: name,
      width: counts[index] ? name + GAP + count : name,
    };
  });
  const drawing = draw({ id, width: size.width, narrow, open, tabs, page: size.page });
  const openShape = ring && drawing.shapes.find(({ tab }) => tab === open)?.path;

  return (
    <section
      className={`tabs-drawn tabs-${look}`}
      aria-labelledby={id}
      data-narrow={narrow || undefined}
      data-low={drawing.low || undefined}
    >
      <Head id={id} title={title} note={note} />
      <div ref={measured} className="tabs-drawing" style={{ height: drawing.height }}>
        <svg className="tabs-shapes" width={size.width} height={drawing.height} style={{ '--lifted': `url(#${id}lifted)` } as CSSProperties} aria-hidden="true">
          {/* An SVG filter, because Safari leaves out what CSS does to a part of a drawing */}
          <filter id={`${id}lifted`} x="-20%" y="-20%" width="140%" height="140%" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feDropShadow className="tabs-lifted" dx="0" dy="1" stdDeviation="5" />
          </filter>
          {drawing.back && <path className="tabs-back" d={drawing.back} />}
          {drawing.shapes.map(({ tab, path, lighter }, index) => (
            <path key={index} className="tabs-shape" data-state={tabs[tab]?.state} data-lighter={lighter || undefined} d={path} onClick={() => go(tab)} />
          ))}
          <path className="tabs-front" d={drawing.sheet} />
          {openShape && <path className="tabs-ring" d={openShape} />}
          {openShape && <path className="tabs-ring tabs-ring-inner" d={openShape} />}
          {drawing.words}
        </svg>
        {drawing.emblem && (
          <span className="tabs-emblem" aria-hidden="true" style={place(drawing.emblem)}>
            {items[open]?.icon}
          </span>
        )}
        <div className="tabs-list" {...listProps} aria-label={label}>
          {items.map((item, index) => {
            const { turn, cut, ...box } = drawing.tabs[index]!;
            return (
              <button
                key={item.value}
                className="tabs-tab"
                data-state={tabs[index]?.state}
                title={(cut ?? size.tabs[index]?.cut) ? item.label : undefined}
                style={{ ...place(box), rotate: turn ? `${turn}deg` : undefined }}
                {...tabProps(index)}
              >
                {icons && item.icon && (
                  <span className="tabs-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                )}
                <span className="tabs-name">{item.label}</span>
                {counts[index] && <span className="tabs-count">{counts[index]}</span>}
              </button>
            );
          })}
        </div>
        {items.map((item, index) => (
          <div
            key={item.value}
            className="tabs-page"
            data-open={index === open || undefined}
            data-empty={item.content === undefined || undefined}
            style={place(drawing.page)}
            {...pageProps(index)}
          >
            <div className="tabs-content">{item.content ?? <p className="tabs-none">{emptyText(item)}</p>}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

const place = ({ x, y, width, height }: Box) => ({ left: x, top: y, width, height });

type Size = { width: number; page: number; tabs: { name: number; count: number; cut: boolean }[] };

/** The room in the card, and how much of it the words and the tallest page need. */
function useSize(names: string[], counts: string[]) {
  const drawing = useRef<HTMLDivElement>(null);
  // On the server and before the first measuring: a card of 640 px, five lines on the page, letters of a usual width
  const [size, setSize] = useState<Size>(() => ({
    width: 592,
    page: LEAST_PAGE,
    tabs: names.map((name, index) => ({ name: name.length * 9, count: (counts[index] ?? '').length * 10, cut: false })),
  }));

  const update = () => {
    const next = measure(drawing.current);
    if (next) setSize((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
  };

  // The words may change with every render
  useBeforePaint(update);

  useEffect(() => {
    if (!drawing.current) return;
    const observer = new ResizeObserver(update);
    [drawing.current, ...pagesOf(drawing.current)].forEach((element) => observer.observe(element));
    document.fonts.addEventListener('loadingdone', update);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', update);
    };
  }, [names.length]);

  return [drawing, size] as const;
}

/** What stands in each page. A page may hold tabs of its own, so only the children of the drawing count. */
const pagesOf = (drawing: HTMLElement) => [...drawing.children].filter((child) => child.matches('.tabs-page')).map((page) => page.firstElementChild as HTMLElement);

/** Whether the words of an element end in dots. Dots come for the smallest part of a pixel, and `scrollWidth` is rounded. */
function isCut(element: Element) {
  const words = document.createRange();
  words.selectNodeContents(element);
  const over = words.getBoundingClientRect().width - element.getBoundingClientRect().width;
  return over > 0.05 || element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight + 1;
}

function measure(drawing: HTMLElement | null): Size | undefined {
  // Where the card is hidden nothing has a size. The last one stays, so the drawing is right in the moment the card opens
  if (!drawing || drawing.offsetWidth < NARROWEST) return;
  return {
    width: drawing.offsetWidth,
    page: Math.max(LEAST_PAGE, ...pagesOf(drawing).map((page) => page.offsetHeight)),
    tabs: [...drawing.querySelectorAll('.tabs-list > .tabs-tab')].map((tab) => {
      const name = tab.querySelector('.tabs-name')!;
      const count = tab.querySelector<HTMLElement>('.tabs-count');
      return {
        name: name.scrollWidth,
        count: count?.offsetWidth ?? 0,
        cut: isCut(name),
      };
    }),
  };
}
