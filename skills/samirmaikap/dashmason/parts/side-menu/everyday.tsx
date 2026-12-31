import { useEffect, useRef, useState } from 'react';
import { Badge, Face, FoldIcon, usePointed, useSideMenu } from './shared';
import type { SideMenuProps } from './shared';
import './shared.css';
import './everyday.css';

/** Soft, Sheet and Two-tone: a card with the menu on the left and the page on the right. They differ in their styles only. */
export function EverydayMenu({ look, ...props }: SideMenuProps & { look: string }) {
  const { brand, groups, user, locale, children } = props;
  const menu = useSideMenu(props);
  const { current, folded, labels } = menu;
  const nav = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const { pointed, point, named } = usePointed();
  const [tip, setTip] = useState<{ text: string; left: number; top: number } | null>(null);
  const person = user && [user.name, user.note].filter(Boolean).join(', ');

  // The open page is always in view, at any height of the menu
  useEffect(() => {
    const box = list.current;
    const link = box?.querySelector('[aria-current]');
    if (!box || !link) return;
    const observer = new ResizeObserver(() => {
      const frame = box.getBoundingClientRect();
      const { top, bottom } = link.getBoundingClientRect();
      box.scrollTop += Math.min(0, top - frame.top - 8) + Math.max(0, bottom - frame.bottom + 24);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [current, folded]);

  // The button always says what it does, the rest only while the names are gone
  useEffect(() => {
    if (!pointed || !nav.current || !(folded || pointed.matches('button'))) return setTip(null);
    const box = pointed.getBoundingClientRect();
    const frame = nav.current.getBoundingClientRect();
    setTip({ text: pointed.dataset.name ?? '', left: box.right - frame.left + 8, top: box.top + box.height / 2 - frame.top });
  }, [pointed, folded, labels.fold, labels.unfold]);

  return (
    <div className={`side-menu side-menu-everyday ${look}`} data-folded={folded || undefined}>
      <div className="side-menu-card">
        <nav ref={nav} className="side-menu-nav" aria-label={labels.menu}>
          <div className="side-menu-brand" data-name={brand.name} {...named}>
            <Face {...brand} />
            <span className="side-menu-who">{brand.name}</span>
          </div>
          <button type="button" className="side-menu-turn" data-name={folded ? labels.unfold : labels.fold} onClick={menu.turn} {...named}>
            <FoldIcon />
            <span className="side-menu-hidden">{folded ? labels.unfold : labels.fold}</span>
          </button>
          <div ref={list} className="side-menu-list" onScroll={() => point(null)}>
            <div className="side-menu-groups">
              {groups.map((group, index) => (
                <ul key={index} role="list" aria-label={group.label}>
                  {group.items.map((item) => (
                    <li key={item.href}>
                      <a className="side-menu-link" href={item.href} aria-current={item.href === current ? 'page' : undefined} data-name={item.label} onClick={menu.open(item.href)} {...named}>
                        <span className="side-menu-icon" aria-hidden="true">
                          {item.icon}
                        </span>
                        <span className="side-menu-value">
                          <span className="side-menu-name" title={folded ? undefined : item.label}>
                            {item.label}
                          </span>{' '}
                          <Badge item={item} folded={folded} locale={locale} />
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
          {user && (
            <div className="side-menu-user" data-name={person} {...named}>
              <Face {...user} />
              <span className="side-menu-who">
                {user.name}
                {user.note && <small className="side-menu-note">{user.note}</small>}
              </span>
            </div>
          )}
          {tip && (
            <span className="side-menu-tip" aria-hidden="true" style={{ left: tip.left, top: tip.top }}>
              {tip.text}
            </span>
          )}
          <span className="side-menu-hidden" role="status">
            {menu.said}
          </span>
        </nav>
        {children && <div className="side-menu-page">{children}</div>}
      </div>
    </div>
  );
}
