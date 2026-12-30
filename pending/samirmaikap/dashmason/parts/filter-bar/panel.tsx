import { useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import type { Room } from './room';
import { useBeforePaint, walk } from './shared';
import type { Filter } from './shared';
import { box, boxOf, path, place, round } from './shapes';
import type { Fill } from './shapes';
import { Icon } from './words';

/** One answer among others. The arrow keys go through `values` and choose at once, Enter and a press choose and call `done`. */
export function answers(room: Room, key: string, values: { value: string | boolean }[], done?: () => void) {
  const choose = (value: string | boolean, patch: Partial<Filter> = {}) => {
    room.setActive(key);
    room.edit(key, typeof value === 'string' ? { value, ...patch } : { upTo: value, ...patch });
  };
  const find = (value: string | boolean) => `[data-answer="${CSS.escape(`${key} ${value}`)}"]`;
  return (value: string | boolean, checked: boolean) => ({
    role: 'radio' as const,
    'aria-checked': checked,
    'data-answer': `${key} ${value}`,
    onClick: () => {
      choose(value);
      if (done) done();
      else room.focus(find(value));
    },
    onKeyDown: (event: KeyboardEvent) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (step) {
        const next = values[(values.findIndex((each) => each.value === value) + step + values.length) % values.length];
        if (!next) return;
        choose(next.value);
        room.focus(find(next.value));
      } else if (event.key === 'Enter' || event.key === ' ') {
        choose(value);
        done?.();
      } else return;
      event.preventDefault();
    },
  });
}

/** The answers of a filter, with what is left with each. */
export function Choices({ room, name, done }: { room: Room; name: string; done?: () => void }) {
  const values = room.leftWith(name);
  const most = Math.max(1, ...values.map(({ count }) => count));
  const chosen = room.value.find(({ key }) => key === name)?.value;
  const answer = answers(room, name, values, done);
  const known = values.some(({ value }) => value === chosen);
  return (
    <div data-choices role="radiogroup" aria-label={room.what({ key: name, value: '' })}>
      {values.map(({ value, label = value, count }, i) => {
        const checked = value === chosen;
        return (
          <button key={value} type="button" {...answer(value, checked)} data-first={checked || undefined} tabIndex={checked || (!known && i === 0) ? 0 : -1} data-full={label} aria-label={`${label}, ${room.count(count)}`}>
            <span data-bar style={{ width: `${round((100 * count) / most)}%` }} />
            <span>{label}</span>
            <b>{room.print(count)}</b>
          </button>
        );
      })}
    </div>
  );
}

/** Over or up to, and the number to type. */
export function How({ room, name }: { room: Room; name: string }) {
  const [typed, setTyped] = useState<string>();
  const filter = room.value.find(({ key }) => key === name);
  if (!filter) return null;
  const sign = room.sign(name);
  const enter = () => {
    const to = typed === undefined ? undefined : room.read(typed);
    if (to !== undefined) room.edit(name, { value: to });
    setTyped(undefined);
  };
  return (
    <div data-how role="group" aria-label={room.what(filter)}>
      {[false, true].map((upTo) => (
        <button key={String(upTo)} type="button" aria-pressed={!filter.upTo === !upTo} onClick={() => room.edit(name, { upTo })}>{room.word(name, upTo)}</button>
      ))}
      <label>
        {sign?.first && sign.text}
        <input
          type="text"
          inputMode="decimal"
          aria-label={room.what(filter)}
          value={typed ?? room.print(Number(filter.value))}
          onChange={({ target }) => setTyped(target.value)}
          onBlur={enter}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            // The bar can stand in a form of yours, and Enter must not send that
            event.preventDefault();
            enter();
          }}
        />
        {sign && !sign.first && sign.text}
      </label>
    </div>
  );
}

export function Foot({ room, name }: { room: Room; name: string }) {
  const { labels } = room;
  const off = room.value.find(({ key }) => key === name)?.off;
  return (
    <div data-foot>
      <button type="button" data-button onClick={() => (off ? room.switchOn : room.switchOff)(name)}><Icon name="off" />{off ? labels.switchOn : labels.switchOff}</button>
      <button type="button" data-button onClick={() => room.takeOut(name)}><Icon name="cross" />{labels.takeOut}</button>
    </div>
  );
}

/** The rows as bars, the smallest first, and the edge between those that are left and those that are not. The edge can be pulled. */
export function drawAmounts(room: Room, filter: Pick<Filter, 'key' | 'value' | 'upTo'>, [x, y, w, h]: [number, number, number, number], [left, lost]: [Fill, Fill]) {
  const { key, upTo } = filter;
  const value = Number(filter.value);
  const numbers = room.entries.map(({ row }) => room.cell(row, key)).filter((each) => typeof each === 'number').sort((a, b) => a - b);
  // Many rows are twelve bars
  const bars = room.few ? numbers : Array.from({ length: 12 }, (_, i) => numbers[Math.floor(((i + 0.5) * numbers.length) / 12)] ?? 0);
  const below = numbers.filter((each) => each <= value).length;
  const step = w / Math.max(1, bars.length);
  const edge = (below / Math.max(1, numbers.length)) * bars.length;
  const gap = Math.min(5, step * 0.2);
  const least = Math.max(6, h * 0.1);
  const most = Math.max(...bars) || 1;
  const knob = { x: x + edge * step, y: y + h - Math.max(16, h * 0.46) };

  const pull = (to: number) => {
    // Rows with the same number go together
    const by = to > below ? 1 : -1;
    let at = to;
    while (at > 0 && at < numbers.length && numbers[at - 1] === numbers[at]) at += by;
    room.setActive(key);
    room.edit(key, { value: between(numbers, at) });
  };
  return {
    bars: bars.map((each, i) => {
      const tall = least + ((h - least) * Math.max(0, each)) / most;
      const stays = upTo ? i < edge - 0.01 : i >= edge - 0.01;
      return <path key={i} data-fill={stays ? left : lost} d={box(x + i * step + gap / 2, y + h - tall, step - gap, tall, Math.min(9, step * 0.3))} />;
    }),
    grip: (
      <g key="grip" data-grip>
        <path d={path`M${knob.x} ${y + h}V${knob.y}`} />
        <circle cx={round(knob.x)} cy={round(knob.y)} r="13" />
      </g>
    ),
    slider: (
      <input
        key={key}
        type="range"
        data-first
        min={0}
        max={numbers.length}
        value={below}
        aria-label={room.what(filter)}
        aria-valuetext={`${room.printValue(key, value)}, ${room.labels.found(room.print(upTo ? below : numbers.length - below), room.count(room.entries.length))}`}
        style={place(x - 14, y, w + 28, h)}
        onChange={({ target }) => pull(Number(target.value))}
      />
    ),
  };
}

/** The roundest number that has the first `count` of the numbers below it. One step of the slider is one row. */
function between(numbers: number[], count: number) {
  const [from, to] = [(count && numbers[count - 1]) || 0, numbers[count] ?? Infinity];
  for (const step of [500, 100, 50, 25, 20, 10, 5, 1, 0.5, 0.01]) {
    const value = Math.ceil(from / step - 1e-9) * step;
    if (value < to && (to < Infinity || step <= 100)) return round(value);
  }
  return from;
}

/** What a filter can be changed to, what can be added, the filters that stand together, or the name of a set. */
export function Panel({ room, amounts }: { room: Room; amounts: boolean }) {
  const { labels, panel } = room;
  const pop = usePlace(room);
  const around = (name: string, children: ReactNode, slim?: boolean) => (
    <div ref={pop} role="dialog" aria-label={name} data-slim={slim} onKeyDown={(event) => walk(event, '[data-list] button')}>{children}</div>
  );
  if (panel?.show === 'keep') return around(labels.keep, <Keep room={room} />);
  if (panel?.show === 'add') {
    return around(labels.add, (
      <div data-choices data-list>
        {room.unused.filter(({ key }) => panel.keys?.includes(key) ?? true).map(({ key, title }) => (
          <button key={key} type="button" data-add onClick={() => room.put(key)}><Icon name="plus" /><span>{title}</span></button>
        ))}
      </div>
    ), true);
  }
  if (panel?.show === 'more') {
    return around(labels.filters, (
      <div data-choices data-list>
        {room.on.filter(({ key }) => panel.keys.includes(key)).map((shown) => (
          <button key={shown.key} type="button" data-full={`${shown.what} ${shown.answer}`} onClick={() => room.press(shown)}>
            <span>{shown.what} <b>{shown.answer}</b></span>
          </button>
        ))}
      </div>
    ));
  }
  const key = panel?.show === 'filter' ? panel.key : '';
  const filter = room.value.find((each) => each.key === key);
  if (!filter) return null;
  const what = room.what(filter);
  if (room.isNumber(key)) {
    const bars = amounts && drawAmounts(room, filter, [14, 4, 272, 104], ['deep', 'pale']);
    return around(what, (
      <>
        <How room={room} name={key} />
        {bars && <div data-amounts><svg aria-hidden="true">{bars.bars}{bars.grip}</svg>{bars.slider}</div>}
        <Foot room={room} name={key} />
      </>
    ));
  }
  return around(what, (
    <>
      <p data-caption><span>{what}</span><span>{labels.leftWithEach}</span></p>
      <Choices room={room} name={key} done={room.close} />
      <Foot room={room} name={key} />
    </>
  ));
}

function Keep({ room }: { room: Room }) {
  const { labels, set } = room;
  const [name, setName] = useState(set?.name ?? '');
  return (
    <>
      <label data-title>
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
            room.keep(name);
          }}
        />
      </label>
      <p data-hint>{labels.newName}</p>
      <div data-foot><button type="button" data-button="main" onClick={() => room.keep(name)}>{labels.keep}</button></div>
    </>
  );
}

const EDGE = 12;
const NEAR = 8;

/** The panel stands under, beside or above what was pressed and always inside the card, which grows when it has to. */
function usePlace({ root, panel, at, width }: Room) {
  const pop = useRef<HTMLDivElement>(null);
  const spot = useRef<{ width: number; x: number; y: number }>(undefined);

  useBeforePaint(() => {
    const [card, element] = [root.current, pop.current];
    if (!card || !element || !panel) return;
    card.style.minHeight = '';
    const from = card.querySelector(
      { filter: `[data-stage] ${panel.show === 'filter' ? at(panel.key) : ''}`, more: '[data-others]', add: panel.show === 'add' && panel.keys ? '[data-stage] [data-opener=add]' : '[data-opener=add]', keep: '[data-opener=keep]' }[panel.show],
    );
    const [b, a] = [card.getBoundingClientRect(), boxOf(from ?? card)];
    const [w, h] = [element.offsetWidth, element.offsetHeight];
    const [x, y] = [a.left - b.left, a.top - b.top];
    const inside = (left: number) => Math.max(EDGE, Math.min(left, b.width - w - EDGE));
    const under = { x: inside(panel.show === 'add' || panel.show === 'keep' ? x + a.width - w : x), y: y + a.height + NEAR };
    const beside = Math.max(EDGE, Math.min(y, b.height - h - EDGE));
    const others = [{ x: x + a.width + NEAR, y: beside }, { x: x - w - NEAR, y: beside }, { x: inside(x), y: y - h - NEAR }];
    const fits = (to: typeof under) => to.x >= EDGE && to.x + w <= b.width - EDGE && to.y >= EDGE && to.y + h <= b.height - EDGE;
    // It stays where it is while the drawing moves under it
    if (spot.current?.width !== width) {
      const low = under.y + h + EDGE - b.height;
      spot.current = { width, ...((low > 130 && others.find(fits)) || under) };
    }
    element.style.left = `${spot.current.x}px`;
    element.style.top = `${spot.current.y}px`;
    const bottom = spot.current.y + h + EDGE;
    if (bottom > b.height) card.style.minHeight = `${bottom}px`;
    return () => {
      card.style.minHeight = '';
    };
  });
  return pop;
}
