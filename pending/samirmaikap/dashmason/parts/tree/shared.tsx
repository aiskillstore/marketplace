import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import './shared.css';

export type TreeItem = {
  label: string;
  /** Needed when a label is there twice. Without it the label is the id. */
  id?: string;
  /** Makes it a group. An empty list is an empty group. */
  items?: TreeItem[];
  /** Where a press goes. Not for groups. */
  href?: string;
};

export type TreeProps = {
  title: string;
  items: TreeItem[];
  /** The ids of the groups that are open. */
  open?: string[];
  defaultOpen?: string[];
  onOpenChange?: (open: string[]) => void;
  /** The id of the entry you are on. */
  selected?: string;
  defaultSelected?: string;
  onSelect?: (id: string) => void;
  /** Somebody wants to add something to an empty group. Return the id of what you added, and the tree goes to it. */
  onAdd?: (group: string) => string | void;
  /** How numbers are written, "en-US" without it. */
  locale?: string;
  labels?: Partial<Labels>;
};

/** Every word the part adds to yours. */
const LABELS = {
  /** `written` is the number in the way of the `locale`. */
  count: (items: number, written: string) => `${written} ${items === 1 ? 'item' : 'items'}`,
  empty: 'Empty',
  none: 'Nothing here yet',
  add: 'Add an item',
  addShort: 'Add',
  ask: (group: string) => `${group} is empty. Press again to add an item.`,
  nothing: (group: string) => `${group} is empty.`,
  added: (item: string, group: string) => `${item} is in ${group}.`,
  here: 'you are in here',
};
export type Labels = typeof LABELS;

/** One row that can be seen. */
export type Row = {
  id: string;
  item: TreeItem;
  /** The group it lies in. */
  parent?: Row;
  depth: number;
  /** Its place among the rows beside it. */
  place: number;
  of: number;
  group: boolean;
  empty: boolean;
  open: boolean;
  /** You are here: on this entry, or in this group, which is shut. */
  on: boolean;
  /** An open group that you are in. */
  path: boolean;
  /** How many entries lie in it, however deep. */
  count: number;
  /** The rows in an open group. */
  inside: Row[];
};

const idOf = ({ id, label }: TreeItem) => id ?? label;
const countOf = ({ items }: TreeItem): number => (items ? items.reduce((sum, item) => sum + countOf(item), 0) : 1);
const holds = (item: TreeItem, id: string | undefined): boolean => idOf(item) === id || !!item.items?.some((one) => holds(one, id));

/** What the eleven designs have in common: what is open, where you are, the keys, and what an empty group says. With `single` one main group is open at a time. */
export function useTree({ items, open: givenOpen, defaultOpen = [], onOpenChange, selected: givenSelected, defaultSelected, onSelect, onAdd, locale = 'en-US', ...props }: TreeProps, single = false) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const goTo = useRef<string>(undefined);
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const [ownSelected, setOwnSelected] = useState(defaultSelected);
  const [at, setAt] = useState<string>();
  const [main, setMain] = useState<string>();
  const [asked, setAsked] = useState<string>();
  const [added, setAdded] = useState<string>();
  const [presses, setPresses] = useState(0);

  const labels: Labels = { ...LABELS, ...props.labels };
  const write = (count: number) => count.toLocaleString(locale);
  const open = givenOpen ?? ownOpen;
  const selected = givenSelected ?? ownSelected;

  // Where there is room for one open main group the others are drawn shut
  const mains = single ? items.filter((item) => item.items?.length && open.includes(idOf(item))) : [];
  const shown = mains.find((item) => idOf(item) === main) ?? mains.find((item) => holds(item, at)) ?? mains.find((item) => holds(item, selected)) ?? mains[0];
  const shut = mains.filter((item) => item !== shown).map(idOf);

  const rows: Row[] = [];
  const walk = (list: TreeItem[], depth: number, parent?: Row): Row[] =>
    list.map((item, index) => {
      const own = idOf(item);
      const isOpen = !!item.items?.length && open.includes(own) && (depth > 0 || !shut.includes(own));
      const within = holds(item, selected);
      const row: Row = { id: own, item, parent, depth, place: index + 1, of: list.length, group: !!item.items, empty: item.items?.length === 0, open: isOpen, on: within && !isOpen, path: within && isOpen, count: countOf(item), inside: [] };
      rows.push(row);
      if (isOpen) row.inside = walk(item.items ?? [], depth + 1, row);
      return row;
    });
  const top = walk(items, 0);
  const current = rows.find((row) => row.id === at) ?? rows.find((row) => row.on) ?? rows[0];
  const fresh = rows.find((row) => row.id === added);

  const changeOpen = (next: string[]) => {
    setOwnOpen(next);
    onOpenChange?.(next);
  };
  const select = (next: string) => {
    setOwnSelected(next);
    onSelect?.(next);
  };
  const press = (row: Row) => {
    setPresses(presses + 1);
    setAt(row.id);
    setAdded(undefined);
    setAsked(row.empty && asked !== row.id ? row.id : undefined);
    if (!row.depth) setMain(row.id);
    if (!row.group) return select(row.id);
    if (row.empty && (asked !== row.id || !onAdd)) return;
    const others = open.filter((one) => one !== row.id && (!single || row.depth > 0 || !items.some((item) => idOf(item) === one)));
    changeOpen(row.open ? others : [...others, row.id]);
    const next = row.empty && onAdd?.(row.id);
    if (!next) return;
    select(next);
    setAdded(next);
    goTo.current = next;
  };

  const focus = (row: Row | undefined) => {
    if (row) root.current?.querySelectorAll<HTMLElement>('[role=treeitem]')[rows.indexOf(row)]?.focus();
  };
  // What was added may arrive later
  useEffect(() => {
    const row = rows.find((one) => one.id === goTo.current);
    if (!row) return;
    goTo.current = undefined;
    focus(row);
  });

  const onKeyDown = (event: KeyboardEvent<HTMLElement>, row: Row) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const { key } = event;
    const index = rows.indexOf(row);
    const after = [...rows.slice(index + 1), ...rows.slice(0, index + 1)];
    if (key === 'Enter' || key === ' ' || (key === 'ArrowRight' && row.group && !row.open && !row.empty) || (key === 'ArrowLeft' && row.open)) {
      if (!event.repeat) event.currentTarget.click();
    } else if (key === 'ArrowDown') focus(rows[index + 1]);
    else if (key === 'ArrowUp') focus(rows[index - 1]);
    else if (key === 'Home') focus(rows[0]);
    else if (key === 'End') focus(rows.at(-1));
    else if (key === 'ArrowRight') focus(row.inside[0]);
    else if (key === 'ArrowLeft') focus(row.parent);
    else if (key.length === 1) focus(after.find(({ item }) => item.label.toLowerCase().startsWith(key.toLowerCase())));
    else return;
    event.preventDefault();
  };

  return {
    id,
    root,
    title: props.title,
    labels,
    /** The main groups, each with its rows in it. */
    top,
    /** The same rows from top to bottom. */
    rows,
    /** How often somebody pressed a row. What a press changes may move, what a new width changes stands still. */
    presses,
    total: items.reduce((sum, item) => sum + countOf(item), 0),
    write,
    /** A number with its word, such as "2 items". */
    say: (count: number) => labels.count(count, write(count)),
    /** The empty group that you pressed: it says what to do next. */
    asked: onAdd && asked,
    message: rows.some((row) => row.id === asked && row.empty) ? (onAdd ? labels.ask : labels.nothing)(rows.find((row) => row.id === asked)?.item.label ?? '') : fresh?.parent ? labels.added(fresh.item.label, fresh.parent.item.label) : '',
    propsOf: (row: Row) => ({
      role: 'treeitem',
      href: row.group ? undefined : row.item.href,
      tabIndex: row === current ? 0 : -1,
      'aria-level': row.depth + 1,
      'aria-posinset': row.place,
      'aria-setsize': row.of,
      'aria-expanded': row.group && !row.empty ? row.open : undefined,
      'aria-selected': row.on && !row.group,
      'data-kind': row.empty ? 'empty' : row.group ? 'group' : 'entry',
      'data-on': row.on || undefined,
      'data-long': row.item.label.length > 7 || undefined,
      'data-very-long': row.item.label.length > 22 || undefined,
      style: { '--depth': row.depth } as CSSProperties,
      onFocus: () => setAt(row.id),
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => onKeyDown(event, row),
      // A double press is one press, so nothing is added by accident
      onClick: (event: MouseEvent) => {
        if (event.detail < 2 || !row.empty) press(row);
      },
    }),
  };
}
export type Tree = ReturnType<typeof useTree>;

/** A server has no layout to measure. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

type CardProps = { tree: Tree; design: string; note?: string; room?: (row: Row) => ReactNode; children: (row: Row) => ReactNode };

/** The card with its heading and the rows. `children` draws what stands in a row, `room` what lies under an open group, `design` is the end of the class name. */
export function Card({ tree, design, note, room, children }: CardProps) {
  return (
    <section className={`tree-card tree-${design}`} data-rooms={!!room || undefined}>
      <header className="tree-head">
        <h3 id={tree.id}>{tree.title}</h3>
        {note && <p>{note}</p>}
      </header>
      {tree.top.length ? (
        <div ref={tree.root} className="tree-all" role="tree" aria-labelledby={tree.id} style={{ '--mains': tree.top.length } as CSSProperties}>
          <Rows tree={tree} rows={tree.top} room={room}>
            {children}
          </Rows>
        </div>
      ) : (
        <p className="tree-none">{tree.labels.none}</p>
      )}
      <p className="tree-hidden" role="status">
        {tree.message}
      </p>
    </section>
  );
}

/** A group has a box round it and all that is in it, and so has an entry beside the main groups. Entries in a group that follow each other share one box, a run. */
function Rows({ tree, rows, room, children }: { tree: Tree; rows: Row[] } & Pick<CardProps, 'room' | 'children'>) {
  const boxes: Row[][] = [];
  for (const row of rows) {
    const last = boxes.at(-1);
    if (row.depth && !row.group && last && !last[0]?.group) last.push(row);
    else boxes.push([row]);
  }
  return boxes.map((box) => {
    const [first] = box;
    if (!first) return null;
    return (
      <div key={first.id} role="none" className={first.group || !first.depth ? 'tree-group' : 'tree-run'} data-depth={first.depth} data-open={first.open || undefined} data-join={first.inside.some((row) => row.on) || undefined} data-few={(boxes.length === 1 && first.depth === 1 && !first.group && box.length < 4 && box.length) || undefined} style={{ '--letters': first.item.label.length } as CSSProperties}>
        {first.open && room?.(first)}
        {box.map((row) => {
          const Line = row.item.href && !row.group ? 'a' : 'div';
          return (
            <Line key={row.id} className="tree-row" {...tree.propsOf(row)}>
              {children(row)}
            </Line>
          );
        })}
        {first.open && (
          <div role="group" className="tree-inside">
            <Rows tree={tree} rows={first.inside} room={room}>
              {children}
            </Rows>
          </div>
        )}
      </div>
    );
  });
}

export const Name = ({ row }: { row: Row }) => <span className="tree-name">{row.item.label}</span>;

/** How much is in a group, or that it is empty. `mark` stands for the plus and the minus. */
export function Count({ tree, row, mark = <i aria-hidden="true" /> }: { tree: Tree; row: Row; mark?: ReactNode }) {
  const { labels } = tree;
  if (row.empty)
    return (
      <span className="tree-count">
        {tree.asked !== row.id ? (
          labels.empty
        ) : (
          <span className="tree-add">
            <span className="tree-empty">{labels.empty}. </span>
            <u className="tree-long">{labels.add}</u>
            <u className="tree-short">{labels.addShort}</u>
          </span>
        )}
      </span>
    );
  return (
    <span className="tree-count">
      <span className="tree-number" style={{ '--digits': tree.write(row.count).length } as CSSProperties} aria-hidden="true">
        {tree.write(row.count)}
      </span>
      <span className="tree-hidden">
        {` ${tree.say(row.count)}`}
        {row.on && `, ${labels.here}`}
      </span>
      {mark}
    </span>
  );
}

/** The words of a row: its name and, for a group, how much is in it. */
export function Words({ tree, row }: { tree: Tree; row: Row }) {
  return (
    <>
      <Name row={row} />
      {row.group && <Count tree={tree} row={row} />}
    </>
  );
}
