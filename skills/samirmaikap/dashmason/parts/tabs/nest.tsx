'use client';

import { DrawnTabs } from './drawn';
import type { Drawing, Room } from './drawn';
import { outline, roundedBox, rowOfTabs } from './shapes';
import type { Box } from './shapes';
import type { TabsProps } from './shared';
import './nest.css';

/** The wall of the case. */
const WALL = 10;
const PAGE_TOP = 58;
const CORNER = 16;

/** One case with everything inside. The tab you pick opens into the big compartment. */
export function TabsNest(props: TabsProps) {
  return <DrawnTabs look="nest" draw={draw} {...props} />;
}

function draw({ width, open, tabs, page: content }: Room): Drawing {
  const inner = width - 2 * WALL;
  const boxes = rowOfTabs(tabs.map((tab) => tab.width), { x: WALL, y: WALL, width: inner, height: 40 }, 6);
  const page = { x: WALL, y: PAGE_TOP, width: inner, height: content + 36 };
  const height = PAGE_TOP + page.height + WALL;

  return {
    tabs: boxes,
    page,
    height,
    back: roundedBox({ x: 0, y: 0, width, height }, 26),
    shapes: boxes.map((box, tab) => ({ tab, path: roundedBox(box, CORNER) })),
    sheet: joinTab(boxes[open]!, page),
  };
}

/** A page with its own tab on top, as one shape. */
function joinTab(tab: Box, page: Box) {
  const right = tab.x + tab.width;
  const end = page.x + page.width;
  const bottom = page.y + page.height;
  // How much of the page looks out beside the tab. The first and the last tab stand level with its edge
  const before = tab.x - page.x;
  const after = Math.max(0, end - right);
  const innerBefore = Math.min(8, before);
  const innerAfter = Math.min(8, after);
  return outline([
    [tab.x, tab.y, CORNER],
    [right, tab.y, CORNER],
    [right, page.y, innerAfter],
    [end, page.y, Math.min(CORNER, after - innerAfter)],
    [end, bottom, CORNER],
    [page.x, bottom, CORNER],
    [page.x, page.y, Math.min(CORNER, before - innerBefore)],
    [tab.x, page.y, innerBefore],
  ]);
}
