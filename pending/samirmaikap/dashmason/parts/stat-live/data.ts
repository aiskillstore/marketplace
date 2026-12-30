import type { ReactNode } from 'react';

/** One thing that came in: an order, an arrival, a sign-up. */
export type LiveItem = {
  id: string;
  /** When it came, an ISO date with its time. */
  at: string;
  /** Who or what it was. The newest one stands on the card, the others are read out. */
  label?: string;
  /** What it was worth. */
  value?: number;
};

export type LiveLabels = typeof defaultLabels;

/** Every word the card adds to yours. */
export const defaultLabels = {
  /** Who is here at this moment, beside `people`. */
  people: 'visitors now',
  /** Nothing came in the last sixty minutes. */
  empty: 'Nothing yet',
  justNow: 'Just now',
  ago: '{n} min ago',
  /** Turn: how long nothing came after this one. */
  wait: '{n} min wait',
  /** Several came in one minute. */
  several: '{n} at once',
  /** Swarm: how many people one dot stands for. */
  dot: 'One dot is {n}',
};

export type LiveProps = {
  /** What is counted, such as "Orders in the last hour". */
  title: string;
  /** What came in, in any order. The card counts those of the last sixty minutes. */
  items: LiveItem[];
  /** The time it is, an ISO date with its time. From there the card goes on by itself, one step at every full minute. */
  now: string;
  /** How many people are here at this moment. Leave it out and the card does not speak of them. In Swarm every dot is one of them. */
  people?: number;
  /** How `value` is written. Default: `number`. */
  format?: 'number' | 'money';
  /** Default: `USD`. */
  currency?: string;
  /** Default: `en-US`. */
  locale?: string;
  /** The zone for times that end in `Z` or an offset. Other times are shown as you write them. Default: `UTC`. */
  timeZone?: string;
  labels?: Partial<LiveLabels>;
  /** Soft, Sheet and Two-tone: an icon for what is counted. It takes its colour from `currentColor`. */
  icon?: ReactNode;
  /** The `id` of the item that is picked, or `null`. Leave it out and the card remembers it by itself. */
  selected?: string | null;
  defaultSelected?: string | null;
  /** Somebody picked an item, or let go of it. Of several in one minute it is the newest. */
  onSelect?: (id: string | null) => void;
};

const MINUTE = 60_000;

/** Reads a time as the clock on the wall shows it, in whole minutes, so that a server and a browser in different zones write the same. */
function clockReader(timeZone: string) {
  // Swedish writes a time as 2026-12-19 14:06:00, which can be read back
  const clock = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'medium' });
  return (iso: string) => {
    if (!/(Z|[+-]\d\d:?\d\d)$/i.test(iso)) return Math.floor(Date.parse(`${iso}Z`) / MINUTE);
    const instant = Date.parse(iso);
    return Number.isNaN(instant) ? instant : Math.floor(Date.parse(`${clock.format(instant).replace(' ', 'T')}Z`) / MINUTE);
  };
}

/** Everything that came in one minute. */
export type Moment = {
  /** The newest of them. */
  id: string;
  ids: string[];
  /** Whole minutes from then to now, 0 to 59. */
  ago: number;
  count: number;
  /** The minutes until the next one came. 0 for the newest. */
  wait: number;
  time: string;
  age: string;
  /** The small line under the time. */
  since: string;
  /** The same in Turn, where the wait says more than the age. */
  waited: string;
  /** Who and how much, as far as it is known. */
  label: string;
  value: string;
  /** All of it in one sentence, for a screen reader. */
  spoken: string;
};

export type Hour = {
  /** How many came in. */
  count: number;
  total: string;
  /** From the oldest to the newest. */
  moments: Moment[];
  newest?: Moment;
  /** How many people are here, as a number and in words. */
  people?: number;
  crowd?: string;
  /** The time an hour ago, and the time it is. */
  from: string;
  now: string;
  labels: LiveLabels;
  /** A whole number as the locale writes it. */
  number: (value: number) => string;
};

export const fill = (label: string, n: string) => label.replaceAll('{n}', n);

/** The last sixty minutes in words. `passed` is how many minutes went by since `now`. `isEach` gives every item its own moment, also when several share a minute. */
export function readHour(props: LiveProps, passed = 0, isEach?: (count: number) => boolean): Hour {
  const { items, people, format = 'number', locale = 'en-US', currency = 'USD', timeZone = 'UTC' } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const read = clockReader(timeZone);
  const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
  const whole = new Intl.NumberFormat(locale);
  const amount = new Intl.NumberFormat(locale, format === 'money' ? { style: 'currency', currency } : { maximumFractionDigits: 2 });
  const present = read(props.now) + passed;
  const timeOf = (ago: number) => clock.format((present - ago) * MINUTE);

  // What comes in while the card is open may be a little ahead of its clock. That is just now as well
  const recent = items
    .map((item) => ({ item, ago: Math.max(0, present - read(item.at)) }))
    .filter(({ ago }) => ago < 60)
    .sort((a, b) => b.ago - a.ago || Date.parse(a.item.at) - Date.parse(b.item.at));
  const groups: { ago: number; items: LiveItem[] }[] = [];
  const isAlone = isEach?.(recent.length);
  for (const { item, ago } of recent) {
    const last = groups.at(-1);
    if (last?.ago === ago && !isAlone) last.items.push(item);
    else groups.push({ ago, items: [item] });
  }

  const moments = groups.map(({ ago, items }, i): Moment => {
    const newest = items.at(-1)!;
    const count = items.length;
    const wait = ago - (groups[i + 1]?.ago ?? ago);
    const time = timeOf(ago);
    const age = ago ? fill(labels.ago, whole.format(ago)) : labels.justNow;
    const several = count > 1 ? fill(labels.several, whole.format(count)) : '';
    const pause = wait ? fill(labels.wait, whole.format(wait)) : '';
    const label = newest.label ?? '';
    const value = newest.value === undefined ? '' : amount.format(newest.value);
    return {
      id: newest.id,
      ids: items.map(({ id }) => id),
      ago,
      count,
      wait,
      time,
      age,
      since: several || age,
      waited: several || pause || age,
      label,
      value,
      spoken: [time, ...(several ? [several] : [label, value]), age, pause].filter(Boolean).join(', '),
    };
  });

  return {
    count: recent.length,
    total: whole.format(recent.length),
    moments,
    newest: moments.at(-1),
    people,
    crowd: people === undefined ? undefined : whole.format(people),
    from: timeOf(60),
    now: timeOf(0),
    labels,
    number: whole.format,
  };
}

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const round = (value: number) => Math.round(value * 100) / 100;

/** About as wide as Figtree in bold, for one pixel of its size. */
const wide = (text: string) => [...text].reduce((sum, letter) => sum + (/[\s.,:'’]/.test(letter) ? 0.28 : 0.61), 0);

/** The largest size, up to `most`, at which a text fits into `room` pixels. */
export const fit = (text: string, most: number, room: number) => Math.min(most, Math.floor(room / wide(text)));
