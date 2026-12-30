import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { box } from './shapes';
import type { Piece } from './shapes';
import { useChoice, useMeasured } from './shared';
import type { ChoiceItem, ChoiceProps } from './shared';
import './card.css';
import './rows.css';

/** One line of the list, in px from the corner of the list. */
export type Row = {
  /** The place of its item. "Select all" is -1. */
  item: number;
  y: number;
  height: number;
  /** Where the words begin and how wide they are, and where the price begins. */
  wordsX: number;
  wordsWidth: number;
  priceX: number;
  /** How much of it is picked. Only "Select all" can lie between 0 and 1. */
  picked: number;
  isOff: boolean;
};

export type Scene = {
  width: number;
  height: number;
  isNarrow: boolean;
  /** The width of the largest total there can be. */
  widest: number;
  isAnyPicked: boolean;
  /** Without the line of the total. */
  rows: Row[];
  total?: { y: number; height: number };
};

export type RowsDrawing = { several: (scene: Scene) => Piece[]; one: (scene: Scene) => Piece[] };

type Line = Pick<Row, 'y' | 'height' | 'wordsX' | 'wordsWidth' | 'priceX'>;

/** Fuse, Nest, Waves and Headline: a list of real boxes or radios, with one drawing behind it. */
export function ChoiceRows({ look, drawing, ...props }: ChoiceProps & { look: string; drawing: RowsDrawing }) {
  const { title, items, action, disabled } = props;
  const choice = useChoice(props);
  const { id, labels, multiple, error, isPicked, isOff } = choice;
  const [pointed, setPointed] = useState<number>();
  const [isUsed, setUsed] = useState(false);
  const isSmall = items.length > 6;

  const { place, measured } = useMeasured(read);
  const lines = measured?.lines ?? [];
  const { width, widest } = measured ?? { width: 432, widest: choice.widest.length * 11 };
  const guess = (index: number): Line => ({ y: index * (isSmall ? 38 : multiple ? 46 : 44), height: isSmall ? 32 : multiple ? 40 : 44, wordsX: 22, wordsWidth: 120, priceX: width - 80 });
  const line = (index: number) => lines[index] ?? guess(index);
  const last = line(items.length + (multiple ? 1 : -1));
  const isNarrow = width < 320;

  // One plate for no radios would be a shape without a height.
  const pieces = !multiple && !items.length ? [] : drawing[multiple ? 'several' : 'one']({
    width,
    height: measured?.height ?? last.y + last.height,
    isNarrow,
    widest,
    isAnyPicked: choice.chosen.length > 0,
    rows: [
      ...(multiple ? [{ ...line(0), item: -1, picked: choice.share, isOff: false }] : []),
      ...items.map((item, index) => ({ ...line(index + (multiple ? 1 : 0)), item: index, picked: isPicked(item) ? 1 : 0, isOff: isOff(item) })),
    ],
    total: multiple ? last : undefined,
  });

  const row = (index: number, picked: number, isOffRow: boolean, content: ReactNode) => (
    <label
      key={index}
      className="choice-row"
      data-all={index < 0 || undefined}
      data-picked={picked === 1 ? 'yes' : picked ? 'partly' : undefined}
      data-off={isOffRow || undefined}
      data-pointed={index === pointed || undefined}
      style={{ '--words': `${line(index + (multiple ? 1 : 0)).wordsWidth}px` } as CSSProperties}
      onPointerEnter={() => setPointed(isOffRow ? undefined : index)}
      onPointerLeave={() => setPointed(undefined)}
    >
      {content}
    </label>
  );

  return (
    <div
      ref={choice.group}
      className={`choice-card choice-${look}`}
      role={multiple ? 'group' : 'radiogroup'}
      aria-labelledby={id}
      aria-describedby={error && `${id}-error`}
      data-several={multiple || undefined}
      data-small={isSmall || undefined}
      data-narrow={isNarrow || undefined}
      data-picked={choice.chosen.length > 0 || undefined}
      data-wrong={(multiple && error && true) || undefined}
      data-used={isUsed || undefined}
      data-measured={measured && true}
      style={{ '--widest': `${widest}px` } as CSSProperties}
      // Nothing glides before the first touch, or a font that arrives late would set everything in motion.
      onPointerDown={() => setUsed(true)}
      onKeyDown={() => setUsed(true)}
    >
      <h3 id={id} className="choice-title">
        {title}
      </h3>
      <div ref={place} className="choice-list">
        <svg className="choice-drawing" aria-hidden="true">
          {pieces.map(({ path, look, item }, index) => (
            <path key={index} className="choice-piece" d={path} data-look={look} data-item={(item ?? -1) >= 0 || undefined} data-pointed={(item !== undefined && item === pointed) || undefined} />
          ))}
        </svg>
        {multiple &&
          row(
            -1,
            choice.share,
            false,
            <>
              <input className="choice-input" {...choice.inputOfAll} />
              <span className="choice-words">
                <span className="choice-name">{labels.all}</span>
              </span>
              <span className="choice-price">{choice.count}</span>
            </>,
          )}
        {items.map((item, index) => {
          const reason = reasonOf(item, isPicked(item));
          return row(
            index,
            isPicked(item) ? 1 : 0,
            isOff(item),
            <>
              <input className="choice-input" {...choice.inputOf(item)} aria-invalid={(multiple && error && true) || undefined} onInvalid={choice.showMissing} />
              <span className="choice-words">
                <span className="choice-name">{item.label}</span>
                {item.hint && !reason && <span className="choice-hint">{item.hint}</span>}
              </span>
              <span className="choice-price">{reason ?? choice.priceOf(item)}</span>
            </>,
          );
        })}
        {multiple ? (
          <p className="choice-row choice-total">
            <span className="choice-name">{labels.total}</span>
            <output className="choice-price">{choice.total}</output>
          </p>
        ) : (
          <span className="choice-answer" aria-hidden="true">
            {choice.chosen[0] && choice.priceOf(choice.chosen[0])}
          </span>
        )}
        <span className="choice-widest" aria-hidden="true">
          {choice.widest}
        </span>
      </div>
      {((multiple && action) || error) && (
        <div className="choice-foot">
          <p id={`${id}-error`} className="choice-error" role="alert">
            {error}
          </p>
          {multiple && action && (
            <button className="choice-button" disabled={disabled}>
              {action}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Why an item is switched off stands where its price would stand. */
export const reasonOf = ({ disabled, hint }: ChoiceItem, isPicked: boolean) => (disabled && !isPicked ? hint : undefined);

function read(list: HTMLElement) {
  const lines = [...list.querySelectorAll<HTMLElement>('.choice-row')].map((row): Line => {
    const name = row.querySelector<HTMLElement>('.choice-name')!;
    return {
      y: row.offsetTop,
      height: row.offsetHeight,
      wordsX: name.offsetLeft,
      // In a narrow Fuse the words have no box of their own.
      wordsWidth: row.querySelector<HTMLElement>('.choice-words')?.offsetWidth || name.offsetWidth,
      priceX: row.querySelector<HTMLElement>('.choice-price')!.offsetLeft,
    };
  });
  return { width: list.offsetWidth, height: list.offsetHeight, widest: list.querySelector<HTMLElement>('.choice-widest')!.offsetWidth, lines };
}

/* ---- What the drawings share ---- */

export const lookOf = ({ picked, isOff }: Row) => (picked === 1 ? 'on' : isOff ? 'off' : 'rest');

/** "Select all" fills up as far as the list is picked, but never through its words or its count. */
export function fillOf({ picked, wordsX, wordsWidth, priceX }: Row, x: number, width: number) {
  const least = wordsX + wordsWidth + 8 - x;
  return Math.min(Math.max(least, width * picked), Math.max(least, priceX - 6 - x));
}

/** Only one can be picked: all of them share one plate, and each is a part of it that can light up. */
export const plate = ({ rows, height }: Scene, width: number, corner: number): Piece[] => [
  { path: box(0, 0, width, height, corner), look: 'body' },
  ...rows.map((row): Piece => {
    const top = row.y < 1 ? corner : 0;
    const bottom = row.y + row.height > height - 1 ? corner : 0;
    return { path: box(0, row.y, width, row.height, top, top, bottom, bottom), look: row.isOff ? 'off' : 'body', item: row.picked ? undefined : row.item };
  }),
];
