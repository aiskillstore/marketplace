'use client';

import { List } from './list';
import type { Place } from './list';
import type { MenuProps } from './shared';
import './sheet.css';

const look = { look: 'sheet', gap: -10, rowGap: 0, rowWidth: 292 };

/** The button lies on the edge of the sheet. An open menu is above everything on the page, so the place of the button is cut out of it. */
function edge({ width, button: { left, top, width: w, height: h } }: Place) {
  const r = 16;
  const [right, bottom] = [left + w, top + h];
  const hole = `M${left + r} ${top}H${right - r}A${r} ${r} 0 0 1 ${right} ${top + r}V${bottom - r}A${r} ${r} 0 0 1 ${right - r} ${bottom}H${left + r}A${r} ${r} 0 0 1 ${left} ${bottom - r}V${top + r}A${r} ${r} 0 0 1 ${left + r} ${top}Z`;
  return {
    style: { clipPath: `path(evenodd, "M-99-99H${width + 99}V9999H-99Z${hole}")` },
    node: (
      <span className="menu-shade">
        <span style={{ left, top, width: w, height: h }} />
      </span>
    ),
  };
}

/** The menu is a sheet. The button you pressed lies on its edge in light blue. */
export const MenuSheet = (props: MenuProps) => <List {...props} look={look} over={edge} />;
