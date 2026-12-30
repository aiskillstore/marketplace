/* The table that Soft, Sheet and Two-tone share. */
import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { COLUMNS, FORMS, largest, readRows, wordsFor } from './data';
import type { Column, RowChartsForm, RowChartsProps } from './data';
import { useOwn, walk } from './hooks';
import { RowChartsChange, RowChartsDaysRange, RowChartsShare, RowChartsStockRing, RowChartsWeeks, Sign, signOf } from './small';
import './everyday.css';

export function RowChartsEveryday({ look, items, title = 'Best sellers', form: givenForm, defaultForm = 'line', onForm, selected, defaultSelected = 0, onSelect, lowBelow, locale, currency, labels }: RowChartsProps & { look: 'soft' | 'sheet' | 'two-tone' }) {
  const [form, setForm] = useOwn(givenForm, defaultForm, onForm);
  const [open, setOpen] = useOwn(selected, defaultSelected, onSelect);
  const [stop, setStop] = useState(defaultSelected ?? 0);
  const rows = readRows(items, lowBelow);
  const words = wordsFor({ locale, currency, labels });
  const toggle = (index: number) => setOpen(open === index ? null : index);

  const shared = { locale, labels };
  const mostShare = largest(rows.map(({ share }) => share));
  const mostDays = largest(rows.map(({ days }) => days?.slowest));
  /** Letters of the longest number in the column of the weeks. */
  const longest = Math.max(...rows.map(({ last }) => (last === null ? 0 : words.amount.brief(last).length)));
  const cells = (index: number): Record<Column, ReactNode> => {
    const { weeks, stock, share, days, change } = rows[index]!;
    return {
      weeks: <RowChartsWeeks {...shared} weeks={weeks} form={form} currency={currency} />,
      stock: <RowChartsStockRing {...shared} stock={stock} lowBelow={lowBelow} />,
      share: <RowChartsShare {...shared} share={share} most={mostShare} />,
      days: <RowChartsDaysRange {...shared} days={days} most={mostDays} />,
      change: <RowChartsChange {...shared} change={change} bare />,
    };
  };

  return (
    <section className={`row-charts-everyday row-charts-${look}`} aria-label={title}>
      <div className="row-charts-plate">
        <div className="row-charts-top">
          <div>
            <h3>{title}</h3>
            {rows.length > 0 && <p>{words.up(rows)}</p>}
          </div>
          {rows.length > 0 && <Switch form={form} onForm={setForm} name={words.heading('weeks', rows)} labels={words.labels} />}
        </div>
        {rows.length ? (
          // A table laid out as a grid is no table for a screen reader any more, so every part says what it is
          <table role="table" aria-label={title} style={{ '--longest': longest } as CSSProperties}>
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">
                  {words.labels.item}
                </th>
                {COLUMNS.map((column) => (
                  <th key={column} role="columnheader" scope="col" data-column={column}>
                    {words.heading(column, rows)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup" onKeyDown={(event) => (event.key === 'Escape' ? open !== null && setOpen(null) : walk(event, setOpen))}>
              {rows.map(({ label, change }, i) => (
                <tr key={i} role="row" data-open={open === i || undefined} data-less={(change ?? 0) < 0 || undefined} onClick={() => toggle(i)}>
                  <th role="rowheader" scope="row">
                    <button type="button" className="row-charts-label" aria-expanded={open === i} tabIndex={i === Math.min(stop, rows.length - 1) ? 0 : -1} onFocus={() => setStop(i)}>
                      <Sign of={signOf(change)} />
                      <span>{label}</span>
                    </button>
                  </th>
                  {COLUMNS.map((column) => (
                    <td key={column} role="cell" data-column={column} data-heading={words.heading(column, rows)}>
                      {cells(i)[column]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="row-charts-empty">{words.labels.empty}</p>
        )}
      </div>
    </section>
  );
}

function Switch({ form, onForm, name, labels }: { form: RowChartsForm; onForm: (form: RowChartsForm) => void; name: string; labels: Record<RowChartsForm, string> }) {
  return (
    <div className="row-charts-switch" role="group" aria-label={name} onKeyDown={(event) => walk(event, (to) => onForm(FORMS[to]!))}>
      {FORMS.map((each) => (
        <button key={each} type="button" aria-pressed={each === form} tabIndex={each === form ? 0 : -1} onClick={() => onForm(each)}>
          {labels[each]}
        </button>
      ))}
    </div>
  );
}
