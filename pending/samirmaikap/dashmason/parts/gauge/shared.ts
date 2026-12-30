'use client';

import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, RefObject } from 'react';

/** Words that change with a number. English needs these two, other languages may need `few` and `many`. */
export type Counted = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

export const defaultLabels = {
  usual: 'Usual',
  /** The value against the usual one, when the good range is at one end of the scale. */
  better: '{difference} better than usual',
  worse: '{difference} worse than usual',
  /** The same, when the good range is in the middle. */
  lower: '{difference} lower than usual',
  higher: '{difference} higher than usual',
  same: 'Same as usual',
  /** The usual value against the one now, while "Usual" is pressed. */
  lessThanNow: '{difference} less than now',
  moreThanNow: '{difference} more than now',
  sameAsNow: 'Same as now',
  upTo: 'up to {to}',
  between: '{from} to {to}',
  /** A range that is pressed: the value is in it, has not come to it, is past it, or falls short of it. */
  left: '{difference} left',
  away: '{difference} away',
  over: '{difference} over',
  short: '{difference} short',
  /** The difference of two percentages. */
  points: { one: '{count} point', other: '{count} points' } as Counted,
  empty: 'Nothing yet',
  /** Only heard by a screen reader. */
  ranges: '{title}, the ranges',
  here: 'Now in this range',
};

export type GaugeLabels = typeof defaultLabels;
export type Tone = 'good' | 'fair' | 'bad';

export type GaugeRange = {
  /** The name of the range, such as "Good" or "Too slow". */
  label: string;
  /** Where it ends. It begins where the one before it ends. */
  to: number;
  tone: Tone;
};

export type GaugeProps = {
  /** The name on the card, such as "Time to pack an order". */
  title: string;
  /** The number now. `null` when there is none yet. */
  value: number | null;
  /** Two to four ranges, from low to high. Together they are the whole scale. */
  ranges: GaugeRange[];
  /** Where the scale begins. Default: 0. */
  from?: number;
  /** What the number usually is. Without it the card has no "Usual" button and names the range instead. */
  usual?: number | null;
  /** What the number counts, such as "min" or "°C". */
  unit?: string;
  /** How numbers are written. `percent` takes 82 for 82%. Default: `number`. */
  format?: 'number' | 'money' | 'percent';
  /** Digits after the point. Default: as many as `value` and `usual` have. */
  digits?: number;
  /** Default: `en-US`. Always the same on the server and in the browser. */
  locale?: string;
  /** Default: `USD`. */
  currency?: string;
  /** Words in place of the number when `value` is `null`. */
  emptyText?: string;
  /** Words in place of the number when it could not be loaded. */
  error?: string;
  /** Your words for the texts that the card writes itself. */
  labels?: Partial<GaugeLabels>;
  /** The range that is pressed, counted from 0. Leave it out and the card remembers it by itself. */
  selected?: number | null;
  /** The range that is pressed at first. */
  defaultSelected?: number | null;
  /** Somebody pressed a range, or let go of it. */
  onSelect?: (index: number | null) => void;
};

export type Gauge = ReturnType<typeof readGauge>;

const WORST: Record<Tone, number> = { good: 0, fair: 1, bad: 2 };
/** From here on a number that stands on a small place is written short. */
const MILLION = 999500;

/** Everything that a card says and draws. */
export function readGauge(props: GaugeProps) {
  const { title, usual = null, unit, format = 'number', locale = 'en-US', currency = 'USD', error, emptyText } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const value = error ? null : props.value;

  const start = props.from ?? 0;
  const ranges = props.ranges.map((range, index) => ({ ...range, from: index ? props.ranges[index - 1]!.to : start }));
  const last = ranges.length - 1;
  const end = ranges[last]?.to ?? start + 1;

  // Limits keep the digits they are given with: 40 and not 40.0, when the value is 34.5
  const digits = props.digits ?? countDigits(value, usual);
  const limitDigits = countDigits(start, ...ranges.map(({ to }) => to));
  const allDigits = Math.max(digits, limitDigits);
  const writer = (count: number, more?: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat(locale, {
      ...(format === 'money' && { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }),
      ...(format === 'percent' && { style: 'percent' }),
      minimumFractionDigits: count,
      maximumFractionDigits: count,
      ...more,
    });
  const [fine, rough] = [writer(digits), writer(limitDigits)];
  const short = writer(0, { notation: 'compact', maximumFractionDigits: 1 });
  const scale = format === 'percent' ? 100 : 1;
  const print = (printer: Intl.NumberFormat, amount: number, count: number) => printer.format(roundTo(amount, count) / scale).replace('-', '−');
  const tail = unit && format === 'number' ? `\u00a0${unit}` : '';

  /** The number and what stands small beside it. */
  const figure = (amount: number) => {
    if (format !== 'percent') return { number: print(fine, amount, digits), unit: tail };
    const parts = fine.formatToParts(roundTo(amount, digits) / scale);
    const sign = parts.findIndex(({ type }) => type === 'percentSign');
    const from = parts[sign - 1]?.type === 'literal' ? sign - 1 : sign;
    const text = (list: typeof parts) => list.map((part) => part.value).join('').replace('-', '−');
    return sign === parts.length - 1 ? { number: text(parts.slice(0, from)), unit: text(parts.slice(from)) } : { number: text(parts), unit: '' };
  };

  const plural = new Intl.PluralRules(locale);
  const apart = (difference: number, isShort: boolean) => {
    const amount = roundTo(Math.abs(difference), allDigits);
    const count = Number.isInteger(amount) ? 0 : allDigits;
    if (format !== 'percent') return (isShort && amount >= MILLION ? short : writer(count)).format(amount) + tail;
    return fill(labels.points[plural.select(amount)] ?? labels.points.other, { count: new Intl.NumberFormat(locale, { minimumFractionDigits: count, maximumFractionDigits: count }).format(amount) });
  };
  const say = (label: string, difference: number, isShort = false) => fill(label, { difference: apart(difference, isShort) });

  // Good first and then worse: less is better. The other way round: more is better. Everything else has no direction
  const tones = ranges.map(({ tone }) => WORST[tone]);
  const isRising = tones.every((tone, index) => !index || tone >= tones[index - 1]!);
  const isFalling = tones.every((tone, index) => !index || tone <= tones[index - 1]!);
  const better = isRising === isFalling ? null : isRising ? 'less' : 'more';

  /** The range that a value is in. On a border it is in the better one of the two. */
  const rangeOf = (amount: number | null) => {
    if (amount === null || last < 0) return -1;
    if (amount <= start) return 0;
    if (amount >= end) return last;
    return ranges.reduce((best, { from, to, tone }, index) => (amount >= from && amount <= to && (best < 0 || WORST[tone] < WORST[ranges[best]!.tone]) ? index : best), -1);
  };

  const printShort = (amount: number) => short.format(amount / scale).replace('-', '−');
  /** A limit is written short when it is long, "$250M" or "12.5K". Below a million only when nothing gets lost. */
  const printLimit = (amount: number) => {
    const isShort = Math.abs(amount) >= MILLION || (Math.abs(amount) >= 10000 && Number.isInteger(amount / 100));
    return isShort ? printShort(amount) : print(rough, amount, limitDigits);
  };
  /** "up to 40 min" or "40 to 60 min", with the unit by itself so that a narrow card can leave it out. */
  const limitsOf = (index: number) => {
    const { from, to } = ranges[index]!;
    return fill(index ? labels.between : labels.upTo, { from: printLimit(from), to: printLimit(to) });
  };

  /** How far away a range is. */
  const awayOf = (index: number, amount: number | null) => {
    const far = (label: string, difference: number) => say(label, difference, true);
    if (amount === null) return limitsOf(index) + tail;
    const now = roundTo(amount, digits);
    const { from, to } = ranges[index]!;
    const here = rangeOf(now);
    if (!better) {
      if (here !== index) return far(labels.away, here < index ? from - now : now - to);
      const edges = [...(index ? [now - from] : []), ...(index < last ? [to - now] : [])];
      return edges.length ? far(labels.left, Math.max(0, Math.min(...edges))) : limitsOf(index) + tail;
    }
    const isLess = better === 'less';
    if (here === index) {
      if (index === (isLess ? last : 0)) return isLess ? far(labels.over, now - from) : far(labels.short, to - now);
      return far(labels.left, isLess ? to - now : now - from);
    }
    if (here > index) return far(isLess ? labels.over : labels.away, now - to);
    return far(isLess ? labels.away : labels.short, from - now);
  };

  /** Both numbers are rounded first, so the difference is always the one that can be read off. */
  const compare = (one: number, other: number, [below, above, equal]: [string, string, string]) => {
    const difference = roundTo(roundTo(one, digits) - roundTo(other, digits), digits);
    return difference ? say(difference < 0 ? below : above, difference) : equal;
  };

  const here = rangeOf(value);
  const { better: good, worse, lower, higher, same } = labels;
  const sentence =
    value === null || here < 0
      ? ''
      : usual === null
        ? `${ranges[here]!.label}, ${limitsOf(here)}${tail}`
        : compare(value, usual, better === 'less' ? [good, worse, same] : better === 'more' ? [worse, good, same] : [lower, higher, same]);

  return {
    title,
    labels,
    value,
    usual,
    /** The words in place of the number, when there is none. */
    words: error ?? emptyText ?? labels.empty,
    isError: Boolean(error),
    ranges: ranges.map((range, index) => ({ ...range, limits: limitsOf(index), isLikeBefore: index > 0 && ranges[index - 1]!.tone === range.tone })),
    /** Stands after the limits: the unit, with a space that never breaks. */
    tail,
    last,
    start,
    end,
    better,
    rangeOf,
    awayOf,
    figure,
    /** A number for the scale: as it is, or short when it is long. */
    onScale: (amount: number) => (Math.abs(amount) < 9999.5 ? print(rough, amount, limitDigits) : printShort(amount)),
    /** Under the number, and the same while "Usual" is pressed. */
    sentence,
    sentenceUsual: value === null || usual === null ? '' : compare(usual, value, [labels.lessThanNow, labels.moreThanNow, labels.sameAsNow]),
    usualText: usual === null ? '' : print(fine, usual, digits) + tail,
    rangesLabel: fill(labels.ranges, { title }),
    /** A place on the scale, from 0 to 1. What lies outside stops at its ends. */
    share: (amount: number) => Math.min(1, Math.max(0, (amount - start) / (end - start || 1))),
  };
}

/** What is pressed, and the keys. The card has two stops for the Tab key: "Usual", and the ranges, where the arrow keys walk from one to the next. */
export function usePressed(gauge: Gauge, { selected: given, defaultSelected = null, onSelect }: GaugeProps) {
  const [own, setOwn] = useState(defaultSelected);
  const [isTurned, setTurned] = useState(false);
  const [walked, setWalked] = useState<number | null>(null);
  const group = useRef<HTMLDivElement>(null);

  const chosen = given === undefined ? own : given;
  const selected = chosen !== null && chosen >= 0 && chosen <= gauge.last ? chosen : null;
  const isUsual = isTurned && gauge.value !== null && gauge.usual !== null;
  const value = isUsual ? gauge.usual : gauge.value;
  const here = gauge.rangeOf(value);
  const stop = Math.min(gauge.last, walked ?? selected ?? Math.max(0, gauge.rangeOf(gauge.value)));

  const choose = (index: number | null) => {
    setOwn(index);
    onSelect?.(index);
  };
  const press = (index: number) => {
    setWalked(index);
    choose(index === selected ? null : index);
  };

  return {
    selected,
    isUsual,
    /** The number that the card shows: the one now, or the usual one. */
    value,
    here,
    /** The line under the name of each range. */
    notes: gauge.ranges.map(({ limits }, index) => (index === selected ? gauge.awayOf(index, value) : limits + gauge.tail)),
    /** A press on the drawing of a range. The keys go on from there. */
    pressShape: (index: number) => {
      press(index);
      group.current?.querySelectorAll('button')[index]?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    },
    usualButton: {
      type: 'button',
      disabled: gauge.value === null,
      'aria-pressed': isUsual,
      'aria-label': `${gauge.labels.usual} ${gauge.usualText}${gauge.sentenceUsual && `. ${gauge.sentenceUsual}`}`,
      onClick: () => setTurned(!isUsual),
    } as const,
    group: {
      ref: group,
      role: 'group',
      'aria-label': gauge.rangesLabel,
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const next = { ArrowRight: stop + 1, ArrowUp: stop + 1, ArrowLeft: stop - 1, ArrowDown: stop - 1, Home: 0, End: gauge.last }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        if (next < 0 || next > gauge.last) return;
        setWalked(next);
        event.currentTarget.querySelectorAll('button')[next]?.focus();
      },
    } as const,
    rangeButton: (index: number) => {
      const { label, limits } = gauge.ranges[index]!;
      const away = value === null ? '' : `. ${index === here ? `${gauge.labels.here}, ` : ''}${gauge.awayOf(index, value)}`;
      return {
        type: 'button',
        tabIndex: index === stop ? 0 : -1,
        'aria-pressed': index === selected,
        'aria-label': `${label}, ${limits}${gauge.tail}${away}`,
        onClick: () => press(index),
      } as const;
    },
    /** For the whole card: Escape lets go of everything. */
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'Escape' || (selected === null && !isUsual)) return;
      event.preventDefault();
      setTurned(false);
      if (selected !== null) choose(null);
    },
  };
}

/** The width of an element. The server draws with the assumed one. */
export function useWidth(element: RefObject<HTMLElement | null>, assumed: number) {
  const [width, setWidth] = useState(assumed);

  useEffect(() => {
    if (!element.current) return;
    const observer = new ResizeObserver(([entry]) => {
      // In a closed tab nothing has a width. The last one stays
      if (entry?.contentRect.width) setWidth(entry.contentRect.width);
    });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [element]);

  return width;
}

const countDigits = (...numbers: (number | null)[]) => Math.min(3, Math.max(0, ...numbers.map((number) => (String(number ?? '').split('.')[1] ?? '').length)));

function roundTo(amount: number, digits: number) {
  return Number(amount.toFixed(digits)) || 0;
}

/** Puts the texts where the label has their names in braces. */
function fill(label: string, texts: Record<string, string>) {
  return label.replace(/\{(\w+)\}/g, (braces, name: string) => texts[name] ?? braces);
}
