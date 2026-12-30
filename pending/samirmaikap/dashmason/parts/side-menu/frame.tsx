import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Badge, Face, FoldIcon, usePointed, useSideMenu } from './shared';
import type { MenuGroup, SideMenuProps } from './shared';
import './shared.css';
import './frame.css';

/** Where the open page stands in the list. */
export type Place = {
  /** Its number among all pages, from 0. */
  row: number;
  /** How far the list is scrolled. */
  scrolled: number;
  /** The height of a list that is too long for its place. It ends in the middle of a row. */
  cut?: number;
  folded: boolean;
};

type Props = SideMenuProps & {
  /** The class name of the design. */
  look: string;
  /** A shape behind a group of pages, and behind the button and the user. */
  behind?: (group?: MenuGroup) => ReactNode;
  /** The shape of the open page in the list. Default: a bar that runs into the page. */
  mark?: (place: Place) => ReactNode;
};

/** Menu and page as one shape: the open page and its row in the menu are one light piece. The six designs differ in their styles. */
export function MenuFrame({ look, behind, mark, ...props }: Props) {
  const { brand, groups, user, locale, children } = props;
  const menu = useSideMenu(props);
  const { current, folded, labels } = menu;
  const nav = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(0);
  const cut = useCut(list, groups, folded);
  const { pointed, point, named } = usePointed();
  const [tip, setTip] = useState<{ text: string; middle: number } | null>(null);

  const pages = groups.flatMap(({ items }, group) => items.map(({ href }) => ({ href, group })));
  const row = pages.findIndex(({ href }) => href === current);

  // The open page is always in view, with half of the next one
  useEffect(() => {
    const box = list.current;
    const link = box?.querySelector('[aria-current]');
    if (!box || !link) return;
    const { top, height } = link.getBoundingClientRect();
    const place = top - box.getBoundingClientRect().top;
    const air = PAD + height / 2;
    if (place < air) box.scrollTop += place - air;
    else if (place + height + air > box.clientHeight) box.scrollTop += place + height + air - box.clientHeight;
  }, [current, cut, folded]);

  // A row that is being cut off fades, so no scraps of words are left at the edge
  useEffect(() => {
    const box = list.current?.getBoundingClientRect();
    if (!box) return;
    for (const link of linksOf(list.current)) {
      const { top, bottom, height } = link.getBoundingClientRect();
      const seen = (Math.min(bottom, box.bottom) - Math.max(top, box.top)) / height;
      link.style.opacity = seen > 0.99 ? '' : String(Math.max(0, Math.min(1, (seen - 0.15) / 0.6)));
    }
  }, [scrolled, cut, folded, groups]);

  useEffect(() => {
    const name = pointed?.querySelector('.side-menu-name');
    const box = pointed?.getBoundingClientRect();
    const isHidden = folded || (name && name.scrollWidth > name.clientWidth);
    if (!name || !box || !nav.current || !isHidden) return setTip(null);
    setTip({ text: name.textContent ?? '', middle: box.top + box.height / 2 - nav.current.getBoundingClientRect().top });
  }, [pointed, folded, scrolled]);

  return (
    <div
      className={`side-menu side-menu-frame ${look}`}
      data-folded={folded || undefined}
      data-none={row < 0 || undefined}
      style={{ '--row': row, '--group': pages[row]?.group, '--scrolled': `${scrolled}px`, '--cut': cut && `${cut}px` } as CSSProperties}
    >
      <div className="side-menu-shape" aria-hidden="true">
        {mark?.({ row, scrolled, cut, folded }) ?? (
          <div className="side-menu-window">
            <div className="side-menu-slider">
              <div className="side-menu-mark" />
            </div>
          </div>
        )}
        {children && <div className="side-menu-ground" />}
      </div>

      <nav ref={nav} className="side-menu-nav" aria-label={labels.menu}>
        <div className="side-menu-brand" title={brand.name}>
          <Face {...brand} />
          <span className="side-menu-who">{brand.name}</span>
        </div>
        <div className="side-menu-room">
          <div ref={list} className="side-menu-list" onScroll={({ currentTarget }) => setScrolled(currentTarget.scrollTop)}>
            <div className="side-menu-groups">
              {groups.map((group, index) => (
                <div key={index} className="side-menu-group">
                  {behind?.(group)}
                  <ul role="list" aria-label={group.label}>
                    {group.items.map((item) => (
                      <li key={item.href}>
                        <a className="side-menu-link" href={item.href} aria-current={item.href === current ? 'page' : undefined} onClick={menu.open(item.href)} {...named}>
                          <span className="side-menu-icon" aria-hidden="true">
                            {item.icon}
                          </span>
                          <span className="side-menu-name">{item.label}</span> <Badge item={item} folded={folded} locale={locale} />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="side-menu-foot">
          {behind?.()}
          <button type="button" className="side-menu-link side-menu-turn" onClick={menu.turn} {...named}>
            <span className="side-menu-icon">
              <FoldIcon />
            </span>
            <span className="side-menu-name">{folded ? labels.unfold : labels.fold}</span>
          </button>
          {user && (
            <div className="side-menu-user" title={user.name}>
              <Face {...user} />
              <span className="side-menu-who">{user.name}</span>
            </div>
          )}
        </div>
        {tip && (
          <span className="side-menu-tip" aria-hidden="true" style={{ top: tip.middle }} onPointerLeave={() => point(null)} onClick={() => pointed?.click()}>
            {tip.text}
          </span>
        )}
        <span className="side-menu-hidden" role="status">
          {menu.said}
        </span>
      </nav>

      {children && <div className="side-menu-page">{children}</div>}
    </div>
  );
}

/** The room above the first and below the last row, as in frame.css. */
const PAD = 12;

const linksOf = (list: HTMLElement | null) => [...(list?.querySelectorAll('a') ?? [])];

/** A list that is too long ends in the middle of a row, so you see that it goes on. */
function useCut(list: { current: HTMLDivElement | null }, groups: MenuGroup[], folded: boolean) {
  const [cut, setCut] = useState<number>();

  useEffect(() => {
    const room = list.current?.parentElement;
    if (!room) return;
    const observer = new ResizeObserver(() => {
      const start = (list.current?.getBoundingClientRect().top ?? 0) - (list.current?.scrollTop ?? 0);
      const rows = linksOf(list.current).map((link) => link.getBoundingClientRect());
      const isLong = (rows.at(-1)?.bottom ?? 0) - start + PAD > room.clientHeight;
      const middles = rows.map(({ top, height }) => top + height / 2 - start);
      setCut(isLong ? middles.findLast((middle) => middle <= room.clientHeight) : undefined);
    });
    observer.observe(room);
    return () => observer.disconnect();
  }, [list, groups, folded]);

  return cut;
}
