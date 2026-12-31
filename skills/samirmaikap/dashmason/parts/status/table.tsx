import { useLayoutEffect, useRef, useState } from 'react';
import type { ComponentType, CSSProperties } from 'react';
import { News, Sign, findState, readStatus, stepsOf } from './shared';
import type { Found, Row, State, StatusLabelsProps, StatusProps } from './shared';
import './table.css';

/** What a design gets to draw one state. */
export type LabelProps = {
  state: Found;
  /** The other state of the same item. */
  mate: Found;
  /** The steps of the way that this state belongs to. */
  steps: State[];
  /** In the title line, or alone on your page. */
  big?: boolean;
  above?: Row;
  below?: Row;
  /** How many lines an item takes. In two lines the states stand below the name, in three each has its own line. */
  lines: number;
};

type Look = {
  look: string;
  Payment: ComponentType<LabelProps>;
  Progress: ComponentType<LabelProps>;
};

type StatusTableProps = StatusProps &
  Look & {
    /** Widths that a design may try before an item takes more lines, the widest first. */
    widths?: number[];
  };

/** The table that all drawn designs share: a title line, five columns, and as many lines for an item as it needs. */
export function StatusTable({ look, Payment, Progress, widths, ...props }: StatusTableProps) {
  const { title, payment, progress, action, onAction } = props;
  const { rows, chosen, labels, print } = readStatus(props);
  const { root, lines, width } = useRoom(widths);
  const steps = { payment: stepsOf(payment), progress: stepsOf(progress) };

  return (
    <section className={`status-table status-tones ${look}`} ref={root} data-lines={lines} style={{ '--width': `${width}px`, '--half': Math.ceil(rows.length / 2) } as CSSProperties}>
      <header className="status-table-head">
        <h2 className="status-table-title">{chosen ? labels.heading(chosen.item.id) : title}</h2>
        {chosen && <Pair {...{ look, Payment, Progress, payment, progress }} item={chosen.item} />}
        {chosen && action && (
          <button className="status-table-button" type="button" onClick={() => onAction?.(chosen.item)}>
            {action}
          </button>
        )}
      </header>
      {chosen && <News of={chosen} title={progress.title} labels={labels} />}
      {/* The roles are written out because a table that is laid out as a grid loses them. */}
      <table className="status-table-list" role="table" aria-label={title}>
        <thead role="rowgroup">
          <tr role="row">
            <th className="status-table-id" role="columnheader" scope="col">{labels.id}</th>
            <th className="status-table-name" role="columnheader" scope="col">{labels.name}</th>
            <th className="status-table-amount" role="columnheader" scope="col">{labels.amount}</th>
            <th className="status-table-payment" role="columnheader" scope="col">{payment.title}</th>
            <th className="status-table-progress" role="columnheader" scope="col">{progress.title}</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row, index) => {
            const near = { above: rows[index - 1], below: rows[index + 1], lines };
            return (
              <tr key={row.item.id} role="row">
                <th className="status-table-id" role="rowheader" scope="row">{row.item.id}</th>
                <td className="status-table-name" role="cell">{row.item.name}</td>
                <td className="status-table-amount" role="cell">{print(row.item.amount)}</td>
                <td className="status-table-payment" role="cell"><Payment state={row.payment} mate={row.progress} steps={steps.payment} {...near} /></td>
                <td className="status-table-progress" role="cell"><Progress state={row.progress} mate={row.payment} steps={steps.progress} {...near} /></td>
              </tr>
            );
          })}
          {!rows.length && (
            <tr role="row">
              <td className="status-table-empty" role="cell" colSpan={5}>{labels.empty}</td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}

/** The two states of one item, as they stand in the title line. */
export function Pair({ look, Payment, Progress, payment, progress, item }: Look & StatusLabelsProps) {
  const [paid, done] = [findState(payment, item.payment), findState(progress, item.progress)];
  return (
    <div className={`status-pair status-tones ${look}`}>
      <span className="status-pair-label">
        <span className="status-hidden">{payment.title}: </span>
        <Payment state={paid} mate={done} steps={stepsOf(payment)} lines={1} big />
      </span>
      <span className="status-pair-label">
        <span className="status-hidden">{progress.title}: </span>
        <Progress state={done} mate={paid} steps={stepsOf(progress)} lines={1} big />
      </span>
    </div>
  );
}

const ONE_WIDTH = [0];

/** The words decide how much room a table needs, so it is measured: the first way to stand that fits is taken. */
function useRoom(widths = ONE_WIDTH) {
  const root = useRef<HTMLElement>(null);
  const [room, setRoom] = useState({ lines: 1, width: widths[0] ?? 0 });

  useLayoutEffect(() => {
    const section = root.current;
    const head = section?.querySelector('.status-table-head');
    const list = section?.querySelector('.status-table-list');
    if (!section || !head || !list) return;

    // One pixel is free, because pieces of one colour lie that much on each other.
    const fits = () => list.scrollWidth <= head.clientWidth + 1 && [...list.querySelectorAll('td.status-table-name')].every((name) => name.scrollWidth <= name.clientWidth);
    const measure = () => {
      const ways = [1, 2, 3].flatMap((lines) => widths.map((width) => ({ lines, width })));
      const found = ways.find(({ lines, width }) => {
        section.dataset.lines = String(lines);
        section.style.setProperty('--width', `${width}px`);
        return fits();
      }) ?? ways[ways.length - 1];
      if (found) setRoom((before) => (before.lines === found.lines && before.width === found.width ? before : found));
    };

    measure();
    // The title line is watched because its width never follows from what is measured here.
    const observer = new ResizeObserver(measure);
    observer.observe(head);
    void section.ownerDocument.fonts.ready.then(measure);
    return () => observer.disconnect();
  });

  return { root, ...room };
}

/** A round sign and the word beside it. */
export function Round({ state }: LabelProps) {
  return (
    <span className="status-round">
      <span data-tone={state.tone}>
        <Sign state={state} />
      </span>
      {state.name}
    </span>
  );
}
