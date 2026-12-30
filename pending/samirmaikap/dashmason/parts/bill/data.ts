export type BillItem = {
  id: string;
  name: string;
  /** Below zero for something that was given back. */
  quantity: number;
  /** The price of one. `null` while it is missing. */
  price: number | null;
};

export type BillValue = {
  items: BillItem[];
  /** `false` while the discount is switched off. */
  hasDiscount?: boolean;
};

export type Sums = {
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  paid: number;
  /** Still to pay. */
  left: number;
  /** Paid more than the bill comes to. */
  owed: number;
};

export type BillLabels = {
  subtotal: string;
  discount: string;
  shipping: string;
  tax: string;
  total: string;
  totalSoFar: string;
  paid: string;
  left: string;
  owed: string;
  locked: string;
  whyLocked: string;
  items: (count: number) => string;
  lines: (count: number) => string;
  more: (count: number) => string;
  each: (price: string) => string;
  times: (quantity: string, price: string) => string;
  returned: string;
  missing: string;
  quantity: string;
  price: string;
  enterNumber: string;
  enterPrice: string;
  oneMore: string;
  oneLess: string;
  remove: string;
  removed: (name: string) => string;
  add: string;
  added: (name: string) => string;
  addFirst: string;
  notFound: string;
  switchOff: string;
  discountOff: string;
  switchOn: string;
  undo: string;
  undone: string;
  close: string;
  empty: string;
  open: string;
  fold: string;
};

export const defaultLabels: BillLabels = {
  subtotal: 'Subtotal',
  discount: 'Discount',
  shipping: 'Shipping',
  tax: 'Tax',
  total: 'Total',
  totalSoFar: 'Total so far',
  paid: 'Paid',
  left: 'Still to pay',
  owed: 'To give back',
  locked: 'Paid in full',
  whyLocked: 'This one is paid, so nothing changes any more',
  items: (count) => (count === 1 ? '1 item' : `${count} items`),
  lines: (count) => (count === 1 ? '1 line' : `${count} lines`),
  more: (count) => `${count} more`,
  each: (price) => `${price} each`,
  times: (quantity, price) => `${quantity} at ${price}`,
  returned: 'Given back',
  missing: 'Price missing',
  quantity: 'How many',
  price: 'Price',
  enterNumber: 'Enter a number',
  enterPrice: 'Enter a price',
  oneMore: 'One more',
  oneLess: 'One less',
  remove: 'Take out',
  removed: (name) => `${name} is out`,
  add: 'Add a line',
  added: (name) => `${name} is on the bill`,
  addFirst: 'Add the first one',
  notFound: 'Nothing found',
  switchOff: 'Switch off',
  discountOff: 'Discount is off',
  switchOn: 'Put it back',
  undo: 'Undo',
  undone: 'Undone',
  close: 'Done',
  empty: 'No lines yet',
  open: 'Open the bill',
  fold: 'Make small',
};

export type BillProps = {
  /** Such as "Order #4827". */
  title: string;
  /** Whose bill it is. */
  note?: string;
  /** The lines, and whether the discount counts. With it you steer the bill from outside. */
  value?: BillValue;
  defaultValue?: BillValue;
  onChange?: (value: BillValue, sums: Sums) => void;
  /** What can be added. */
  catalog?: BillItem[];
  /** `rate` is a share: 0.1 takes ten percent off the lines. */
  discount?: { code: string; rate: number };
  shipping?: number;
  /** A share of the lines after the discount: 0.2 for twenty percent. */
  taxRate?: number;
  /** What was paid already. */
  paid?: number;
  /** Nothing can be changed any more. */
  disabled?: boolean;
  /** The `id` of the line that is being changed. */
  selected?: string | null;
  defaultSelected?: string | null;
  onSelect?: (selected: string | null) => void;
  /** `false` draws the small form. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  currency?: string;
  locale?: string;
  labels?: Partial<BillLabels>;
};

export type Words = ReturnType<typeof wordsFor>;

/** Everything that turns a number into words, and typed words into a number. */
export function wordsFor({ locale = 'en-US', currency = 'USD', labels }: BillProps) {
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const symbol = money.formatToParts(0).find(({ type }) => type === 'currency')?.value ?? '';
  return {
    labels: { ...defaultLabels, ...labels },
    symbol,
    /** How many cents a dollar has. */
    cents: 10 ** (money.resolvedOptions().maximumFractionDigits ?? 2),
    money: (amount: number) => money.format(amount || 0),
    number: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format,
    percent: new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format,
    read: (text: string) => readNumber(text.replace(symbol, '')),
  };
}

/** Reads "1,200.50", "24,5" and "1.5". The last mark with one or two figures behind it is the decimal one. `null` for nothing, `NaN` for what is no number. */
function readNumber(text: string) {
  const bare = text.replace(/[\s\p{Sc}'’]/gu, '');
  if (!bare) return null;
  const [, sign, whole = '', part = ''] = /^([-−]?)(\d[\d.,]*?)(?:[.,](\d{0,2}))?$/.exec(bare) ?? [];
  const figures = whole.replace(/[.,]/g, '');
  return figures && figures.length < 9 ? Number(`${sign ? '-' : ''}${figures}.${part}`) : NaN;
}

/** What a line comes to, in whole cents. */
const centsOf = ({ quantity, price }: BillItem, cents: number) => Math.round(quantity * Math.round((price ?? 0) * cents));

export const amountOf = (item: BillItem, { cents }: Words) => centsOf(item, cents) / cents;

/** Works the bill out. It counts in cents, so nothing is ever off by one. */
export function addUp({ items, hasDiscount = true }: BillValue, { discount, shipping = 0, taxRate = 0, paid = 0 }: BillProps, { cents }: Words): Sums {
  const subtotal = items.reduce((sum, item) => sum + centsOf(item, cents), 0);
  const off = hasDiscount && discount ? Math.max(0, Math.round(subtotal * discount.rate)) : 0;
  const tax = Math.round((subtotal - off) * taxRate);
  const sent = items.length > 0 ? Math.round(shipping * cents) : 0;
  const total = subtotal - off + sent + tax;
  const had = Math.round(paid * cents);
  return {
    subtotal: subtotal / cents,
    discount: off / cents,
    shipping: sent / cents,
    tax: tax / cents,
    total: total / cents,
    paid: had / cents,
    left: Math.max(0, total - had) / cents,
    owed: Math.max(0, had - total) / cents,
  };
}

/** How much of the bill is paid, from 0 to 1. */
export const shareOfPaid = ({ total, paid }: Sums) => (total > paid ? paid / total : 1);

/** "4 items", or "3 lines" where halves are counted, as with hours. */
export function countOf(items: BillItem[], { labels }: Words) {
  const count = items.reduce((sum, { quantity }) => sum + Math.max(0, quantity), 0);
  return Number.isInteger(count) ? labels.items(count) : labels.lines(items.length);
}
