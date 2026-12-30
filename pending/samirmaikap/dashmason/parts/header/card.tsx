'use client';

import { useRef } from 'react';
import type { ReactNode } from 'react';
import { fill, initials, Press, useHeader } from './shared';
import type { HeaderProps } from './shared';
import './card.css';

/** The longest list of results. */
const MOST = 5;

/** The card that Soft, Sheet and Two-tone share. The stylesheet of a design gives it its shape. */
export function HeaderCard({ look, ...props }: HeaderProps & { look: string }) {
  const { title, note, back, search, notice, user, action, children } = props;
  const bar = useRef<HTMLElement>(null);
  const header = useHeader(props, bar, { most: MOST });
  const { labels, shown, lines } = header;
  const name = search?.placeholder ?? labels.search;

  return (
    <div className={`header-card ${look}`}>
      <header ref={bar} className="header-card-bar">
        <div className="header-card-title">
          {back && (
            <Press item={back} className="header-card-back" aria-label={fill(labels.back, 'page', back.label)}>
              <Sign path="M15 6l-6 6 6 6" />
            </Press>
          )}
          <h1>{title}</h1>
          {note && <p title={note}>{note}</p>}
        </div>
        {search && (
          <div className="header-card-place header-card-search" {...header.place('search')}>
            <form
              className="header-card-piece"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                header.submit();
              }}
              onClick={() => header.field.current?.focus()}
            >
              <Icon>
                <Sign path="M4.5 11a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M15.8 15.8L20 20" />
              </Icon>
              <span className="header-card-text">
                <input
                  ref={header.field}
                  data-opener
                  role="combobox"
                  aria-label={name}
                  aria-autocomplete="list"
                  aria-expanded={shown === 'search'}
                  aria-controls={shown === 'search' ? header.panel('search') : undefined}
                  aria-activedescendant={shown === 'search' && lines?.length ? `${header.panel('search')}${header.active}` : undefined}
                  placeholder={name}
                  autoComplete="off"
                  spellCheck={false}
                  value={header.value}
                  onChange={({ target }) => header.write(target.value)}
                  onFocus={() => header.value.trim() && header.setOpen('search')}
                />
              </span>
            </form>
            {shown === 'search' && (
              <div className="header-card-panel" data-panel id={header.panel('search')} role="listbox" aria-label={name} onPointerDown={(event) => event.preventDefault()}>
                {lines?.map((result, index) => (
                  <Press
                    key={`${result.code}${result.label}${index}`}
                    item={result}
                    onPress={() => header.write('')}
                    className="header-card-line"
                    role="option"
                    id={`${header.panel('search')}${index}`}
                    tabIndex={-1}
                    aria-selected={index === header.active}
                    onPointerMove={() => index !== header.active && header.setActive(index)}
                  >
                    <Line title={result.label} end={result.value !== undefined && header.money(result.value)}>
                      {result.code && <b>{result.code}</b>} {result.label}
                    </Line>
                  </Press>
                ))}
                {lines && !lines.length && <p>{labels.noResult}</p>}
                {header.hidden > 0 && <p>{fill(labels.more, 'count', header.number(header.hidden))}</p>}
              </div>
            )}
          </div>
        )}
        {notice && (
          <div className="header-card-place" {...header.place('notice')}>
            <button
              type="button"
              className="header-card-piece"
              data-opener
              aria-label={notice.count || !notice.emptyText ? `${header.number(notice.count)} ${notice.label}` : notice.emptyText}
              aria-expanded={shown === 'notice'}
              aria-controls={shown === 'notice' ? header.panel('notice') : undefined}
              onClick={() => header.toggle('notice')}
            >
              <Icon>
                <Sign path="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4" />
              </Icon>
              <b className="header-card-text">{notice.count > 99 ? '99+' : notice.count}</b>
            </button>
            {shown === 'notice' && (
              <ul className="header-card-panel" data-panel id={header.panel('notice')} role="list" aria-label={notice.label}>
                {notice.items.map((item, index) => (
                  <li key={index}>
                    <Press item={item} onPress={header.close} className="header-card-line">
                      <Line title={item.label} end={typeof item.value === 'number' ? fill(labels.left, 'count', header.number(item.value)) : item.value} />
                    </Press>
                  </li>
                ))}
                {!notice.items.length && (
                  <li>
                    <p>{labels.noNotice}</p>
                  </li>
                )}
              </ul>
            )}
          </div>
        )}
        {user && (
          <div className="header-card-place" {...header.place('user')}>
            <button type="button" className="header-card-piece" data-opener aria-label={user.name} aria-haspopup="menu" aria-expanded={shown === 'user'} aria-controls={shown === 'user' ? header.panel('user') : undefined} onClick={() => header.toggle('user')}>
              <span className="header-card-icon header-card-face" aria-hidden="true">
                {typeof user.picture === 'string' ? <img src={user.picture} alt="" /> : (user.picture ?? initials(user.name))}
              </span>
              <b className="header-card-text header-card-name" title={user.name}>
                <span>{user.name}</span>
              </b>
            </button>
            {shown === 'user' && (
              <div className="header-card-panel header-card-person" data-panel>
                <p>
                  <b>{user.name}</b>
                  {user.note}
                </p>
                <div id={header.panel('user')} role="menu" aria-label={user.name}>
                  {user.items.map((item, index) => (
                    <Press key={index} item={item} onPress={header.close} className="header-card-line" role="menuitem" tabIndex={-1}>
                      <Line title={item.label} />
                    </Press>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {action && (
          <Press item={action} className="header-card-action">
            {action.icon && <Icon>{action.icon}</Icon>}
            <span>
              <span className="header-card-long">{action.label}</span>
              {action.short && <span className="header-card-short">{action.short}</span>}
            </span>
          </Press>
        )}
        <p className="header-card-hidden" aria-live="polite">
          {shown === 'search' && lines ? fill(labels.found, 'count', header.number(lines.length + header.hidden)) : ''}
        </p>
      </header>
      {children && <div className="header-card-page">{children}</div>}
    </div>
  );
}

/** What stands in a line: words, and what belongs to them at the end. */
const Line = ({ title, end, children }: { title: string; end?: ReactNode; children?: ReactNode }) => (
  <span className="header-card-text">
    <span title={title}>{children ?? title}</span>
    {end && <b>{end}</b>}
  </span>
);

const Icon = ({ children }: { children: ReactNode }) => (
  <span className="header-card-icon" aria-hidden="true">
    {children}
  </span>
);

const Sign = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);
