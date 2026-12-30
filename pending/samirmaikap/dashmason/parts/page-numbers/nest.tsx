'use client';

import { box, PagesBar } from './bar';
import type { Drawing, Frame } from './bar';
import { numberParts } from './parts';
import type { PageNumbersProps } from './shared';
import './nest.css';

/** The page lies in what you have passed, and that lies in the whole list. */
export const PageNumbersNest = (props: PageNumbersProps) => (
  <PagesBar look="page-numbers-nest" lay={numberParts({ here: 5 })} draw={draw} {...props} />
);

function draw({ x, e, width, one, more, previous }: Frame): Drawing {
  return {
    back: one
      ? [['next', box(x, 0, e - x, 44, 14)]]
      : [['next', box(0, 0, width, 44, 14)], previous && ['seen', box(4, 4, e - 4, 36, 11)]],
    part: (part) => {
      if (part.state !== 'here') {
        const end = part.key === 'previous' || part.key === 'next' ? 6 : 0;
        return box(part.x + 2 + (part.key === 'previous' ? 6 : 0), 8, part.w - 4 - end, 28, 7);
      }
      if (one || more) return box(x + 5, 5, part.w - 10, 34, 9);
      return previous ? box(x, 8, part.w - 5, 28, 8) : box(x, 6, part.w - 5, 32, 8);
    },
  };
}
