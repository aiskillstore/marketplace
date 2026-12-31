'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { fill, fitHint, Hidden, Marked, useBeforePaint, useSearch } from './shared';
import type { SearchProps } from './shared';
import './card.css';

/** So many rows stand there before you ask for more. */
const FIRST = 6;

/** The card that Soft, Sheet and Two-tone share. The stylesheet of a design gives it its shape. */
export function SearchCard<Row>({ look, ...props }: SearchProps<Row> & { look: string }) {
  const { title, rows, placeholder, name } = props;
  const search = useSearch(props);
  const { labels, value, on, open, found, quiet, setOpen, then, columns } = search;
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  /** The filter whose button opened the panel. Otherwise it was the button that adds one. */
  const [from, setFrom] = useState(open);
  /** Everything is shown for this search. A new one begins with the first rows again. */
  const [full, setFull] = useState('');
  const now = JSON.stringify([value, search.filters]);
  const shown = full === now ? found : found.slice(0, FIRST);

  const naming = columns.find(({ key }) => key === search.nameKey);
  const beside = columns.filter((column) => column.search && column !== naming);
  const status = columns.find(({ type }) => type === 'status');
  const amount = columns.find(({ type }) => type === 'money') ?? columns.find(({ type }) => type === 'number');
  const hints = [placeholder ?? []].flat();

  const all = (query: string) => [...(root.current?.querySelectorAll<HTMLElement>(query) ?? [])];
  const opener = () => {
    const buttons = all('[data-opens]');
    return buttons.find(({ dataset }) => dataset.opens === from) ?? buttons.at(-1);
  };
  const focusField = () => field.current?.focus();

  useBeforePaint(() => {
    const place = () => {
      if (field.current) fitHint(field.current, hints);
      const panel = all('[data-panel]')[0];
      const button = opener()?.closest<HTMLElement>('[data-place]');
      if (!panel || !button) return;
      const room = panel.parentElement!.clientWidth - panel.offsetWidth;
      panel.style.left = `${Math.max(0, Math.min(button.offsetLeft, room))}px`;
      panel.style.top = `${button.offsetTop + button.offsetHeight + 8}px`;
    };
    place();
    document.fonts.ready.then(place);
    const observer = new ResizeObserver(place);
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  });

  useEffect(() => {
    if (open === null) return;
    const outside = ({ target }: Event) => {
      if (!all('[data-panel]')[0]?.contains(target as Node) && !opener()?.contains(target as Node)) setOpen(null);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  });

  const shut = () => {
    setOpen(null);
    then(() => opener()?.focus());
  };
  const goTo = (place: string) => {
    setOpen(place);
    then(() => {
      const items = all('[data-panel] button');
      (items.find((item) => item.ariaPressed === 'true') ?? items.find((item) => !item.matches('[data-back], [aria-disabled=true]')) ?? items[0])?.focus();
    });
  };
  const press = (place: string) => (event: MouseEvent) => {
    if (open !== null && opener() === event.currentTarget) return shut();
    setFrom(place);
    goTo(place);
  };
  const wipe = () => {
    search.write('');
    then(focusField);
  };
  const clear = () => {
    search.clear();
    then(focusField);
  };
  // The focus goes to the next filter, then to the one before, then to the field
  const takeOff = (key: string) => {
    const index = on.findIndex(({ column }) => column.key === key);
    search.takeOff(key);
    setOpen(null);
    then(() => {
      const buttons = all('[data-off]');
      (buttons[Math.min(index, buttons.length - 1)] ?? field.current)?.focus();
    });
  };

  const pressKey = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    const inField = target === field.current;
    const lines = all('[data-row]');
    const isLine = lines.includes(target);
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    let move: (() => void) | undefined;
    if (event.key === 'Escape') move = open !== null ? shut : isLine ? focusField : inField && value ? wipe : undefined;
    else if (inField) move = step === 1 && lines[0] ? () => lines[0]!.focus() : undefined;
    else if (step === -1 && target === lines[0]) move = focusField;
    else {
      const items = isLine ? lines : all('[data-panel] button');
      const at = items.indexOf(target);
      const to = step ? at + step : { Home: 0, End: -1 }[event.key];
      if (at >= 0 && to !== undefined) move = () => items.at(to % items.length)?.focus();
    }
    if (!move) return;
    event.preventDefault();
    move();
  };

  const opens = (place: string) => ({
    'data-opens': place,
    'aria-haspopup': 'dialog' as const,
    'aria-expanded': open !== null && (place === '#add' ? !on.some(({ column }) => column.key === from) : place === from),
    onClick: press(place),
  });

  return (
    <section className={`search-card ${look}`} aria-label={title}>
      <div ref={root} className="search-card-box" onKeyDown={pressKey}>
        <div className="search-card-head">
          <h3>{title}</h3>
          <p>{countOf()}</p>
        </div>
        <div className="search-card-all">
          <label className="search-card-field" data-full={!!value || undefined}>
            <Icon>
              <Sign path={LENS} />
            </Icon>
            <span className="search-card-label">{search.label}</span>
            <span className="search-card-input">
              <input ref={field} name={name} type="text" role="searchbox" enterKeyHint="search" autoComplete="off" spellCheck={false} placeholder={hints[0]} value={value} onChange={({ target }) => search.write(target.value)} />
              {value && (
                <button
                  type="button"
                  className="search-card-cross"
                  aria-label={labels.wipe}
                  onClick={(event) => {
                    event.preventDefault(); // the label would press the field
                    wipe();
                  }}
                >
                  <Sign path={CROSS} />
                </button>
              )}
            </span>
          </label>
          {(search.filterable.length > 0 || search.isSearching) && (
            <div className="search-card-bar">
              {on.length > 0 && (
                <ul aria-label={labels.areOn}>
                  {on.map(({ column, name: choice }) => (
                    <li key={column.key} className="search-card-chip" data-place="">
                      <button type="button" className="search-card-chosen" {...opens(column.key)}>
                        {column.icon && <Icon>{column.icon}</Icon>}
                        <span className="search-card-about">{column.title}</span>
                        <b title={choice}>{choice}</b>
                      </button>
                      <button type="button" className="search-card-cross" data-off aria-label={fill(labels.takeOff, { what: `${column.title}: ${choice}` })} onClick={() => takeOff(column.key)}>
                        <Sign path={CROSS} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {search.filterable.length > 0 && (
                <button type="button" className="search-card-add" data-place="" {...opens('#add')}>
                  <Icon>
                    <Sign path="M5 12h14M12 5v14" />
                  </Icon>
                  <span>{labels.add}</span>
                </button>
              )}
              {on.length > 0 && (
                <button type="button" className="search-card-link" onClick={clear}>
                  {labels.clear}
                </button>
              )}
              {open !== null && (
                <div
                  className="search-card-panel"
                  role="dialog"
                  data-panel
                  aria-label={search.filterable.find(({ key }) => key === open)?.title ?? labels.filterBy}
                  onBlur={({ currentTarget, relatedTarget }) => relatedTarget && !currentTarget.contains(relatedTarget) && !opener()?.contains(relatedTarget) && setOpen(null)}
                >
                  {panel()}
                </div>
              )}
            </div>
          )}
          {shown.length ? (
            <div className="search-card-rows">
              {shown.map((row) => {
                const key = search.keyOf(row);
                const word = status && search.print(row, status);
                const icon = status && search.choicesOf(status.key).find((choice) => choice.name === word)?.icon;
                const main = naming ? search.print(row, naming) : key;
                return (
                  <button key={key} type="button" className="search-card-row" data-row aria-current={search.selected === key || undefined} onClick={() => search.select(search.selected === key ? null : key)}>
                    {icon && <Icon>{icon}</Icon>}
                    <span className="search-card-text">
                      <span className="search-card-name">
                        <b title={main}>
                          <Marked text={main} words={naming?.search ? search.words : []} />
                        </b>
                        {beside.length > 0 && (
                          <small title={beside.map((column) => search.print(row, column)).join(' · ')}>
                            {beside.map((column, index) => (
                              <Fragment key={column.key}>
                                {index > 0 && ' · '}
                                <Marked text={search.print(row, column)} words={search.words} />
                              </Fragment>
                            ))}
                          </small>
                        )}
                      </span>
                      {word && <span className="search-card-status">{word}</span>}
                      {amount && <b className="search-card-amount">{search.print(row, amount)}</b>}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            message()
          )}
          {shown.length < found.length && (
            <button
              type="button"
              className="search-card-link search-card-more"
              onClick={() => {
                setFull(now);
                then(() => all('[data-row]')[FIRST]?.focus());
              }}
            >
              {fill(labels.more, { count: search.count(found.length - shown.length) })}
            </button>
          )}
        </div>
        <p className="search-card-hidden" role="status">
          {search.said}
        </p>
        <Hidden name={name} filters={search.filters} />
      </div>
    </section>
  );

  /** "3 of 12", with the first number large. */
  function countOf() {
    if (quiet) return search.loading ? labels.searching : labels.notLoaded;
    const count = search.count(found.length);
    const text = fill(labels.of, { count, all: search.count(rows.length) });
    const at = text.indexOf(count);
    return (
      <>
        {text.slice(0, at)}
        <b>{count}</b>
        {text.slice(at + count.length)}
      </>
    );
  }

  function panel() {
    const column = search.filterable.find(({ key }) => key === open);
    if (!column) {
      return (
        <>
          <p>{labels.filterBy}</p>
          {search.filterable.map(({ key, title: heading, icon }) => (
            <PanelLine key={key} icon={icon} text={heading} end={<em>{search.filters[key]}</em>} sign="M9 6l6 6-6 6" onClick={() => goTo(key)} />
          ))}
        </>
      );
    }
    const { key, title: heading, icon } = column;
    return (
      <>
        <PanelLine isBack icon={<Sign path="M15 6l-6 6 6 6" />} text={heading} end={<span className="search-card-hidden">, {labels.back}</span>} onClick={() => goTo('#add')} />
        {search.choicesOf(key).map((choice) => {
          const left = search.leaves(key, choice.name);
          const isChosen = search.filters[key] === choice.name;
          const isEmpty = !left && !isChosen && !quiet;
          return (
            <PanelLine
              key={choice.name}
              icon={isChosen ? <Sign path="M5 12.5l4.5 4.5L19 7.5" /> : (choice.icon ?? icon)}
              text={choice.name}
              end={<em>{quiet ? '' : search.many(left)}</em>}
              isChosen={isChosen}
              isEmpty={isEmpty}
              onClick={() => {
                if (isEmpty) return;
                if (isChosen) return shut();
                search.pick(key, choice.name);
                then(() => opener()?.focus());
              }}
            />
          );
        })}
      </>
    );
  }

  function message() {
    if (search.loading) return <Message icon={LENS} title={labels.stillSearching} />;
    if (quiet) {
      return (
        <Message isBad icon="M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0" title={search.error!} text={labels.kept}>
          {props.onRetry && <Main icon="M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6" text={labels.again} onClick={props.onRetry} />}
        </Message>
      );
    }
    if (!search.isSearching) return <Message icon={LENS} title={labels.nothing} />;
    const thing = search.inWay();
    if (!thing) {
      return (
        <Message icon={LENS} title={labels.nothing} text={labels.bothInWay}>
          <Main icon={CROSS} text={labels.clear} onClick={clear} />
        </Message>
      );
    }
    return (
      <Message icon={LENS} title={labels.nothing} text={fill(labels.inWay, { what: thing.title, rows: search.many(thing.left) })}>
        <Main icon={CROSS} text={fill(labels.takeOff, { what: thing.name })} onClick={() => (thing.key ? takeOff(thing.key) : wipe())} />
      </Message>
    );
  }
}

type PanelLineProps = { icon?: ReactNode; text: string; end: ReactNode; sign?: string; isBack?: boolean; isChosen?: boolean; isEmpty?: boolean; onClick: () => void };

function PanelLine({ icon, text, end, sign, isBack, isChosen, isEmpty, onClick }: PanelLineProps) {
  return (
    <button type="button" className="search-card-line" data-back={isBack || undefined} aria-pressed={isChosen} aria-disabled={isEmpty} onClick={onClick}>
      {icon && <Icon>{icon}</Icon>}
      <span className="search-card-choice">
        <span>{text}</span>
        {end}
        {sign && <Sign path={sign} />}
      </span>
    </button>
  );
}

function Message({ icon, title, text, isBad, children }: { icon: string; title: string; text?: string; isBad?: boolean; children?: ReactNode }) {
  return (
    <div className="search-card-message" data-bad={isBad || undefined}>
      <Icon>
        <Sign path={icon} />
      </Icon>
      <div>
        <h4>{title}</h4>
        {text && <p>{text}</p>}
        {children}
      </div>
    </div>
  );
}

const Main = ({ icon, text, onClick }: { icon: string; text: string; onClick: () => void }) => (
  <button type="button" className="search-card-main" onClick={onClick}>
    <Icon>
      <Sign path={icon} />
    </Icon>
    <span>{text}</span>
  </button>
);

const Icon = ({ children }: { children: ReactNode }) => (
  <span className="search-card-icon" aria-hidden="true">
    {children}
  </span>
);

const LENS = 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M15.5 15.5L20 20';
const CROSS = 'M7 7l10 10M17 7L7 17';

const Sign = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);
