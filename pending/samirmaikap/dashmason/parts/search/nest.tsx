'use client';

import { SearchLine } from './line';
import type { SearchProps } from './shared';
import { box, bridge, dropTone, HIGH, isOn, outline, toneOf } from './shapes';
import type { Shape, Way } from './shapes';
import './nest.css';

const way: Way = {
  look: 'search-nest',
  draw({ width, height, pieces }, mood) {
    const field = pieces[0]!;
    const walls = pieces.filter(isOn).reverse();
    const wall = Math.min(4, 8 / walls.length);
    const inside = walls.length ? walls.length * wall : 0;
    const corner = Math.max(10, 18 - inside);
    const rest = pieces.slice(1).filter((piece) => !isOn(piece)).reverse();
    return [
      ...rest.map((piece, index): Shape => [toneOf(piece, mood), box(piece.x - 18, 0, piece.width + 18, HIGH + 18, 0, index ? 0 : 18, 0, 0), piece.key]),
      // The last filter is the outer wall
      ...walls.map((piece, index): Shape => {
        const at = index * wall;
        const end = piece.x + piece.width;
        const round = Math.max(10, 18 - at);
        const path = outline([[at, at, round], [end, at, round], [end, HIGH, width - at - end > 9 ? 10 : 0], [width - at, HIGH, round], [width - at, height - at, round], [at, height - at, round]]);
        return [toneOf(piece, mood), path, piece.key];
      }),
      [
        'body',
        outline([
          [inside, HIGH - 20, 0],
          [field.width, HIGH - 20, 0],
          [field.width, HIGH, 0],
          [width - inside, HIGH, pieces.length > 1 ? corner : 0],
          [width - inside, height - inside, corner],
          [inside, height - inside, corner],
        ]),
        'body',
      ],
      [toneOf(field, mood), box(inside, inside, field.width - inside, HIGH - inside, corner, 10, 0, 0), 'field'],
    ];
  },
  open: ({ pieces }, drop) => [[`${dropTone(drop)} up`, bridge(drop, 14, 10, drop.from.key === pieces.at(-1)?.key ? 18 : 10), 'drop']],
};

/** Every filter is a wall round the rows it lets through. */
export function SearchNest<Row>(props: SearchProps<Row>) {
  return <SearchLine way={way} {...props} />;
}
