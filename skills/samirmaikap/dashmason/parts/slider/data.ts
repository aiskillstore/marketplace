/** What a slider takes and what it says. No React in here but the type of an icon. */
import type { ReactNode } from 'react';

/** Two amounts, "From" and "To", or one, "Up to". */
export type Choice = number | [from: number, to: number];

export type Hand = 'from' | 'to';

export type SliderLabels = {
  /** What the items are, in the plural: "orders", "rooms". */
  things: string;
  from: string;
  to: string;
  upTo: string;
  range: string;
  of: string;
  none: string;
  noneHere: string;
  clear: string;
  show: string;
};

export type SliderProps<V extends Choice = [from: number, to: number]> = {
  title: string;
  /** What you choose from, each with its amount. The slider goes from the smallest amount to the largest. */
  items: { label: string; value: number }[];
  /** `[60, 320]` for two handles, `320` for one. Give `value` with `onChange` to steer it yourself, or `defaultValue` to leave it to the slider. */
  value?: V;
  defaultValue?: V;
  onChange?: (value: V extends number ? number : [from: number, to: number]) => void;
  /** Called by the button at the lower right. In a form the button sends the form too. */
  onShow?: () => void;
  /** The name in a form. With two handles the form gets two amounts under this name, the smaller one first. */
  name?: string;
  disabled?: boolean;
  /** Such as 'USD'. Without it the amounts are plain numbers. */
  currency?: string;
  locale?: string;
  /** Stands on the button of Soft, Sheet and Two-tone. */
  icon?: ReactNode;
  labels?: Partial<SliderLabels>;
};

export const defaultLabels: SliderLabels = {
  things: 'items',
  from: 'From',
  to: 'To',
  upTo: 'Up to',
  range: '{from} to {to}',
  of: 'of {total} {things}',
  none: 'No',
  noneHere: '{things} here',
  clear: 'Clear',
  show: 'Show {things}',
};

export const clamp = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value));

/** The amounts, their scale, and how they are written and read. */
export function readScale({ items, currency, locale = 'en-US' }: Pick<SliderProps, 'items' | 'currency' | 'locale'>, [low, high]: readonly [number, number]) {
  const amounts = items.map(({ value }) => value).sort((a, b) => a - b);
  // With nothing to choose from, the slider stands where it stood
  const [min, max] = [amounts[0] ?? low, amounts.at(-1) ?? high];
  const span = max - min || 1;
  const finest = Math.max(0, ...amounts.map((amount) => String(amount).split('.')[1]?.length ?? 0));
  const numbers = new Intl.NumberFormat(locale, currency ? { style: 'currency', currency } : { minimumFractionDigits: finest, maximumFractionDigits: finest });
  const digits = numbers.resolvedOptions().maximumFractionDigits ?? finest;
  const partOf = (type: string) => numbers.formatToParts(0.5).find((part) => part.type === type)?.value;
  const point = partOf('decimal');
  const round = (amount: number, step = 10 ** -digits) => Number((Math.round(amount / step) * step).toFixed(digits));

  return {
    amounts,
    min,
    max,
    span,
    /** One press of an arrow key: 1 between $35 and $604.90. */
    step: Math.max(10 ** -digits, 10 ** Math.floor(Math.log10(span / 100))),
    round,
    /** How far an amount is on the scale, from 0 to 1. When all cost the same, they stand in the middle. */
    share: (amount: number) => (max > min ? (amount - min) / span : 0.5),
    /** The sign of the currency. */
    sign: partOf('currency'),
    write: (amount: number) => numbers.format(amount),
    /** Reads what somebody typed. "60,5" is 60.5, and "1,234" is a thousand and more. */
    read(text: string) {
      const [, whole = '', mark, rest = ''] = text.match(/^(.*?)(?:([.,])(\d*)\D*)?$/)!;
      const isFraction = mark === point || rest.length !== 3;
      const amount = parseFloat(`${whole.replace(/\D/g, '')}${isFraction ? '.' : ''}${rest}`);
      return round(/^\D*[-−]/.test(text) ? -amount : amount);
    },
  };
}

/** Puts words in the places of a label: fill('of {total}', { total: '12' }). */
export const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (place, name: string) => words[name] ?? place);
