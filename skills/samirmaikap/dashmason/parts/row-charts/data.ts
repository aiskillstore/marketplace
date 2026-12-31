/** What a table of small charts shows: from a customer's rows to numbers and words. No React in here. */

export type RowChartsForm = 'line' | 'area' | 'bars';

export type RowChartsStock = { left: number; full: number };

export type RowChartsDays = { fastest: number; usual: number; slowest: number };

/** One row of the table. What is left out, or `null`, is not known: then a dash stands in its place. */
export type RowChartsItem = {
  label: string;
  /** One number for each week, the oldest first. */
  weeks: number[];
  stock?: RowChartsStock | null;
  /** In per cent, such as 23. */
  share?: number | null;
  days?: RowChartsDays | null;
  /** In per cent, such as -20. Left out, it is worked out: the last four weeks against the four before. */
  change?: number | null;
};

/** Every word a person sees or hears. What stands in curly brackets is filled in. */
export const LABELS = {
  item: 'Product',
  weeks: 'Last {count} weeks',
  stock: 'Stock',
  share: 'Share of sales',
  days: 'Days to deliver',
  change: 'Against the 4 weeks before',
  up: '{count} of {total} up',
  line: 'Line',
  area: 'Area',
  bars: 'Bars',
  last: 'last week',
  of: 'of {full}',
  hidden: '{count} more on the back',
  empty: 'Nothing sold yet',
  before: 'Columns before',
  after: 'More columns',
  /** From here on only a screen reader says it. */
  sayWeeks: '{last} last week, {best} in the best week',
  sayStock: '{left} of {full}',
  sayLow: '{left} of {full}, low',
  sayDays: 'usually {usual}, from {fastest} to {slowest}',
  sayMissing: 'no number',
};
export type RowChartsLabels = typeof LABELS;

/** How numbers are written. */
export type RowChartsNumbers = {
  /** Such as `'de-DE'`. */
  locale?: string;
  /** Three letters, such as `'EUR'`. Then the numbers of the weeks are money. */
  currency?: string;
};

export type RowChartsProps = RowChartsNumbers & {
  items: RowChartsItem[];
  /** The heading, and the name of the table for a screen reader. */
  title?: string;
  /** How the weeks are drawn. Left out, the card remembers it by itself. */
  form?: RowChartsForm;
  defaultForm?: RowChartsForm;
  onForm?: (form: RowChartsForm) => void;
  /** The place of the open row, counted from 0, or `null`. Left out, the card remembers it by itself. */
  selected?: number | null;
  defaultSelected?: number | null;
  onSelect?: (index: number | null) => void;
  /** Stock counts as low when less than this part of the full stock is left. 0.2 is a fifth. */
  lowBelow?: number;
  labels?: Partial<RowChartsLabels>;
};

export const LOW_BELOW = 0.2;
export const FORMS: RowChartsForm[] = ['line', 'area', 'bars'];
export const COLUMNS = ['weeks', 'stock', 'share', 'days', 'change'] as const;
export type Column = (typeof COLUMNS)[number];

export type Stock = RowChartsStock & {
  /** From 0 to 1. */
  part: number;
  isLow: boolean;
};

export type Row = {
  label: string;
  weeks: number[];
  last: number | null;
  best: number;
  stock: Stock | null;
  share: number | null;
  days: RowChartsDays | null;
  change: number | null;
};

const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

/** The largest of all numbers that are known, and never less than 1, so that it can be divided by. */
export const largest = (values: (number | null | undefined)[]) => Math.max(1, ...values.map((value) => value ?? 0));

/** The last four weeks against the four before, in per cent. */
function changeOf(weeks: number[]) {
  const before = total(weeks.slice(-8, -4));
  return weeks.length < 8 || before <= 0 ? null : (total(weeks.slice(-4)) / before - 1) * 100;
}

export function readStock(stock: RowChartsStock | null | undefined, lowBelow = LOW_BELOW): Stock | null {
  if (!stock) return null;
  const part = stock.full > 0 ? stock.left / stock.full : 0;
  return { ...stock, part: Math.min(Math.max(part, 0), 1), isLow: stock.full > 0 && part < lowBelow };
}

export function readRows(items: RowChartsItem[], lowBelow?: number): Row[] {
  return items.map(({ label, weeks, stock, share = null, days = null, change = changeOf(weeks) }) => ({
    label,
    weeks,
    last: weeks.at(-1) ?? null,
    best: Math.max(0, ...weeks),
    stock: readStock(stock, lowBelow),
    share,
    days,
    change,
  }));
}

/* ---- Words ---- */

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, name: string) => String(values[name] ?? all));

/** Writes a number: in full, and shorter and shorter where there is no room for that. */
function writer(locale: string, options: Intl.NumberFormatOptions) {
  const full = new Intl.NumberFormat(locale, { ...options, maximumFractionDigits: 0, minimumFractionDigits: 0 });
  const shorter = [1, 0].map((digits) => new Intl.NumberFormat(locale, { ...options, notation: 'compact', maximumFractionDigits: digits, minimumFractionDigits: 0 }));
  const brief = new Intl.NumberFormat(locale, { ...options, notation: 'compact', maximumSignificantDigits: 3 });
  return {
    full: (value: number) => full.format(value),
    /** From 10,000 on in at most three figures, such as 12.4K. */
    brief: (value: number) => (Math.abs(value) < 10_000 ? full : brief).format(value),
    /** All ways to write it, the longest first. */
    all: (value: number) => [full, ...shorter].map((format) => format.format(value)),
  };
}

export const DASH = '–';

export function wordsFor({ locale = 'en-US', currency, labels: own }: RowChartsNumbers & { labels?: Partial<RowChartsLabels> }) {
  const labels: RowChartsLabels = { ...LABELS, ...own };
  const amount = writer(locale, currency ? { style: 'currency', currency } : {});
  const count = writer(locale, {});
  const inPercent = (value: number, signDisplay?: 'exceptZero') =>
    new Intl.NumberFormat(locale, { style: 'percent', signDisplay, maximumFractionDigits: Math.abs(value) < 1 ? 1 : 0 }).format(value / 100).replace('-', '−');

  const percent = (value: number | null) => (value === null ? DASH : inPercent(value));
  const signed = (value: number | null) => (value === null ? DASH : inPercent(value, 'exceptZero'));

  /* What a screen reader says instead of a chart */
  const sayWeeks = (last: number, best: number) => fill(labels.sayWeeks, { last: amount.full(last), best: amount.full(best) });
  const sayStock = ({ left, full, isLow }: Stock) => fill(isLow ? labels.sayLow : labels.sayStock, { left: count.full(left), full: count.full(full) });
  const sayDays = (days: RowChartsDays) => fill(labels.sayDays, days);
  const say = (column: Column, { last, best, stock, share, days, change }: Row) => {
    const said = {
      weeks: last !== null && sayWeeks(last, best),
      stock: stock && sayStock(stock),
      share: share !== null && percent(share),
      days: days && sayDays(days),
      change: change !== null && signed(change),
    }[column];
    return said || labels.sayMissing;
  };

  return {
    labels,
    amount,
    count,
    percent,
    signed,
    sayWeeks,
    sayStock,
    sayDays,
    say,
    of: (full: string) => fill(labels.of, { full }),
    hidden: (rows: number) => fill(labels.hidden, { count: rows }),
    up: (rows: Row[]) => fill(labels.up, { count: rows.filter(({ change }) => (change ?? 0) > 0).length, total: rows.length }),
    heading: (column: Column, rows: Row[]) => (column === 'weeks' ? fill(labels.weeks, { count: Math.max(0, ...rows.map(({ weeks }) => weeks.length)) }) : labels[column]),
  };
}
export type Words = ReturnType<typeof wordsFor>;
