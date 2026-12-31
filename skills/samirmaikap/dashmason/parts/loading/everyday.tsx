import { useState } from 'react';
import { shareWidths, useLoading, vars } from './shared';
import type { Column, LoadingTableProps, Tone } from './shared';
import './everyday.css';

/** The table that Soft, Sheet and Two-tone share. `look` is the class name, and the stylesheet of the design does the rest. */
export function EverydayLoading<Row>({ look, ...props }: LoadingTableProps<Row> & { look: string }) {
  const load = useLoading(props);
  const { columns, rows, rowKey } = props;
  const { labels, state, here, total } = load;
  const [picked, setPicked] = useState(props.defaultSelected);
  const selected = props.selected ?? picked;
  const widths = shareWidths(columns);
  const status = columns.find((column) => column.type === 'status');
  const isWaiting = state !== 'done';
  // The line lies over the third of the rows to come, or over the last one when there are fewer
  const lineAt = Math.min(here + 2, total - 1);

  const pick = (key: string) => {
    setPicked(key);
    props.onSelect?.(key);
  };

  return (
    <section className={`loading-everyday loading-${look}`} data-state={state} {...load.focus}>
      <header>
        <h3>{props.title}</h3>
        <p>{load.top}</p>
        <button type="button" hidden={isWaiting} onClick={load.reload}>
          {labels.loadAgain}
        </button>
      </header>
      <p className="loading-everyday-spoken" role="status">
        {load.spoken}
      </p>
      <div className="loading-everyday-place" role="group" aria-label={props.title} tabIndex={-1} ref={load.place} style={{ ...widths.table, ...vars({ '--line-at': lineAt }) }}>
        <table aria-label={props.title} aria-busy={isWaiting && state !== 'failed'}>
          <colgroup>
            {columns.map((column) => (
              <col key={column.key} data-wide={column.wide} style={widths.column(column)} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key} scope="col" data-type={column.type} data-wide={column.wide}>
                  <span>{column.title}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, here).map((row) => {
              const key = String(row[rowKey]);
              const at = status?.states?.find(({ name }) => name === row[status.key]);
              return (
                <tr key={key} data-tone={at?.tone ?? 'open'} data-picked={key === selected || undefined} onClick={() => pick(key)}>
                  {columns.map((column, index) =>
                    index ? (
                      <td key={column.key} data-type={column.type} data-wide={column.wide}>
                        <span>{load.cell(row, column)}</span>
                      </td>
                    ) : (
                      <th key={column.key} scope="row">
                        <button type="button" aria-pressed={key === selected}>
                          {status && <i aria-hidden="true">{at?.icon ?? <Icon path={ICONS[at?.tone ?? 'open']} />}</i>}
                          <span>{load.cell(row, column)}</span>
                        </button>
                      </th>
                    ),
                  )}
                </tr>
              );
            })}
            {Array.from({ length: total - here }, (_, index) => (
              <WaitingRow key={index} columns={columns} row={here + index} hasIcon={status !== undefined} isUnder={here + index === lineAt} />
            ))}
          </tbody>
        </table>
        <div className="loading-everyday-line" hidden={!isWaiting}>
          <i aria-hidden="true">
            <Icon path={state === 'failed' ? ICONS.bad : state === 'slow' ? ICONS.open : ICONS.wait} />
          </i>
          <div>
            <span aria-hidden="true">{load.text}</span>
            <button type="button" hidden={!load.hasButton} ref={load.button} onClick={load.reload}>
              {labels.tryAgain}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function WaitingRow<Row>({ columns, row, hasIcon, isUnder }: { columns: Column<Row>[]; row: number; hasIcon: boolean; isUnder: boolean }) {
  return (
    <tr data-waiting data-under={isUnder || undefined} aria-hidden="true">
      {columns.map(({ key, type = 'text', bars = BARS[type], wide }, index) => (
        <td key={key} data-type={type} data-wide={wide}>
          <div>
            {index === 0 && hasIcon && <i />}
            <b style={{ width: bars[row % bars.length] }} />
          </div>
        </td>
      ))}
    </tr>
  );
}
const BARS = { text: [96, 82], number: [58, 66], money: [58, 66], date: [92], status: [78, 52] };

/** The clock is also the sign for a slow load, the exclamation mark for one that failed. */
const ICONS: Record<Tone | 'wait', string> = {
  open: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
  now: 'M5 12h14M13 6l6 6-6 6',
  done: 'M5 12.5l4.5 4.5L19 7.5',
  bad: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0',
  wait: 'M12 4a8 8 0 1 0 8 8',
};

const Icon = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>
);
