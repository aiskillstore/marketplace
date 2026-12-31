'use client';

import type { ReactNode } from 'react';
import { Canvas, ChartRow, curve, EmptyWeek, Gaps, highest, linePoints } from './charts';
import type { DrawingProps } from './charts';
import { knownEntries, round } from './shared';
import type { Reading, StatProps } from './shared';
import './drums.css';

const HEIGHT = 316;
/** The things stand here, and their shadows lie around it. */
const FLOOR = 288;

/** Drums: solid things with a lit top. Coins for an area, parcels for bars, a road for a line, and a glass that is full at the target. */
export function StatDrums(props: StatProps) {
  return <ChartRow {...props} look="stat-drums" grounds={['card']} assumed={() => ({ width: 263, height: HEIGHT })} Drawing={Things} />;
}

function Things({ item, reading, words, size }: DrawingProps) {
  const { chart, history } = reading;
  const { width } = size;

  return (
    <Canvas size={size}>
      {chart === 'area' && <Piles history={history} width={width} rise={135} Pile={Coins} />}
      {chart === 'bars' && <Piles history={history} width={width} rise={132} Pile={Parcels} />}
      {chart === 'line' && <Road history={history} width={width} />}
      {chart === 'target' && <Glass value={item.value} target={item.target ?? 0} name={words.value(item.target ?? 0, item)} width={width} />}
      {reading.state === 'error' && <EmptyWeek left={34} right={width - 34} y={FLOOR} />}
    </Canvas>
  );
}

const Shadow = ({ x, y, rx, ry }: { x: number; y: number; rx: number; ry: number }) => <ellipse className="stat-drums-shadow" cx={round(x)} cy={y} rx={round(rx)} ry={ry} />;

/* ---- Coins and parcels ---- */

type PileProps = { left: number; width: number; height: number };

/** A short history keeps the piles of a full week and stands at the right. In a long one the piles get thinner, and under 4 px they are plain bars. */
function Piles({ history, width, rise, Pile }: { history: Reading['history']; width: number; rise: number; Pile: (props: PileProps) => ReactNode }) {
  const places = Math.max(history.length, 7);
  const thick = Math.min(28, (width - 40) / (places * 1.15));
  const step = (width - 40 - thick) / (places - 1);
  const isThin = thick < 4;
  const x = (index: number) => width - 20 - thick / 2 - (history.length - 1 - index) * step;

  return (
    <>
      {knownEntries(history).map(({ value, index }) => {
        const now = index === history.length - 1;
        const height = (value / highest(history)) * rise;
        if (height <= 0) return <circle key={index} className={now ? 'stat-charts-dot' : 'stat-charts-gap'} cx={round(x(index))} cy={FLOOR - 2} r={now ? 7 : 3.5} />;
        return (
          <g key={index} className={now ? 'stat-drums-now' : undefined}>
            {isThin ? (
              <path className="stat-drums-front" d={`M${round(x(index) - thick / 2)} ${FLOOR}V${round(FLOOR - height)}h${round(thick)}V${FLOOR}Z`} />
            ) : (
              <>
                <Shadow x={x(index) + thick / 14} y={FLOOR + 2} rx={thick * 0.607} ry={7} />
                <Pile left={x(index) - thick / 2} width={thick} height={height} />
              </>
            )}
          </g>
        );
      })}
      <Gaps history={history} x={x} y={FLOOR - 2} />
    </>
  );
}

function Coins({ left, width, height }: PileProps) {
  const thick = 14.6;
  const floor = FLOOR - 1;
  const half = round(width / 2);
  const bend = round(Math.min(6, width * 0.21));
  // From one height to another, with the round front of a coin at both ends.
  const body = (low: number, high: number) => `M${round(left)} ${round(floor - low)}a${half} ${bend} 0 0 0 ${2 * half} 0V${round(floor - high)}a${half} ${bend} 0 0 1 ${-2 * half} 0Z`;
  const every = Array.from({ length: Math.ceil(height / thick / 2) }, (_, index) => (2 * index + 1) * thick).filter((low) => low < height);

  return (
    <>
      <path className="stat-drums-side" d={body(0, height)} />
      <path className="stat-drums-front" d={every.map((low) => body(low, Math.min(height, low + thick))).join('')} />
      <ellipse className="stat-drums-top" cx={round(left + width / 2)} cy={round(floor - height)} rx={half} ry={bend} />
    </>
  );
}

function Parcels({ left, width, height }: PileProps) {
  const thick = 18.6;
  const seam = 1.6;
  const bend = round(Math.min(4, width / 7));
  const [start, middle, end] = [round(left), round(left + width / 2), round(left + width)];
  const face = (from: number, side: number, low: number, high: number) =>
    `M${from} ${round(FLOOR - low - bend)}L${middle} ${round(FLOOR - low + bend)}V${round(FLOOR - high + bend)}L${side} ${round(FLOOR - high - bend)}Z`;
  const parcels = Array.from({ length: Math.ceil(height / thick) }, (_, index) => ({ low: index * thick, high: Math.max(index * thick + 0.4, Math.min(height, (index + 1) * thick) - seam) }));
  const top = FLOOR - height + seam;

  return (
    <>
      <path className="stat-drums-top" d={`M${start} ${FLOOR - bend}V${round(top - bend)}L${middle} ${round(top - 3 * bend)}L${end} ${round(top - bend)}V${FLOOR - bend}L${middle} ${FLOOR + bend}Z`} />
      <path className="stat-drums-front" d={parcels.map(({ low, high }) => face(start, start, low, high)).join('')} />
      <path className="stat-drums-side" d={parcels.map(({ low, high }) => face(end, end, low, high)).join('')} />
    </>
  );
}

/* ---- The road: only its height above the shadow changes, and nothing is filled below it ---- */

function Road({ history, width }: { history: Reading['history']; width: number }) {
  const [first, last] = [20, width - 44];
  const near = linePoints(history, first, last, 178, 62);
  const moved = (by: { x: number; y: number }) => near.map(({ x, y }) => ({ x: x + by.x, y: y + by.y }));
  const far = moved({ x: 22, y: -14 });
  const low = moved({ x: 0, y: 12 });
  const back = (points: typeof far) => curve([...points].reverse()).replace('M', 'L');
  const end = near[near.length - 1]!;

  return (
    <>
      <Shadow x={width / 2 + 6} y={FLOOR} rx={width / 2 - 26} ry={8} />
      <path className="stat-drums-top" d={`${curve(near)}${back(far)}Z`} />
      <path className="stat-drums-side" d={`M${end.x} ${end.y}l22 -14v12l-22 14Z`} />
      <path className="stat-drums-front" d={`${curve(near)}${back(low)}Z`} />
      <Gaps history={history} x={(index) => first + (index * (last - first)) / (history.length - 1)} y={FLOOR - 2} />
      {end.index === history.length - 1 && <circle className="stat-charts-dot" cx={end.x + 11} cy={end.y - 7} r="8" />}
    </>
  );
}

/* ---- The glass: full at the target. Past the target the line stands in the water ---- */

function Glass({ value, target, name, width }: { value: number | null; target: number; name: string; width: number }) {
  const [top, bottom] = [172, 282];
  const left = Math.max(36, width / 2 - 110);
  const middle = width / 2;
  const half = middle - left;
  const reached = Math.max(0, value ?? 0);
  const heightOf = (amount: number) => round(bottom - ((bottom - top) * amount) / (Math.max(reached, target) || 1));
  const level = heightOf(reached);
  const line = heightOf(target);
  /** How far the water stands below the target. The name of the target is either in the water or clear of its edge. */
  const under = reached > 0 ? level - line : bottom - top;
  const inWater = under < 15;
  const nameY = round(line + (inWater ? Math.max(5, under - 7) : Math.min(5, under - 24)));
  const wall = (from: number) => `M${left} ${from}V${bottom}a${half} 20 0 0 0 ${2 * half} 0V${from}Z`;
  const disc = { cx: middle, rx: half, ry: 20 };

  return (
    <>
      <Shadow x={middle + 3} y={FLOOR + 6} rx={half + 6} ry={20} />
      <path className="stat-drums-glass" d={wall(top)} />
      <ellipse className="stat-drums-glass" cy={top} {...disc} />
      {reached > 0 ? (
        <>
          <path className="stat-drums-front" d={wall(level)} />
          <ellipse className="stat-drums-top" cy={level} {...disc} />
        </>
      ) : (
        <ellipse className="stat-drums-bottom" cy={bottom} {...disc} />
      )}
      <ellipse className="stat-drums-rim" cx={middle} cy={line} rx={half - 1.5} ry="19" />
      {value !== null && (
        <g className="stat-drums-ball">
          <circle cx={middle + 34} cy={level - 3} r="11" />
          <circle cx={middle + 30} cy={level - 7} r="3.5" />
        </g>
      )}
      <path className="stat-drums-shine" d={`M${left + 16} ${top + 34}V${bottom - 8}`} />
      <text className="stat-drums-target" data-in-water={inWater || undefined} x={middle} y={nameY}>
        {name}
      </text>
    </>
  );
}
