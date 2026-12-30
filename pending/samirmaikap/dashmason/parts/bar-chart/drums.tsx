'use client';

import { oval } from './drawing';
import { Blur, drum, strip, wall } from './round';
import { Card, Figure, Head, Key, Plot, columnPlaces, keyOf, underFloor, useBarChart } from './shared';
import type { BarChartProps } from './shared';
import './drums.css';

const look = { height: 272, series: 5 };

/** Drums: each bar is a drum, cut into its series. Each one stands in front of the one before. */
export function BarDrums(props: BarChartProps) {
  const chart = useBarChart(props, look);
  const { bars, best, width, id, picked } = chart;
  const key = keyOf(chart);
  const height = chart.height - key.extra;
  const last = bars.length - 1;
  const wide = Math.min(110, (width / bars.length) * 1.17);
  const pitch = last > 0 ? (width - wide) / last : width;
  const leftOf = (i: number) => (last > 0 ? i * pitch : (width - wide) / 2);
  const bow = Math.min(13, wide * 0.153);
  const floor = height - underFloor - bow;

  // A drum hides the right side of the one before, so the name stands under what is left to see
  const middle = (i: number) => leftOf(i) + wide / 2 - (i < last ? Math.max(0, wide - pitch) / 2 : 0);

  return (
    <Card chart={chart} className="bar-drums">
      <Head chart={chart}>
        <Figure chart={chart} />
      </Head>
      <Plot chart={chart} height={height} places={columnPlaces({ ...chart, height }, pitch, middle)}>
        <Blur chart={chart} id={`${id}light`} by={3} />
        <Blur chart={chart} id={`${id}shade`} by={5} />
        {bars.map(({ value, layers }, i) => (
          <g key={i} className={picked === null || picked === i ? 'bar-drum' : 'bar-drum is-faded'}>
            <Drum id={id + i} blur={id} x={leftOf(i)} wide={wide} bow={bow} floor={floor} tall={(value / (best || 1)) * (floor - bow)} layers={layers} isFirst={i === 0} />
          </g>
        ))}
      </Plot>
      <Key chart={chart} count={key.count} />
    </Card>
  );
}

type DrumProps = { id: string; blur: string; x: number; wide: number; bow: number; floor: number; tall: number; layers: number[]; isFirst: boolean };

function Drum({ id, blur, x, wide, bow, floor, tall, layers, isFirst }: DrumProps) {
  const middle = x + wide / 2;
  const top = floor - tall;
  const outline = drum(x, wide, top, floor, bow);
  // A bar without an amount is a pale spot on the floor
  if (!tall)
    return (
      <>
        <path className="bar-nothing" d={oval(middle, floor, wide / 2 - 2, bow - 1)} />
        <path className="bar-veil" d={outline} />
      </>
    );

  const filled = layers.flatMap((layer, i) => (layer ? [{ layer, colour: `is-${i + 1}` }] : []));
  const sum = layers.reduce((all, layer) => all + layer, 0);
  // Between two slices shows a fine line of the drum behind
  const line = Math.min(1.8, tall * 0.02);
  const scale = (tall - (filled.length - 1) * line) / sum;
  const slices = filled.map((slice, i) => {
    const below = filled.slice(0, i).reduce((all, { layer }) => all + layer, 0);
    const bottom = floor - below * scale - i * line;
    return { ...slice, bottom, top: bottom - slice.layer * scale };
  });
  const lid = slices.at(-1)!.colour;

  return (
    <>
      {isFirst ? (
        <path className="bar-ground" d={oval(middle, floor + 3, wide / 2, bow)} filter={`url(#${blur}shade)`} />
      ) : (
        <path className="bar-ground is-behind" d={outline} filter={`url(#${blur}shade)`} />
      )}
      {slices.map(({ colour, top, bottom }) => (
        <g key={colour} className={colour}>
          <path className="bar-slice" d={wall(x, wide, top, bottom, bow)} />
          <path className="bar-rim" d={oval(middle, top, wide / 2, bow)} />
        </g>
      ))}
      <clipPath id={id}>
        <path d={wall(x, wide, top, floor, bow)} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path className="bar-light" d={strip(x, wide, [0.12, 0.24], top, floor, bow)} filter={`url(#${blur}light)`} />
        <path className="bar-shade" d={strip(x, wide, [0.8, 1], top - 8, floor + 8, bow)} filter={`url(#${blur}shade)`} />
      </g>
      <g className={lid}>
        <path className="bar-rim" d={oval(middle, top, wide / 2, bow)} />
        <path className="bar-lid" d={oval(middle, top, wide / 2 - 5, bow - 2.6)} />
      </g>
      <path className="bar-veil" d={outline} />
    </>
  );
}
