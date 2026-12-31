'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Body, defaultLabels, Head, useAccordion } from './shared';
import type { AccordionProps } from './shared';
import type { Box } from './shapes';
import './drawn.css';

/** What a drawing is made from. All sizes are in pixels. */
export type Room = {
  /** The beginning of every id that the drawing needs. */
  id: string;
  width: number;
  /** The place of the open section. */
  open: number;
  sections: SectionSize[];
  /** The height of the tallest text. The card keeps this room whichever section is open. */
  text: number;
};

export type SectionSize = {
  label: string;
  detail: string;
  /** How wide the two are when they are written in 18 px and in 15 px. */
  labelWidth: number;
  detailWidth: number;
  /** How wide the label, the detail and the longest word of the detail are in bold letters of 1 px. */
  labelEm: number;
  detailEm: number;
  wordEm: number;
  /** The detail in the letters of a closed section, 1 px large. */
  detailSmallEm: number;
  /** The label in the boldest letters of 1 px. */
  labelBoldEm: number;
  /** The height of the text of this section. */
  text: number;
};

export type Section = Box & {
  /** The shapes behind the words, from the back to the front. */
  paths: string[];
  /** The room beside the words, on the left and on the right. */
  inset: [left: number, right: number];
  /** Where the text begins when the section is open. */
  textTop: number;
  /** Sections with a higher number lie in front. */
  layer?: number;
  /** One small step lighter, where two of the same colour touch. */
  lighter?: boolean;
  /** Where the text begins on the left, where that is not beside the words of the button. */
  textLeft?: number;
  /** The place of the button, where it is not the whole width, and sizes for the CSS. */
  head?: CSSProperties & Record<`--${string}`, string | number>;
  /** The label of the open section takes two lines. */
  twoLines?: boolean;
  /** There is no room for the main fact beside the label. */
  labelOnly?: boolean;
  /** Words that the drawing writes itself, and whether it shortened them. */
  words?: ReactNode;
  cut?: boolean;
  /** Words that stand large in the room, for the eye only: the button says them too. */
  answer?: Box & { words: string; size: number };
};

type Options = {
  look: string;
  /** How wide the text of a section is once it is open. */
  textWidth: (width: number, index: number, count: number, sections: SectionSize[]) => number;
  draw: (room: Room) => { sections: Section[]; height: number };
  /** The sections also stand beside each other, so the keys left and right work too. */
  sideways?: boolean;
  /** The detail of the open section stands large, so a total with the same value is not said again. */
  lead?: boolean;
};

/** A card this small has no room for a drawing. */
const NARROWEST = 200;

/** A server has no layout to measure. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** The card of the ten drawn designs. `draw` places everything, and this puts the words, the shapes and the texts there. */
export function DrawnAccordion({ look, textWidth, draw, sideways, lead, ...props }: AccordionProps & Options) {
  const { title, note, items, labels } = props;
  const { id, open, show, headProps, bodyProps } = useAccordion(props, sideways);
  const [measured, size] = useSize(items.map(({ label, detail = '' }) => ({ label, detail })));
  const sections = items.map(({ label, detail = '' }, index) => ({ label, detail, ...(size.sections[index] ?? NOTHING) }));
  const drawing = items.length > 0 ? draw({ id, width: size.width, open, sections, text: Math.max(...sections.map(({ text }) => text)) }) : undefined;

  return (
    <section className={`accordion-drawn accordion-${look}`} data-lead={lead || undefined} aria-labelledby={id}>
      <Head id={id} title={title} note={note} />
      {!drawing && <p className="accordion-none">{labels?.empty ?? defaultLabels.empty}</p>}
      <div ref={measured} className="accordion-drawing" style={{ height: drawing?.height }}>
        {drawing?.sections.map((section, index) => {
          const item = items[index]!;
          const isOpen = index === open;
          const [left, right] = section.inset;
          const cut = section.cut ?? size.sections[index]?.cut;
          return (
            <div
              key={item.value}
              className="accordion-section"
              data-state={isOpen ? 'open' : item.state === 'todo' ? 'todo' : 'closed'}
              data-lighter={section.lighter || undefined}
              style={{ width: section.width, transform: `translate(${section.x}px, ${section.y}px)`, zIndex: section.layer ?? index }}
            >
              <svg className="accordion-shapes" width={section.width} height={section.height} aria-hidden="true" onClick={() => show(index)}>
                {section.paths.map((path, part) => (
                  <path key={part} className="accordion-shape" d={path} />
                ))}
              </svg>
              <h4>
                <button
                  className="accordion-head"
                  data-two-lines={section.twoLines || undefined}
                  title={cut ? [item.label, item.detail].filter(Boolean).join(', ') : undefined}
                  style={{ '--label': `${sections[index]!.labelWidth}px`, paddingLeft: left, paddingRight: right, ...section.head } as CSSProperties}
                  {...headProps(index)}
                >
                  <span id={`${id}-name-${index}`} className="accordion-label">{item.label}</span>
                  {item.detail && !section.labelOnly && <span className="accordion-detail">{item.detail}</span>}
                  <svg className="accordion-sign" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M3 8H13" />
                    <path className="accordion-sign-up" d="M8 3V13" />
                  </svg>
                  {section.words}
                </button>
              </h4>
              {section.answer && (
                <p className="accordion-answer" aria-hidden="true" title={section.answer.words} style={{ ...place(section.answer), fontSize: section.answer.size }}>
                  {section.answer.words}
                </p>
              )}
              <div className="accordion-body" style={{ left: section.textLeft ?? left, top: section.textTop, width: textWidth(size.width, index, items.length, sections) }} {...bodyProps(index)} aria-labelledby={`${id}-name-${index}`}>
                <Body item={lead ? { ...item, rows: item.rows?.filter((row) => !row.total || row.value !== item.detail) } : item} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const place = ({ x, y, width, height }: Box) => ({ left: x, top: y, width, height });

type Size = { width: number; sections: (Omit<SectionSize, 'label' | 'detail'> & { cut: boolean })[] };

/** The longest word of a few words. */
const longest = (text: string) => text.split(' ').reduce((long, word) => (word.length > long.length ? word : long), '');

export const NOTHING = { labelWidth: 0, detailWidth: 0, labelEm: 0, labelBoldEm: 0, detailEm: 0, detailSmallEm: 0, wordEm: 0, text: 0 };

/** The room in the card, and how much of it the words and the texts need. */
export function useSize(words: { label: string; detail: string }[]) {
  const drawing = useRef<HTMLDivElement>(null);
  // On the server and before the first measuring: a card of 480 px, five rows in a section, letters of a usual width
  const [size, setSize] = useState<Size>(() => ({
    width: 432,
    sections: words.map(({ label, detail }) => ({
      labelWidth: label.length * 9,
      detailWidth: detail.length * 8,
      labelEm: label.length / 2,
      labelBoldEm: label.length / 2,
      detailEm: detail.length / 2,
      detailSmallEm: detail.length / 2,
      wordEm: longest(detail).length / 2,
      text: 128,
      cut: false,
    })),
  }));

  const update = () => {
    const next = measure(drawing.current, words);
    if (next) setSize((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
  };

  // The words may change with every render
  useBeforePaint(update);

  useEffect(() => {
    if (!drawing.current) return;
    const observer = new ResizeObserver(update);
    [drawing.current, ...drawing.current.querySelectorAll(':scope > .accordion-section > .accordion-body')].forEach((element) => observer.observe(element));
    document.fonts.addEventListener('loadingdone', update);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', update);
    };
  }, [words.length]);

  return [drawing, size] as const;
}

/** Whether the words of an element end in dots. Dots come for the smallest part of a pixel, and `scrollWidth` is rounded. */
function isCut(element: Element) {
  const words = document.createRange();
  words.selectNodeContents(element);
  const over = words.getBoundingClientRect().width - element.getBoundingClientRect().width;
  return over > 0.05 || element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight + 1;
}

function measure(drawing: HTMLElement | null, words: { label: string; detail: string }[]): Size | undefined {
  // Where the card is hidden nothing has a size. The last one stays, so the drawing is right in the moment the card opens
  if (!drawing || drawing.offsetWidth < NARROWEST) return;
  // How wide a label is on the page depends on the drawing, so the words are measured beside the page
  const pen = document.createElement('canvas').getContext('2d');
  const family = getComputedStyle(drawing).fontFamily;
  const widthOf = (text: string, font: string) => {
    if (!pen) return 0;
    pen.font = `${font} ${family}`;
    // The page writes all digits equally wide, about as wide as a 0
    return pen.measureText(text.replace(/\d/g, '0')).width;
  };
  // The large words stand a little closer together
  const boldWidthOf = (text: string) => widthOf(text, '700 100px') / 100 - text.length * 0.02;
  return {
    width: drawing.offsetWidth,
    sections: [...drawing.children].map((section, index) => ({
      labelWidth: Math.ceil(widthOf(words[index]?.label ?? '', '600 18px')),
      detailWidth: Math.ceil(widthOf(words[index]?.detail ?? '', '500 15px')),
      labelEm: widthOf(words[index]?.label ?? '', '600 100px') / 100,
      labelBoldEm: widthOf(words[index]?.label ?? '', '700 100px') / 100,
      detailEm: boldWidthOf(words[index]?.detail ?? ''),
      detailSmallEm: widthOf(words[index]?.detail ?? '', '500 100px') / 100,
      wordEm: Math.max(...(words[index]?.detail ?? '').split(' ').map(boldWidthOf)),
      text: section.querySelector<HTMLElement>(':scope > .accordion-body')?.offsetHeight ?? 0,
      // What is there for a screen reader only is 1 px wide
      cut: [...section.querySelectorAll('.accordion-label, .accordion-detail')].some((element) => element.clientWidth > 1 && isCut(element)),
    })),
  };
}

/** Rows under each other. Every section is `row` high, and the open one has room for its text and `foot` px below it. */
export function pile({ sections, open, text }: Room, { row, foot, top = 0, end = 0 }: { row: number; foot: number; top?: number; end?: number }) {
  const extra = text + foot;
  const place = sections.map((_, index) => ({ y: top + row * index + (index > open ? extra : 0), height: row + (index === open ? extra : 0) }));
  return { place, height: top + row * sections.length + extra + end };
}
