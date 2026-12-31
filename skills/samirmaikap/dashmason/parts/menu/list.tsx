import type { CSSProperties, ReactNode } from 'react';
import { Frame, Icon, Note, Question, ownerOf, useMenu, usePlace } from './shared';
import type { Menu, MenuProps } from './shared';
import './shared.css';
import './list.css';

/** What one design adds to the list under a button or a row. */
export type Look = {
  look: string;
  /** From the button to the menu, and from the row to the menu. */
  gap: number;
  rowGap: number;
  /** In a row: how wide the menu is. */
  rowWidth: number;
  /** In a row the menu begins under its second piece. */
  isUnderSecond?: boolean;
};

export type Place = {
  isUp: boolean;
  /** On the page. */
  left: number;
  top: number;
  width: number;
  /** The menu is as wide as its row. */
  isFull: boolean;
  /** The row, seen from what holds its shape, and where its second piece begins. */
  row: { left: number; top: number; width: number; height: number; second: number };
  /** The button, seen from the menu. */
  button: { left: number; top: number; width: number; height: number };
};

const EDGE = 8;
/** A place up to this width is filled from side to side. */
const NARROW = 342;

function measure(menu: Menu, { gap, rowGap, rowWidth, isUnderSecond }: Look, before: Place | undefined): Place {
  const root = menu.root.current!;
  const button = root.querySelector('button')!.getBoundingClientRect();
  const owner = ownerOf(menu);
  const line = owner.getBoundingClientRect();
  const first = owner.firstElementChild!.getBoundingClientRect();
  const second = menu.row && first.right < line.right - 160 ? first.right - line.left + 3 : 0;
  const space = menu.row ? line.width - (isUnderSecond ? second : 0) : root.parentElement!.clientWidth;
  const wish = menu.row ? rowWidth : 268;
  const width = Math.min(space > wish && space > NARROW ? wish : menu.row ? space : Math.max(wish, Math.min(space, NARROW)), innerWidth - 2 * EDGE);
  const start = menu.row || line.left + width > innerWidth - EDGE ? line.right - width : line.left;
  const left = Math.max(EDGE, Math.min(start, innerWidth - EDGE - width));

  const need = root.querySelector<HTMLElement>('.menu-list')!.offsetHeight;
  const isUp = before ? before.isUp : line.bottom + need > innerHeight && line.top > need;
  const y = isUp ? line.top - 10 : line.bottom + (menu.row ? rowGap : gap);
  const base = root.querySelector<HTMLElement>('.menu-lit')?.offsetParent?.getBoundingClientRect() ?? line;
  return {
    isUp,
    left: left + scrollX,
    top: y + scrollY,
    width,
    isFull: menu.row && width === line.width,
    row: { left: line.left - base.left, top: line.top - base.top, width: line.width, height: line.height, second },
    button: { left: button.left - left, top: button.top - y, width: button.width, height: button.height },
  };
}

/** Soft, Sheet and Two-tone: a list with an icon for every action. Over it a design can lay the shadow of its button. */
export function List({ look, over, ...props }: MenuProps & { look: Look; over?: (place: Place) => { node: ReactNode; style: CSSProperties } }) {
  const menu = useMenu(props);
  const place = usePlace<Place>(menu, look.look, (before) => measure(menu, look, before));
  const { items, last, isAsking } = menu;
  const laid = place && !menu.row && !place.isUp ? over?.(place) : undefined;

  const item = (at: number) => {
    const { label, icon } = menu.all[at]!;
    return (
      <button key={at} {...menu.itemProps(at)} className="menu-item" data-last={at === last || undefined}>
        {icon && <Icon>{icon}</Icon>}
        <span className="menu-words">
          <span className="menu-name">{label}</span>
          <Note menu={menu} at={at} />
        </span>
      </button>
    );
  };

  return (
    <Frame
      menu={menu}
      look={`plain menu-${look.look}`}
      button={
        <>
          <Icon>
            <More />
          </Icon>
          {!menu.row && <span className="menu-word">{menu.word}</span>}
        </>
      }
      lit={
        menu.isOpen &&
        menu.row && (
          <span className="menu-lit" data-full={place?.isFull || undefined} style={place && { left: place.row.left, top: place.row.top, width: place.row.width, height: place.row.height }}>
            <span className="menu-first" style={{ width: place && Math.max(0, place.row.second - 3) }} />
            <span className="menu-rest" />
          </span>
        )
      }
      isUp={place?.isUp}
      style={place && { left: place.left, top: place.top, width: place.width, ...laid?.style }}
    >
      {laid?.node}
      <span className="menu-items" role="none">
        {items.map((_, at) => item(at))}
      </span>
      {menu.danger && (isAsking ? <Question menu={menu} /> : item(last))}
    </Frame>
  );
}

const More = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5.4 12a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0M11.4 12a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0M17.4 12a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0" />
  </svg>
);
