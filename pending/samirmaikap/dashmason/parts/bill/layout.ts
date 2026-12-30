import type { CSSProperties } from 'react';
import type { BillItem, Sums } from './data';
import { add, clamp, short } from './geometry';
import type { Box } from './geometry';

/** The ground something lies on. Its lettering turns light or dark by itself. Of two neighbours in one tone the second is `next`, a step darker. */
export type Tone = 'pale' | 'sky' | 'deep' | 'pale-next' | 'sky-next' | 'deep-next' | 'night' | 'tray' | 'mist' | 'coral' | 'returned' | 'card';

/** A line and its place among the others. */
type Ranked = BillItem & {
  amount: number;
  /** The amount without its sign: how much room the line takes. */
  size: number;
  tone: Tone;
  /** So many lines stand together here, because they found no room. */
  rest?: number;
};

/** What is written on a line. */
export type LineWords = {
  /** The price of one, or that it was given back. */
  note: string;
  amount: string;
  aloud: string;
  /** How wide the buttons and the number between them are. */
  counter: number;
};

/** A line as it is drawn. */
export type Line = Ranked & { words: LineWords };

export type Extra = { of: 'shipping' | 'tax'; amount: number };

/** What a drawing has to work with. */
export type Room = {
  width: number;
  isNarrow: boolean;
  isSmall: boolean;
  lines: Line[];
  /** The line on the desk: the one you are changing, or the dearest. */
  open: Line;
  selected: Line | undefined;
  sums: Sums;
  /** Shipping and tax, if this bill has them. */
  extras: Extra[];
  /** All that takes room: lines, shipping and tax. */
  size: number;
  /** The share the discount takes. */
  rate: number;
  isLocked: boolean;
  /** About how wide an amount is, in the smallest letters. */
  widthOf: (amount: number) => number;
  /** The discount is short enough for its code to stand beside it. */
  hasCode: boolean;
  /** How wide the total is in the small form. */
  totalWidth: number;
  /** What is written on the total. */
  total: { name: string; note: string; amount: string };
  /** Something is paid, and something is still open. */
  isPartPaid: boolean;
};

export type Part = 'name' | 'note' | 'counter' | 'amount';

/** One thing on the bill and its place. */
export type Place = Box & {
  of: Line | 'subtotal' | 'discount' | 'shipping' | 'tax' | 'total' | 'desk';
  className: string;
  /** What is written there. Everything, if it is left out. */
  parts?: Part[];
  tone: Tone;
  corner?: number | string;
  /** A shape of its own, drawn behind the words. */
  outline?: string;
  /** Something behind it is its ground already. */
  isClear?: boolean;
  /** How large the name and the amount may get. If it is left out, this grows with the piece. */
  nameSize?: number;
  amountSize?: number;
  /** So much of the width is not for the words. */
  taken?: number;
  /** How much room the name has where the amount stands beside it. */
  nameRoom?: number;
  style?: CSSProperties;
};

export type Shape = { key: string; path: string; tone: Tone; className?: string };

export type Layout = { height: number; places: Place[]; shapes?: Shape[] };

export type Design = {
  name: string;
  /** The drawing has a place of its own for the line you are changing, so the head needs none. */
  hasDesk?: 'always' | 'while open';
  /** How many lines find room. */
  most: (isNarrow: boolean, isSmall: boolean) => number;
  layOut: (room: Room) => Layout;
  /** The small form, if it is drawn in another way. */
  layOutSmall?: (room: Room) => Layout;
};

type Choice = {
  most: number;
  /** Which of the dearest lines to begin with, counted in pages. */
  page: number;
  /** This one is always there. */
  always: string | undefined;
  nameOf: (count: number) => string;
};

/** What fits: the dearest lines, and those without a price before all others. The rest goes together as "25 more". */
export function chooseLines(items: BillItem[], amounts: number[], { most, page, always, nameOf }: Choice): Ranked[] {
  const all = items.map((item, i): Ranked => ({ ...item, amount: amounts[i]!, size: Math.abs(amounts[i]!), tone: 'coral' }));
  if (all.length <= most) return toneLines(all);
  const room = Math.max(1, most - 1);
  const ranked = [...all].sort((a, b) => Number(b.price === null) - Number(a.price === null) || b.size - a.size);
  const first = Math.min((page % Math.ceil(all.length / room)) * room, all.length - room);
  const chosen = ranked.slice(first, first + room);
  const needed = all.find(({ id }) => id === always);
  if (needed && !chosen.includes(needed)) chosen[room - 1] = needed;
  const rest = all.filter((line) => !chosen.includes(line));
  const [amount, size] = [add(rest.map((line) => line.amount)), add(rest.map((line) => line.size))];
  return [...toneLines(all.filter((line) => chosen.includes(line))), { id: 'rest', name: nameOf(rest.length), quantity: 1, price: 0, amount, size, tone: 'mist', rest: rest.length }];
}

/** The more money, the deeper the tone, and the dearest line is always the deepest. */
function toneLines(lines: Ranked[]): Ranked[] {
  const ranked = lines.filter(({ price, amount }) => price !== null && amount >= 0).sort((a, b) => b.amount - a.amount);
  const step = Math.max(1, ranked.length / 3);
  const tones = ['deep', 'sky', 'pale'] as const;
  let before: Tone | undefined;
  return lines.map((line) => {
    const own = line.price === null ? 'coral' : line.amount < 0 ? 'returned' : tones[Math.min(2, Math.floor(ranked.indexOf(line) / step))]!;
    const tone = own === before && own !== 'coral' && own !== 'returned' ? (`${own}-next` as const) : own;
    before = tone;
    return { ...line, tone };
  });
}

export const dearest = <Some extends Ranked>(lines: Some[]) => lines.reduce((top, line) => (line.size > top.size ? line : top));

/** Where all lines share one ground, only those without a price and those given back keep their own. */
export const unlessOdd = (tone: Tone, shared: Tone): Tone => (tone === 'coral' || tone === 'returned' ? tone : shared);

/** How wide a letter of a name and a figure of an amount are, measured by their height. */
const LETTER = 0.57;
const FIGURE = 0.53;

/** About how wide an amount is, written in this size. */
export const wide = (amount: string, size: number) => amount.length * size * FIGURE;
/** How large an amount can be written in this room. */
export const fill = (amount: string, room: number) => room / amount.length / FIGURE;

const amountFor = ({ width, height }: Pick<Box, 'width' | 'height'>) => clamp(20, Math.sqrt(width * height) / 6.8, 56);

/** How large a name and an amount are written: the larger the piece, the larger its words, as far as the longest word and the whole amount go in. */
export function lettersFor(place: Place, name: string, amount: string, note = '') {
  const { width, height, nameSize, amountSize, taken = 40, nameRoom = width - taken } = place;
  const longest = Math.max(...name.split(/\s+/).map((word) => word.length));
  const letters = short(Math.max(14, Math.min(nameSize ?? clamp(16, Math.sqrt(width * height) / 11, 34), nameRoom / longest / LETTER)));
  return {
    '--name': `${letters}px`,
    '--amount': `${short(Math.max(13, Math.min(amountSize ?? amountFor(place), fill(amount, width - taken))))}px`,
    // A second line of the name only where the piece is high enough for it
    '--rows': clamp(1, Math.floor((height - 6 - (note ? 19 : 0)) / letters / 1.2), 2),
  } as CSSProperties;
}

/** The row at the foot of a field: the amount, the price of one beside it, and how many. What finds no room is left out, the price of one first. Only then the amount gets smaller. */
export function footFor({ words: { note, amount, counter } }: Line, box: Pick<Box, 'width' | 'height'>): Pick<Place, 'parts' | 'taken'> & { amountSize: number } {
  const taken = 56 + counter;
  const room = box.width - taken;
  const amountSize = Math.min(amountFor(box), fill(amount, room));
  const hasNote = room - wide(amount, amountSize) > note.length * 7.6 + 16;
  return { parts: hasNote ? undefined : ['name', 'counter', 'amount'], taken, amountSize };
}

/** A row: the name, how many, and the amount. The name gets the room that is left, and is as large as it goes in on two lines. */
export function rowFor({ name, words: { amount, counter } }: Line, width: number, nameSize: number, amountSize: number): Pick<Place, 'nameSize' | 'amountSize' | 'nameRoom' | 'taken'> {
  const free = width - 98 - counter;
  const size = Math.min(amountSize, fill(amount, free * 0.55));
  const nameRoom = free - Math.max(112, wide(amount, size));
  return { nameSize: Math.min(nameSize, Math.max(17, (nameRoom * 1.8) / name.length / LETTER)), amountSize: size, nameRoom, taken: 0 };
}

/** The total on a board. The count is left out where it would make the amount small, and what is paid stands under it. */
export function boardFor({ total, sums, isPartPaid, isSmall }: Room, width: number, amountSize: number, height: number): Pick<Place, 'className' | 'parts' | 'taken' | 'height'> & { amountSize: number } {
  const sizeBeside = (words: number) => Math.min(amountSize, fill(total.amount, width - 92 - words));
  const name = total.name.length * 12;
  const [alone, together] = [sizeBeside(name), sizeBeside(name + 12 + total.note.length * 7.5)];
  const hasNote = together > alone * 0.8;
  return {
    className: 'bill-slab',
    parts: hasNote ? undefined : ['name', 'amount'],
    amountSize: hasNote ? together : alone,
    taken: 0,
    height: height + (!sums.paid ? 0 : isSmall ? 10 : isPartPaid ? 46 : 20),
  };
}

/** The total of a small form, upright, with the count where it has room. */
export function towerFor({ total, totalWidth }: Room): Pick<Place, 'className' | 'parts' | 'amountSize' | 'width'> {
  const hasNote = total.name.length * 8.5 + total.note.length * 6.2 < totalWidth - 34;
  return { className: 'bill-tower', parts: hasNote ? undefined : ['name', 'amount'], amountSize: 40, width: totalWidth };
}

/** Nothing is written there. Pointing at it says what it is. */
export const BLANK: Pick<Place, 'className' | 'parts'> = { className: '', parts: [] };

/** A piece of a small form: a name over its amount. */
export const MINI: Pick<Place, 'className' | 'parts'> = { className: 'bill-mini', parts: ['name', 'amount'] };

/** A line in a small form, with as much as its width has room for. */
export const smallPiece = (width: number): Pick<Place, 'className' | 'parts'> => (width < 58 ? BLANK : width < 128 ? { className: 'bill-mini bill-bit', parts: ['amount'] } : MINI);

/** Shipping and tax in a small form. */
export const smallExtra = (width: number) => (width < 70 ? BLANK : MINI);
