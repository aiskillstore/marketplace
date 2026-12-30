/** What the numbers say: from a customer's steps to shares and words. No React in here. */

export type FunnelItem = {
  /** The name of the step, such as 'Put it in the cart'. */
  label: string;
  /** How many came to it. */
  value: number;
};

/** In your own words, {share}, {step}, {part}, {whole} and {unit} are filled in. */
export type FunnelLabels = {
  /** On a step, and what a screen reader says of it. */
  leave: string;
  /** Above the drawing. The share stands over it in large. */
  leaveAfter: string;
  /** How many that are. */
  count: string;
  /** The same for the last step. */
  end: string;
  /** Carve: what the whole card is. */
  ended: string;
  /** Hundred: what the pins are. */
  hundred: string;
  /** Nobody came at all. */
  empty: string;
};

export type FunnelProps = {
  title: string;
  /** The steps in their order, from three to eight. Everyone in a step has been in the one before it. */
  items: FunnelItem[];
  /** Who or what is counted, in the plural: 'visits'. */
  unit?: string;
  locale?: string;
  /** The label of the step in front, or null for the one after which the largest share leaves. Left out: the card keeps it by itself. */
  selected?: string | null;
  defaultSelected?: string | null;
  /** Another step was chosen: its label, or null for the way back. */
  onSelect?: (label: string | null) => void;
  labels?: Partial<FunnelLabels>;
};

export const defaultLabels: FunnelLabels = {
  leave: '{share} leave',
  leaveAfter: '{share} leave after {step}',
  count: '{part} of {whole}',
  end: '{share} of all {unit} come to the end',
  ended: 'Where {whole} {unit} ended',
  hundred: 'Out of 100 {unit}',
  empty: 'No {unit} yet',
};

export type Weight = 500 | 600 | 700;
/** A sentence in pieces, so that a name in it can be bold. */
export type Run = readonly [text: string, weight: Weight];

/** A number in two lengths: '12,480' and '12.5K'. */
export type Amount = { exact: string; brief: string };

export type Step = {
  label: string;
  value: Amount;
  /** How many leave after it: '−3,625'. Empty where nobody does. */
  loss: Amount;
  /** How large it is drawn, as a part of the first step. Never larger than the one before it. */
  size: number;
  /** How much of `size` leaves after it. */
  gone: number;
  /** Of a hundred who came, how many get here. */
  reach: number;
  isLast: boolean;
  /** Its words: '77%', 'leave after Looked at a product' and '2,473 of 3,215'. */
  share: string;
  sentence: Run[];
  count: string;
  /** '77% leave' */
  tag: string;
  spoken: string;
};

type Words = Record<string, string>;
const fill = (text: string, words: Words) => text.replace(/\{(\w+)\}/g, (whole, name: string) => words[name] ?? whole);

/** A sentence without its share, which stands in large above it. The name of the step is bold, with the quotes around it. */
function sentenceOf(label: string, words: Words): Run[] {
  const text = label.replace('{share}', '').trim();
  const [, before = text, name = '', after = ''] = /^(.*?)(\S*\{step\}\S*)(.*)$/s.exec(text) ?? [];
  const runs: Run[] = [[fill(before, words), 500], [fill(name, words), 700], [fill(after, words), 500]];
  return runs.filter(([piece]) => piece);
}

function createWriter(locale: string) {
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const brief = new Intl.NumberFormat(locale, { notation: 'compact', maximumSignificantDigits: 3 });
  const percent = [0, 1].map((digits) => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: digits }));
  return {
    amount: (value: number, sign = ''): Amount => ({ exact: sign + whole.format(value), brief: sign + (value < 9999.5 ? whole : brief).format(value) }),
    /** Whole percent, and one digit more under ten. Never 100% while somebody stayed, never 0% when somebody left. */
    share: (part: number) => {
      if (part > 0 && part < 0.001) return `<${percent[1]!.format(0.001)}`;
      if (part >= 0.995 && part < 1) return percent[1]!.format(Math.min(part, 0.999));
      return percent[part < 0.0995 ? 1 : 0]!.format(part);
    },
  };
}

/** Turns the items into steps with their shares and words. Without anybody in the first one there are none. */
export function readSteps({ items, unit = 'people', locale = 'en-US', labels: own }: FunnelProps) {
  const labels = { ...defaultLabels, ...own };
  const write = createWriter(locale);
  const values = items.map(({ value }) => (value > 0 && Number.isFinite(value) ? value : 0));
  const first = values[0] ?? 0;
  const lost = values.map((value, i) => Math.max(0, value - (values[i + 1] ?? value)));
  const shares = values.map((value, i) => (value ? lost[i]! / value : 0));
  const sizes = values.map((_, i) => Math.min(...values.slice(0, i + 1)) / first);

  const steps = !first ? [] : items.map(({ label }, i): Step => {
    const isLast = i === items.length - 1;
    const value = write.amount(values[i]!);
    const [part, whole] = isLast ? [values[i]!, first] : [lost[i]!, values[i]!];
    const share = write.share(part / (whole || 1));
    const words = { share, step: label, unit, part: write.amount(part).exact, whole: write.amount(whole).exact };
    const count = fill(labels.count, words);
    const tag = fill(labels.leave, words);
    return {
      label,
      value,
      loss: lost[i] ? write.amount(lost[i], '−') : { exact: '', brief: '' },
      size: sizes[i]!,
      gone: isLast ? 0 : sizes[i]! - sizes[i + 1]!,
      reach: Math.round(sizes[i]! * 100),
      isLast,
      share,
      sentence: sentenceOf(isLast ? labels.end : labels.leaveAfter, words),
      count,
      tag,
      spoken: `${label}, ${value.exact}. ${isLast ? fill(labels.end, words) : tag}, ${count}`,
    };
  });

  const largest = Math.max(0, ...shares);
  /** The step after which the largest share leaves, or -1 if everybody stays. */
  const worst = largest ? shares.indexOf(largest) : -1;
  const whole = write.amount(first).exact;
  return {
    steps,
    worst,
    /** The step in front as long as nobody chooses another one. */
    home: worst < 0 ? Math.max(0, steps.length - 1) : worst,
    /** Under a drawing: '2.1% of all visits end in an order'. */
    end: fill(labels.end, { share: steps.at(-1)?.share ?? '', unit }),
    ended: fill(labels.ended, { whole, unit }),
    hundred: fill(labels.hundred, { unit }),
    empty: fill(labels.empty, { unit }),
  };
}
