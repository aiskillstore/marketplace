import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode, UIEvent } from 'react';

export type ColumnType = 'text' | 'number' | 'money' | 'date' | 'status';

/** How far a row is. The word in the cell says it, the colour and the icon repeat it. */
export type Tone = 'open' | 'now' | 'done' | 'bad';

export type State = { name: string; tone?: Tone; icon?: ReactNode };

export type Column<Row> = {
  key: keyof Row & string;
  title: string;
  /** What the values are. Decides how they are printed, sorted and cut into chapters. */
  type?: ColumnType;
  /** On by default. */
  sortable?: boolean;
  /** For a status column: every status in its natural order. */
  states?: State[];
  /** Leave the column out where the table has less than 640 px. */
  wide?: boolean;
  /** Your own content for the cell. The first column holds the pick button, so no links there. */
  render?: (row: Row) => ReactNode;
};

export type Sort = { key: string; dir: 'asc' | 'desc' };

export type TableProps<Row> = {
  title: string;
  /** Words at the top right. Without them the table counts its rows. */
  note?: string;
  columns: Column<Row>[];
  rows: Row[];
  /** The column that is different in every row. */
  rowKey: keyof Row & string;
  sort?: Sort;
  defaultSort?: Sort;
  onSort?: (sort: Sort) => void;
  selectable?: boolean;
  /** Row keys, in the order they were picked. */
  selected?: string[];
  defaultSelected?: string[];
  onSelect?: (keys: string[]) => void;
  /** Columns to add up. */
  totals?: (keyof Row & string)[];
  /** For Joined: what stands beside the table about the row you picked. It may name values that have no column. */
  details?: Column<Row>[];
  locale?: string;
  currency?: string;
  labels?: Partial<Labels>;
};

/** Every word the table adds to yours. */
const LABELS = {
  empty: 'Nothing here yet',
  total: 'Total',
  picked: 'Picked',
  none: 'Not given',
  pick: (row: string) => `Pick ${row}`,
  count: (rows: number) => (rows === 1 ? '1 row' : `${rows} rows`),
  summary: (rows: number, sum?: string) => (sum ? `${rows} picked, ${sum}` : `${rows} picked`),
  under: (limit: string) => `Under ${limit}`,
  between: (from: string, to: string) => `${from} to ${to}`,
  above: (limit: string) => `${limit} and more`,
  all: 'All rows',
  together: 'Together',
  more: (rows: number) => `${rows} more`,
  hint: 'Pick a row to see it here',
};
export type Labels = typeof LABELS;

export type Value = string | number | null;

/** The value of a cell, or null when it is missing or does not fit the type of its column. */
export function read<Row>(row: Row, column: Column<Row>): Value {
  const value: unknown = row[column.key];
  switch (column.type) {
    case 'number':
    case 'money':
      return typeof value === 'number' && Number.isFinite(value) ? value : null;
    case 'date':
      return typeof value === 'string' && !Number.isNaN(toDay(value).getTime()) ? value : null;
    default:
      return value == null || value === '' ? null : String(value);
  }
}

/** The calendar day as it is written, so that a server and a browser always print the same one. */
export const toDay = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);

export type Print = (value: Value, type?: ColumnType) => string;

function printer(locale: string, currency: string): Print {
  const number = new Intl.NumberFormat(locale);
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  return (value, type) => {
    if (value === null) return '–';
    if (typeof value === 'number') return (type === 'money' ? money : number).format(value);
    // British English writes "Sept", all other months have three letters
    return type === 'date' ? day.format(toDay(value)).replace(/\bSept\b(?!\.)/, 'Sep') : value;
  };
}

/** Sorts by one column. Equal rows keep their order, missing values always come last. */
export function sortRows<Row>(rows: Row[], column: Column<Row>, dir: Sort['dir'], locale: string) {
  const words = new Intl.Collator(locale, { numeric: true });
  const names = column.states?.map((state) => state.name) ?? [];
  const place = (name: string) => (names.includes(name) ? names.indexOf(name) : names.length);
  const compare = (a: string | number, b: string | number) =>
    typeof a === 'number' && typeof b === 'number'
      ? a - b
      : place(String(a)) - place(String(b)) || words.compare(String(a), String(b));

  return rows
    .map((row) => ({ row, value: read(row, column) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) return Number(a.value === null) - Number(b.value === null);
      return dir === 'asc' ? compare(a.value, b.value) : compare(b.value, a.value);
    })
    .map(({ row }) => row);
}

/** A value the table keeps by itself, until its parent hands one in. */
function useOwn<T>(given: T | undefined, start: T, tell?: (value: T) => void) {
  const [own, setOwn] = useState(start);
  const set = (value: T) => {
    setOwn(value);
    tell?.(value);
  };
  return [given === undefined ? own : given, set] as const;
}

/** Everything the designs have in common: sorting, picking, printing and adding up. */
export function useTable<Row>(props: TableProps<Row>) {
  const { columns, rows, rowKey, selectable = true, totals = [] } = props;
  const { locale = 'en-US', currency = 'USD' } = props;
  const id = useId();
  const labels: Labels = { ...LABELS, ...props.labels };
  const print = useMemo(() => printer(locale, currency), [locale, currency]);
  const [sort, setSort] = useOwn<Sort | undefined>(props.sort, props.defaultSort, (next) => {
    if (next) props.onSort?.(next);
  });
  const [selected, setSelected] = useOwn(props.selected, props.defaultSelected ?? [], props.onSelect);

  const sorted = columns.find((column) => column.key === sort?.key);
  const dir = sort?.dir ?? 'asc';
  const ordered = useMemo(
    () => (sorted ? sortRows(rows, sorted, dir, locale) : rows),
    [rows, sorted, dir, locale],
  );

  const status = columns.find((column) => column.type === 'status');
  const keyOf = (row: Row) => String(row[rowKey]);
  const isPicked = (row: Row) => selected.includes(keyOf(row));
  const toggle = (row: Row) =>
    setSelected(isPicked(row) ? selected.filter((key) => key !== keyOf(row)) : [...selected, keyOf(row)]);

  return {
    id,
    columns,
    rows: ordered,
    sort,
    labels,
    print,
    locale,
    currency,
    selectable,
    totals: columns.filter((column) => totals.includes(column.key)),
    keyOf,
    isPicked,
    toggle,
    /** How far a row is, or undefined when no column says it. */
    stateOf: (row: Row): State | undefined =>
      status && (status.states?.find(({ name }) => name === read(row, status)) ?? { name: '' }),
    /** The same column again turns the order round. Words start at A, numbers and dates at the top. */
    sortBy: ({ key, type = 'text' }: Column<Row>) => {
      const first = type === 'text' || type === 'status' ? 'asc' : 'desc';
      setSort({ key, dir: key !== sort?.key ? first : dir === 'asc' ? 'desc' : 'asc' });
    },
    sum: (some: Row[], column: Column<Row>) => some.reduce((sum, row) => sum + Number(read(row, column)), 0),
    /** A press anywhere in the row picks it. Links, buttons and marking words keep working. */
    pressRow: (row: Row) => (event: MouseEvent<HTMLTableRowElement>) => {
      const onControl = event.target instanceof Element && event.target.closest('a, button, input, select, label');
      if (selectable && !onControl && !window.getSelection()?.toString()) toggle(row);
    },
  };
}
export type Table<Row> = ReturnType<typeof useTable<Row>>;

/** Arrow keys, Home and End go from row to row. */
export function walkRows(event: KeyboardEvent<HTMLTableElement>) {
  const picks = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-pick]')];
  const at = picks.findIndex((pick) => pick === event.target);
  const steps: Record<string, number> = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: picks.length - 1 };
  const to = steps[event.key];
  if (at < 0 || to === undefined) return;
  event.preventDefault();
  picks[to]?.focus();
}

/** The first column stays while the rest scrolls under it. The styles need to know when that starts. */
export function markScroll({ currentTarget }: UIEvent<HTMLDivElement>) {
  currentTarget.toggleAttribute('data-scrolled', currentTarget.scrollLeft > 0);
}

/** The heading of a column. The whole heading is the button that sorts, `children` is its arrow. */
export function Heading<Row>({ table, column, tab, children }: {
  table: Table<Row>;
  column: Column<Row>;
  /** A drawing under the heading, whether it sorts or not. */
  tab?: ReactNode;
  children: ReactNode;
}) {
  const dir = table.sort?.key === column.key ? table.sort.dir : undefined;
  return (
    <th
      scope="col"
      data-type={column.type ?? 'text'}
      data-wide={column.wide}
      aria-sort={dir && (dir === 'asc' ? 'ascending' : 'descending')}
    >
      {column.sortable === false ? (
        column.title
      ) : (
        <button type="button" onClick={() => table.sortBy(column)}>
          <span data-text={column.title}>{column.title}</span>
          {children}
        </button>
      )}
      {tab}
    </th>
  );
}

export function Cell<Row>({ table, column, row, header = false }: {
  table: Table<Row>;
  column: Column<Row>;
  row: Row;
  /** This cell says what the row is. */
  header?: boolean;
}) {
  const Tag = header ? 'th' : 'td';
  return (
    <Tag
      scope={header ? 'row' : undefined}
      data-type={column.type ?? 'text'}
      data-wide={column.wide}
      data-sorted={table.sort?.key === column.key || undefined}
    >
      <div>{column.render ? column.render(row) : table.print(read(row, column), column.type)}</div>
    </Tag>
  );
}

/** The line of a table without rows. */
export const EmptyRow = ({ words, span }: { words: string; span: number }) => (
  <tr data-empty>
    <td colSpan={span}>
      <div>{words}</div>
    </td>
  </tr>
);

export const Icon = ({ path }: { path: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={path} />
  </svg>
);

/** Used when a status brings no icon of its own. */
const TONE_ICONS: Record<Tone, string> = {
  open: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
  now: 'M5 12h14M13 6l6 6-6 6',
  done: 'M5 12.5l4.5 4.5L19 7.5',
  bad: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0',
};

/** Order and invoice numbers are words that end in a number: "#4829", "INV-0042". */
export const NUMBERED = /^\D*(\d+)$/;

/** The column that says what a row is called: the first one with words that are not a running number. */
export const nameColumn = <Row,>({ columns, rows }: Table<Row>) =>
  columns.find(
    (column) => (column.type ?? 'text') === 'text' && !rows.every((row) => NUMBERED.test(String(read(row, column)))),
  ) ?? columns[0];

/** Title and count. Once rows are picked, the count says how many and what they add up to. */
export function PickHeader<Row>({ table, title, note, quiet }: {
  table: Table<Row>;
  title: string;
  note?: string;
  /** Leaves it at the count, because a panel says what is picked. */
  quiet?: boolean;
}) {
  const { labels, rows, totals: [total] } = table;
  const picked = rows.filter(table.isPicked);
  return (
    <header>
      <h3 id={table.id}>{title}</h3>
      <p role="status">
        {picked.length > 0 && !quiet
          ? labels.summary(picked.length, total && table.print(table.sum(picked, total), total.type))
          : (note ?? labels.count(rows.length))}
      </p>
    </header>
  );
}

/** The last cell of a row: a ring when you point at the row, a tick when it is picked. */
export function PickCell<Row>({ table, row, name }: { table: Table<Row>; row: Row; name?: Column<Row> }) {
  return (
    <td data-type="pick">
      <label>
        <input
          type="checkbox"
          data-pick
          aria-label={table.labels.pick(name ? table.print(read(row, name), name.type) : table.keyOf(row))}
          checked={table.isPicked(row)}
          onChange={() => table.toggle(row)}
        />
        <Icon path="M5 12.5l4.5 4.5L19 7.5" />
      </label>
    </td>
  );
}

/** A server has no layout to measure. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Rows glide to their new place, chapters slide in. Nothing moves for readers who asked for less motion. */
export function useGlide<Row>(rows: Row[]) {
  const table = useRef<HTMLTableElement>(null);
  const places = useRef(new Map<string, number>());

  useBeforePaint(() => {
    const before = places.current;
    places.current = new Map();
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timing = { duration: 320, easing: 'cubic-bezier(.3,.8,.3,1)' };

    table.current?.querySelectorAll<HTMLElement>('tr[data-key]').forEach((row) => {
      const key = row.dataset.key ?? '';
      const place = row.offsetTop;
      places.current.set(key, place);
      const moved = (before.get(key) ?? place) - place;
      if (calm || before.size === 0) return;
      row.querySelector('[scope=rowgroup]')?.animate([{ opacity: 0, transform: 'translateX(-12px)' }, {}], timing);
      if (moved === 0) return;
      row.querySelectorAll('div, label').forEach((content) => {
        content.animate([{ transform: `translateY(${moved}px)` }, { transform: 'none' }], timing);
      });
    });
  }, [rows]);

  return table;
}

/** The markup of Soft, Sheet and Two-tone. They differ only in their styles, `look` is the class name. */
export function EverydayTable<Row>({ look, ...props }: TableProps<Row> & { look: string }) {
  const table = useTable(props);
  const { id, columns, rows, labels, totals } = table;
  const [first, ...rest] = columns;
  if (!first) return null;

  return (
    <section className={look} aria-labelledby={id}>
      <header>
        <h3 id={id}>{props.title}</h3>
        <p>{props.note ?? labels.count(rows.length)}</p>
      </header>
      <div onScroll={markScroll}>
        <table aria-labelledby={id} onKeyDown={walkRows}>
          <thead>
            <tr>
              {columns.map((column) => (
                <Heading key={column.key} table={table} column={column}>
                  <Icon path="M6 9l6 6 6-6" />
                </Heading>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const picked = table.isPicked(row);
              const state = table.stateOf(row);
              const tone = state?.tone ?? 'open';
              const name = (
                <>
                  {state && <i aria-hidden="true">{state.icon ?? <Icon path={TONE_ICONS[tone]} />}</i>}
                  <span>{first.render ? first.render(row) : table.print(read(row, first), first.type)}</span>
                </>
              );
              return (
                <tr
                  key={table.keyOf(row)}
                  data-tone={state && tone}
                  data-picked={picked || undefined}
                  data-selectable={table.selectable || undefined}
                  onClick={table.pressRow(row)}
                >
                  <th scope="row">
                    {table.selectable ? (
                      <button type="button" data-pick aria-pressed={picked} onClick={() => table.toggle(row)}>
                        {name}
                      </button>
                    ) : (
                      <div>{name}</div>
                    )}
                  </th>
                  {rest.map((column) => (
                    <Cell key={column.key} table={table} column={column} row={row} />
                  ))}
                </tr>
              );
            })}
            {rows.length === 0 && <EmptyRow words={labels.empty} span={columns.length} />}
          </tbody>
          {totals.length > 0 && rows.length > 0 && (
            <tfoot>
              <tr>
                <th scope="row">{labels.total}</th>
                {rest.map((column) => (
                  <td key={column.key} data-type={column.type} data-wide={column.wide}>
                    {totals.includes(column) && table.print(table.sum(rows, column), column.type)}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}
