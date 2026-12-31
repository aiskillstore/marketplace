import type { CSSProperties, ReactNode } from 'react';
import { sentence } from './room';
import type { Room } from './room';
import { initials } from './shared';
import type { Entry, Shown } from './shared';
import { FILL } from './shapes';
import type { Ink, Lay } from './shapes';

const ICONS = {
  down: 'M4 6l4 4 4-4',
  up: 'M4 10l4-4 4 4',
  plus: 'M8 2.5v11M2.5 8h11',
  cross: 'M4 4l8 8M12 4l-8 8',
  off: 'M8 2.5v5M4.6 4.6a4.8 4.8 0 1 0 6.8 0',
};
export const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg data-icon width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d={ICONS[name]} /></svg>
);

/** A filter is a button wherever it is drawn. A press opens what it can be changed to. */
export function FilterButton({ room, shown, at, ink = FILL[shown.state], lay = 'row', pad, gap, round: circle, children }: {
  room: Room;
  shown: Shown;
  at: CSSProperties;
  ink?: Ink;
  lay?: Lay;
  pad?: number | string;
  gap?: number;
  round?: boolean;
  children?: ReactNode;
}) {
  const { key, list, what, answer } = shown;
  const { panel } = room;
  return (
    <button
      type="button"
      {...(list ? { 'data-others': true } : { 'data-filter': key })}
      data-ink={ink}
      data-lay={lay}
      data-round={circle}
      style={{ ...at, padding: pad, gap }}
      aria-haspopup="dialog"
      aria-expanded={list ? panel?.show === 'more' : panel?.show === 'filter' && panel.key === key}
      aria-label={sentence(room, shown)}
      data-full={`${what} ${answer}`}
      onClick={() => room.press(shown)}
    >
      {children}
    </button>
  );
}

/** "Add filter" inside a drawing. `keys` are the filters that are not in it yet. */
export const AddButton = ({ room, keys, at, lay = 'center', pad, gap, round: circle, children }: {
  room: Room;
  keys: string[];
  at: CSSProperties;
  lay?: Lay;
  pad?: number | string;
  gap?: number;
  round?: boolean;
  children?: ReactNode;
}) => (
  <button
    type="button"
    data-opener="add"
    data-ink="pale"
    data-lay={lay}
    data-round={circle}
    style={{ ...at, padding: pad, gap }}
    aria-haspopup="dialog"
    aria-expanded={room.panel?.show === 'add' && room.panel.keys !== undefined}
    aria-label={room.labels.add}
    data-full={room.labels.add}
    onClick={() => room.pressAdd(keys)}
  >
    <Icon name="plus" />{children}
  </button>
);

/** "Fulfilment is" over "Unfulfilled". The one that is being changed shows its answer in a field. */
export function Say({ shown: { what, answer, state }, size = 19, form }: { shown: Pick<Shown, 'what' | 'answer' | 'state'>; size?: number; form?: 'small' | 'line' }) {
  return (
    <span data-say={form ?? ''} style={{ '--size': `${form === 'small' ? 16 : size}px` } as CSSProperties}>
      <i>{what}</i>{' '}
      <b>{state === 'now' && form !== 'small' ? <span data-value><span>{answer}</span><Icon name="down" /></span> : answer}</b>
    </span>
  );
}

/** "5 of 12" */
export const Part = ({ room, count }: { room: Room; count: number }) => (
  <span data-part><b data-big>{room.print(count)}</b> <i>{room.labels.of(room.print(room.entries.length))}</i></span>
);

/** All rows, before any filter. */
export const All = ({ room, size }: { room: Room; size?: number }) => (
  <><b data-huge style={{ fontSize: size }}>{room.print(room.entries.length)}</b><span data-label>{room.labels.rows}</span></>
);
/** The same in the one line. */
export const AllSmall = ({ room }: { room: Room }) => (
  <span data-say="small" data-full={`${room.print(room.entries.length)} ${room.labels.rows}`} style={{ '--size': '20px' } as CSSProperties}><b>{room.print(room.entries.length)}</b><i>{room.labels.rows}</i></span>
);

/** Where the one line ends: what is left. A press opens the bar. It is `blank` where the drawing writes the words. */
export function End({ room, at, ink, form, blank }: { room: Room; at: CSSProperties; ink: Ink; form?: 'flat' | 'bare'; blank?: boolean }) {
  const answer = room.left.length ? room.count(room.left.length) : room.labels.none;
  return (
    <button
      type="button"
      data-open
      data-form={form}
      data-ink={ink}
      style={at}
      aria-expanded="false"
      aria-label={`${answer}. ${room.labels.open}`}
      onClick={room.enlarge}
    >
      {!blank && <b>{answer}</b>}
      {!blank && room.left.length > 0 && room.sum && <i>{room.sum}</i>}
    </button>
  );
}
export const END = 150;
export const LINE = 64;

export const Total = ({ room, lay }: { room: Room; lay?: 'middle' | 'end' }) => (
  <p data-total={lay ?? ''}>
    <b>{room.left.length ? room.count(room.left.length) : room.labels.none}</b>
    {room.left.length > 0 && room.sum && <span>{room.sum}</span>}
  </p>
);

/** Nothing is left: which filter is in the way, and the way out. */
function Stuck({ room }: { room: Room }) {
  const { worst, labels, entries } = room;
  if (!entries.length) return null;
  return (
    <div data-stuck>
      <p>{worst ? labels.inTheWay(<b>{worst.what} {worst.answer}</b>, room.count(worst.back)) : labels.clash}</p>
      <button type="button" data-button="main" onClick={() => (worst ? room.switchOff(worst.key) : room.takeAllOut())}>{worst ? labels.switchOff : labels.takeAllOut}</button>
    </div>
  );
}

/** The first rows. The last line says how many more there are. */
const first = (left: Entry[], most: number) => (left.length > most ? left.slice(0, most - 1) : left);
const More = ({ room, shown }: { room: Room; shown: Entry[] }) =>
  room.left.length > shown.length && <p data-more>{room.labels.more(room.print(room.left.length - shown.length))}</p>;
export const rowsHeight = ({ left }: Room) => first(left, 4).length * 40 + (left.length > 4 ? 32 : 0);

export function Rows({ room, apart }: { room: Room; apart?: boolean }) {
  const { left } = room;
  if (!left.length) return <Stuck room={room} />;
  const shown = first(left, 4);
  const has = (what: 'id' | 'detail' | 'note' | 'amount') => left.some((entry) => entry[what] !== undefined);
  return (
    <>
      <table data-rows={apart ? 'apart' : ''}>
        <tbody>
          {shown.map(({ key, id, name, detail, note, amount }) => (
            <tr key={key}>
              {has('id') && <td data-id>{id}</td>}
              <th scope="row" data-full={name}>{name}</th>
              {has('detail') && <td data-detail data-full={detail}>{detail}</td>}
              {has('note') && <td>{note}</td>}
              {has('amount') && <td data-amount>{amount !== undefined && room.money(amount)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <More room={room} shown={shown} />
    </>
  );
}

export function People({ room, most = 4 }: { room: Room; most?: number }) {
  if (!room.left.length) return <Stuck room={room} />;
  const shown = first(room.left, most);
  return (
    <>
      <ul data-people>
        {shown.map(({ key, id, name, detail, amount }) => (
          <li key={key}>
            <span data-face aria-hidden="true">{initials(name)}</span>
            <span data-name data-full={name}>
              <b>{name}</b>
              <i>{id}{detail && <span data-detail>{id && ', '}{detail}</span>}</i>
            </span>
            {amount !== undefined && <b data-amount>{room.money(amount)}</b>}
          </li>
        ))}
      </ul>
      <More room={room} shown={shown} />
    </>
  );
}

/** What stands under most drawings. */
export const Under = ({ room }: { room: Room }) => <><Total room={room} /><Rows room={room} /></>;
