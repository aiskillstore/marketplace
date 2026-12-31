/** What the numbers say: from a customer's points to groups, their ranges and their words. No React in here. */

export type SizePoint = {
  /** Where the group ends: 50 for the orders up to $50. null: it has no end and holds everything above the others. */
  x: number | null;
  /** How many there are. null where there is no number. */
  y: number | null;
};

export type BarSpreadLabels = {
  /** The first group. */
  upTo: string;
  between: string;
  /** The last group, if it has no end. */
  over: string;
  /** The only group, if it has no end. */
  only: string;
  /** How many of all lie in a group. */
  share: string;
  /** All of them. Only a screen reader says it. */
  all: string;
  /** There is no number for this group. */
  noData: string;
  /** Nothing to draw at all. */
  empty: string;
};

export type BarSpreadProps = {
  title: string;
  /** What is counted, such as 'orders', and one point for each group, in any order. */
  series: { name: string; points: SizePoint[] };
  /** A size. The group it lies in is the one you begin with. Left out: the group that holds the most. */
  now?: number;
  /** How the sizes are written. 'percent' takes 82 for 82%. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** Pixels of the drawing with its sizes. Left out: what the design looks best at. */
  height?: number;
  labels?: Partial<BarSpreadLabels>;
};

export type Group = {
  value: number | null;
  /** How large it is drawn: never below zero. A missing number is zero too. */
  size: number;
  /** '$75 to $100' */
  range: string;
  /** '31 of 142 orders' */
  share: string;
  spoken: string;
};

export type Write = (value: number) => string;

export const defaultLabels: BarSpreadLabels = {
  upTo: 'Up to {to}',
  between: '{from} to {to}',
  over: 'More than {from}',
  only: 'Any size',
  share: '{count} of {all} {name}',
  all: '{all} {name}',
  noData: 'No number',
  empty: 'No {name} yet',
};

const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (all, name: string) => words[name] ?? all);

export function readGroups(props: BarSpreadProps) {
  const { series, now, format = 'number', currency = 'USD', locale = 'en-US' } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const { name } = series;

  const points = series.points.filter(({ x }) => x === null || Number.isFinite(x)).sort((a, b) => (a.x ?? Infinity) - (b.x ?? Infinity));
  const values = points.map(({ y }) => (Number.isFinite(y) ? y : null));
  const sizes = values.map((value) => Math.max(0, value ?? 0));
  const all = sizes.reduce((sum, size) => sum + size, 0);
  const tops = points.map(({ x }) => x);
  /** Where one group ends and the next begins. A last group with an end has one more, which stands in its name only. */
  const ends = tops.slice(0, -1).map(Number);

  const writer = (options: Intl.NumberFormatOptions, scale = 1): Write => {
    const write = new Intl.NumberFormat(locale, options);
    return (value) => write.format(value / scale);
  };
  const style: Intl.NumberFormatOptions = format === 'money' ? { style: 'currency', currency } : format === 'percent' ? { style: 'percent' } : {};
  const scale = format === 'percent' ? 100 : 1;
  const isWhole = tops.every((x) => x === null || Number.isInteger(x));
  /** Sizes and counts in full, and then with less and less room. */
  const writeSize = [
    writer({ ...style, ...(isWhole ? { maximumFractionDigits: 0 } : format === 'money' ? {} : { maximumFractionDigits: 2 }) }, scale),
    // Without the least number of decimals a server can write $25.0 where a browser writes $25
    writer({ ...style, notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 2 }, scale),
  ];
  const writeCount = [writer({ maximumFractionDigits: 2 }), writer({ notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 }), writer({ notation: 'compact' })];

  /** The name of a group, with its sizes written in one of the two ways. */
  const rangeOf = (i: number, write: Write = writeSize[0]!) => {
    const [from, to] = [tops[i - 1], tops[i]];
    if (from == null) return to == null ? labels.only : fill(labels.upTo, { to: write(to) });
    return to == null ? fill(labels.over, { from: write(from) }) : fill(labels.between, { from: write(from), to: write(to) });
  };
  const total = fill(labels.all, { all: writeCount[0]!(all), name });
  const groups = values.map((value, i): Group => {
    const range = rangeOf(i);
    const share = value === null ? labels.noData : fill(labels.share, { count: writeCount[0]!(value), all: writeCount[0]!(all), name });
    return { value, size: sizes[i]!, range, share, spoken: `${range}, ${share}` };
  });

  const asked = now === undefined ? -1 : tops.findIndex((x) => x === null || now <= x);
  const top = Math.max(0, ...sizes);
  return {
    /** Empty if there is nothing to draw. */
    groups: all ? groups : [],
    ends,
    total,
    sum: all,
    /** The most that one group holds. */
    top,
    /** The group you begin with. */
    rest: asked >= 0 ? asked : sizes.indexOf(top),
    rangeOf,
    writeSize,
    writeCount,
    empty: fill(labels.empty, { name }),
  };
}

export type Data = ReturnType<typeof readGroups>;
