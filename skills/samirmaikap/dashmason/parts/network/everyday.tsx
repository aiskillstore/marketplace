import type { CSSProperties } from 'react';
import type { Network, NetworkProps, Part } from './data';
import { total } from './data';
import { widthOf } from './measure';
import { Card, Facts, Overview, pressOf, useNetwork } from './shared';
import './everyday.css';

/** The card that Soft, Sheet and Two-tone share: three columns of boxes, and bands between them as thick as their value. */
export function EverydayNetwork({ look, ...props }: NetworkProps & { look: 'soft' | 'sheet' | 'two-tone' }) {
  const net = useNetwork(props);
  const { network, kept, buttonOf } = net;
  const { title, parts, middle, sources, labels } = network;
  const values = valuesOf(parts);
  const shape = middle && plan(network, middle, values.widest);
  const hasLongWords = parts.some(({ label }) => label.split(' ').some((word) => word.length > 11));

  const box = (part: Part) => (
    <button {...buttonOf(part)} className={`network-box${part === middle ? ' is-middle' : ''}${part.isStopped ? ' is-stopped' : part.isWaiting ? ' is-waiting' : ''}${pressOf(part, kept)}`}>
      {(part.isStopped || part.icon) && (
        <span className="network-icon" aria-hidden="true">
          {part.isStopped ? <Pause /> : part.icon}
        </span>
      )}
      <span className="network-label">{part.label}</span>
      <span className="network-value">
        <b>{part[values.wide]}</b>
        {values.near !== values.wide && <b className="is-near">{part[values.near]}</b>}
        {(part.isStopped || part.isWaiting) && <em>{part.isStopped ? labels.still : labels.waits}</em>}
      </span>
    </button>
  );
  return (
    <Card net={net} className={`network-everyday network-${look}${values.near !== values.wide ? ' has-near-values' : ''}${hasLongWords ? ' has-long-words' : ''}`}>
      <p className="network-title">{title}</p>
      {/* Everything that can stand here lies on one place, and only one of it is seen. So nothing moves, whatever is pressed */}
      <div className="network-said">
        <div className={kept ? '' : 'is-seen'}>
          <Overview network={network} />
        </div>
        {parts.map((part) => (
          <div key={part.id} className={part === kept ? 'is-seen' : ''}>
            <Facts part={part} />
          </div>
        ))}
      </div>
      <p className="network-live" aria-live="polite">
        {kept && `${kept.label} ${kept.long}. ${kept.facts.map(({ name, text }) => `${name}: ${text}`).join('. ')}`}
      </p>
      {shape && (
        <div className="network-columns" style={{ height: shape.height, '--middle': `${middleWidth(middle, values.widestNear, labels)}px`, '--widest': values.widest, '--widest-near': values.widestNear } as CSSProperties}>
          {[false, true].map((isNear) => (
            <Bands key={String(isNear)} shape={shape} isNear={isNear} kept={kept} />
          ))}
          <ul className="network-column" role="list">
            {sources.map((part) => (
              <li key={part.id}>{box(part)}</li>
            ))}
          </ul>
          <ul className="network-column is-middle" role="list">
            <li>{box(middle)}</li>
          </ul>
          <ul className="network-column" role="list">
            {shape.cells.map(({ part, neck }) =>
              neck === undefined ? (
                <li key={part.id}>{box(part)}</li>
              ) : (
                <li key={part.id} className={`is-hanging${part.isWaiting ? ' is-dry' : ''}${pressOf(part, kept)}${kept?.route.has(part.index) ? ' is-lit' : ''}`} style={{ '--neck': `${neck}px` } as CSSProperties}>
                  {box(part)}
                </li>
              ),
            )}
          </ul>
        </div>
      )}
    </Card>
  );
}

type Band = { part: Part; isSource: boolean; /** The middle of its box. */ box: number; /** The middle of its place at the part in the middle. */ hub: number; thickness: number };

/** Every box stands in the middle of its cell, so all places follow from how many there are, before anything is drawn. */
function plan({ parts, sources, outlets }: Network, middle: Part, widest: number) {
  // What hangs on a part stands under it, joined by a neck as wide as all that is still to come
  const cells = outlets.flatMap((part) => [{ part, after: undefined }, ...part.after.map((next, i) => ({ part: next, after: part.after.slice(i) }))]);
  const extraLines = Math.max(...parts.map(({ label }) => Math.ceil(label.length / 12))) - 1;
  // Beside a long value the word for its state has no room, so it takes a line of its own
  const hasStateLine = widest > 3.2 && cells.some(({ part }) => part.isStopped || part.isWaiting);
  const height = Math.max(132, sources.length * (66 + 18 * extraLines), cells.length * (88 + 18 * extraLines + (hasStateLine ? 10 : 0)));
  const [sourceCell, outletCell] = [height / Math.max(1, sources.length), height / Math.max(1, cells.length)];

  // One scale for all bands and necks
  const sum = (some: Part[]) => Math.max(1e-9, total(some, ({ value }) => value));
  const most = (some: Part[]) => Math.max(1e-9, ...some.map(({ value }) => value));
  const [gap, room] = [8, height * 0.74 - 28];
  const scale = Math.min(
    (sourceCell - 20) / most(sources),
    (outletCell - 26) / most([middle, ...cells.map(({ part }) => part)]),
    room / sum(sources),
    (room - gap * (outlets.length - 1)) / sum(outlets),
    64 / Math.max(1e-9, ...cells.map(({ after = [] }) => sum(after))),
  );
  const thicknessOf = (value: number) => Math.max(2, value * scale);

  const side = (some: Part[], boxOf: (part: Part) => number, space: number, isSource: boolean) => {
    let at = height / 2 - (total(some, ({ value }) => thicknessOf(value)) + space * (some.length - 1)) / 2;
    return some.map((part): Band => {
      const thickness = thicknessOf(part.value);
      const hub = at + thickness / 2;
      at += thickness + space;
      return { part, isSource, box: boxOf(part), hub, thickness };
    });
  };
  return {
    height,
    cells: cells.map(({ part, after }) => ({ part, neck: after && thicknessOf(total(after, ({ value }) => value)) })),
    bands: [
      ...side(sources, (part) => (sources.indexOf(part) + 0.5) * sourceCell, 0, true),
      ...side(outlets, (part) => (cells.findIndex((cell) => cell.part === part) + 0.5) * outletCell, gap, false),
    ],
  };
}

/** The bands of both sides. `isNear`: on a narrow card there is no room for a curve, so there they go straight across. */
const Bands = ({ shape, isNear, kept }: { shape: ReturnType<typeof plan>; isNear: boolean; kept?: Part }) =>
  [true, false].map((isLeft) => (
    <svg key={String(isLeft)} className={`network-bands${isNear ? ' is-near' : ''}${isLeft ? ' is-left' : ' is-right'}`} viewBox={`0 0 100 ${shape.height}`} preserveAspectRatio="none" aria-hidden="true">
      {shape.bands
        .filter(({ isSource }) => isSource === isLeft)
        .map(({ part, box, hub, thickness }) => {
          const [from, to] = isNear ? [box, box] : isLeft ? [box, hub] : [hub, box];
          const [half, y] = [thickness / 2, (at: number) => Number(at.toFixed(1))];
          const state = part.isStopped ? ' is-stopped' : part.value ? '' : ' is-empty';
          return (
            <path
              key={part.id}
              className={`network-band${state}${pressOf(part, kept)}${kept?.route.has(part.index) ? ' is-lit' : ''}`}
              data-part={part.index}
              d={`M0 ${y(from - half)}C50 ${y(from - half)} 50 ${y(to - half)} 100 ${y(to - half)}V${y(to + half)}C50 ${y(to + half)} 50 ${y(from + half)} 0 ${y(from + half)}z`}
            />
          );
        })}
    </svg>
  ));

/** Which values have room in the boxes of a wide card and of a narrow one, and how wide the widest is, measured in its own size. The top always has the long ones. */
function valuesOf(parts: Part[]) {
  const widestOf = (kind: 'long' | 'brief') => Math.max(1, ...parts.map((part) => widthOf(part[kind], 1)));
  const wide = widestOf('long') > 7 ? 'brief' : 'long';
  const near = widestOf('long') > 4.5 ? 'brief' : 'long';
  return { wide, near, widest: widestOf(wide), widestNear: widestOf(near) } as const;
}

/** How wide the middle column of a narrow card has to be for its value, the longest word of its name, and the word for its state. */
const middleWidth = ({ label, isStopped, isWaiting }: Part, widest: number, { still, waits }: Network['labels']) =>
  Math.min(92, Math.max(62, 16 + 14.2 * widest, 10 + Math.max(...label.split(' ').map((word) => widthOf(word, 13))), isStopped ? 8 + widthOf(still, 13) : isWaiting ? 8 + widthOf(waits, 13) : 0));

const Pause = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round">
    <path d="M9 6v12M15 6v12" />
  </svg>
);
