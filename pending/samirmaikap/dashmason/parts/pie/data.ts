import type { ReactNode } from 'react';

/** What the numbers say: from a customer's items to shares and words. No React in here. */

export type PieItem = {
  /** The name of the part. Every part needs a different one. */
  label: string;
  value: number;
  /** Any icon that takes its colour from `currentColor`. Only Soft, Sheet and Two-tone show it. */
  icon?: ReactNode;
};

export const defaultLabels = {
  /** What stands for the whole, while no part is chosen. {count} is the number of parts. */
  all: 'all {count} parts',
  /** Nothing to draw yet. */
  empty: 'nothing yet',
};

export type PieLabels = typeof defaultLabels;

export type PieProps = {
  title: string;
  /** What the amounts belong to, such as "Today". */
  period?: string;
  items: PieItem[];
  /** How an amount is written. */
  format?: 'money' | 'number';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** The label of the part that stays chosen, or null. Left out: the chart keeps it by itself. */
  selected?: string | null;
  defaultSelected?: string | null;
  /** A part was pressed. null: the chosen one was pressed again and is let go. */
  onSelect?: (label: string | null) => void;
  labels?: Partial<PieLabels>;
};

export type Part = PieItem & {
  /** Its place in `items`. */
  index: number;
  /** 0 to 1. */
  share: number;
  /** Where it begins and ends in the whole, 0 to 1. */
  from: number;
  to: number;
  amount: string;
  percent: string;
};

/** The parts in the order of the items. An amount below zero takes no room, but the total counts it. */
export function readParts({ items, format = 'number', currency = 'USD', locale = 'en-US' }: Pick<PieProps, 'items' | 'format' | 'currency' | 'locale'>) {
  const amount = new Intl.NumberFormat(locale, format === 'money' ? { style: 'currency', currency } : { maximumFractionDigits: 2 });
  const percent = new Intl.NumberFormat(locale, { style: 'percent' });
  /** No part that is there says 0%, and none says 100% beside another. */
  const write = (share: number) => {
    if (share > 0 && share < 0.005) return `<${percent.format(0.01)}`;
    if (share < 1 && share >= 0.995) return `>${percent.format(0.99)}`;
    return percent.format(share);
  };

  const whole = items.reduce((sum, { value }) => sum + Math.max(0, value), 0);
  let to = 0;
  const parts = items.map((item, index): Part => {
    const share = whole ? Math.max(0, item.value) / whole : 0;
    const from = to;
    to += share;
    return { ...item, index, share, from, to, amount: amount.format(item.value), percent: write(share) };
  });
  return { parts, total: amount.format(items.reduce((sum, { value }) => sum + value, 0)) };
}
