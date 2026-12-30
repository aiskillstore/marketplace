'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { fill, initials, Match, Press, useHeader } from './shared';
import type { HeaderPlace, HeaderProps, HeaderUser } from './shared';
import './bar.css';

/** A place in the bar, or what it opens, in pixels from the upper left corner of the bar. */
export type Box = { x: number; y: number; width: number; height: number };

export type Opened = {
  place: HeaderPlace;
  /** The place that was pressed. */
  piece: Box;
  /** What it opened. */
  panel: Box;
  bar: { width: number; height: number };
  /** Where the last place ends. */
  end: number;
};

type BarProps = HeaderProps & {
  /** The class of the design. */
  look: string;
  /** The place you pressed and what it opened, drawn as one shape. `frame` lies behind it. */
  outline: (opened: Opened) => { shape: string; frame?: string };
  /** The person has a face, the main button its sign, and what is left gets one mark each. */
  pictures?: boolean;
  /** What stands on a main button without an icon. */
  sign?: ReactNode;
  /** The main button stands beside the name of the page. */
  actionFirst?: boolean;
  /** What opens keeps this far from the ends of the bar. */
  inset?: number;
  /** What opens ends where its place ends. Otherwise it begins where its place begins, if there is room. */
  fromEnd?: boolean;
};

/** The longest list of results. */
const MOST = 8;

/** The bar that Slide, Tiles, Pocket, Nest, Fuse, Headline and Rise share. The stylesheet of a design gives the places their shape. */
export function HeaderBar({ look, outline, pictures = false, sign, actionFirst = false, inset = 0, fromEnd = false, ...props }: BarProps) {
  const { title, note, back, search, notice, user, action, children } = props;
  const bar = useRef<HTMLElement>(null);
  const gone = useGone(bar, [title, note, back?.label, notice?.count, notice?.label, user?.name, action?.label, action?.short].join());
  const small = gone.includes('field');
  const header = useHeader(props, bar, { most: MOST, small });
  const { labels, shown, lines } = header;

  const shape = (place: HeaderPlace) => shown === place && <Shape place={place} outline={outline} inset={inset} fromEnd={fromEnd && place !== 'search'} fresh={`${gone} ${title}`} />;
  const name = search?.placeholder ?? labels.search;
  const icon = pictures && (action?.icon ?? sign);
  const main = action && (
    <Press item={action} className="header-bar-action">
      {icon && (
        <span className="header-bar-sign" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className={action.short && 'header-bar-long'}>{action.label}</span>
      {action.short && <span className="header-bar-short">{action.short}</span>}
    </Press>
  );

  return (
    <div className={`header-bar ${look}`}>
      <header ref={bar} className="header-bar-row" data-gone="">
        <div className="header-bar-heading">
          <div className="header-bar-title">
            {back && (
              <Press item={back} className="header-bar-back" aria-label={fill(labels.back, 'page', back.label)}>
                <Sign path="M14.5 6 8.5 12l6 6" />
                <span>{back.label}</span>
              </Press>
            )}
            <h1 title={title}>{title}</h1>
            {note && <p>{note}</p>}
          </div>
          {actionFirst && main}
        </div>
        <div className="header-bar-places">
          {search && (
            <div className="header-bar-place" {...header.place('search')}>
              {shape('search')}
              <form
                className="header-bar-search"
                role="search"
                data-filled={header.value !== '' || undefined}
                onSubmit={(event) => {
                  event.preventDefault();
                  header.submit();
                }}
              >
                {/* Beside the field the lens is only a picture that takes you there. */}
                <button
                  type="button"
                  className="header-bar-lens"
                  data-opener={small || undefined}
                  tabIndex={small ? 0 : -1}
                  aria-hidden={!small}
                  aria-label={name}
                  aria-expanded={shown === 'search'}
                  onClick={() => (small ? header.toggle('search') : header.field.current?.focus())}
                >
                  <Sign path="M4.5 11a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0M15.8 15.8 20 20" />
                </button>
                <input
                  ref={header.field}
                  data-opener={!small || undefined}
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
              </form>
              {shown === 'search' && (
                <div className="header-bar-panel" data-panel id={header.panel('search')} role="listbox" aria-label={name} onPointerDown={(event) => event.preventDefault()}>
                  {lines?.map((result, index) => (
                    <Press
                      key={`${result.code}${result.label}${index}`}
                      item={result}
                      onPress={() => header.write('')}
                      className="header-bar-line"
                      role="option"
                      id={`${header.panel('search')}${index}`}
                      tabIndex={-1}
                      aria-selected={index === header.active}
                      onPointerMove={() => index !== header.active && header.setActive(index)}
                    >
                      {result.code && (
                        <b>
                          <Match text={result.code} value={header.value} />
                        </b>
                      )}
                      <span title={result.label}>
                        <Match text={result.label} value={header.value} />
                      </span>
                      {result.value !== undefined && <em>{header.money(result.value)}</em>}
                    </Press>
                  ))}
                  {lines && !lines.length && <p>{labels.noResult}</p>}
                  {header.hidden > 0 && <p>{fill(labels.more, 'count', header.number(header.hidden))}</p>}
                </div>
              )}
            </div>
          )}
          {notice && (
            <div className="header-bar-place" {...header.place('notice')}>
              {shape('notice')}
              <button type="button" className="header-bar-notice" data-opener aria-expanded={shown === 'notice'} aria-controls={shown === 'notice' ? header.panel('notice') : undefined} onClick={() => header.toggle('notice')}>
                <Sign path="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4" />
                {notice.count || !notice.emptyText ? (
                  <span className="header-bar-count">
                    {header.number(notice.count)} <span>{notice.label}</span>
                  </span>
                ) : (
                  <span className="header-bar-count" data-none>
                    <span>{notice.emptyText}</span>
                  </span>
                )}
              </button>
              {shown === 'notice' && (
                <ul className="header-bar-panel" data-panel id={header.panel('notice')} role="list" aria-label={notice.label}>
                  {notice.items.map((item, index) => (
                    <li key={index}>
                      <Press item={item} onPress={header.close} className="header-bar-line">
                        <span title={item.label}>{item.label}</span>
                        {pictures && typeof item.value === 'number' && <Marks count={item.value} />}
                        {item.value !== undefined && <em>{typeof item.value === 'number' ? fill(labels.left, 'count', header.number(item.value)) : item.value}</em>}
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
            <div className="header-bar-place" {...header.place('user')}>
              {shape('user')}
              <button type="button" className="header-bar-user" data-opener aria-haspopup="menu" aria-expanded={shown === 'user'} aria-controls={shown === 'user' ? header.panel('user') : undefined} onClick={() => header.toggle('user')}>
                {pictures && <Face user={user} />}
                <span className="header-bar-name">{user.name}</span>
                {!pictures && (
                  <span className="header-bar-initials" aria-hidden="true">
                    {initials(user.name)}
                  </span>
                )}
                <Sign path="m7 10 5 5 5-5" />
              </button>
              {shown === 'user' && (
                <div className="header-bar-panel" data-panel id={header.panel('user')} role="menu" aria-label={user.name}>
                  <p role="presentation">{user.name}</p>
                  {user.items.map((item, index) => (
                    <Press key={index} item={item} onPress={header.close} className="header-bar-line" role="menuitem" tabIndex={-1}>
                      <span>{item.label}</span>
                    </Press>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        {!actionFirst && main}
        <p className="header-bar-hidden" aria-live="polite">
          {shown === 'search' && lines ? fill(labels.found, 'count', header.number(lines.length + header.hidden)) : ''}
        </p>
      </header>
      {children && <div className="header-bar-page">{children}</div>}
    </div>
  );
}

/* ---- What a narrow bar lets go of ---- */

/** In this order. Only when all of it is gone does a long name of the page end in dots. */
const GOES = ['note', 'words', 'name', 'room', 'back', 'field', 'edge', 'action'];

/** Lets go of one thing after the other until the name of the page fits. The stylesheet says what each step does. */
function useGone(bar: RefObject<HTMLElement | null>, words: string) {
  const [gone, setGone] = useState('');
  useEffect(() => {
    const row = bar.current;
    if (!row) return;
    const measure = () => {
      const isCut = () => [...row.querySelectorAll('h1, h1 + p')].some((text) => text.scrollWidth > text.clientWidth + 1);
      let count = 0;
      do row.dataset.gone = GOES.slice(0, count).join(' ');
      while (isCut() && count++ < GOES.length);
      setGone(row.dataset.gone);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    // Your font may come after the first look, and its words are not as wide.
    document.fonts.ready.then(measure);
    document.fonts.addEventListener('loadingdone', measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', measure);
    };
  }, [bar, words]);
  return gone;
}

/* ---- The shape of what is open ---- */

type ShapeProps = Required<Pick<BarProps, 'outline' | 'inset' | 'fromEnd'>> & {
  place: HeaderPlace;
  /** It is drawn again when this changes. */
  fresh: string;
};

function Shape({ place, outline, inset, fromEnd, fresh }: ShapeProps) {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [paths, setPaths] = useState<{ shape: string; frame?: string; edge: string }>();

  useLayoutEffect(() => {
    const row = svg.current?.closest<HTMLElement>('.header-bar-row');
    const piece = row?.querySelector(`.header-bar-${place}`);
    const panel = row?.querySelector<HTMLElement>('[data-panel]');
    if (!row || !piece || !panel) return;

    const measure = () => {
      const frame = row.getBoundingClientRect();
      const boxOf = (element: Element): Box => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return { x: left - frame.left, y: top - frame.top, width, height };
      };
      const from = boxOf(piece);
      const last = boxOf([...row.querySelectorAll('.header-bar-place > :is(form, button)')].at(-1) ?? piece);
      const end = last.x + last.width;
      row.style.setProperty('--place', `${from.width}px`);
      const { width } = boxOf(panel);
      // It begins where the place begins, or ends where the place ends, and stays inside the bar.
      const wish = from.x + width > end || fromEnd ? from.x + from.width - width : from.x;
      const x = Math.max(inset, Math.min(wish, end - width));
      row.style.setProperty('--x', `${x}px`);
      const opened = { place, piece: from, panel: { ...boxOf(panel), x }, bar: { width: frame.width, height: frame.height }, end };
      row.style.setProperty('--right', `${x - from.x}px`);
      row.style.setProperty('--down', `${opened.panel.y - from.y}px`);
      row.style.setProperty('--wide', `${width}px`);
      setPaths({ ...outline(opened), edge: edgeOf(opened, inset) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const element of [row, piece, panel]) observer.observe(element);
    return () => observer.disconnect();
  }, [place, outline, inset, fromEnd, fresh]);

  return (
    <svg ref={svg} className="header-bar-shape" aria-hidden="true">
      {/* SVG filters, because Safari leaves out what CSS does to a part of a drawing */}
      <filter id={`${id}soft`} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="4" />
      </filter>
      <filter id={`${id}lift`} x="-50%" y="-50%" width="200%" height="200%" colorInterpolationFilters="sRGB">
        <feDropShadow className="header-bar-near" dx="0" dy="1" stdDeviation="2" />
        <feDropShadow className="header-bar-under" dx="0" dy="10" stdDeviation="12" />
      </filter>
      <path className="header-bar-edge" filter={`url(#${id}soft)`} d={paths?.edge} />
      {paths?.frame && <path className="header-bar-frame" d={paths.frame} />}
      <path className="header-bar-light" filter={`url(#${id}lift)`} d={paths?.shape} />
    </svg>
  );
}

/** A soft edge round what is open, where it lies over the page. The words that it covers fade out before it and are not cut. */
function edgeOf({ panel, bar }: Opened, inset: number) {
  const around = 9 + inset;
  const top = bar.height + 22;
  const left = Math.max(6, panel.x - around);
  const right = Math.min(bar.width - 6, panel.x + panel.width + around);
  const bottom = panel.y + panel.height + around;
  return cornered([[left, top, 8], [right, top, 8], [right, bottom, 26], [left, bottom, 26]]);
}

export type Corner = [x: number, y: number, radius: number];

const round = (value: number) => Math.round(value * 100) / 100;

/** A shape with straight sides, where every corner has its own radius, also a corner that goes in. The points run clockwise. */
export function cornered(points: Corner[]) {
  const corners = points.filter(([x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length]!;
    return Math.abs(x - nextX) + Math.abs(y - nextY) > 0.01;
  });
  const steps = corners.map(([x, y, size], index) => {
    const [beforeX, beforeY] = corners.at(index - 1)!;
    const [afterX, afterY] = corners[(index + 1) % corners.length]!;
    const [inX, inY, outX, outY] = [beforeX - x, beforeY - y, afterX - x, afterY - y].map((way) => Math.sign(round(way))) as [number, number, number, number];
    const radius = round(Math.max(0, size));
    return `${index ? 'L' : 'M'}${round(x + inX * radius)} ${round(y + inY * radius)}A${radius} ${radius} 0 0 ${inY * outX > inX * outY ? 1 : 0} ${round(x + outX * radius)} ${round(y + outY * radius)}`;
  });
  return `${steps.join('')}Z`;
}

type Radii = {
  /** The upper corners of the place that was pressed. */
  left: number;
  right: number;
  /** The corners of what it opened. */
  top: number;
  bottom: number;
  /** The two corners that go in, where both meet. */
  inner: number;
};

/** The place that was pressed and what it opened, as one shape. */
export function joined({ piece, panel }: Opened, { left, right, top, bottom, inner }: Radii) {
  const from = piece.x;
  const to = piece.x + piece.width;
  const end = panel.x + panel.width;
  const floor = panel.y + panel.height;
  const before = Math.max(0, from - panel.x);
  const after = Math.max(0, end - to);
  const innerBefore = Math.min(inner, before / 2);
  const innerAfter = Math.min(inner, after / 2);
  return cornered([
    [from, piece.y, left],
    [to, piece.y, right],
    [to, panel.y, innerAfter],
    [end, panel.y, Math.min(top, after - innerAfter)],
    [end, floor, bottom],
    [panel.x, floor, bottom],
    [panel.x, panel.y, Math.min(top, before - innerBefore)],
    [from, panel.y, innerBefore],
  ]);
}

/* ---- Small signs ---- */

function Sign({ path }: { path: string }) {
  return (
    <svg className="header-bar-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

function Face({ user: { name, picture } }: { user: HeaderUser }) {
  return (
    <span className="header-bar-face" aria-hidden="true">
      {typeof picture === 'string' ? <img src={picture} alt="" /> : (picture ?? initials(name))}
    </span>
  );
}

/** One mark for each one left, up to five. */
function Marks({ count }: { count: number }) {
  return (
    <svg className="header-bar-marks" width="62" height="10" aria-hidden="true">
      {Array.from({ length: Math.min(5, Math.max(0, count)) }, (_, index) => (
        <rect key={index} x={index * 13} width="10" height="10" rx="3" />
      ))}
    </svg>
  );
}
