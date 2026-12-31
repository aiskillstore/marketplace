import type { ReactNode, RefObject } from 'react';
import { Cell, EmptyRow, Heading, Icon, nameColumn, PickCell, PickHeader, useGlide, useTable, walkRows } from './shared';
import type { Table, TableProps } from './shared';
import './drawn.css';

type DrawnProps<Row> = TableProps<Row> & {
  /** The class name of the design. */
  look: string;
  /** A drawing under each heading. */
  tab?: ReactNode;
  /** A drawing behind the rows. */
  behind?: (table: Table<Row>, element: RefObject<HTMLTableElement | null>) => ReactNode;
  /** A panel beside the rows. It says what is picked, so the header does not. */
  beside?: (table: Table<Row>) => ReactNode;
};

/** The markup of Folders, Waves, Nest, Shelf, Crossroads, Joined and Thumb index. Their styles draw them. */
export function DrawnTable<Row extends object>({ look, tab, behind, beside, ...props }: DrawnProps<Row>) {
  const table = useTable(props);
  const { id, columns, rows, labels } = table;
  const name = nameColumn(table);
  const ref = useGlide(rows);

  return (
    <section className={`table-drawn ${look}`} aria-labelledby={id}>
      <PickHeader table={table} title={props.title} note={props.note} quiet={beside !== undefined} />
      <div>
        <table ref={ref} aria-labelledby={id} onKeyDown={walkRows}>
          <thead>
            <tr>
              {columns.map((column) => (
                <Heading key={column.key} table={table} column={column} tab={tab}>
                  <Icon path="M12 4v16M6 14l6 6 6-6" />
                </Heading>
              ))}
              {table.selectable && <th scope="col" data-type="pick" aria-label={labels.picked} />}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={table.keyOf(row)}
                data-key={table.keyOf(row)}
                data-tone={table.stateOf(row)?.tone}
                data-picked={table.isPicked(row) || undefined}
                data-selectable={table.selectable || undefined}
                onClick={table.pressRow(row)}
              >
                {columns.map((column) => (
                  <Cell key={column.key} table={table} column={column} row={row} header={column === name} />
                ))}
                {table.selectable && <PickCell table={table} row={row} name={name} />}
              </tr>
            ))}
            {rows.length === 0 && <EmptyRow words={labels.empty} span={columns.length + 1} />}
          </tbody>
        </table>
        {/* After the table, because it measures the table as soon as it is there */}
        {behind?.(table, ref)}
        {beside?.(table)}
      </div>
    </section>
  );
}
