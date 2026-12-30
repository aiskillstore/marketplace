'use client';

import { BillCard } from './card';
import type { BillProps } from './data';
import { clamp, roundedBox, sliceUp, softShape } from './geometry';
import type { Point } from './geometry';
import { boardFor, rowFor, smallPiece, towerFor } from './layout';
import type { Design, Layout, Line, Place, Room, Shape } from './layout';
import './nest.css';

/** Nest: the lines lie in the subtotal, the subtotal lies in what comes on top, and all of it lies in the total. The discount is a corner cut out of all three. */
export function BillNest(props: BillProps) {
  return <BillCard design={nest} {...props} />;
}

const nest: Design = {
  name: 'nest',
  most: (isNarrow, isSmall) => (!isSmall ? 7 : isNarrow ? 4 : 6),
  layOut,
  layOutSmall,
};

function layOut(room: Room): Layout {
  const { width, isNarrow, lines, sums, extras, hasCode } = room;
  const [edge, rim] = [10, 48];
  const layers = extras.length ? 3 : 2;
  const x = edge * layers;
  const inner = width - x * 2;
  const last = lines.length - 1;
  const slices = sliceUp(lines.map(({ size }) => size), Math.max(236, lines.length * 56), 52, x);
  const subtotal = slices[last]![0] + slices[last]![1];
  const total = subtotal + rim * (layers - 1);
  const hole = width - (isNarrow ? 214 : 292);
  const foot = sums.discount ? hole : width;
  const board = boardFor(room, foot, isNarrow ? 46 : 56, 90);
  const height = total + board.height;
  const holeTop = subtotal + edge * layers;
  // The amounts of all three stand under each other, and as far from the corner that is missing
  const end = sums.discount ? hole - x - 14 : inner;

  // Each box goes around the corner that is missing at the same distance. Without a discount the corner moves out again
  const boxAround = (depth: number, bottom: number, corner: number) => {
    const from = edge * depth;
    const right = width - from;
    const corners: Point[] = sums.discount
      ? [[right, holeTop - from, corner], [hole - from, holeTop - from, 14 + from], [hole - from, bottom, corner]]
      : [[right, bottom - 40], [right, bottom, corner], [right - 60, bottom]];
    return softShape([[from, from, corner], [right, from, corner], ...corners, [from, bottom, corner]]);
  };
  const shapes: Shape[] = [{ key: 'total', tone: 'night', path: boxAround(0, height, 32) }];
  if (extras.length) shapes.push({ key: 'extras', tone: 'deep', path: boxAround(1, total, 23) });
  shapes.push({ key: 'subtotal', tone: 'sky', path: boxAround(layers - 1, subtotal + rim, 15) });

  const places = lines.map((line, i): Place => {
    const [y, own] = slices[i]!;
    return { of: line, className: 'bill-row bill-nest-line', ...groundOf(line), corner: `${i ? '0 0' : '10px 10px'} ${i < last ? '0 0' : '10px 10px'}`, ...rowFor(line, inner, clamp(18, own / 4.2, isNarrow ? 22 : 30), clamp(22, own / 3, isNarrow ? 32 : 44)), x, y, width: inner, height: own };
  });
  places.push({ of: 'subtotal', className: 'bill-line', tone: 'sky', isClear: true, nameSize: 17, amountSize: 20, taken: 130, x, y: subtotal, width: end, height: rim });
  const first = extras.length > 1 ? Math.round(end * (isNarrow ? 0.5 : 0.46)) : end;
  extras.forEach(({ of }, i) => places.push({ of, className: 'bill-line', tone: 'deep', isClear: true, nameSize: 17, amountSize: isNarrow ? 17 : 20, taken: 130, x: x + (i ? first : 0), y: subtotal + rim, width: i ? end - first : first, height: rim }));
  places.push({ of: 'total', ...board, tone: 'night', isClear: true, corner: '0 0 32px 32px', x: 0, y: total, width: foot });
  if (sums.discount) places.push({ of: 'discount', className: 'bill-nest-nook', parts: hasCode ? undefined : ['name', 'amount'], tone: 'card', isClear: true, nameSize: 18, amountSize: isNarrow ? 30 : 40, taken: 24, x: hole + 16, y: holeTop + 8, width: width - hole - 16, height: height - holeTop - 8 });
  return { height, shapes, places };
}

function layOutSmall(room: Room): Layout {
  const { width, totalWidth, isNarrow, lines, sums, extras } = room;
  const [height, edge] = [112, 6];
  const names: Place['of'][] = [...(sums.discount ? ['discount' as const] : []), ...extras.map(({ of }) => of)];
  const outer = width - totalWidth;
  const beside = names.length ? (isNarrow ? 178 : 224) : edge;
  const inner = outer - beside;
  const last = lines.length - 1;

  const places = sliceUp(lines.map(({ size }) => size), inner - edge * 4, 74, edge * 3).map(([x, own], i): Place => {
    const line = lines[i]!;
    const { className, parts } = smallPiece(own);
    return { of: line, className: `${className} bill-nest-line`, parts, ...groundOf(line), corner: `${i ? 0 : 9}px ${i < last ? 0 : 9}px ${i < last ? 0 : 9}px ${i ? 0 : 9}px`, nameSize: 14, amountSize: 18, taken: 24, x, y: edge * 3, width: own, height: height - edge * 6 };
  });
  names.forEach((of, i) => places.push({ of, className: 'bill-line', parts: ['name', 'amount'], tone: 'deep', isClear: true, nameSize: 14, amountSize: 14, taken: 94, x: inner + 4, y: height / 2 - names.length * 13 + i * 26, width: beside - 8, height: 26 }));
  places.push({ of: 'total', ...towerFor(room), tone: 'night', isClear: true, x: outer, y: 0, height });
  const shapes: Shape[] = [
    { key: 'total', tone: 'night', path: roundedBox({ x: 0, y: 0, width, height }, 26) },
    { key: 'extras', tone: 'deep', path: roundedBox({ x: edge, y: edge, width: outer - edge, height: height - edge * 2 }, 20) },
    { key: 'subtotal', tone: 'sky', path: roundedBox({ x: edge * 2, y: edge * 2, width: inner - edge * 2, height: height - edge * 4 }, 14) },
  ];
  return { height, shapes, places };
}

/** Every line is pale here. One that was given back is empty and has only its edge. */
function groundOf({ tone }: Line): Pick<Place, 'tone' | 'isClear'> {
  if (tone === 'returned') return { tone: 'sky', isClear: true };
  return { tone: tone === 'coral' ? tone : 'pale' };
}
