'use client';

import { useEffect } from 'react';
import { Head, useTabs } from './shared';
import type { TabsProps } from './shared';
import './everyday.css';

/** The markup of Soft, Sheet and Two-tone. They differ only in their styles, `look` is the class name. */
export function EverydayTabs({ look, ...props }: TabsProps & { look: string }) {
  const { title, note, label = title, items, locale = 'en-US' } = props;
  const { id, open, emptyText, listProps, tabProps, pageProps } = useTabs(props);
  const numbers = new Intl.NumberFormat(locale);

  // Where the tabs scroll sideways, the open one stays in sight. Only the row moves, never the page around the card
  const list = listProps.ref;
  useEffect(() => {
    const tab = list.current?.children[open];
    if (!list.current || !tab) return;
    const [row, box] = [list.current.getBoundingClientRect(), tab.getBoundingClientRect()];
    list.current.scrollLeft += Math.min(0, box.left - row.left - 24) + Math.max(0, box.right - row.right + 24);
  }, [list, open]);

  return (
    <section className={`tabs-everyday ${look}`} aria-labelledby={id}>
      <Head id={id} title={title} note={note} />
      <div className="tabs-body">
        <div className="tabs-list" {...listProps} aria-label={label}>
          {items.map((item, index) => (
            <button key={item.value} className="tabs-tab" data-empty={item.count === 0 || undefined} {...tabProps(index)}>
              <span className="tabs-name">{item.label}</span>
              {item.count !== undefined && <span className="tabs-count">{numbers.format(item.count)}</span>}
            </button>
          ))}
        </div>
        {items.map((item, index) => (
          <div key={item.value} className="tabs-page" data-open={index === open || undefined} {...pageProps(index)}>
            {item.content ?? <p className="tabs-none">{emptyText(item)}</p>}
          </div>
        ))}
        {items.length === 0 && (
          <div className="tabs-page" data-open>
            <p className="tabs-none">{emptyText()}</p>
          </div>
        )}
      </div>
    </section>
  );
}
