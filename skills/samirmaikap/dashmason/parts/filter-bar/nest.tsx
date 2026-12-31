'use client';

import type { ReactNode } from 'react';
import { DrawnBar } from './drawn';
import { fold } from './room';
import type { Room } from './room';
import { initials } from './shared';
import type { Entry, FilterBarProps, Shown } from './shared';
import { box, FILL, place, Seed, Stage, Words } from './shapes';
import type { Fill } from './shapes';
import { All, AllSmall, END, End, FilterButton, LINE, People, Say, Total } from './words';
import './nest.css';

/** Boxes in boxes. The more rows a box holds, the wider it is, and a row that does not fit stays one box further out. */
export const FilterBarNest = <Row extends object>(props: FilterBarProps<Row>) => <DrawnBar {...props} look="filter-bar-nest" large={large} small={small} />;

const MARGIN = 9;
const TOP = 48;
const PERSON = 58;
/** Boxes that lie in each other get steps of one colour. */
const deep = (shown: Shown[], i: number): Fill =>
  shown[i]?.state !== 'on' ? FILL[shown[i]?.state ?? 'on'] : shown[i - 1]?.state === 'on' ? (i % 2 ? 'deep-2' : 'deep-3') : 'deep';

function large(room: Room) {
  const { width, narrow, few, entries, left, print, measure } = room;
  const shown = fold(room, narrow ? 3 : 4);
  const count = shown.length;
  const total = Math.max(1, entries.length);
  const most = Math.max(4, Math.floor((366 - count * (2 * MARGIN + TOP)) / PERSON));
  const listed = left.length > most ? most - 1 : left.length;
  const list = left.length ? listed * PERSON + 16 + (left.length > listed ? 30 : 0) : 118;
  const height = count ? Math.max(382, (2 * MARGIN + TOP) * count + list) : 320;
  const least = narrow ? 286 : 330;
  const wide = (rows: number) => least + ((width - least) * rows) / total;

  const back: ReactNode[] = [<path key="all" data-fill="pale" d={box(0, 0, width, height, 34)} />];
  const words: ReactNode[] = [];
  let inner = { x: 0, y: 0, w: width, h: height };
  shown.forEach((filter, i) => {
    const y = i ? inner.y + TOP : MARGIN;
    const w = Math.min(wide(filter.left), inner.w - 2 * MARGIN);
    inner = { x: inner.x + inner.w - MARGIN - w, y, w, h: height - MARGIN * (i + 1) - y };
    back.push(<path key={filter.key} data-fill={deep(shown, i)} d={box(inner.x, y, w, inner.h, 28 - 3 * i)} />);
    // The rows that stop at the next box stand here
    const lost = shown[i + 1]?.lost ?? [];
    const text = measure(`${filter.what} ${filter.answer}`, 17.5, 600) + (filter.state === 'now' ? 46 : 12);
    const free = Math.floor((w - 80 - text) / 37);
    words.push(
      <FilterButton key={filter.key} room={room} shown={filter} at={place(inner.x + 8, y + 3, w - 16, TOP - 4)} pad="0 18px">
        <Say shown={filter} form="line" />
        <span data-stopped>
          {few && lost.length <= free
            ? lost.map(({ key, name, id }) => <span key={key} data-tip={[name, id].filter(Boolean).join(', ')}>{initials(name)}</span>)
            : lost.length > 0 && free > 0 && <span>+{print(lost.length)}</span>}
        </span>
        <b data-big>{print(filter.left)}</b>
      </FilterButton>,
    );
  });
  if (count) {
    const at = [inner.x + MARGIN, inner.y + TOP, inner.w - 2 * MARGIN, inner.h - TOP - MARGIN] as const;
    back.push(<path key="list" data-fill="card" d={box(...at, 14)} />);
    words.push(<Words key="list" at={place(at[0] + 14, at[1] + 6, at[2] - 28, at[3] - 1)} ink="card" lay="free"><People room={room} most={most} /></Words>);
  }

  // Those that stop at the first box stand beside it, each with its own answer
  const [first] = shown;
  const beside = first ? width - 2 * MARGIN - Math.min(wide(first.left), width - 2 * MARGIN) : width - 40;
  const out = first ? first.lost : entries;
  const start = 126;
  const columns = Math.max(1, Math.min(first ? 4 : 6, Math.floor(beside / (narrow ? 84 : 104))));
  const high = Math.min(110, (height - start - 8) / Math.max(1, Math.ceil(out.length / columns)));
  const r = Math.min(29, (high - 26) / 2);
  const each = Math.min(122, (beside - 10) / columns);
  const spot = (i: number) => [each * (i % columns), start + Math.floor(i / columns) * high] as const;
  const why = ({ name, row }: Entry) => {
    const value = first && !first.list ? room.cell(row, first.key) : undefined;
    return first && value !== undefined ? room.answer({ key: first.key, value: typeof value === 'number' ? value : String(value) }) : name.split(' ')[0];
  };
  const some = out.length > 0 && beside > 60;
  const single = few && r >= 17;
  return (
    <>
      <Stage height={height} back={<>{back}{some && single && out.map((entry, i) => <Seed key={entry.key} x={12 + spot(i)[0] + each / 2} y={spot(i)[1] + r} r={r} entry={entry} tone="pale" />)}</>}>
        {(!first || beside >= 110) && <Words at={place(30, 22, 200, 96)} ink="pale" lay="left"><All room={room} /></Words>}
        {words}
        {some && single && out.map((entry, i) => (
          <Words key={entry.key} at={place(12 + spot(i)[0], spot(i)[1] + 2 * r + 2, each, 20)} ink="pale" lay="center" lane data-full={why(entry)} aria-hidden><span>{why(entry)}</span></Words>
        ))}
        {some && !single && <Words at={place(30, start, beside - 20, 60)} ink="pale" lay="left"><b data-big>+{print(out.length)}</b></Words>}
      </Stage>
      <Total room={room} lay="end" />
    </>
  );
}

function small(room: Room) {
  const { width, on, left, labels, measure } = room;
  const start = 82;
  const filters = on.length ? fold(room, Math.max(2, Math.min(4, Math.floor((width - start - END) / 124)))) : [];
  const each = (width - start - END - 8) / (filters.length || 1);
  const inset = (i: number) => 3.5 * (i + 1);
  const last = inset(filters.length);
  const answer = measure(room.count(left.length), 16, 700) + measure(room.sum ?? '', 14);
  return (
    <Stage
      height={LINE}
      back={
        <>
          <path data-fill="pale" d={box(0, 0, width, LINE, 20)} />
          {filters.map((filter, i) => {
            const [x, p] = [start + i * each, inset(i)];
            return <path key={filter.key} data-fill={filter.state === 'on' ? (i ? (i % 2 ? 'deep-2' : 'deep-3') : 'deep') : FILL[filter.state]} d={box(x, p, width - p - x, LINE - 2 * p, 18 - 2 * i)} />;
          })}
          {filters.length > 0 && <path data-fill="card" d={box(width - END - last, last, END, LINE - 2 * last, 12)} />}
        </>
      }
    >
      <Words at={place(20, 0, filters.length ? start - 20 : 240, LINE)} ink="pale">{filters.length ? <AllSmall room={room} /> : <b data-label>{labels.all}</b>}</Words>
      {filters.map((filter, i) => (
        <FilterButton key={filter.key} room={room} shown={filter} at={place(start + i * each + 3, inset(i), each - 4, LINE - 2 * inset(i))} pad="0 10px"><Say shown={filter} form="small" /></FilterButton>
      ))}
      {filters.length
        ? <End room={room} at={place(width - END - last, last, END, LINE - 2 * last)} ink="card" form={answer > END - 22 ? 'bare' : 'flat'} />
        : <End room={room} at={place(width - END - 8, 0, END, LINE)} ink="pale" />}
    </Stage>
  );
}
