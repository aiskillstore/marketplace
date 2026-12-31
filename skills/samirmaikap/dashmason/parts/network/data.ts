import type { ReactNode } from 'react';

/** What the parts and links say: who hangs on whom, how much goes through, who waits, and all words. No React in here. */

export type NetworkPart = {
  /** What the links call it. Every part needs a different one. */
  id: string;
  /** Its name on the drawing, such as "Labels". */
  label: string;
  /** Its name inside a sentence, such as "the label printer". Left out: the label. */
  called?: string;
  /** For how many minutes it has been standing still. Left out: it runs. */
  stoppedFor?: number;
  /** Any icon that takes its colour from `currentColor`. Only Soft and Sheet show it. */
  icon?: ReactNode;
};

export type NetworkLink = {
  from: string;
  to: string;
  /** How much goes from one to the other. */
  value: number;
};

export const defaultLabels = {
  /** On a part that stands still, and on one that has to wait for it. */
  still: 'Stands still',
  waits: 'Waits',
  /** The large line at the top. */
  running: 'Everything is running',
  stopped: '{parts} stands still',
  stoppedMany: '{parts} stand still',
  empty: 'Nothing has come in yet',
  noParts: 'No parts yet',
  broken: 'This cannot be drawn',
  /** The small line under it. */
  calm: 'Nothing waits.',
  since: 'For {time}.',
  longest: 'The longest for {time}.',
  othersRun: 'All others run.',
  onlyWaits: 'Only {parts} waits for it.',
  waiting: 'Waiting: {parts}.',
  /** Instead of more than three names. */
  count: '{count} parts',
  /** At the top while a part is pressed. */
  stoppedFor: 'Stopped',
  duration: 'For {time}',
  before: 'Before',
  after: 'After',
  /** What a screen reader says for a part. */
  spoken: '{part}, {value}',
  spokenStill: '{part}, {value}, stands still',
  spokenWaits: '{part}, {value}, waits',
};

export type NetworkLabels = typeof defaultLabels;

export type NetworkProps = {
  /** What is seen here, such as "Where orders run, today". */
  title: string;
  /** All parts, in the order in which the arrow keys walk through them. */
  parts: NetworkPart[];
  links: NetworkLink[];
  /** How a value is written. */
  format?: 'number' | 'money';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** The id of the part that is pressed, or null. Left out: the card keeps it by itself. */
  selected?: string | null;
  defaultSelected?: string | null;
  /** A part was pressed. null: back to the whole. */
  onSelect?: (id: string | null) => void;
  labels?: Partial<NetworkLabels>;
};

export type Part = Omit<NetworkPart, 'called'> & {
  called: string;
  /** Its place among the parts. */
  index: number;
  /** What comes into it. For a part with nothing before it: the most it gives to another one. */
  value: number;
  /** What a drawing measures: the value, or equal shares while nothing has come in. */
  size: number;
  /** "12,839,214", and "12.8M" for where that has no room. */
  long: string;
  brief: string;
  before: Part[];
  after: Part[];
  isStopped: boolean;
  /** Everything before it stands still or waits. */
  isWaiting: boolean;
  /** The places of all parts before and after it, and its own. */
  route: Set<number>;
  spoken: string;
  /** What the top says while it is pressed. */
  facts: { name: string; text: string }[];
};

export type Network = {
  title: string;
  /** The language of the words. Left out: that of the page. */
  locale?: string;
  parts: Part[];
  /** The part in the middle. Left out: there is nothing to draw. */
  middle?: Part;
  /** What comes into the middle, and what hangs on it. */
  sources: Part[];
  outlets: Part[];
  /** Nothing has come in yet. */
  isEmpty: boolean;
  headline: string;
  note: string;
  labels: NetworkLabels;
};

const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (whole, key: string) => words[key] ?? whole);
export const total = <Item>(items: Item[], valueOf: (item: Item) => number) => items.reduce((sum, item) => sum + valueOf(item), 0);

/** All that a card says and draws. */
export function readNetwork(props: NetworkProps): Network {
  const labels = { ...defaultLabels, ...props.labels };
  const { title, locale } = props;
  const nothing = (headline: string, note = '') => ({ title, locale, labels, headline, note, parts: [], sources: [], outlets: [], isEmpty: true });

  // What cannot be drawn is said on the card, so nobody looks for the fault in the wrong place
  const wrongId = findWrongId(props);
  if (wrongId) return nothing(labels.broken, wrongId);
  const parts = connect(props);
  const [first] = parts;
  if (!first) return nothing(labels.noParts);
  const middle = parts.find((part) => !findMisfit(part, parts));
  if (!middle)
    return nothing(labels.broken, `“${findMisfit(first, parts)?.label}” has no place here. The drawing shows one part in the middle, what comes before it, what comes after it, and what comes after that.`);
  return { title, locale, labels, ...describe([...parts].sort((a, b) => a.index - b.index), middle, locale, labels) };
}

function findWrongId({ parts, links }: NetworkProps) {
  const ids = parts.map(({ id }) => id);
  const twice = ids.find((id, i) => ids.indexOf(id) !== i);
  if (twice !== undefined) return `Two parts have the id “${twice}”.`;
  const unknown = links.flatMap(({ from, to }) => [from, to]).find((id) => !ids.includes(id));
  if (unknown !== undefined) return `A link names “${unknown}”, but there is no part with this id.`;
}

/** The part that has no place while this one is the middle: not before it, not after it, not behind one that is after it. */
function findMisfit(middle: Part, parts: Part[]) {
  const behind = middle.after.flatMap(({ after }) => after);
  const placed = [...middle.before, middle, ...middle.after, ...behind];
  return (
    middle.before.find((part) => part.before.length || part.after.length > 1) ??
    [...middle.after, ...behind].find((part) => part.before.length > 1) ??
    parts.find((part) => !placed.includes(part))
  );
}

/** Every part with what comes before and after it, those with the most links first. */
function connect({ parts: given, links, format = 'number', currency = 'USD', locale = 'en-US' }: NetworkProps) {
  const kind = format === 'money' ? ({ style: 'currency', currency } as const) : {};
  const long = new Intl.NumberFormat(locale, format === 'money' ? kind : { maximumFractionDigits: 2 });
  const compact = new Intl.NumberFormat(locale, { ...kind, notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 });
  const whole = new Intl.NumberFormat(locale, { ...kind, maximumFractionDigits: 0 });
  /** Not every language has a short form for every number. Without one it loses its decimals */
  const brief = (value: number) => (compact.formatToParts(value).some(({ type }) => type === 'compact') ? compact : whole).format(value);
  const parts = given.map((part, index): Part => ({
    ...part, index, called: part.called ?? part.label, isStopped: part.stoppedFor !== undefined,
    value: 0, size: 0, long: '', brief: '', before: [], after: [], isWaiting: false, route: new Set(), spoken: '', facts: [],
  }));
  const byId = new Map(parts.map((part) => [part.id, part]));
  const incoming = new Map<Part, number>();
  const largest = new Map<Part, number>();
  for (const link of links) {
    const [from, to, value] = [byId.get(link.from)!, byId.get(link.to)!, Math.max(0, link.value)];
    from.after.push(to);
    to.before.push(from);
    incoming.set(to, (incoming.get(to) ?? 0) + value);
    largest.set(from, Math.max(largest.get(from) ?? 0, value));
  }
  for (const part of parts) {
    part.value = part.size = incoming.get(part) ?? largest.get(part) ?? 0;
    [part.long, part.brief] = [long.format(part.value), brief(part.value)];
  }
  const count = ({ before, after }: Part) => before.length + after.length + (before.length && after.length ? 0.5 : 0);
  return parts.sort((a, b) => count(b) - count(a));
}

/** Who waits, and everything that is said. */
function describe(parts: Part[], middle: Part, locale = 'en-US', labels: NetworkLabels) {
  const [sources, outlets] = [middle.before, middle.after];
  const isEmpty = !parts.some(({ value }) => value);
  if (isEmpty) {
    // Nothing to measure yet, so all of a kind are drawn alike
    for (const part of parts) part.size = 1;
    for (const part of sources) part.size = 1 / sources.length;
    for (const { after } of outlets) for (const part of after) part.size = 1 / after.length;
  }

  const waits = (part: Part): boolean => !part.isStopped && part.before.length > 0 && part.before.every((one) => one.isStopped || waits(one));
  const all = (part: Part, way: 'before' | 'after'): number[] => part[way].flatMap((one) => [one.index, ...all(one, way)]);
  const list = new Intl.ListFormat(locale);
  const names = (some: Part[]) => (some.length > 3 ? fill(labels.count, { count: some.length.toLocaleString(locale) }) : list.format(some.map(({ called }) => called)));
  const time = (minutes: number) => {
    const [unit, count] = minutes >= 2880 ? ['day', minutes / 1440] : minutes >= 120 ? ['hour', minutes / 60] : ['minute', minutes];
    return new Intl.NumberFormat(locale, { style: 'unit', unit: unit as string, unitDisplay: 'long', maximumFractionDigits: 0 }).format(Math.floor(count as number));
  };
  for (const part of parts) {
    part.isWaiting = waits(part);
    part.route = new Set([part.index, ...all(part, 'before'), ...all(part, 'after')]);
    part.spoken = fill(part.isStopped ? labels.spokenStill : part.isWaiting ? labels.spokenWaits : labels.spoken, { part: part.label, value: part.long });
    const labelsOf = (some: Part[]) => some.map(({ label }) => label).join(', ');
    part.facts = [
      { name: labels.stoppedFor, text: part.stoppedFor === undefined ? '' : fill(labels.duration, { time: time(part.stoppedFor) }) },
      { name: labels.before, text: labelsOf(part.before) },
      { name: labels.after, text: labelsOf(part.after) },
    ].filter(({ text }) => text);
  }

  const [stopped, waiting] = [parts.filter(({ isStopped }) => isStopped), parts.filter(({ isWaiting }) => isWaiting)];
  if (!stopped.length) return { parts, middle, sources, outlets, isEmpty, headline: isEmpty ? labels.empty : labels.running, note: isEmpty ? '' : labels.calm };
  const headline = fill(stopped.length > 1 ? labels.stoppedMany : labels.stopped, { parts: names(stopped) });
  const since = fill(stopped.length > 1 ? labels.longest : labels.since, { time: time(Math.max(...stopped.map(({ stoppedFor = 0 }) => stoppedFor))) });
  const rest = !waiting.length ? labels.othersRun : fill(stopped.length + waiting.length === 2 ? labels.onlyWaits : labels.waiting, { parts: names(waiting) });
  return { parts, middle, sources, outlets, isEmpty, headline: headline.charAt(0).toLocaleUpperCase(locale) + headline.slice(1), note: `${since} ${rest}` };
}
