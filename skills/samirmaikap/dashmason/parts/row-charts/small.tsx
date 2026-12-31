/* The five small charts on their own, for a table of yours. Soft, Sheet and Two-tone are made of the same ones. */
import type { CSSProperties, ReactNode } from 'react';
import { DASH, readStock, wordsFor } from './data';
import type { RowChartsDays, RowChartsForm, RowChartsLabels, RowChartsNumbers, RowChartsStock } from './data';
import { clamp, round, slopes } from './geometry';
import './small.css';

export type SmallProps = {
  /** Such as `'de-DE'`. */
  locale?: string;
  labels?: Partial<RowChartsLabels>;
  /** Twice as high, with a few more words. */
  large?: boolean;
};

/** A chart that is seen, and the sentence that is heard instead. */
function Small({ kind, large, spoken, isLow, children }: { kind: string; large?: boolean; spoken: string; isLow?: boolean; children: ReactNode }) {
  return (
    <span className={`row-charts-small row-charts-${kind}`} data-large={large || undefined} data-low={isLow || undefined}>
      <span className="row-charts-seen" aria-hidden="true">
        {children}
      </span>
      <span className="row-charts-hidden">{spoken}</span>
    </span>
  );
}

/** A number, short if it is long. Pointing at it shows it in full. */
const Figure = ({ children, full }: { children: string; full?: string }) => (
  <b className="row-charts-figure" data-long={children.length > 5 || undefined} title={full === children ? undefined : full}>
    {children}
  </b>
);

/* ---- The weeks ---- */

/** The weeks as one line on a plate of 100 by 40, which is pulled to the size of its place. */
function weeksPath(weeks: number[], heightOf: (value: number) => number) {
  const values = weeks.length > 1 ? weeks : [weeks[0]!, weeks[0]!];
  const slope = slopes(values);
  const wide = 100 / (values.length - 1);
  const at = (x: number, value: number) => `${round(x * wide)} ${round(heightOf(value))}`;
  return values.map((value, i) => (i ? `C${at(i - 2 / 3, values[i - 1]! + slope[i - 1]! / 3)} ${at(i - 1 / 3, value - slope[i]! / 3)} ${at(i, value)}` : `M${at(0, value)}`)).join('');
}

function WeeksPicture({ weeks, form }: { weeks: number[]; form: RowChartsForm }) {
  const best = Math.max(1, ...weeks);
  const part = (value: number) => Math.max(value, 0) / best;
  const heightOf = (value: number) => 38 - part(value) * 36;
  if (!weeks.length) return <span className="row-charts-picture" />;
  if (form === 'bars') {
    return (
      <span className="row-charts-picture row-charts-bars">
        {weeks.map((value, i) => (
          <i key={i} style={{ height: `${round(Math.max(part(value) * 100, 3))}%` }} />
        ))}
      </span>
    );
  }
  const path = weeksPath(weeks, heightOf);
  return (
    <span className={`row-charts-picture row-charts-${form}`}>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none">
        <path d={form === 'area' ? `${path}V40H0Z` : path} />
      </svg>
      {form === 'line' && <i style={{ top: `${round(heightOf(weeks.at(-1)!) * 2.5)}%` }} />}
    </span>
  );
}

export function RowChartsWeeks({ weeks, form = 'line', locale, currency, labels, large }: SmallProps & RowChartsNumbers & { weeks: number[]; form?: RowChartsForm }) {
  const words = wordsFor({ locale, currency, labels });
  const last = weeks.at(-1);
  return (
    <Small kind="weeks" large={large} spoken={last === undefined ? words.labels.sayMissing : words.sayWeeks(last, Math.max(...weeks))}>
      <WeeksPicture weeks={weeks} form={form} />
      <span className="row-charts-words">
        {last === undefined ? <Figure>{DASH}</Figure> : <Figure full={words.amount.full(last)}>{words.amount.brief(last)}</Figure>}
        {last !== undefined && <small className="row-charts-more">{words.labels.last}</small>}
      </span>
    </Small>
  );
}

/* ---- The stock ---- */

export function RowChartsStockRing({ stock, lowBelow, locale, labels, large }: SmallProps & { stock: RowChartsStock | null; lowBelow?: number }) {
  const words = wordsFor({ locale, labels });
  const read = readStock(stock, lowBelow);
  if (!read) return <Missing kind="stock" large={large} spoken={words.labels.sayMissing} />;
  return (
    <Small kind="stock" large={large} spoken={words.sayStock(read)} isLow={read.isLow}>
      <span className="row-charts-ring">
        <svg viewBox="0 0 40 40">
          <circle cx="20" cy="20" r="15" />
          {read.part > 0 && <circle className="row-charts-full" cx="20" cy="20" r="15" pathLength="100" strokeDasharray={`${round(read.part * 100)} 200`} />}
        </svg>
        {read.isLow && <Sign of="low" />}
      </span>
      <span className="row-charts-words">
        <Figure full={words.count.full(read.left)}>{words.count.brief(read.left)}</Figure>
        <small className="row-charts-of">{words.of(words.count.brief(read.full))}</small>
      </span>
    </Small>
  );
}

const Missing = ({ kind, large, spoken }: { kind: string; large?: boolean; spoken: string }) => (
  <Small kind={kind} large={large} spoken={spoken}>
    <Figure>{DASH}</Figure>
  </Small>
);

/* ---- The share ---- */

/** `most` is the share that fills the bar: the largest one of your table, or 100. */
export function RowChartsShare({ share, most = 100, locale, labels, large }: SmallProps & { share: number | null; most?: number }) {
  const words = wordsFor({ locale, labels });
  if (share === null) return <Missing kind="share" large={large} spoken={words.labels.sayMissing} />;
  return (
    <Small kind="share" large={large} spoken={words.percent(share)}>
      <Figure>{words.percent(share)}</Figure>
      <span className="row-charts-track">{share > 0 && <i style={{ width: `${round(clamp(share / most, 0, 1) * 100)}%` }} />}</span>
    </Small>
  );
}

/* ---- The days ---- */

/** `most` is the number of days at the right end: the slowest of your table. */
export function RowChartsDaysRange({ days, most, locale, labels, large }: SmallProps & { days: RowChartsDays | null; most?: number }) {
  const words = wordsFor({ locale, labels });
  if (!days) return <Missing kind="days" large={large} spoken={words.labels.sayMissing} />;
  const { fastest, usual, slowest } = days;
  const scale = Math.max(most ?? slowest, slowest, 1);
  const at = (value: number) => `${round((value / scale) * 100)}%`;
  // Where the two would touch, they are one word
  const isNear = (slowest - fastest) / scale < 0.3;
  return (
    <Small kind="days" large={large} spoken={words.sayDays(days)}>
      <span className="row-charts-range" style={{ '--from': at(fastest), '--usual': at(usual), '--to': at(slowest) } as CSSProperties}>
        <i />
        <b>{usual}</b>
        {isNear ? (
          <small className="row-charts-more" data-end="both">
            {fastest === slowest ? fastest : `${fastest}–${slowest}`}
          </small>
        ) : (
          <>
            <small className="row-charts-more" data-end="from">
              {fastest}
            </small>
            <small className="row-charts-more" data-end="to">
              {slowest}
            </small>
          </>
        )}
      </span>
    </Small>
  );
}

/* ---- Up or down ---- */

const SIGNS = { up: 'M6 18L18 6M9 6h9v9', down: 'M6 6l12 12M18 9v9H9', same: 'M5 12h14', low: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0' };

/** Up, down or the same. In coral when it is less. */
export const Sign = ({ of }: { of: keyof typeof SIGNS }) => (
  <span className="row-charts-sign" data-sign={of} aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <path d={SIGNS[of]} />
    </svg>
  </span>
);

export const signOf = (change: number | null) => (change && change > 0 ? 'up' : change && change < 0 ? 'down' : 'same');

/** `bare` leaves the arrow out, where it stands elsewhere in the row. */
export function RowChartsChange({ change, bare, locale, labels, large }: SmallProps & { change: number | null; bare?: boolean }) {
  const words = wordsFor({ locale, labels });
  return (
    <Small kind="change" large={large} spoken={change === null ? words.labels.sayMissing : words.signed(change)}>
      {!bare && <Sign of={signOf(change)} />}
      <Figure>{words.signed(change)}</Figure>
    </Small>
  );
}
