/** Where words stand on the map of Soft, Sheet and Two-tone: the names beside their marks, and the bubble of the place you picked. No React in here. */

import { shareOf } from './data';
import { clamp, contains, touches } from './geometry';
import type { Box, Point } from './geometry';
import type { Measure } from './hooks';
import type { Spot } from './spots';

/** What makes one of the three designs different on the map. All numbers are pixels. */
export type Look = {
  /** Its class names begin with this. */
  name: 'map-soft' | 'map-sheet' | 'map-two-tone';
  /** Marks closer than this become one. */
  nearest: number;
  /** How far a mark reaches from its place. `share` is its value as a part of the highest one. */
  reach: (spot: Spot, share: number) => { side: number; up: number; down: number };
  /** How far above its place the bubble points to. */
  eye: number;
  /** The space between a mark and the bubble. */
  gap: number;
  /** The height of the bubble without its lines. */
  bubble: number;
  zoom: { width: number; height: number };
  hasIcons?: boolean;
  /** The value stands on the map, beside the name. */
  hasValues?: boolean;
};

export type Name = { box: Box; hasValue: boolean };
type Bubble = { box: Box; /** The side of the mark on which it lies. */ side?: 'right' | 'left' | 'above' | 'below'; tail?: Point };

type Options = {
  look: Look;
  width: number;
  height: number;
  measure: Measure;
  value: (amount: number) => string;
  /** The highest value of a place. */
  highest: number;
  bubble?: { width: number; height: number };
};

const boxAt = ([left, top]: Point, width: number, height: number): Box => ({ left, top, right: left + width, bottom: top + height });
/** Things in the way of the bubble cost this much. A place that needs somebody is the last one to hide. */
const COST = { outside: 1000, alert: 30, mark: 10, name: 4 };

export type Layout = { /** By the `key` of their spot. */ marks: Map<string, Box>; names: Map<string, Name>; bubble?: Bubble };

export function layOut(spots: Spot[], { look, width, height, measure, value, highest, bubble: size }: Options): Layout {
  const zoom = boxAt([16, height - 16 - look.zoom.height], look.zoom.width, look.zoom.height);
  const inside = { left: 6, top: 6, right: width - 6, bottom: height - 6 };
  const marks = new Map(
    spots.map((spot) => {
      const { side, up, down } = look.reach(spot, shareOf(spot.value, highest));
      const [x, y] = spot.point;
      return [spot.key, { left: x - side, top: y - up, right: x + side, bottom: y + down }];
    }),
  );
  const names = new Map<string, Name>();
  const picked = spots.find(({ isPicked }) => isPicked);
  const pickedMark = picked && marks.get(picked.key)!;

  /** Beside the mark, or above or below it, where nothing else is. Without room for both the value goes first, then the name. */
  const findRoom = ({ key, point: [x], name, value: sum }: Spot, bubble?: Box): Name | undefined => {
    const mark = marks.get(key)!;
    const taken = [zoom, bubble, ...[...marks].filter(([other]) => other !== key).map(([, box]) => box), ...[...names].filter(([other]) => other !== key).map(([, { box }]) => box)];
    for (const hasValue of look.hasValues ? [true, false] : [false]) {
      const wide = look.hasValues ? measure(name, 14, 600) + 18 + (hasValue ? measure(value(sum), 14, 600) + 20 : 0) : measure(name, 15, 600);
      const high = look.hasValues ? 28 : 20;
      const middle = (mark.top + mark.bottom - high) / 2;
      const [above, below] = [mark.top - high - 5, mark.bottom + (look.hasValues ? 5 : 2)];
      const seats: Point[] = [[mark.right + 5, middle], [mark.left - 5 - wide, middle], ...[0.5, 0.3, 0.15, 0.7, 0.85].flatMap((part): Point[] => [[x - wide * part, above], [x - wide * part, below]])];
      const box = seats.map((seat) => boxAt(seat, wide, high)).find((seat) => contains(inside, seat) && !taken.some((other) => other && touches(seat, other, 3)));
      if (box) return { box, hasValue };
    }
  };
  const seat = (spot: Spot, bubble?: Box) => {
    const name = findRoom(spot, bubble);
    if (name) names.set(spot.key, name);
    else names.delete(spot.key);
  };
  [...spots].sort((a, b) => Number(b.isBad) - Number(a.isBad) || b.value - a.value).forEach((spot) => seat(spot));
  if (!size) return { marks, names };
  // A place that is not on the map has its bubble in the corner
  if (!picked || !pickedMark) return { marks, names, bubble: { box: boxAt([80, height - size.height - 16], size.width, size.height) } };

  /* The bubble lies on the side where it hides least */
  const [x, y] = [picked.point[0], picked.point[1] - look.eye];
  const others = spots.filter((spot) => spot !== picked);
  const cost = (box: Box, part: number) => {
    const isOutside = !contains({ left: 8, top: 8, right: width - 8, bottom: height - 8 }, box) || touches(box, zoom, 4);
    const hidden = others.filter(({ key }) => touches(box, marks.get(key)!, 2)).reduce((sum, { isBad }) => sum + (isBad ? COST.alert : COST.mark), 0);
    const covered = others.filter(({ key }) => names.has(key) && touches(box, names.get(key)!.box, 3)).length * COST.name;
    return (isOutside ? COST.outside : 0) + hidden + covered + Math.abs(part - 0.5);
  };
  const bubble = [0.5, 0.3, 0.7, 0.14, 0.86]
    .flatMap((part) =>
      (
        [
          ['right', [pickedMark.right + look.gap, y - size.height * part]],
          ['left', [pickedMark.left - look.gap - size.width, y - size.height * part]],
          ['above', [x - size.width * part, pickedMark.top - look.gap - size.height]],
          ['below', [x - size.width * part, pickedMark.bottom + look.gap]],
        ] as [Bubble['side'], Point][]
      ).map(([side, at]) => {
        const box = boxAt(at, size.width, size.height);
        return { side, box, cost: cost(box, part) };
      }),
    )
    .reduce((best, other) => (other.cost < best.cost ? other : best));

  /* A name under it takes another seat, all others stay. The bubble says the name of its own place */
  for (const spot of spots) {
    const name = names.get(spot.key);
    if (spot === picked ? spot.places.length < 2 : touches(bubble.box, marks.get(spot.key)!, 3)) names.delete(spot.key);
    else if (name && touches(bubble.box, name.box, 3)) seat(spot, bubble.box);
  }
  const { box, side } = bubble;
  return { marks, names, bubble: { box, side, tail: [clamp(x - box.left, 0, size.width), clamp(y - box.top, 0, size.height)] } };
}
