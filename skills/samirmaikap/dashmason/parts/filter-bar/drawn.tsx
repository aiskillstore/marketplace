import { useEffect, useId, useState } from 'react';
import type { FocusEvent, KeyboardEvent, PointerEvent as Pointer, ReactNode, SyntheticEvent } from 'react';
import { Panel } from './panel';
import { sentence, useRoom } from './room';
import type { Room } from './room';
import { boxOf } from './shapes';
import { useFilterBar } from './shared';
import type { Bar, FilterBarProps, Shown } from './shared';
import { Icon, Rows } from './words';
import './drawn.css';

export type Design = {
  /** The class name of the design. */
  look: string;
  large: (room: Room) => ReactNode;
  small: (room: Room) => ReactNode;
  /** The drawing itself shows what is switched off, what can be added, and the amounts. */
  complete?: boolean;
  /** Opens a filter inside the drawing, and not in a panel. */
  inside?: string;
};

/** Dial, Overlap, Stream, Fuse, Views, Shelf and Nest: the words, the panel, the keys, and the drawing of the design. */
export function DrawnBar<Row extends object>({ look, large, small, complete = false, inside, ...props }: Design & FilterBarProps<Row>) {
  const bar = useFilterBar(props);
  const { root, open, panel, active } = bar;
  const { width, measure } = useRoom(root);
  const id = useId();
  const narrow = width < 800;
  // A bar that was opened from its one line goes back to it on a press beside it
  const [grown, setGrown] = useState(false);
  const { tip, tips } = useTip(root, measure);

  const show = (key: string) => {
    if (!inside) return bar.show(key);
    bar.setActive(key);
    bar.focus(`${inside} [data-first]`, inside);
  };
  const enlarge = (to: boolean) => {
    setGrown(to);
    bar.setOpen(to);
  };
  const grow = () => {
    enlarge(true);
    bar.focus('[data-small]');
  };
  const shrink = () => {
    enlarge(false);
    bar.setPanel(undefined);
    bar.focus('[data-open]');
  };
  const room: Room = {
    ...bar,
    width,
    narrow,
    id,
    measure,
    few: bar.entries.length <= 24,
    enlarge: grow,
    press: ({ key, list }) => {
      if (list && !open) return grow();
      if (panel?.show === (list ? 'more' : 'filter') && (list || (panel.show === 'filter' && panel.key === key))) return bar.close();
      if (!list) {
        if (!open) enlarge(true);
        return show(key);
      }
      bar.setPanel({ show: 'more', keys: list.map((each) => each.key) });
      bar.focus('[role=dialog] button');
    },
    put: (key) => {
      bar.add(key);
      show(key);
    },
    pressAdd: (keys) => {
      if (panel?.show === 'add') return bar.close();
      bar.setPanel({ show: 'add', keys });
      bar.focus('[role=dialog] button');
    },
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const { key, target } = event;
    const own = target instanceof Element ? target.getAttribute('data-filter') : null;
    if (key === 'Escape') {
      if (panel) bar.close();
      else if (inside && active && open) {
        bar.setActive(undefined);
        bar.focus(bar.at(active));
      } else if (open) shrink();
      else return;
    } else if ((key === 'Delete' || key === 'Backspace') && own !== null && open) bar.takeOut(own);
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    if (!panel && !(grown && open)) return;
    const away = ({ target }: PointerEvent) => {
      if (!(target instanceof Element)) return;
      const within = root.current?.contains(target);
      if (panel && !target.closest('[role=dialog]') && !(within && target.closest('[data-filter], [data-others], [data-opener]'))) bar.setPanel(undefined);
      if (grown && open && !within) enlarge(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  });

  return (
    <section
      ref={root}
      className={`filter-bar-drawn ${look}`}
      aria-label={bar.label}
      data-line={!open || undefined}
      data-narrow={narrow || undefined}
      onKeyDown={onKeyDown}
      {...tips}
    >
      {open ? (
        <>
          <Head room={room} complete={complete} shrink={shrink} />
          {large(room)}
        </>
      ) : (
        <>
          {small(room)}
          <Rows room={room} />
        </>
      )}
      <ul data-hidden aria-label={bar.labels.filters}>
        {bar.on.map((shown) => <li key={shown.key}>{fact(room, shown)}</li>)}
      </ul>
      {open && panel && !(inside && panel.show === 'filter') && <Panel key={panel.show === 'filter' ? `filter ${panel.key}` : panel.show} room={room} amounts={!complete} />}
      {tip}
      <p data-hidden role="status">{bar.news}</p>
    </section>
  );
}

/** The same as the drawing says, for a screen reader. */
function fact(room: Room, shown: Shown) {
  const { lost } = shown;
  if (!lost.length) return `${sentence(room, shown)}.`;
  return `${sentence(room, shown)}. ${room.labels.stops(room.print(lost.length), room.few ? lost.map(({ name }) => name).join(', ') : '')}`;
}

function Head({ room, complete, shrink }: { room: Room; complete: boolean; shrink: () => void }) {
  const { labels, sets, set, selected, changed, panel, off, unused } = room;
  const keep = () => {
    if (panel?.show === 'keep') return room.close();
    room.setPanel({ show: 'keep' });
    room.focus('[role=dialog] input');
  };
  return (
    <header>
      <h3>{room.title}</h3>
      {sets.length > 0 && (
        <div data-sets role="group" aria-label={labels.sets}>
          {sets.map((each) => (
            <button key={each.name} type="button" data-set aria-pressed={each.name === selected} data-full={each.name} onClick={() => room.choose(each)}>
              <span>{each.name}</span>
              {each.name === selected && changed && <> <i>{labels.changed}</i></>}
            </button>
          ))}
        </div>
      )}
      {changed && (
        <div data-changed>
          <button type="button" data-button="main" data-opener="keep" aria-haspopup="dialog" aria-expanded={panel?.show === 'keep'} onClick={keep}>{labels.keep}</button>
          {set && <button type="button" data-button onClick={room.back}>{labels.back}</button>}
        </div>
      )}
      <div data-end>
        {!complete && off.map(({ key, what, answer }) => (
          <span key={key} data-off>
            <button type="button" data-filter={key} aria-label={`${what} ${answer}. ${labels.off}. ${labels.switchOn}`} data-full={`${what} ${answer}`} onClick={() => room.switchOn(key)}>
              <span>{what} {answer}</span> <em>{labels.off}</em>
            </button>
            <button type="button" data-out aria-label={`${labels.takeOut}: ${what} ${answer}`} onClick={() => room.takeOut(key)}><Icon name="cross" /></button>
          </span>
        ))}
        {!complete && unused.length > 0 && (
          <button type="button" data-button data-opener="add" aria-haspopup="dialog" aria-expanded={panel?.show === 'add' && !panel.keys} onClick={() => room.pressAdd()}><Icon name="plus" />{labels.add}</button>
        )}
        <button type="button" data-button="round" data-small aria-label={labels.small} data-tip={labels.small} onClick={shrink}><Icon name="up" /></button>
      </div>
    </header>
  );
}

const isCut = (element: Element) =>
  [element, ...element.querySelectorAll('span, i, b')].some((each) => (each.scrollWidth > each.clientWidth + 1 || each.scrollHeight > each.clientHeight + 2) && getComputedStyle(each).overflow === 'hidden');

/** Shows what a small shape is, and the whole of a text that was cut. */
function useTip(root: Bar['root'], measure: Room['measure']) {
  const [tip, setTip] = useState<{ text: string; left: number; top: number }>();
  const show = ({ target }: SyntheticEvent) => {
    const from = target instanceof Element ? target.closest('[data-tip], [data-full]') : null;
    const card = root.current?.getBoundingClientRect();
    const text = from?.getAttribute('data-tip') ?? (from && isCut(from) ? from.getAttribute('data-full') : null);
    if (!from || !card || !text) return setTip(undefined);
    const box = boxOf(from);
    const [top, half] = [box.top - card.top, measure(text, 14, 600) / 2 + 11];
    setTip({ text, left: Math.max(8, Math.min(box.left - card.left + box.width / 2 - half, card.width - 2 * half - 8)), top: top < 42 ? box.bottom - card.top + 6 : top - 38 });
  };
  const hide = () => setTip(undefined);
  return {
    tips: {
      onPointerOver: (event: Pointer) => show(event),
      onPointerLeave: hide,
      onFocus: (event: FocusEvent) => event.target.matches(':focus-visible') && show(event),
      onBlur: hide,
    },
    tip: tip && (
      <div data-tooltip aria-hidden="true" style={{ left: tip.left, top: tip.top }}>{tip.text}</div>
    ),
  };
}
