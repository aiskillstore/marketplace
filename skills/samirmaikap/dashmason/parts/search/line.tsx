'use client';

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { fill, fitHint, Hidden, Marked, useBeforePaint, useSearch } from './shared';
import type { Column, SearchProps } from './shared';
import { HIGH, isOn, round } from './shapes';
import type { Drop, Piece, Room, Way } from './shapes';
import './line.css';

/** The line with the search and its filters, and the rows under it. Folders, Nest, Fold, Fuse, Level, Column and Headline give it their shapes. */
export function SearchLine<Row>({ way, ...props }: SearchProps<Row> & { way: Way }) {
  const { title, rows, placeholder, name } = props;
  const search = useSearch(props);
  const { id, labels, value, on, open, found, quiet, setOpen, then } = search;
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const names = useRef<HTMLElement>(null);
  const [room, setRoom] = useState<Room>();
  const [inField, setInField] = useState(false);
  /** The choice the mouse is on, and how many rows it would leave. */
  const [seen, setSeen] = useState<number | null>(null);

  const columns = way.columns ? [...search.columns].sort((a, b) => Number(!!a.choices) - Number(!!b.choices)) : search.columns;
  const inOrder = search.filterable.flatMap(({ key }) => on.filter(({ column }) => column.key === key));
  const canAdd = search.filterable.filter(({ key }) => !on.some(({ column }) => column.key === key));
  const hints = [placeholder ?? []].flat();
  const sums = [inOrder.map((filter) => filter.name).join(', '), ...(on.length > 1 ? [`${inOrder[0]!.name} + ${search.count(on.length - 1)}`] : []), fill(labels.shortOn, { count: search.count(on.length) })];

  /* ---- Measuring ---- */

  const all = (query: string) => [...(root.current?.querySelectorAll<HTMLElement>(query) ?? [])];
  const isThere = (element: HTMLElement) => element.offsetWidth > 0;
  /** The button in the line that `place` hangs from. */
  const opener = (place = open) => {
    const buttons = all('[data-opens]').filter(isThere);
    const isOnNow = place === '#on' || all(`[data-piece=on] [data-opens]`).some(({ dataset }) => dataset.opens === place);
    return buttons.find(({ dataset }) => dataset.opens === place) ?? buttons.find(({ dataset }) => dataset.opens === (isOnNow ? '#on' : '#add'));
  };

  const measure = () => {
    const line = root.current;
    const input = field.current;
    if (!line || !input) return;
    const width = line.offsetWidth;

    // Not enough room: first the filters you can add go behind one button, then the ones that are on do too, then some words go
    const need = way.columns ? 260 : search.isSearching ? 300 : 230;
    const isCut = () => all('[data-piece=on] b, [data-piece=add] span, label').some((text) => text.clientWidth > 1 && text.scrollWidth > text.clientWidth + 1);
    const first = way.columns && width < 720 && search.filterable.some(({ wide }) => wide) ? 1 : 0;
    let level = first;
    const show = () => (line.dataset.level = '123'.slice(0, level));
    show();
    while (level < 3 && ((level < 2 && all('[data-piece=field]')[0]!.offsetWidth < need) || isCut())) {
      level++;
      show();
    }

    // Never a cut word: all names, or the first and how many more, or only how many. The words in the empty field too
    if (names.current) {
      for (const text of sums) {
        names.current.textContent = text;
        if (names.current.scrollWidth <= names.current.clientWidth) break;
      }
    }
    fitHint(input, hints);

    const side = way.side ?? 0;
    const turns = { field: 0, on: 0, sum: 0, plus: 0, add: 0 };
    const pieces = all('[data-piece]')
      .filter(isThere)
      .map((element): Piece => {
        const kind = element.dataset.piece as Piece['kind'];
        const edge = side && (kind === 'sum' || kind === 'plus') ? 3 : 0;
        const x = kind === 'field' ? 0 : element.offsetLeft - edge;
        return { kind, key: element.dataset.key ?? kind, x, width: element.offsetLeft + element.offsetWidth + edge - x, turn: turns[kind]++ };
      });

    let drop: Drop | null = null;
    const panel = all('[data-panel]')[0];
    if (panel) {
      const holder = opener()?.closest<HTMLElement>('[data-piece]');
      const from = pieces.find(({ kind, key }) => kind === holder?.dataset.piece && key === (holder.dataset.key ?? kind));
      if (!from) return setOpen(null);
      panel.style.minWidth = `${Math.max(268, from.width + 2 * side)}px`;
      const x = Math.max(0, Math.min(from.x - side, width - panel.offsetWidth));
      panel.style.left = `${x}px`;
      drop = { x, width: panel.offsetWidth, height: panel.offsetHeight, from, deep: isOn(from) };
    }
    const next: Room = { width, height: line.offsetHeight, pieces, level, drop };
    setRoom((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
  };

  const latest = useRef(measure);
  useBeforePaint(() => {
    latest.current = measure;
    measure();
  });
  useEffect(() => {
    const again = () => latest.current();
    const observer = new ResizeObserver(again);
    if (root.current) observer.observe(root.current);
    document.fonts.ready.then(again);
    return () => observer.disconnect();
  }, []);

  /* ---- Opening, closing, and where the focus goes ---- */

  const focusField = () => field.current?.focus();
  const shut = () => {
    const button = opener();
    setOpen(null);
    then(() => button?.focus());
  };
  const enter = () => {
    const items = all('[data-panel] button');
    (items.find((item) => item.ariaPressed === 'true') ?? items.find((item) => !item.matches('.search-line-back')))?.focus();
  };
  const press = (place: string) => (event: MouseEvent) => {
    setSeen(null);
    if (open !== null && opener() === event.currentTarget) return shut();
    setOpen(place);
    // Pressed with a key the focus goes into the list. Safari leaves a button without it after the mouse, and then Escape goes nowhere
    then(event.detail === 0 ? enter : () => opener(place)?.focus());
  };
  const wipe = () => {
    search.write('');
    then(focusField);
  };
  const clear = () => {
    search.clear();
    then(focusField);
  };
  const pick = (key: string, choice: string) => {
    if (search.filters[key] === choice) return shut();
    search.pick(key, choice);
    then(() => opener(key)?.focus());
  };
  // The focus goes to the next filter, then to the one before, then to the field
  const takeOff = (key: string) => {
    const index = inOrder.findIndex(({ column }) => column.key === key);
    search.takeOff(key);
    if (open !== '#on' || on.length < 2) setOpen(null);
    then(() => {
      const buttons = all('[data-off]').filter(isThere);
      (buttons[Math.min(index, buttons.length - 1)] ?? field.current)?.focus();
    });
  };

  useEffect(() => {
    if (open === null) return;
    const outside = ({ target }: Event) => {
      if (!root.current?.contains(target as Node)) setOpen(null);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  });

  const pressKey = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    const step = (items: HTMLElement[]) => {
      const at = items.indexOf(target);
      const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
      if (to !== undefined) event.preventDefault();
      return to;
    };
    const isDown = event.key === 'ArrowDown';
    if (event.key === 'Escape') {
      if (target === field.current && !value && open === null) return target.blur();
      event.preventDefault();
      if (open !== null) shut();
      else if (target !== field.current) focusField();
      else wipe();
    } else if (target === field.current) {
      const first = isDown && all('tbody tr')[0];
      if (!first) return;
      event.preventDefault();
      first.focus();
    } else if (target.matches('tr')) {
      const items = all('tbody tr');
      if (event.key === 'Enter') return target.click();
      const to = step(items);
      if (to !== undefined) (to < 0 ? field.current : items[to])?.focus();
    } else if (target.closest('[data-panel]')) {
      const items = all('[data-panel] button');
      const to = step(items);
      if (to !== undefined) items.at(to % items.length)?.focus();
    } else if (isDown && target.dataset.opens) {
      event.preventDefault();
      if (opener() !== target || open === null) setOpen(target.dataset.opens);
      then(enter);
    }
  };

  /* ---- Drawing ---- */

  const left = open !== null && seen !== null ? seen : found.length;
  const mood = { awake: inField || !!value, cut: !quiet && found.length < rows.length, share: rows.length && !quiet ? left / rows.length : 0 };
  const opens = (place: string) => ({
    'data-opens': place,
    'aria-expanded': open !== null && (open === place || room?.drop?.from.key === place || (place[0] === '#' && room?.drop?.from.kind === (place === '#on' ? 'sum' : 'plus'))),
    'aria-controls': `${id}drop`,
    onClick: press(place),
  });
  const wide = ({ wide: isWide }: Column<Row>) => isWide || undefined;
  const lastSmall = columns.filter((column) => !column.wide).at(-1)?.key;

  const filterOn = ({ column, name: choice }: (typeof on)[number]) => (
    <li key={column.key} className="search-line-on" data-piece="on" data-key={column.key} style={sizes(column)}>
      <button type="button" className="search-line-chosen" {...opens(column.key)}>
        <span className="search-line-small">{column.title}</span>
        <b>{choice}</b>
      </button>
      {offButton(column, choice)}
    </li>
  );
  const offButton = (column: Column<Row>, choice: string) => (
    <button type="button" className="search-line-sign" data-off aria-label={fill(labels.takeOff, { what: `${column.title}: ${choice}` })} onClick={() => takeOff(column.key)}>
      <Sign path="M3 3L11 11M11 3L3 11" />
    </button>
  );
  const filterToAdd = (column: Column<Row>) => (
    <li key={column.key} data-piece="add" data-key={column.key} style={sizes(column)}>
      <button type="button" className="search-line-add" {...opens(column.key)}>
        <Sign path="M7 2V12M2 7H12" />
        <span>{column.title}</span>
      </button>
    </li>
  );

  /** How much room a column and its filter need, in letters. */
  const longest = (texts: string[]) => Math.max(0, ...texts.map((text) => text.length));
  const sizes = ({ key, title: heading }: Column<Row>) => ({ '--title': heading.length, '--choice': longest(search.choicesOf(key).map((choice) => choice.name)) }) as CSSProperties;

  return (
    <section className={`search-line ${way.look}`} aria-label={title}>
      <h3>{title}</h3>
      <div
        ref={root}
        className="search-line-box"
        data-cut={mood.cut || undefined}
        data-many={on.length > 3 || undefined}
        onKeyDown={pressKey}
        onFocus={({ target }) => open !== null && target !== opener() && !target.closest('[data-panel]') && setOpen(null)}
        onBlur={({ currentTarget, relatedTarget }) => relatedTarget && !currentTarget.contains(relatedTarget) && setOpen(null)}
      >
        <svg className="search-line-shapes" style={{ '--over': `url(#${id}over)` } as CSSProperties} aria-hidden="true">
          {/* An SVG filter, because Safari leaves out what CSS does to a part of a drawing */}
          <filter id={`${id}over`} x="-20%" y="-20%" width="140%" height="140%" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feDropShadow className="search-line-shade" dx="0" dy="1" stdDeviation="5" />
          </filter>
          {room && way.draw(room, mood).map(([tone, path, key]) => <path key={key} data-tone={tone} d={path} />)}
        </svg>
        <div className="search-line-row" role="search" aria-label={title} data-awake={mood.awake || undefined}>
          <div className="search-line-field" data-piece="field" onClick={focusField}>
            <svg className="search-line-lens" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" />
              <path d="M12.7 12.7L17 17" />
            </svg>
            <div className="search-line-input">
              <label htmlFor={`${id}field`}>{search.label}</label>
              <input
                ref={field}
                id={`${id}field`}
                name={name}
                type="text"
                enterKeyHint="search"
                autoComplete="off"
                spellCheck={false}
                placeholder={hints[0]}
                aria-controls={`${id}rows`}
                value={value}
                onChange={({ target }) => search.write(target.value)}
                onFocus={() => setInField(true)}
                onBlur={() => setInField(false)}
              />
            </div>
            {value && (
              <button type="button" className="search-line-sign" aria-label={labels.wipe} onClick={wipe}>
                <Sign path="M3 3L11 11M11 3L3 11" />
              </button>
            )}
            <span className="search-line-count" aria-hidden="true">
              {search.loading ? labels.searching : quiet ? labels.notLoaded : search.isSearching ? fill(labels.of, { count: search.count(found.length), all: search.count(rows.length) }) : search.many(rows.length)}
            </span>
            {search.isSearching && (
              <button type="button" className="search-line-clear" onClick={clear}>
                {labels.clear}
              </button>
            )}
          </div>
          {on.length > 0 && (
            <button type="button" className="search-line-sum" data-piece="sum" {...opens('#on')}>
              <span className="search-line-small">{on.length > 1 ? fill(labels.manyOn, { count: search.count(on.length) }) : labels.oneOn}</span>
              <b ref={names} />
            </button>
          )}
          {on.length > 0 && !way.columns && (
            <ul className="search-line-filters" aria-label={labels.areOn}>
              {inOrder.map(filterOn)}
            </ul>
          )}
          {way.columns && (
            <ul className="search-line-filters" aria-label={labels.filterBy}>
              {search.filterable.map((column) => {
                const filter = on.find((other) => other.column.key === column.key);
                return filter ? filterOn(filter) : filterToAdd(column);
              })}
            </ul>
          )}
          {canAdd.length > 0 && (
            <button type="button" className="search-line-plus" data-piece="plus" aria-label={labels.add} {...opens('#add')}>
              <Sign path="M7 2V12M2 7H12" />
              <span className="search-line-long">{labels.add}</span>
              <span className="search-line-short">{labels.addShort}</span>
            </button>
          )}
          {canAdd.length > 0 && !way.columns && (
            <ul className="search-line-filters" aria-label={labels.canAdd}>
              {canAdd.map(filterToAdd)}
            </ul>
          )}
        </div>
        <svg className="search-line-shapes search-line-over" aria-hidden="true">
          {open !== null && room?.drop && (
            <>
              <filter id={`${id}shade`} x={room.drop.x - 50} y={HIGH - 40} width={room.drop.width + 100} height={room.drop.height + 100} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                <feDropShadow className="search-line-under" dx="0" dy="8" stdDeviation="14" />
              </filter>
              <path filter={`url(#${id}shade)`} data-tone={`${room.drop.deep ? 'deep' : 'pale'} shade`} d={`M${room.drop.x + 4} ${HIGH + 18}h${room.drop.width - 8}V${HIGH + room.drop.height - 16}h${8 - room.drop.width}Z`} />
              {way.open(room, room.drop).map(([tone, path, key]) => (
                <path key={key} data-tone={tone} d={path} />
              ))}
            </>
          )}
        </svg>
        {open !== null && (
          <div className="search-line-panel" id={`${id}drop`} role="group" data-panel data-deep={open === '#on' || on.some(({ column }) => column.key === open) || undefined} aria-label={panelName()}>
            {panel()}
          </div>
        )}
        <table id={`${id}rows`} aria-label={title}>
          <colgroup>
            {columns.map((column) => (
              <col key={column.key} data-kind={kindOf(column)} data-wide={wide(column)} data-end={column.key === lastSmall || undefined} data-filter={!!column.choices || undefined} style={{ ...sizes(column), '--letters': longest([column.title, ...rows.map((row) => search.print(row, column))]) } as CSSProperties} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key} scope="col" data-kind={kindOf(column)} data-wide={wide(column)} data-end={column.key === lastSmall || undefined} data-filter={!!column.choices || undefined}>
                  {column.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {found.map((row) => {
              const key = search.keyOf(row);
              return (
                <tr
                  key={key}
                  tabIndex={-1}
                  aria-current={search.selected === key || undefined}
                  onClick={() => {
                    search.select(key);
                    setOpen(null);
                  }}
                >
                  {columns.map((column) => {
                    const cell = {
                      'data-kind': kindOf(column),
                      'data-wide': wide(column),
                      'data-end': column.key === lastSmall || undefined,
                      'data-filter': !!column.choices || undefined,
                      children: column.search ? <Marked text={search.print(row, column)} words={search.words} /> : search.print(row, column),
                    };
                    return column.key === search.nameKey ? <th key={column.key} scope="row" {...cell} /> : <td key={column.key} {...cell} />;
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!found.length && <div className="search-line-message">{message()}</div>}
        <p className="search-line-hidden" role="status">
          {search.said}
        </p>
        <Hidden name={name} filters={search.filters} />
      </div>
    </section>
  );

  function kindOf({ key, type, choices }: Column<Row>) {
    if (type === 'number' || type === 'money') return 'number';
    if (type === 'date') return 'date';
    return key === search.nameKey || (key !== props.rowKey && !choices) ? 'free' : 'text';
  }

  function panelName() {
    if (open === '#on') return labels.areOn;
    return search.filterable.find(({ key }) => key === open)?.title ?? labels.canAdd;
  }

  function panel() {
    if (open === '#on') {
      return (
        <>
          {inOrder.map(({ column, name: choice }) => (
            <div key={column.key} className="search-line-pair">
              <button type="button" className="search-line-chosen" onClick={() => goTo(column.key)}>
                <span className="search-line-small">{column.title}</span>
                <b>{choice}</b>
              </button>
              {offButton(column, choice)}
            </div>
          ))}
          <button type="button" className="search-line-every" onClick={clear}>
            {labels.clear}
          </button>
        </>
      );
    }
    const column = search.filterable.find(({ key }) => key === open);
    if (!column) {
      return canAdd.map(({ key, title: heading }) => (
        <button key={key} type="button" className="search-line-choice" onClick={() => goTo(key)}>
          <span>{heading}</span>
          <Sign path="M5 2L10 7L5 12" />
        </button>
      ));
    }
    const { key, title: heading } = column;
    const isBehind = room?.drop?.from.kind === 'sum' || room?.drop?.from.kind === 'plus';
    return (
      <>
        {isBehind && (
          <button
            type="button"
            className="search-line-back"
            onClick={() => {
              setOpen(search.filters[key] ? '#on' : '#add');
              then(() => all('[data-panel] button').find((button) => button.textContent?.startsWith(heading))?.focus());
            }}
          >
            <Sign path="M9 2L4 7L9 12" />
            <span>{heading}</span>
          </button>
        )}
        {search.choicesOf(key).map(({ name: choice }) => {
          const stays = search.leaves(key, choice);
          const isChosen = search.filters[key] === choice;
          const isEmpty = !stays && !isChosen && !quiet;
          return (
            <button
              key={choice}
              type="button"
              className="search-line-choice"
              aria-pressed={isChosen}
              aria-disabled={isEmpty}
              style={{ '--share': `${round((100 * stays) / rows.length)}%` } as CSSProperties}
              onClick={() => !isEmpty && pick(key, choice)}
              onPointerEnter={() => setSeen(stays)}
              onPointerLeave={() => setSeen(null)}
              onFocus={() => setSeen(stays)}
            >
              <span>{choice}</span>
              <em>{isChosen ? labels.on : quiet ? '' : search.many(stays)}</em>
            </button>
          );
        })}
      </>
    );
  }

  /** From a list of filters to the choices of one. */
  function goTo(key: string) {
    setOpen(key);
    then(enter);
  }

  function message(): ReactNode {
    if (search.loading) {
      return (
        <>
          <h4>{labels.stillSearching}</h4>
          <div className="search-line-wait" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        </>
      );
    }
    if (quiet) {
      return (
        <>
          <h4>{search.error}</h4>
          <p>{labels.kept}</p>
          {props.onRetry && (
            <button type="button" className="search-line-main" onClick={props.onRetry}>
              {labels.again}
            </button>
          )}
        </>
      );
    }
    const thing = search.inWay();
    return (
      <>
        <h4>{labels.nothing}</h4>
        {search.isSearching && <p>{thing ? fill(labels.inWay, { what: thing.title, rows: search.many(thing.left) }) : labels.bothInWay}</p>}
        {thing && (
          <button
            type="button"
            className="search-line-main"
            onClick={() => {
              if (thing.key) search.takeOff(thing.key);
              else search.write('');
              then(focusField);
            }}
          >
            {fill(labels.takeOff, { what: thing.title })}
          </button>
        )}
        {search.isSearching && (
          <button type="button" className={thing ? 'search-line-main search-line-second' : 'search-line-main'} onClick={clear}>
            {labels.clear}
          </button>
        )}
      </>
    );
  }
}

const Sign = ({ path }: { path: string }) => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <path d={path} />
  </svg>
);
