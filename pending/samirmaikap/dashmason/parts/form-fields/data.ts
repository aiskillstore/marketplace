import type { FormEvent } from 'react';

export type FormItem = {
  /** The name of the answer in the form data, such as "price". Every item needs its own. */
  name: string;
  /** What is asked, such as "Price". */
  label: string;
  /**
   * `money` takes 24.00, `number` whole numbers, `code` letters, numbers and dashes, `long` several lines.
   * The browser itself looks at `email`, `tel` and `url`. Default: `text`.
   */
  type?: 'text' | 'email' | 'tel' | 'url' | 'money' | 'number' | 'code' | 'long';
  /** The answers to choose from. With them the question is a list, whatever its type. */
  options?: string[];
  required?: boolean;
  disabled?: boolean;
  /** Words in an empty field. Default: "Type here", or "Choose one" for a list. */
  placeholder?: string;
  maxLength?: number;
  /** Where the scale of this number ends in Knob and Stretch. More can still be typed, and then the scale grows. Without it the scale fits the answer. */
  scaleTo?: number;
  /** A rule of your own, written as for the `pattern` of an input. */
  pattern?: string;
  /** Your own words when an answer breaks the rule. */
  wrongText?: string;
  /** A mistake that you found, such as a name that is taken. It goes when the answer changes. */
  error?: string;
};

/** The answers as they are typed, by the name of their item. */
export type FormValues = Record<string, string>;

export const defaultLabels = {
  submit: 'Save',
  saved: 'Saved',
  count: '{count} of {total} filled in',
  /** Stands in the middle of Clover, under the number of right answers. */
  of: 'of {total}',
  placeholder: 'Type here',
  /** Stands in its place where there is little room, in a narrow Knob. */
  short: 'Type',
  choose: 'Choose one',
  missing: '{label} is still empty.',
  money: '{label} must be a number, like {example}.',
  number: '{label} must be a whole number, like {example}.',
  code: '{label} can hold letters, numbers and dashes.',
  /** Only heard by a screen reader: the names of the two buttons beside a number. */
  less: 'One less',
  more: 'One more',
  /** Stands over the amount in Stretch: the price times the number. */
  worth: 'Worth',
};

export type FormLabels = typeof defaultLabels;

export type FormProps = {
  /** What the form is for, such as "Add a product". */
  title: string;
  /** The questions, in order. */
  items: FormItem[];
  value?: FormValues;
  defaultValue?: FormValues;
  onChange?: (value: FormValues) => void;
  /** The name of the item that is open, `null` for none. */
  open?: string | null;
  defaultOpen?: string | null;
  onOpenChange?: (name: string | null) => void;
  /** Called when every answer is right. Read them with `new FormData(event.currentTarget)`. "Saved" waits for a promise. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  /** Where the browser posts the answers when there is no `onSubmit`. */
  action?: string;
  disabled?: boolean;
  /** Default: `en-US`. Always the same on the server and in the browser. */
  locale?: string;
  /** Default: `USD`. */
  currency?: string;
  /** Your words for the texts that the form writes itself. */
  labels?: Partial<FormLabels>;
};

export type FormWords = ReturnType<typeof createWords>;

/** Everything that the form writes itself. */
export function createWords({ locale = 'en-US', currency = 'USD', ...props }: FormProps) {
  const labels = { ...defaultLabels, ...props.labels };
  const examples = {
    money: new Intl.NumberFormat(locale, { minimumFractionDigits: 2 }).format(24),
    number: new Intl.NumberFormat(locale).format(64),
  };
  const parts = new Intl.NumberFormat(locale, { style: 'currency', currency }).formatToParts(0);
  const cents = Math.min(2, new Intl.NumberFormat(locale, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2);
  const symbol = parts.find(({ type }) => type === 'currency')?.value ?? '';
  const isBefore = parts[0]?.type === 'currency';

  return {
    labels,
    /** The sign of the currency, before or after the amount as the language has it. */
    before: ({ type }: FormItem) => (type === 'money' && isBefore ? symbol : ''),
    after: ({ type }: FormItem) => (type === 'money' && !isBefore ? `\u00a0${symbol}` : ''),
    placeholder: ({ placeholder, options }: FormItem) => placeholder ?? (options ? labels.choose : labels.placeholder),
    missing: ({ label }: FormItem) => fill(labels.missing, { label }),
    count: (count: number, total: number) => fill(labels.count, { count, total }),

    /** A number as somebody would type it: with the decimal sign of the language, and with cents as long as the field takes them. */
    write({ type, maxLength = 12 }: FormItem, value: number) {
      const typed = (digits: number) =>
        new Intl.NumberFormat(locale, { useGrouping: false, numberingSystem: 'latn', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.min(Math.max(0, value), 10 ** maxLength - 1));
      const exact = typed(type === 'money' ? cents : 0);
      return exact.length <= maxLength ? exact : typed(0);
    },

    /** An amount to read. A `money` question makes it one of the currency. Large ones on a scale are shortened. */
    amount: (value: number, isMoney: boolean, digits = isMoney ? cents : 0) =>
      new Intl.NumberFormat(locale, {
        ...(isMoney && { style: 'currency', currency }),
        ...(digits || value < 1e4 ? { minimumFractionDigits: digits, maximumFractionDigits: digits } : { notation: 'compact' }),
      }).format(value),

    /** What is wrong with an answer. Without words of ours the browser has its own, in the language of the reader. */
    wrong({ type, label, pattern, wrongText }: FormItem, fallback: string) {
      if (wrongText) return wrongText;
      if (pattern) return fallback;
      if (type === 'money' || type === 'number') return fill(labels[type], { label, example: examples[type] });
      return type === 'code' ? fill(labels.code, { label }) : fallback;
    },
  };
}

/** The number in an answer, or `null` when there is none. */
export function read(text: string) {
  const value = Number.parseFloat(text.replace(',', '.'));
  return Number.isFinite(value) ? Math.max(0, value) : null;
}

function fill(text: string, values: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (name, key: string) => String(values[key] ?? name));
}

/** Only free words may run over several lines. A price, a code or a list stays on one. */
export const isWordy = ({ type = 'text', options, pattern }: FormItem) => type === 'text' && !options && !pattern;

export const isNumeric = ({ type }: FormItem) => type === 'money' || type === 'number';

/** Where each layer of a pile begins. The open one is taller. With none open all are the same, `even` px each. */
export function pile(questions: { isOpen: boolean }[], closed: number, opened: number, even?: number) {
  const height = closed * (questions.length - 1) + opened;
  const open = questions.findIndex(({ isOpen }) => isOpen);
  const step = even ?? height / questions.length;
  return { height, tops: questions.map((_, index) => (open < 0 ? step * index : closed * index + (index > open ? opened - closed : 0))) };
}

/** One question in the first row, two in the second, one in the third, and so on. */
export function rowsOf<Item>(items: Item[]) {
  const rows: Item[][] = [];
  for (let at = 0; at < items.length; ) {
    const count = rows.length % 2 ? 2 : 1;
    rows.push(items.slice(at, at + count));
    at += count;
  }
  return rows;
}
