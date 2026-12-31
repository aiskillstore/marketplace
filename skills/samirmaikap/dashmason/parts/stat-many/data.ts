import type { ReactNode } from 'react';

/** One figure of the day. */
export type ManyItem = {
  /** The name of the figure, such as "Revenue". */
  label: string;
  /** The figure. `null` when there is none yet. */
  value: number | null;
  /** How the figure is written. With `percent`, 2.1 means 2.1%. Default: `number`. */
  format?: 'number' | 'money' | 'percent';
  /** Digits after the point. Default: what the currency uses, 1 for percent, at most 2 for numbers. */
  digits?: number;
  /** The change in percent: 6.2 is written as "Up 6.2%", -2 as "Down 2.0%". */
  change?: number;
  /** Which way is good news. `down` for costs, returns and churn. Default: `up`. */
  goodWhen?: 'up' | 'down';
  /** How it stands, when you give no `change`. */
  trend?: 'better' | 'same' | 'worse';
  /** Your own words in place of the ones made from `change` or `trend`. */
  changeText?: string;
  /** Soft, Sheet and Two-tone: any icon that takes its colour from `currentColor`. */
  icon?: ReactNode;
  /** Words in place of the change when `value` is `null`. */
  emptyText?: string;
};

export type ManyLabels = typeof defaultLabels;

/** Every word the card adds to yours. */
export const defaultLabels = {
  up: 'Up {change}',
  down: 'Down {change}',
  better: 'Better than before',
  same: 'Same as before',
  worse: 'Worse than before',
  /** One figure has no value. */
  empty: 'Nothing yet',
  /** There are no figures at all. */
  none: 'No figures yet',
};

export type ManyProps = {
  /** The figures, the most important one first. */
  items: ManyItem[];
  /** The name of all of them together, for a screen reader. Default: "Key figures". */
  label?: string;
  /** Default: `en-US`. Always the same on the server and in the browser. */
  locale?: string;
  /** Default: `USD`. */
  currency?: string;
  labels?: Partial<ManyLabels>;
  /** The figure that has the word, counted from 0. Leave it out and the card remembers it by itself. */
  selected?: number;
  /** The figure that has the word at first. Default: 0. */
  defaultSelected?: number;
  /** Somebody gave the word to another figure. */
  onSelect?: (index: number) => void;
};

/** One figure in words. */
export type Figure = {
  name: string;
  value: string;
  /** How it stands. It is read when the figure has the word. */
  line: string;
  trend?: 'better' | 'same' | 'worse';
  /** All of it, for a screen reader. */
  spoken: string;
};

export function readFigures({ items, locale = 'en-US', currency = 'USD', ...props }: ManyProps): Figure[] {
  const labels = { ...defaultLabels, ...props.labels };
  const percent = new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const write = (value: number, { format = 'number', digits = format === 'percent' ? 1 : undefined }: ManyItem) => {
    const fraction = digits === undefined ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits };
    if (format === 'money') return new Intl.NumberFormat(locale, { style: 'currency', currency, ...fraction }).format(value);
    if (format === 'percent') return new Intl.NumberFormat(locale, { style: 'percent', ...fraction }).format(value / 100);
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 2, ...fraction }).format(value);
  };

  return items.map((item) => {
    const { label: name, value, change, changeText, goodWhen = 'up', emptyText } = item;
    if (value === null) {
      const line = emptyText ?? labels.empty;
      return { name, value: '–', line, spoken: `${name}, ${line}` };
    }
    const trend = change === undefined ? item.trend : change === 0 ? 'same' : change > 0 === (goodWhen === 'up') ? 'better' : 'worse';
    const moved = change ? labels[change > 0 ? 'up' : 'down'].replace('{change}', percent.format(Math.abs(change) / 100)) : '';
    const line = changeText ?? (moved || (trend ? labels[trend] : ''));
    // Coral says that it is worse. When your own words may not say it, the screen reader does
    const spoken = [name, write(value, item), line, trend === 'worse' && changeText !== undefined && labels.worse].filter(Boolean).join(', ');
    return { name, value: write(value, item), line, trend, spoken };
  });
}
