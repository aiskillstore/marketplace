'use client';

import { DrawnAccordion, pile } from './drawn';
import type { Room } from './drawn';
import { roundedBox } from './shapes';
import type { AccordionProps } from './shared';
import './nest.css';

/** The thickness of a wall. */
const WALL = 10;

/** Each section sits inside the one before it. Opening makes room between two walls. */
export function AccordionNest(props: AccordionProps) {
  return <DrawnAccordion look="nest" textWidth={(width, index) => width - 2 * WALL * index - 38} draw={draw} {...props} />;
}

function draw(room: Room) {
  const { width, sections } = room;
  const { place, height } = pile(room, { row: 50, foot: 14, end: WALL * (sections.length - 1) });
  return {
    height,
    sections: sections.map((_, index) => {
      const wall = WALL * index;
      const box = { x: wall, y: 0, width: width - 2 * wall, height: height - place[index]!.y - wall };
      return {
        x: 0,
        width,
        ...place[index]!,
        paths: [roundedBox(box, Math.max(10, 24 - 4 * index))],
        inset: [wall + 20, wall + 18] as [number, number],
        textTop: 50,
        lighter: index % 2 === 1,
      };
    }),
  };
}
