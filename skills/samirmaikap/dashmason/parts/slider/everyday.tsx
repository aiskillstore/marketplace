import type { CSSProperties } from 'react';
import type { Choice, Hand, SliderProps } from './data';
import { Amount, Card, Handle, usePull, useSlider, useWidth } from './shared';
import './everyday.css';

/** Two dots nearer than this on the scale would touch, so the second lies on the first. */
const touch = 0.087;

/** The row of each dot, and the size of all against 16 px. The more there are, the smaller they get, and what then rises above the card is left out. */
function stack(shares: number[]) {
  for (const size of [1, 0.75, 0.5, 0.375, 0.25]) {
    const rows: number[] = [];
    const most = 3 / size;
    const levels = shares.map((share) => {
      let level = 0;
      while (share - rows[level]! < touch * size) level++;
      rows[level] = share;
      return level;
    });
    if (rows.length <= most || size === 0.25) return { size, most, levels };
  }
  return { size: 1, most: 0, levels: [] };
}

const Both = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 8.5 4.5 12 8 15.5M16 8.5l3.5 3.5-3.5 3.5" />
  </svg>
);

const Dollar = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v18M16.5 7.5C16 6 14.3 5.3 12 5.3c-2.6 0-4.3 1.2-4.3 3.1 0 4.4 9 2.5 9 7.1 0 2-1.9 3.2-4.7 3.2-2.5 0-4.3-1-4.7-2.7" />
  </svg>
);

/** The card of Soft, Sheet and Two-tone: a bar with two handles, and above it a dot for each item. */
export function Everyday<V extends Choice>({ look, ...props }: SliderProps<V> & { look: string }) {
  const slider = useSlider(props);
  const { id, items, from, to, min, max, span, hands, isOne, held, setHeld, figure, rest, share, ends, sign, write, labelOf } = slider;
  const [width, ref, box] = useWidth(212);
  const pull = usePull(slider, {
    placeOf: (x) => x - (box?.offsetLeft ?? 0),
    amountAt: (place) => min + (place / width) * span,
    middle: { from: ends.from * width, to: ends.to * width },
  });

  const sorted = [...items].sort((a, b) => a.value - b.value);
  const { size, most, levels } = stack(sorted.map(({ value }) => share(value)));
  const start = isOne ? 0 : ends.from;
  // Between the two handles there is no room for a dot
  const isNarrow = !isOne && (ends.to - start) * width < 18;
  // A field has room for the longest amount
  const [longest] = [write(min), write(max)].sort((a, b) => b.length - a.length);
  const place = { '--from': start, '--to': ends.to, '--size': size } as CSSProperties;

  return (
    <Card
      slider={slider}
      look={`everyday slider-${look}`}
      held={held}
      aside={
        <p className="slider-count">
          <b>{figure}</b> {rest}
        </p>
      }
    >
      <div className="slider-all" onBlur={() => setHeld(undefined)}>
        <div className="slider-ground">
          <div className={`slider-rail${isNarrow ? ' is-narrow' : ''}`} style={place} {...pull}>
            {!isOne && <span className="slider-bar is-before" />}
            <span className="slider-bar is-after" />
            <span className="slider-bar is-chosen" />
            <span ref={ref} className="slider-dots" aria-hidden="true">
              {sorted.map(
                ({ label, value }, i) =>
                  levels[i]! < most && (
                    <span
                      key={i}
                      className={value < from ? 'is-below' : value > to ? 'is-above' : 'is-in'}
                      title={`${label}, ${write(value)}`}
                      style={{ '--at': +share(value).toFixed(4), '--level': levels[i] } as CSSProperties}
                    />
                  ),
              )}
            </span>
            {hands.map((hand) => (
              <span key={hand} className={`slider-hold is-${hand}`} data-hand={hand}>
                <Both />
                <Handle slider={slider} hand={hand} />
              </span>
            ))}
          </div>
        </div>
        <div className="slider-entries">
          {hands.map((hand: Hand) => {
            // A sign before the amount stands beside the field, one behind it stays in it
            const [, before, amount = ''] = write(slider[hand]).match(/^([^\d−-]*)(.*)$/)!;
            return (
              <label key={hand} className={`slider-entry is-${hand}${sign ? ' has-sign' : ''}`}>
                {sign && (
                  <span className="slider-sign" aria-hidden="true">
                    {sign === '$' ? <Dollar /> : sign}
                  </span>
                )}
                <span className="slider-label" id={`${id}${hand}`}>
                  {labelOf(hand)}
                </span>
                <span className="slider-value" data-longest={longest}>
                  {before && <span className="slider-before">{before}</span>}
                  <Amount slider={slider} hand={hand} text={amount} />
                </span>
              </label>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
