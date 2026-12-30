import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { initials, useBeforePaint, useFilterBar, walk } from './shared';
import type { Bar, Entry, FilterBarProps, Shown } from './shared';
import './everyday.css';

const ICONS = {
  tag: 'M4 4h8l8 8-8 8-8-8zM8.5 8.5v.01',
  tick: 'M5 12.5l4.5 4.5L19 7.5',
  bad: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0',
  close: 'M7 7l10 10M17 7L7 17',
  plus: 'M5 12h14M12 5v14',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M15.5 15.5L20 20',
  pause: 'M9 6v12M15 6v12',
};
const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>
);
const Round = ({ children }: { children: ReactNode }) => <i data-icon aria-hidden="true">{children}</i>;

/** Soft, Sheet and Two-tone have the same markup. Only their style differs. */
export function EverydayFilters<Row extends object>({ look, ...props }: FilterBarProps<Row> & { look: string }) {
  const bar = useFilterBar(props);
  const { labels, left, entries, sum, sets, selected, changed, panel, unused, value, on, off, print } = bar;
  const filters = value.flatMap(({ key }) => [...on, ...off].find((shown) => shown.key === key) ?? []);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const { key, target } = event;
    if (key === 'Escape' && panel) bar.close();
    else if ((key === 'Delete' || key === 'Backspace') && target instanceof HTMLElement && target.dataset.filter !== undefined) bar.takeOut(target.dataset.filter);
    else return;
    event.preventDefault();
  };
  const opener = (show: 'add' | 'keep') => ({
    type: 'button' as const,
    'data-opener': show,
    'aria-haspopup': 'dialog' as const,
    'aria-expanded': panel?.show === show,
    onClick: () => {
      if (panel?.show === show) return bar.close();
      bar.setPanel({ show });
      bar.focus('[role=dialog] input', '[role=dialog] button');
    },
  });

  return (
    <section ref={bar.root} className={`filter-bar-everyday ${look}`} aria-label={bar.label} onKeyDown={onKeyDown}>
      <header>
        <h3>{bar.title}</h3>
        <p>
          <b>{print(left.length)}</b> {labels.of(print(entries.length))}
          {sum && left.length > 0 && <span>{sum}</span>}
        </p>
      </header>
      <div data-sheet>
        {sets.length > 0 && (
          <div data-sets role="group" aria-label={labels.sets} onKeyDown={(event) => walk(event)}>
            {sets.map((set) => (
              <button key={set.name} type="button" data-set aria-pressed={set.name === selected} title={long(set.name, 20)} onClick={() => bar.choose(set)}>
                <span data-cut>{set.name}</span>
                {set.name === selected && changed && <i>, {labels.changed}</i>}
              </button>
            ))}
          </div>
        )}
        <div data-bar>
          {filters.length > 0 && (
            <ul aria-label={labels.filters}>
              {filters.map((shown) => <Sentence key={shown.key} bar={bar} shown={shown} />)}
            </ul>
          )}
          {unused.length > 0 && (
            <button {...opener('add')}>
              <Round><Icon name="plus" /></Round>
              <span>{labels.add}</span>
            </button>
          )}
          {changed && (
            <div data-changed>
              <button {...opener('keep')} data-link>{labels.keep}</button>
              {bar.set && <button type="button" data-link onClick={bar.back}>{labels.back}</button>}
            </div>
          )}
          {panel && <Panel key={panel.show === 'filter' ? `filter ${panel.key}` : panel.show} bar={bar} />}
        </div>
        <Results bar={bar} />
      </div>
      <p role="status">{bar.news}</p>
    </section>
  );
}

const long = (text: string, letters: number) => (text.length > letters ? text : undefined);

/** One filter: what it is about, what was chosen, and the cross that takes it out. */
function Sentence({ bar, shown }: { bar: Bar; shown: Shown }) {
  const { labels, panel } = bar;
  const { key, what, answer, state } = shown;
  const open = panel?.show === 'filter' && panel.key === key;
  const more = { on: '', now: '', off: `, ${labels.off}`, bad: `, ${labels.blocks}` }[state];

  return (
    <li data-state={state === 'now' ? 'on' : state} data-open={open || undefined}>
      <button
        type="button"
        data-filter={key}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${what} ${answer}${more}`}
        title={long(`${what} ${answer}`, 20)}
        onClick={() => (open ? bar.close() : bar.show(key))}
      >
        <Round>{state === 'bad' ? <Icon name="bad" /> : (bar.find(key)?.icon ?? <Icon name="tag" />)}</Round>
        <span>{what}</span>
        <b>
          <span data-cut>{answer}</span>
          {state === 'off' && <i>{labels.off}</i>}
        </b>
      </button>
      <button type="button" data-out aria-label={`${labels.takeOut}: ${what} ${answer}`} onClick={() => bar.takeOut(key)}>
        <Icon name="close" />
      </button>
    </li>
  );
}

const FEW = 5;

function Results({ bar }: { bar: Bar }) {
  const { labels, left, entries, worst, print } = bar;
  const [all, setAll] = useState(false);

  if (!left.length) {
    const free = () => (worst ? bar.switchOff(worst.key) : bar.takeAllOut());
    return (
      <div data-none>
        <Round><Icon name="search" /></Round>
        <div>
          <p>{labels.none}</p>
          {entries.length > 0 && (
            <>
              <p>{worst ? labels.inTheWay(`${worst.what} ${worst.answer}`, bar.count(worst.back)) : labels.clash}</p>
              <button type="button" data-main onClick={free}>
                <Round><Icon name={worst ? 'pause' : 'close'} /></Round>
                <span>{worst ? labels.switchOff : labels.takeAllOut}</span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  }
  return (
    <div data-results>
      <ul>{left.slice(0, all ? undefined : FEW).map((entry) => <Line key={entry.key} bar={bar} entry={entry} />)}</ul>
      {left.length > FEW && (
        <button type="button" data-link onClick={() => setAll(!all)}>{all ? labels.showLess : labels.showMore(print(left.length - FEW))}</button>
      )}
    </div>
  );
}

function Line({ bar, entry: { name, id, note, status, icon, amount } }: { bar: Bar; entry: Entry }) {
  const about = [id, note].filter(Boolean).join(' · ');
  return (
    <li>
      <Round>{icon ?? initials(name)}</Round>
      <div>
        <p>
          <b title={name}>{name}</b>
          <small title={about}>{about}</small>
        </p>
        {status && <span>{status}</span>}
        {amount !== undefined && <b>{bar.money(amount)}</b>}
      </div>
    </li>
  );
}

/** What a filter can be changed to, the filters that can be added, or the name of a set. It hangs under what opened it. */
function Panel({ bar }: { bar: Bar }) {
  const { labels, panel } = bar;
  const pop = useRef<HTMLDivElement>(null);
  const opener = () => bar.root.current?.querySelector(panel?.show === 'filter' ? bar.at(panel.key) : `[data-opener=${panel?.show}]`);

  // It moves with its opener, which grows and shrinks with the answer
  useBeforePaint(() => {
    const element = pop.current;
    const place = element?.parentElement;
    if (!element || !place) return;
    const move = () => {
      const from = opener();
      if (!from) return;
      const [a, b] = [(from.closest('li') ?? from).getBoundingClientRect(), place.getBoundingClientRect()];
      element.style.left = `${Math.max(0, Math.min(a.left - b.left, b.width - element.offsetWidth))}px`;
      element.style.top = `${a.bottom - b.top + 6}px`;
    };
    move();
    const observer = new ResizeObserver(move);
    observer.observe(place);
    return () => observer.disconnect();
  });
  const outside = (target: EventTarget | null) => target instanceof Node && !pop.current?.contains(target) && !opener()?.contains(target);
  useEffect(() => {
    const press = ({ target }: PointerEvent) => outside(target) && bar.setPanel(undefined);
    document.addEventListener('pointerdown', press);
    return () => document.removeEventListener('pointerdown', press);
  });

  const around = (name: string, children: ReactNode) => (
    <div ref={pop} role="dialog" aria-label={name} onKeyDown={(event) => walk(event, '[data-row]')} onBlur={({ relatedTarget }) => outside(relatedTarget) && bar.setPanel(undefined)}>
      {children}
    </div>
  );
  if (panel?.show === 'add') {
    return around(labels.add, (
      <>
        <p>{labels.add}</p>
        {bar.unused.map(({ key, title, icon }) => (
          <button key={key} type="button" data-row data-add onClick={() => { bar.add(key); bar.show(key); }}>
            <Round>{icon ?? <Icon name="tag" />}</Round>
            <span>{title}</span>
          </button>
        ))}
      </>
    ));
  }
  if (panel?.show === 'keep') return around(labels.keep, <Keep bar={bar} />);

  const key = panel?.show === 'filter' ? panel.key : '';
  const filter = bar.value.find((each) => each.key === key);
  const field = bar.find(key);
  if (!filter || !field) return null;
  const foot = (
    <p data-foot>
      <button type="button" data-link onClick={() => (filter.off ? bar.switchOn : bar.switchOff)(key)}>{filter.off ? labels.switchOn : labels.switchOff}</button>
      <button type="button" data-link onClick={() => bar.takeOut(key)}>{labels.takeOut}</button>
    </p>
  );
  if (typeof filter.value === 'number') return around(field.title, <><Amount bar={bar} name={key} />{foot}</>);
  return around(field.title, (
    <>
      <p>{bar.what(filter)}</p>
      {bar.leftWith(key).map(({ value, label = value, icon, count }) => {
        const mine = value === filter.value;
        return (
          <button key={value} type="button" data-row aria-pressed={mine} onClick={() => { bar.edit(key, { value, off: false }); bar.close(); }}>
            <Round>{mine ? <Icon name="tick" /> : (icon ?? field.icon ?? <Icon name="tag" />)}</Round>
            <span>{label}<em>{count ? bar.count(count) : labels.zero}</em></span>
          </button>
        );
      })}
      {foot}
    </>
  ));
}

/** Over or up to a number. It can be typed or pulled, and the panel stays open. */
function Amount({ bar, name }: { bar: Bar; name: string }) {
  const [typed, setTyped] = useState<string>();
  const filter = bar.value.find(({ key }) => key === name);
  if (!filter) return null;
  const value = Number(filter.value);
  const numbers = bar.entries.map(({ row }) => Number(bar.cell(row, name)) || 0);
  const top = Math.max(1, ...numbers);
  // About sixty steps, each a round number
  const step = Math.max(numbers.every(Number.isInteger) && bar.find(name)?.type === 'number' ? 1 : 0.01, 10 ** Math.floor(Math.log10(top / 50)));
  const most = Math.ceil(top / step) * step;
  const sign = bar.sign(name);
  const set = (to: number) => bar.edit(name, { value: to, off: false });

  return (
    <div data-own>
      <p>{bar.find(name)?.title}</p>
      <div data-how>
        <span>
          {[false, true].map((upTo) => (
            <button key={String(upTo)} type="button" aria-pressed={!filter.upTo === !upTo} onClick={() => bar.edit(name, { upTo, off: false })}>{bar.word(name, upTo)}</button>
          ))}
        </span>
        <label>
          {sign?.first && sign.text}
          <input
            type="text"
            inputMode="decimal"
            data-first
            aria-label={bar.what(filter)}
            value={typed ?? bar.print(value)}
            onChange={({ target }) => {
              setTyped(target.value);
              set(bar.read(target.value) ?? 0);
            }}
            onFocus={({ target }) => target.select()}
            onBlur={() => setTyped(undefined)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              // The bar can stand in a form of yours, and Enter must not send that
              event.preventDefault();
              bar.close();
            }}
          />
          {sign && !sign.first && sign.text}
        </label>
      </div>
      <input
        type="range"
        min={0}
        max={most}
        step={step}
        value={value}
        aria-label={bar.what(filter)}
        aria-valuetext={`${bar.printValue(name, value)}, ${bar.count(bar.left.length)}`}
        style={{ '--at': Math.min(1, value / most) } as CSSProperties}
        onChange={({ target }) => set(Number(target.value))}
      />
    </div>
  );
}

function Keep({ bar }: { bar: Bar }) {
  const { labels } = bar;
  const [name, setName] = useState(bar.set?.name ?? '');
  return (
    <div data-own>
      <label data-name>
        <span>{labels.name}</span>
        <input
          type="text"
          maxLength={40}
          value={name}
          onChange={({ target }) => setName(target.value)}
          onFocus={({ target }) => target.select()}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            bar.keep(name);
          }}
        />
      </label>
      <p>{labels.newName}</p>
      <button type="button" data-main onClick={() => bar.keep(name)}>
        <Round><Icon name="tick" /></Round>
        <span>{labels.keep}</span>
      </button>
    </div>
  );
}
