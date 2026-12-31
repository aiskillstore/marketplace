/** How much room words take, about. Known before anything is drawn, so also on the server. No React in here. */
import type { Network, Part } from './data';
import { total } from './data';

/** The width of a text in bold, rather too wide than too narrow, whatever your font is. */
export const widthOf = (text: string, size: number) =>
  1.1 *
  size *
  [...text].reduce((sum, letter) => {
    if (/[\s.,:;'’|!ijlI]/.test(letter)) return sum + 0.29;
    if (letter > '⺀') return sum + 1.05;
    if (/[mwMW%@]/.test(letter)) return sum + 0.87;
    if (/[-−()frt]/.test(letter)) return sum + 0.4;
    if (/[A-Z€]/.test(letter)) return sum + 0.7;
    return sum + (/[\d$]/.test(letter) ? 0.61 : 0.57);
  }, 0);

/** On how many lines a text stands in some room, broken at its spaces. A word that is wider than the room makes it 99. */
export function linesOf(text: string, size: number, room: number) {
  const space = 0.3 * size;
  let [lines, used] = [1, 0];
  for (const word of text.split(' ')) {
    const width = widthOf(word, size);
    if (width > room) return 99;
    if (used && used + space + width > room) [lines, used] = [lines + 1, width];
    else used += (used ? space : 0) + width;
  }
  return lines;
}

/** What a part says on its body. What it does not say there stands in the list under the drawing. */
export type Words = {
  hasName: boolean;
  /** On how many lines the name stands. */
  nameLines: number;
  /** The number, or nothing if there is no room for it. */
  value: string;
  size: number;
  /** The word for its state, or only the pause sign. */
  state?: 'word' | 'sign';
};

export const noWords: Words = { hasName: false, nameLines: 0, value: '', size: 0 };

/** The value as it is written where it has a line for itself. With more than twelve or so letters only the short one has room. */
export const valueIn = (part: Part, size: number, room = Infinity) => (widthOf(part.long, 1) <= 8 && widthOf(part.long, size) * 0.92 <= room ? part.long : part.brief);

export type Room = {
  width: number;
  height: number;
  nameSize?: number;
  /** The number is as large as it goes, up to here. Under `least` it is written short, and then left out. */
  most: number;
  least?: number;
  lineHeight?: number;
  /** The word for the state may be so much wider than the rest. */
  spare?: number;
  nameLines?: number;
};

const SMALL = 13;
/** The pause sign with the room around it. */
const SIGN = 37;

export function fitWords(part: Part, labels: Network['labels'], { width, height, nameSize = 15, most, least = 18, lineHeight = 1, spare = 0, nameLines = 2 }: Room): Words {
  const lines = linesOf(part.label, nameSize, width);
  const state = part.isStopped
    ? widthOf(labels.still, SMALL) + SIGN <= width + spare ? 'word' : 'sign'
    : part.isWaiting && widthOf(labels.waits, SMALL) <= width ? 'word' : undefined;
  for (const name of lines <= nameLines ? [lines, 0] : [0])
    for (const value of [part.long, part.brief]) {
      const left = height - (state ? 30 : 0) - (name ? name * nameSize * 1.2 + 3 : 0);
      const size = Math.min(most, Math.floor(left / lineHeight), Math.floor(width / widthOf(value, 1)));
      if (size >= least) return { hasName: name > 0, nameLines: name, value, size, state };
    }
  return noWords;
}

/** Everything in one line. The sign gets shorter before the name goes. */
export function fitLine(part: Part, labels: Network['labels'], width: number, nameSize: number, size: number): Words {
  const value = valueIn(part, size);
  const rest = width - widthOf(value, size);
  const name = widthOf(part.label, nameSize) + 12;
  const word = part.isStopped ? widthOf(labels.still, SMALL) + 49 : part.isWaiting ? widthOf(labels.waits, SMALL) + 12 : 0;
  const words = (hasName: boolean, state?: Words['state']): Words => ({ hasName, nameLines: 1, value, size, state });
  if (name + word <= rest) return words(true, word ? 'word' : undefined);
  if (name + (part.isStopped ? 38 : 0) <= rest) return words(true, part.isStopped ? 'sign' : undefined);
  return words(false, word && word <= rest ? 'word' : undefined);
}

/** The largest scale at which something is not longer than its room. */
export function fitScale(room: number, most: number, lengthAt: (scale: number) => number) {
  if (lengthAt(most) <= room) return most;
  let [low, high] = [0, most];
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (lengthAt(middle) <= room) low = middle;
    else high = middle;
  }
  return low;
}

export type Head = { left: number; top: number; width: number; size: number; /** Where its words end at the latest, whatever is pressed. */ bottom: number };

/** The words at the top. */
export function planHead({ title, headline, note, parts }: Pick<Network, 'title' | 'headline' | 'note' | 'parts'>, width: number, room: number): Head {
  const isNarrow = width < 700;
  const [left, top, size] = [isNarrow ? 20 : 32, isNarrow ? 22 : 28, width < 900 ? 26 : 34];
  const own = Math.min(room, width - 2 * left);
  const linesIn = (text: string, letters: number, space = own) => Math.min(9, linesOf(text, letters, space));
  const large = (text: string) => linesIn(text, size) * size * 1.12;
  const heights = [
    large(headline) + 20 * linesIn(note, 14),
    ...parts.map(({ label, long, facts }) => large(`${label} ${long}`) + total(facts, ({ text }) => 20 * linesIn(text, 14, own - 66) + 4)),
  ];
  return { left, top, width: own, size, bottom: top + 20 * linesIn(title, 15) + 12 + Math.max(...heights) };
}

export type Slot = { part: Part; /** The middle of its body, from the middle of the row. */ x: number; radius: number; width: number };

/** The sources side by side: all with name and number, all with their number, or all with neither. */
export function planRow(parts: Part[], scale: number, room: number, most: number, nameSize: number): { says: 'all' | 'value' | 'nothing'; /** What stands at a source. */ valueOf: (part: Part) => string; slots: Slot[] } {
  const row = (least: (part: Part) => number) => {
    const widths = parts.map((part) => Math.max(part.size * scale, least(part)));
    const sum = total(widths, (width) => width);
    const gap = parts.length > 1 ? Math.max(6, Math.min(most, (room - sum) / (parts.length - 1))) : 0;
    return { widths, gap, length: sum + gap * (parts.length - 1) };
  };
  const [full, short] = [row(() => 78), row((part) => widthOf(valueIn(part, 17), 17) + 2)];
  const hasNames = full.length <= room + 1 && parts.every(({ label }, i) => linesOf(label, nameSize, full.widths[i]! + Math.min(full.gap, 40) - 4) < 3);
  const says = hasNames ? 'all' : short.length <= room + 1 ? 'value' : 'nothing';
  const { widths, gap, length } = { all: full, value: short, nothing: row(() => 0) }[says];
  const shrink = Math.min(1, room / length);
  let x = (-length * shrink) / 2;
  const slots = parts.map((part, i) => {
    const width = widths[i]! * shrink;
    const slot = { part, x: x + width / 2, radius: (part.size * scale * shrink) / 2, width: widths[i]! + Math.min(gap, 40) };
    x += width + gap * shrink;
    return slot;
  });
  // All of them long or all of them short
  const isLong = says !== 'all' || slots.every((slot) => valueIn(slot.part, 17, slot.width) === slot.part.long);
  return { says, valueOf: (part) => (says === 'nothing' ? '' : isLong ? valueIn(part, 17) : part.brief), slots };
}
