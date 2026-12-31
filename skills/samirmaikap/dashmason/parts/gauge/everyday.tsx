'use client';

import { useId } from 'react';
import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { readGauge, usePressed } from './shared';
import type { Gauge, GaugeProps, Tone } from './shared';
import './everyday.css';

/** The card that Soft, Sheet and Two-tone share: name, "Usual", the scale with the number, a sentence, and the ranges as buttons. The stylesheet of the design does the rest. */
export function EverydayGauge({ look, ...props }: GaugeProps & { look: 'soft' | 'sheet' | 'two-tone' }) {
  const gauge = readGauge(props);
  const { ranges, labels, usual, share } = gauge;
  const pressed = usePressed(gauge, props);
  const { selected, value, here, isUsual } = pressed;

  const isKnown = value !== null;
  const tone = isKnown ? ranges[here]?.tone : undefined;
  const { number, unit } = gauge.figure(value ?? 0);
  // The longest number decides the size, so no press changes it
  const longest = Math.max(1, ...[gauge.value, usual].map((amount) => (amount === null ? 0 : gauge.figure(amount).number.length)));

  // Three names side by side need short words. With a long one the ranges stand below each other in a narrow card
  const hasLongWord = ranges.some(({ label }) => label.split(' ').some((word) => word.length > 8));

  /** The sentence for the value now, or for the usual one. */
  const say = (at: number | null, sentence: string) => {
    const range = ranges[gauge.rangeOf(at)];
    return (
      range && (
        <>
          <strong>
            {range.label}
            {usual === null ? ',' : '.'}
          </strong>{' '}
          {usual === null ? range.limits + gauge.tail : sentence}
        </>
      )
    );
  };

  const pressShape = (event: MouseEvent) => {
    const piece = (event.target as Element).closest('[data-range]');
    if (piece) pressed.pressShape(Number(piece.getAttribute('data-range')));
  };

  return (
    <section className={`gauge-everyday gauge-${look}`} aria-label={gauge.title} data-state={gauge.isError ? 'error' : (tone ?? 'empty')} onKeyDown={pressed.onKeyDown}>
      <div className="gauge-card" style={{ '--value': share(value ?? gauge.start), '--usual': share(usual ?? gauge.start), '--length': longest } as CSSProperties}>
        <div className="gauge-top">
          <div className="gauge-title">
            <Sign name={gauge.isError ? 'alert' : 'gauge'} />
            <p>{gauge.title}</p>
          </div>
          {usual !== null && (
            <button {...pressed.usualButton} className="gauge-usual">
              <span>{labels.usual}</span>
              <b>{gauge.usualText}</b>
            </button>
          )}
        </div>
        <p className="gauge-figure" data-number={isKnown} role={gauge.isError ? 'alert' : undefined}>
          <b>{isKnown ? number : gauge.words}</b>
          {isKnown && unit && <span data-below={unit.trim() !== unit}>{unit}</span>}
        </p>
        <div className="gauge-scale" aria-hidden="true" onClick={pressShape}>
          {look === 'soft' ? <Arc gauge={gauge} value={value} /> : <Bar gauge={gauge} value={value} />}
        </div>
        {isKnown && ranges[here] && (
          <div className="gauge-note">
            <Sign name={tone === 'good' ? 'tick' : 'alert'} />
            <p>
              <Stack seen={isUsual ? 1 : 0} texts={[say(gauge.value, gauge.sentence), ...(usual === null ? [] : [say(usual, gauge.sentenceUsual)])]} />
            </p>
          </div>
        )}
        <div {...pressed.group} className="gauge-ranges" data-count={ranges.length} data-long={hasLongWord}>
          {ranges.map(({ label, tone: own, limits, from, to }, index) => (
            <button key={index} {...pressed.rangeButton(index)} className="gauge-range" data-tone={own} data-here={index === here} style={{ '--part': share(to) - share(from) } as CSSProperties}>
              <i className="gauge-colour" />
              <span className="gauge-words">
                <b>{label}</b>
                <Stack
                  seen={index !== selected ? 0 : isUsual ? 2 : 1}
                  texts={[
                    <>
                      {limits}
                      <span className="gauge-unit">{gauge.tail}</span>
                    </>,
                    ...(isKnown ? [gauge.awayOf(index, gauge.value)] : []),
                    ...(isKnown && usual !== null ? [gauge.awayOf(index, usual)] : []),
                  ]}
                />
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Every text that can stand in one place lies there, and one of them is seen. So no press changes the height. */
function Stack({ texts, seen }: { texts: ReactNode[]; seen: number }) {
  return (
    <span className="gauge-stack">
      {texts.map((text, index) => (
        <span key={index} aria-hidden={index !== seen}>
          {text}
        </span>
      ))}
    </span>
  );
}

type ScaleProps = { gauge: Gauge; value: number | null };

/** The scale from its start to its end, lying or standing. The stylesheet says which. */
function Bar({ gauge: { ranges, share, usual }, value }: ScaleProps) {
  return (
    <>
      {ranges.map(({ tone, from, to }, index) => (
        <i key={index} className="gauge-piece" data-range={index} data-tone={tone} style={{ '--from': share(from), '--to': share(to) } as CSSProperties} />
      ))}
      {usual !== null && <i className="gauge-usual-mark" />}
      {value !== null && <i className="gauge-value-mark" />}
    </>
  );
}

const [CENTRE, RADIUS, THICK] = [160, 132, 44];

/** The scale as an arc, from the left to the right. The marks lie at its start, and the stylesheet turns them to their place. */
function Arc({ gauge: { ranges, share, usual, last }, value }: ScaleProps) {
  const shadow = `gauge-${useId().replace(/[^\w-]/g, '')}`;
  const [left, right] = [CENTRE - RADIUS, CENTRE + RADIUS];

  /** A point of the arc, moved along it by some px. */
  const point = (part: number, move: number) => {
    const angle = Math.PI * part + move / RADIUS;
    return `${(CENTRE - RADIUS * Math.cos(angle)).toFixed(2)} ${(CENTRE - RADIUS * Math.sin(angle)).toFixed(2)}`;
  };
  const end = (index: number, x: number, tone: Tone) => <circle key={`end ${x}`} data-range={index} data-tone={tone} cx={x} cy={CENTRE} r={THICK / 2} />;

  return (
    <svg viewBox="0 0 320 188">
      <filter id={shadow} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="5" />
      </filter>
      {ranges.map(({ tone, from, to }, index) => (
        <path key={index} data-range={index} data-tone={tone} d={`M${point(share(from), index ? 2 : 0)}A${RADIUS} ${RADIUS} 0 0 1 ${point(share(to), index < last ? -2 : 0)}`} strokeWidth={THICK} />
      ))}
      {ranges[0] && end(0, left, ranges[0].tone)}
      {ranges[last] && end(last, right, ranges[last].tone)}
      {usual !== null && <circle className="gauge-usual-mark" cx={left} cy={CENTRE} r="7" />}
      {value !== null && (
        <g className="gauge-value-mark">
          {/* Turned back, so that the shadow always falls down */}
          <circle className="gauge-shadow" cx={left} cy={CENTRE + 5} r="25" filter={`url(#${shadow})`} />
          <circle cx={left} cy={CENTRE} r="26" />
          <circle className="gauge-dot" cx={left} cy={CENTRE} r="8" />
        </g>
      )}
    </svg>
  );
}

const SIGNS = {
  gauge: 'M4.6 18a9.5 9.5 0 1 1 14.8 0M12 13.5l4-4.5M11.9 13.5h.2',
  tick: 'M5 12.5l4.5 4.5L19 7.5',
  alert: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0',
};

function Sign({ name }: { name: keyof typeof SIGNS }) {
  return (
    <svg className={`gauge-sign gauge-sign-${name}`} viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={SIGNS[name]} />
    </svg>
  );
}
