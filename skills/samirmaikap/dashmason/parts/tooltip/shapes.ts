/* The outlines of the drawn tooltips. The word lies from 0,0 to `a`,`b`, and up is minus. */

export interface Space {
  /** Width and height of the word. */
  a: number;
  b: number;
  /** Width and height of the note, and the width of each of its lines. */
  w: number;
  h: number;
  lines: number[];
  /** Above the word, or beside it. */
  isAbove: boolean;
  /** Beside the word: where the note begins from above. */
  top: number;
  /** How far the figure under the word goes. Nothing may lie on it. */
  reach: number;
}

export interface Drawing {
  /** Where the words of the note go. */
  x: number;
  y: number;
  /** The ground of the word, the ground of the note, and a second tone of the note. */
  word: string;
  note: string;
  second?: string;
}

/** Everything that makes one design different from the others. */
export interface Way {
  draw: (space: Space) => Drawing;
  /** Above when there is room, otherwise beside. Without it always beside. */
  opensAbove?: boolean;
  /** The widths that a note may have, the best one first. */
  widths?: number[];
  /** How many of them are tried on the right before the note turns to the left. */
  first?: number;
  /** The height of a line in the note. */
  line?: number;
  /** Every line has a ground of its own, so all lines begin at the word. */
  hasLines?: boolean;
}

type Corner = [x: number, y: number, radius?: number];

const short = (value: number) => +value.toFixed(1);

/** A closed line with round corners, inner ones too. */
export const outline = (corners: Corner[]) =>
  corners
    .map(([x, y, radius = 0], index) => {
      const [fromX, fromY] = corners.at(index - 1)!;
      const [toX, toY] = corners[(index + 1) % corners.length]!;
      const before = Math.hypot(fromX - x, fromY - y);
      const after = Math.hypot(toX - x, toY - y);
      const r = Math.min(radius, before / 2, after / 2);
      const begin = index ? 'L' : 'M';
      if (!r) return `${begin}${short(x)} ${short(y)}`;
      const near = (to: number, at: number, length: number) => short(at + ((to - at) / length) * r);
      return `${begin}${near(fromX, x, before)} ${near(fromY, y, before)}Q${short(x)} ${short(y)} ${near(toX, x, after)} ${near(toY, y, after)}`;
    })
    .join('') + 'Z';

export const R = 10;

/** A box with four radii, from the upper left one round to the lower left one. */
export const box = (x: number, y: number, w: number, h: number, [one, two, three, four] = [R, R, R, R]) =>
  outline([
    [x, y, one],
    [x + w, y, two],
    [x + w, y + h, three],
    [x, y + h, four],
  ]);

/** Beside the word: true when the note goes on below it. */
export const isLow = ({ top, h, b }: Space) => top + h > b + 1;

/** Beside the word: where the note begins. One that goes on below the word begins behind the figure. */
export const startOf = (space: Space, gap = 0) => (isLow(space) ? Math.max(space.reach, space.a + gap) : space.a + gap);

/** Beside the word: a strip on the line of the word, then the note. */
export const beside = ({ b, h, w, top }: Space, from: number, x: number, more = 0) =>
  outline([
    [from, 0],
    [x, 0, 6],
    [x, top, R],
    [x + w + more, top, R],
    [x + w + more, top + h, R],
    [x, top + h, R],
    [x, b, 6],
    [from, b],
  ]);

/** The word, joined to what is on its right, or to what is above it. */
export const joinedRight = ({ a, b }: Space) => box(0, 0, a, b, [R, 0, 0, R]);
export const joinedAbove = ({ a, b }: Space) => box(0, 0, a, b, [0, 0, R, R]);
