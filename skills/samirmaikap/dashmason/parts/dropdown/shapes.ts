/** What a design has to know to draw: how wide it is, what is open and what is chosen. Part 0 is the field, the others are the lines of the list. */
export type Spot = {
  width: number;
  open: boolean;
  wrong: boolean;
  /** 0 is nothing. */
  pick: number;
  count: number;
  /** How wide the word of every part is. */
  words: number[];
};

/** Where every part lies, and how high all of them are together. */
export type Place = { x: number[]; y: number[]; w: number[]; h: number[]; high: number };

export type Way = {
  look: string;
  /** How high the field is when closed, and when open. */
  closed: number;
  field: number;
  /** The line on which the words of the field stand. Default: half of `closed`. */
  middle?: number;
  row?: number;
  /** Room under the last line. */
  end?: number;
  place?: (spot: Spot) => Place;
  /** The paths of one part, from its own top left corner. */
  draw: (part: number, spot: Spot, place: Place) => string[];
  /** Where the word of a part starts. */
  start?: (part: number, spot: Spot) => number;
  /** How wide the word of a part may be. */
  room?: (part: number, spot: Spot, place: Place) => number;
  /** How wide the name of the field may be. */
  nameRoom?: (spot: Spot) => number;
  /** Left, top, right and bottom of the line round the part you are on. */
  ring?: (part: number, spot: Spot) => [number, number, number, number];
  layer?: (part: number, spot: Spot) => number;
};

export const n = (value: number) => Number(value.toFixed(2));
export const parts = ({ count }: Spot) => Array.from({ length: count + 1 }, (_, part) => part);

/** A box with its own radius for each corner: top left, top right, bottom right, bottom left. */
export const box = (x: number, y: number, w: number, h: number, a: number, b = a, c = a, d = a) =>
  `M${n(x + a)} ${n(y)}H${n(x + w - b)}Q${n(x + w)} ${n(y)} ${n(x + w)} ${n(y + b)}V${n(y + h - c)}Q${n(x + w)} ${n(y + h)} ${n(x + w - c)} ${n(y + h)}H${n(x + d)}Q${n(x)} ${n(y + h)} ${n(x)} ${n(y + h - d)}V${n(y + a)}Q${n(x)} ${n(y)} ${n(x + a)} ${n(y)}Z`;

/** One line under the other. */
export function lines(way: Way, spot: Spot): Place {
  const { field, row = 44, end = 0 } = way;
  return {
    x: parts(spot).map(() => 0),
    y: parts(spot).map((part) => (part ? field + (part - 1) * row : 0)),
    w: parts(spot).map(() => spot.width),
    h: parts(spot).map((part) => (part ? row : field)),
    high: field + spot.count * row + end,
  };
}
