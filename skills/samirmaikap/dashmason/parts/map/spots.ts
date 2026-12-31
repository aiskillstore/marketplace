/** Places that would lie on each other become one spot. No React in here. */

import { distance, gapTo } from './geometry';
import type { Box, Point } from './geometry';
import type { Place } from './data';
import type { Position } from './land';

export type Spot = {
  point: Point;
  /** The largest place first. It gives the spot its name. */
  places: Place[];
  key: string;
  /** What stands on the map, such as "Oakland and 1 more". */
  name: string;
  count: number;
  value: number;
  isBad: boolean;
  isPicked: boolean;
  /** Whether it lies in the window. */
  isSeen: boolean;
};

/** Where a position lies in a window. */
type Drawn = { at: (position: Position) => Point; window: Box };
type GatherOptions = { picked: string | null; /** Marks closer than this become one. */ nearest: number; others: (count: number) => string };

export function gather(places: Place[], { at, window }: Drawn, { picked, nearest, others }: GatherOptions): Spot[] {
  const groups: { point: Point; places: Place[] }[] = [];
  for (const place of [...places].sort((a, b) => b.value - a.value)) {
    const point = at(place.position!);
    const group = groups.find((other) => distance(other.point, point) < nearest);
    if (group) group.places.push(place);
    else groups.push({ point, places: [place] });
  }
  return groups.map((group) => ({
    ...group,
    key: group.places[0]!.key,
    name: [group.places[0]!.town, ...(group.places.length > 1 ? [others(group.places.length - 1)] : [])].join(' '),
    count: group.places.reduce((sum, { items }) => sum + items.length, 0),
    value: group.places.reduce((sum, { value }) => sum + value, 0),
    isBad: group.places.some(({ alert }) => alert),
    isPicked: group.places.some(({ key }) => key === picked),
    isSeen: gapTo(window, group.point) < 4,
  }));
}
