export type ProgressItem = {
  /** The name of the job. Each name stands only once in a card. */
  label: string;
  /** How much is done. */
  value: number;
  /** How much there is in all. Leave it out while nobody knows yet. */
  total?: number;
  /** How much is in hand right now, on top of `value`. */
  active?: number;
  /** For a measure that should stay low, such as a return rate: the most it may be. Then `total` is not needed. */
  limit?: number;
  /** `percent` takes 3.4 for 3.4%. */
  format?: 'number' | 'percent';
  /** Stands in place of the numbers, such as "14:00" for the time that is gone. */
  text?: string;
  /** When it will be done, such as "Done about 15:55". */
  expected?: string;
  /** When it has to be done, such as "pickup at 17:00". */
  due?: string;
  /** Why it stopped, such as "Printer is offline". A job with an error is a stopped job. */
  error?: string;
};

export type ProgressLabels = {
  of: string;
  limit: string;
  soFar: string;
  counting: string;
  left: string;
  done: string;
  stopped: string;
  stoppedAt: string;
  active: string;
  over: string;
  under: string;
  overBy: string;
  points: string;
  retry: string;
  trying: string;
  moving: string;
  empty: string;
};

export type ProgressProps = {
  /** The jobs. The first one is shown large. */
  items: ProgressItem[];
  /** The heading over a list of jobs. A design that shows one job takes its name as the heading. */
  title?: string;
  /** A few words at the right of the heading, such as "19 Dec, 14:00". */
  hint?: string;
  /** Makes a stopped job move again. Return a promise and the button says "Trying…" until it is settled. */
  onRetry?: (item: ProgressItem, index: number) => unknown;
  locale?: string;
  /** Your own words for the ones the card writes itself. */
  labels?: Partial<ProgressLabels>;
};

const english: ProgressLabels = {
  of: 'of {total}',
  limit: 'limit {limit}',
  soFar: 'so far',
  counting: 'Still counting',
  left: '{count} left',
  done: 'All done',
  stopped: 'Stopped',
  stoppedAt: 'Stopped at {count}',
  active: '{count} in progress now',
  over: '{amount} over the limit of {limit}',
  under: '{amount} under the limit of {limit}',
  overBy: '{amount} over',
  points: '{count} points',
  retry: 'Try again',
  trying: 'Trying…',
  moving: 'Moving again',
  empty: 'Nothing to do yet',
};

export const wordsOf = ({ labels }: ProgressProps): ProgressLabels => ({ ...english, ...labels });

/** A piece of a line. The number in it may stand larger than the words. */
export type Piece = { text: string; isNumber: boolean };

export type Reading = ReturnType<typeof readItem>;

const share = (part: number, whole: number) => (whole > 0 ? Math.max(0, Math.min(1, part / whole)) : 1);

const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (all, name: string) => values[name] ?? all);

/** Everything the drawings need to know about one job: its shares, its state and its words. */
export function readItem(item: ProgressItem, index: number, locale = 'en-US', words: ProgressLabels) {
  const { value, total, limit, active = 0, error, text } = item;
  const isMeasure = limit !== undefined;
  const whole = limit ?? total;
  const digits = item.format === 'percent' ? 1 : 0;
  const plain = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: 1 });
  const short = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 });
  const percent = new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const write = (amount: number, inFull = false) =>
    item.format === 'percent' ? percent.format(amount / 100) : (amount >= 1e6 && !inFull ? short : plain).format(amount);

  const left = whole === undefined ? 0 : Math.max(0, whole - value);
  const beyond = isMeasure ? Math.max(0, value - limit) : 0;
  const state = error
    ? 'stopped'
    : isMeasure
      ? beyond > 0
        ? 'over'
        : 'under'
      : whole === undefined
        ? 'counting'
        : left > 0
          ? active > 0
            ? 'moving'
            : 'still'
          : 'done';

  const cut = (template: string, amount: string): Piece[] =>
    template.split(/\{\w+\}/).flatMap((words, i) => {
      const piece = { text: words.trim(), isNumber: false };
      return (i ? [{ text: amount, isNumber: true }, piece] : [piece]).filter(({ text }) => text);
    });
  const rest: Piece[] =
    text !== undefined
      ? []
      : {
          stopped: () => cut(words.stopped, ''),
          over: () => cut(words.overBy, plain.format(beyond)),
          under: () => [],
          counting: () => cut(words.counting, ''),
          moving: () => cut(words.left, write(left)),
          still: () => cut(words.left, write(left)),
          done: () => cut(words.done, ''),
        }[state]();

  const ofWhole = (inFull: boolean) =>
    whole === undefined ? words.soFar : isMeasure ? fill(words.limit, { limit: write(whole, inFull) }) : fill(words.of, { total: write(whole, inFull) });
  const figure = text ?? write(value);
  const of = text === undefined ? ofWhole(false) : '';
  const byLimit = Math.abs(value - (limit ?? 0));
  const amount = item.format === 'percent' ? fill(words.points, { count: plain.format(byLimit) }) : write(byLimit);
  const against = isMeasure ? fill(beyond > 0 ? words.over : words.under, { amount, limit: write(limit) }) : '';
  const restLine = rest.map((piece) => piece.text).join(' ');
  const stoppedAt = fill(words.stoppedAt, { count: write(value) });

  return {
    item,
    index,
    state,
    isMeasure,
    /** How much is done, and how much is done or in hand, both from 0 to 1. */
    done: whole === undefined ? 0 : share(value, whole),
    front: whole === undefined ? 0 : share(value + active, whole),
    /** How far a measure is over its limit, as a share of the limit. */
    over: isMeasure && limit > 0 ? beyond / limit : 0,
    /** "119" and "of 142" and "23 left". */
    figure,
    of,
    whole: whole === undefined ? '' : write(whole),
    rest,
    restLine,
    /** The same in one line, for a small place. */
    count:
      text ?? (state === 'stopped' ? stoppedAt : state === 'done' ? words.done : isMeasure ? figure : `${figure} ${of}`),
    brief:
      text ??
      (state === 'stopped'
        ? stoppedAt
        : isMeasure
          ? [figure, restLine].filter(Boolean).join(', ')
          : state === 'counting'
            ? `${figure} ${of}`
            : restLine),
    active: state === 'moving' ? fill(words.active, { count: write(active) }) : '',
    activeCount: state === 'moving' ? write(active) : '',
    against,
    /** What a screen reader says for the bar. */
    spoken:
      text ??
      [`${write(value, true)} ${ofWhole(true)}`, error ? `${words.stopped}: ${error}` : against || restLine].filter(Boolean).join(', '),
  };
}

/** The role of the drawing, its name and its number. While the whole is not known there is no number to give. */
export function roleOf({ item, isMeasure, spoken }: Reading) {
  const whole = item.limit ?? item.total;
  return {
    role: isMeasure ? 'meter' : 'progressbar',
    'aria-label': item.label,
    'aria-valuetext': spoken,
    ...(whole !== undefined && { 'aria-valuemin': 0, 'aria-valuemax': Math.max(whole, item.value), 'aria-valuenow': item.value }),
  };
}

/** The first letter as a capital, for words that begin a line. */
export const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** "Done about 15:55, pickup at 17:00" */
export const datesOf = ({ item }: Reading) => capital([item.expected, item.due].filter(Boolean).join(', '));
