/** What the numbers say: from a customer's points to a ranking and its words. No React in here. */

export type RankingPoint = {
  /** What it is: 'Walnut serving board'. */
  x: string;
  /** null where there is no number. */
  y: number | null;
};

export type RankingSeries = { name: string; points: RankingPoint[] };

export type RankingLabels = {
  /** Under the one you press. */
  share: string;
  /** In place of a share that would be rounded to nothing. */
  tiny: string;
  /** In place of the share for the first one. */
  best: string;
  /** Opens the rest of a long list. */
  more: string;
  /** Closes it again. */
  less: string;
  /** Lineup: the two arrows of a row that is longer than the card. */
  back: string;
  on: string;
  /** There is no number for this one. */
  noData: string;
  /** Nothing to rank at all, and the line under it. */
  empty: string;
  hint: string;
  /** What a screen reader reads before the share. */
  spoken: string;
};

export type BarRankingProps = {
  title: string;
  /** What is ranked, in any order. The chart sorts it. */
  series: RankingSeries;
  /** 'percent' takes 82 for 82%. */
  format?: 'money' | 'number' | 'percent';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** How many stand there before the button for the rest. Lineup shows all and moves sideways instead. */
  limit?: number;
  labels?: Partial<RankingLabels>;
};

export type Row = {
  name: string;
  /** '$42,860' */
  amount: string;
  /** How long the bar is, from 0 to 1. The first one is 1. A bar cannot be shorter than nothing. */
  part: number;
  /** '78% of the first'. Empty for the first one, and where nothing is above zero. */
  share: string;
  spoken: string;
};

const defaultLabels: RankingLabels = {
  share: '{share} of the first',
  tiny: 'under {share}',
  best: 'The best one',
  more: '{count} more',
  less: 'Show fewer',
  back: 'The ones before',
  on: 'The ones after',
  noData: 'No data',
  empty: 'Nothing sold yet',
  hint: 'Your best sellers stand here after the first sale.',
  spoken: 'Number {place}: {name}, {amount}',
};

const fill = (label: string, words: Record<string, string | number>) => label.replace(/\{(\w+)\}/g, (all, name: string) => String(words[name] ?? all));

/** Writes amounts the way the reader's language does. Without cents where no amount has any. */
function amountWriter({ format = 'number', currency = 'USD', locale = 'en-US' }: BarRankingProps, values: number[]) {
  const isWhole = values.every((value) => Number.isInteger(value));
  const writer = new Intl.NumberFormat(locale, {
    ...(format === 'money' && { style: 'currency', currency, ...(isWhole && { minimumFractionDigits: 0, maximumFractionDigits: 0 }) }),
    ...(format === 'percent' && { style: 'percent', maximumFractionDigits: 1 }),
    ...(format === 'number' && { maximumFractionDigits: 2 }),
  });
  return (value: number) => writer.format(format === 'percent' ? value / 100 : value);
}

/** Sorts the points, the largest first and the ones without a number last, and writes their words. */
export function readRanking(props: BarRankingProps) {
  const labels = { ...defaultLabels, ...props.labels };
  const points = props.series.points.map(({ x, y }) => ({ name: x, value: typeof y === 'number' && Number.isFinite(y) ? y : null }));
  points.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || 0);
  const write = amountWriter(props, points.flatMap(({ value }) => value ?? []));
  const percent = new Intl.NumberFormat(props.locale ?? 'en-US', { style: 'percent', maximumFractionDigits: 0 });
  const top = Math.max(0, points[0]?.value ?? 0);

  const rows = points.map(({ name, value }, i): Row => {
    const amount = value === null ? labels.noData : write(value);
    const part = top && value !== null ? value / top : 0;
    const isTiny = part > 0 && part < 0.01;
    const share = i && top && value !== null ? fill(labels.share, { share: isTiny ? fill(labels.tiny, { share: percent.format(0.01) }) : percent.format(part) }) : '';
    return {
      name,
      amount,
      part: Math.max(0, part),
      share,
      spoken: fill(labels.spoken, { place: i + 1, name, amount }) + (share && `, ${share}`),
    };
  });
  return { rows, say: (label: keyof RankingLabels, words: Record<string, string | number> = {}) => fill(labels[label], words) };
}
