/** What a map shows: from a customer's items to places, and to words. No React in here. */

import type { ReactNode } from 'react';
import { boxOf } from './geometry';
import { flatten, milesBetween } from './land';
import type { Land, Position, Projection } from './land';

/** How far an item is. Its name says it, the colour repeats it. `bad` needs somebody. */
export type Tone = 'open' | 'now' | 'done' | 'bad';

export type State = {
  /** A word that can stand in a sentence, such as "packed". */
  name: string;
  tone?: Tone;
  /** For Soft, Sheet and Two-tone. Any icon that takes its colour from `currentColor`. */
  icon?: ReactNode;
};

/** One order, booking or account. All items of one place are drawn as one. */
export type MapItem = {
  /** Different for every item, such as "#4827". A screen reader says it. */
  id: string;
  /** Who or what it is, such as "Aiko Tanaka". */
  label: string;
  value: number;
  /** Where it is, such as "Seattle, WA". On the map stands what comes before the comma. */
  place: string;
  /** Latitude and longitude. Left out when the place is not known: then it stands beside the map. */
  position?: Position;
  /** A few more words, such as "4 items". */
  note?: string;
  state?: State;
};

/** For Reach: three round areas around one place. */
export type Reach = {
  from: Position;
  /** How far the first area goes. The second goes twice as far, the third takes the rest. */
  radius: number;
  /** `name` stands on the map, `note` beside the place you picked. */
  areas: [ReachArea, ReachArea, ReachArea];
};

export type ReachArea = { name: string; note?: string };

/** For Dial and Straight: a round of a van through a town. All times are ISO times, such as "2026-12-19T13:05". */
export type Route = {
  /** The heading, in place of the title of the map. */
  title: string;
  /** The town, such as "Chicago". */
  place: string;
  /** Where the round begins and ends, such as "Pop-up stall". */
  base: string;
  start: string;
  end: string;
  now: string;
  /** In the order in which they are visited. */
  stops: Stop[];
  /** The way back from the last stop. */
  back?: Position[];
  /** Where the van is now. */
  position?: Position;
};

export type Stop = {
  id: string;
  /** Who is visited, such as "Café Juno". */
  label: string;
  /** When the van was there, or will be. */
  time: string;
  /** When it should have been there, if it comes later than that. */
  planned?: string;
  /** Such as "4 parcels". */
  note?: string;
  done?: boolean;
  /** The way here, corner by corner, from the stop before. Left out when the place is not known. */
  path?: Position[];
};

export type MapProps = {
  title: string;
  items: MapItem[];
  /** Words after the number of items, such as "Sat 19 Dec". */
  note?: string;
  /** The country. Default: the United States without Alaska and Hawaii. */
  land?: Land;
  /** Only for Reach. */
  reach?: Reach;
  /** Only for Dial and Straight. */
  route?: Route;
  /** The place that is picked, or the `id` of a stop. `null` for none. */
  selected?: string | null;
  /** Default: the place with the highest value, or the next stop. */
  defaultSelected?: string | null;
  onSelect?: (selected: string | null) => void;
  /** Default: `money`. */
  format?: 'money' | 'number';
  /** Three letters. Default: `USD`. */
  currency?: string;
  /** Default: `en-US`. */
  locale?: string;
  /** Default: `mile`. */
  unit?: 'mile' | 'kilometer';
  /** The zone for times that end in `Z` or an offset. Other times are shown as you write them. Default: `UTC`. */
  timeZone?: string;
  labels?: Partial<MapLabels>;
};

/** Every word the map adds to yours. */
export const defaultLabels = {
  empty: 'Nothing yet',
  hint: 'Press a place',
  count: (items: number) => (items === 1 ? '1 item' : `${items} items`),
  /** When areas are switched off. `all` is already made by `count`. */
  part: (items: number, all: string) => `${items} of ${all}`,
  others: (count: number) => `and ${count} more`,
  unknown: 'place not known',
  outside: 'not on this map',
  off: 'Off',
  areas: 'Areas',
  /** Shelf cuts a land without regions of its own into these. */
  regions: ['West', 'Middle west', 'Middle east', 'East'],
  nearer: 'Nearer',
  further: 'Further',
  opens: 'Opens nearer',
  inView: (places: number) => `${places} in view`,
  within: (distance: string) => `Within ${distance}`,
  beyond: (distance: string) => `Over ${distance}`,
  noRoute: 'No round today',
  progress: (done: number, all: number) => `${done} of ${all}`,
  hours: (from: string, to: string) => `${from} to ${to}`,
  stop: (number: number) => `Stop ${number}`,
  delivered: 'Delivered at',
  arrives: 'Arrives at',
  next: (minutes: number) => `Next in ${minutes} min`,
  late: (minutes: number) => `${minutes} min late`,
  planned: (time: string) => `planned ${time}`,
  toGo: (distance: string) => `${distance} to go`,
};
export type MapLabels = typeof defaultLabels;

/* ---- From items to places ---- */

export type Place = {
  /** The place as the customer writes it. It is also what `selected` holds. */
  key: string;
  /** What stands on the map. */
  town: string;
  position?: Position;
  /** Why it is not drawn. */
  missing?: 'unknown' | 'outside';
  items: MapItem[];
  value: number;
  /** The first item that needs somebody. */
  alert?: MapItem;
};

export type Places = {
  /** From west to east. */
  known: Place[];
  /** Never drawn on the map. */
  missing: Place[];
  /** The outline in miles. */
  shore: ReturnType<Projection>[];
  project: Projection;
  /** The highest value of a place. */
  highest: number;
};

/** Miles between two positions that still count as one place, and a part of the land when that is less: in a city every street counts. */
const SAME_PLACE = { miles: 2, part: 0.01 };
/** Miles from the land that still belong to the map, and a part of the land when that is less. */
const OFFSHORE = { miles: 60, part: 0.1 };

export function readPlaces(items: MapItem[], land: Land): Places {
  const project = flatten(land);
  const shore = land.outline.map(project);
  const edge = boxOf(shore);
  const size = Math.max(edge.right - edge.left, edge.bottom - edge.top);
  const [near, offshore] = [SAME_PLACE, OFFSHORE].map(({ miles, part }) => Math.min(miles, size * part)) as [number, number];
  const isOutside = ([x, y]: ReturnType<Projection>) =>
    x < edge.left - offshore || x > edge.right + offshore || y < edge.top - offshore || y > edge.bottom + offshore;

  const places: Place[] = [];
  for (const item of items) {
    const { place, position } = item;
    const missing = !position ? 'unknown' : isOutside(project(position)) ? 'outside' : undefined;
    const same = places.find((other) => (missing ? other.key === place && other.missing === missing : other.position && milesBetween(other.position, position!) < near));
    if (same) same.items.push(item);
    else places.push({ key: place, town: place.split(',')[0]!, position, missing, items: [item], value: 0 });
  }
  for (const place of places) {
    place.value = place.items.reduce((sum, { value }) => sum + value, 0);
    place.alert = place.items.find(({ state }) => state?.tone === 'bad');
  }

  const known = places.filter(({ missing }) => !missing).sort((a, b) => a.position![1] - b.position![1]);
  return {
    known,
    missing: places.filter(({ missing }) => missing),
    shore,
    project,
    highest: Math.max(1, ...known.map(({ value }) => value)),
  };
}

export const countItems = (places: Place[]) => places.reduce((sum, { items }) => sum + items.length, 0);
export const addUp = (places: Place[]) => places.reduce((sum, { value }) => sum + value, 0);

/** A value as a part of the highest one. Below zero it counts as zero. */
export const shareOf = (value: number, highest: number) => Math.max(0, value) / highest;

/** The one with the highest value. */
export const largest = (places: Place[]) => places.reduce<Place | undefined>((best, place) => (best && best.value >= place.value ? best : place), undefined);

/* ---- From numbers and times to words ---- */

/** Reads a time as the clock on the wall shows it, so that a server and a browser in different zones write the same. */
function clockReader(timeZone: string) {
  // Swedish writes a time as 2026-12-19 14:06:00, which can be read back
  const clock = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'medium' });
  return (iso: string) => Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(iso) ? `${clock.format(Date.parse(iso)).replace(' ', 'T')}Z` : `${iso}Z`);
}

const KILOMETERS = 1.609344;

export function createWords(props: MapProps) {
  const { format = 'money', currency = 'USD', locale = 'en-US', unit = 'mile', timeZone = 'UTC' } = props;
  const labels: MapLabels = { ...defaultLabels, ...props.labels };
  const number = new Intl.NumberFormat(locale, format === 'money' ? { style: 'currency', currency } : { maximumFractionDigits: 2 });
  const length = new Intl.NumberFormat(locale, { style: 'unit', unit, maximumFractionDigits: 1 });
  const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
  const time = clockReader(timeZone);
  const value = (amount: number) => number.format(amount);
  const said = ({ note, state }: MapItem) => [note, state?.name].filter(Boolean).join(', ');

  return {
    labels,
    value,
    said,
    /** Milliseconds, only for telling how long something takes. */
    time,
    clock: (iso: string) => clock.format(time(iso)),
    minutes: (from: string, to: string) => Math.round((time(to) - time(from)) / 60_000),
    distance: (miles: number) => length.format(unit === 'mile' ? miles : miles * KILOMETERS),
    /** A distance near this one that is a round number in the unit that is shown. */
    roundMiles(miles: number) {
      const perMile = unit === 'mile' ? 1 : KILOMETERS;
      return Number((miles * perMile).toPrecision(1)) / perMile;
    },

    /** The facts of a place, one line each, with at most this many of its items. */
    facts(place: Place, most = 3) {
      const [first, ...rest] = place.items;
      if (!first || !rest.length) return first ? [first.label, said(first)].filter(Boolean) : [];
      const count = labels.count(place.items.length);
      if (most === 1) return [count, `${first.label} ${labels.others(rest.length)}`];
      const shown = place.items.length > most ? most - 1 : most;
      const lines = place.items.slice(0, shown).map((item) => `${item.label} ${value(item.value)}`);
      return [count, ...lines, ...(place.items.length > shown ? [labels.others(place.items.length - shown)] : [])];
    },

    /** Everything about a place, for a screen reader. */
    aloud(place: Place) {
      const items = place.items.map((item) => [item.label, said(item), item.id].filter(Boolean).join(', '));
      const why = place.missing && labels[place.missing];
      const count = place.items.length > 1 && labels.count(place.items.length);
      return [place.key, why, value(place.value), count, ...items].filter(Boolean).join(', ');
    },
  };
}
export type Words = ReturnType<typeof createWords>;
