import type { Figure } from './data';
import { boxOf, centreOf, clamp, insideOf, isInCircle } from './geometry';
import type { Circle, Point, Shape, Size } from './geometry';
import type { Tone } from './paint';

/** The numbers behind a drawing. When the word goes to another figure, every one of them goes its way. */
export type State = number[][];

export type Plan = Size & {
  /** The order in which the shapes are drawn. The last one lies on top. */
  order: number[];
  /** The largest size of each figure at rest. */
  largest: number[];
  /** The colours, when they were chosen by hand. */
  tones?: Tone[];
  isByHand?: boolean;
  /** Everything as it stands when this figure has the word. */
  stateOf: (open: number) => State;
  shapesOf: (state: State) => Shape[];
};

/** Where a figure stands in its shape, how large it is, and the lines under it. */
export type Place = { x: number; y: number; size: number; lines: string[] };

/** Everything above this size has larger lines under it. */
export const isLarge = (size: number) => size > 50;

/** About how wide a text is in Figtree in bold, for one pixel of its size. */
export const widthOf = (text: string) =>
  [...text].reduce((all, letter) => all + (/[.,]/.test(letter) ? 0.27 : /[%mwMW]/.test(letter) ? 0.85 : /[ilt 1\u00a0\u202f]/.test(letter) ? 0.38 : 0.6), 0);
/** The lines under a figure are 13 pixels large and not as bold. */
const lineWidth = (text: string, size = 13) => widthOf(text) * size * 0.88;

/** The text on two lines, as even as its gaps allow. */
export function halves(text: string) {
  const words = text.split(' ');
  const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
  const longest = (lines: string[]) => Math.max(...lines.map(({ length }) => length));
  return cuts.sort((a, b) => longest(a) - longest(b))[0] ?? [text];
}

/** How much room a figure needs with its words. `isTight` lets the line about the change go on two lines. */
export function needs({ name, value, line }: Figure, size: number, isOpen = false, isTight = false) {
  const isLong = lineWidth(name) > widthOf(value) * size + 40;
  const lines = [...(isLong ? halves(name) : [name]), ...(isOpen && line ? (isTight ? halves(line) : [line]) : [])];
  return { width: Math.max(widthOf(value) * size, ...lines.map((text) => lineWidth(text))) + 32, height: size * 0.74 + lines.length * 20 + 30 };
}

export type Task = {
  shape: Shape;
  plate: Size;
  figure: Figure;
  /** The largest size the figure may take. */
  largest: number;
  /** The figure has the word: the line about the change stands with it. */
  isOpen?: boolean;
  /** Lens: the round middle covers a part of the shape. */
  middle?: Circle;
  /** The shape was drawn by hand, so the words may come a little closer to its edge. */
  isByHand?: boolean;
  /** The outline has only every third of its points. */
  isThin?: boolean;
};

const byDistance = (points: Point[]) => points.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
/** Every ninth pixel between two corners, the nearest to nought first. */
function grid(left: number, top: number, right: number, bottom: number) {
  const points: Point[] = [];
  for (let x = left; x < right; x += 9) for (let y = top; y < bottom; y += 9) points.push([x, y]);
  return byDistance(points);
}
const NEAR = grid(-90, -63, 91, 64);
/** Points on the edge of the box around the words, from -1 to 1. All of them have to lie in the shape. */
const RIM: Point[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [-0.5, -1], [0.5, -1], [-0.5, 1], [0.5, 1], [-1, -0.5], [1, -0.5], [-1, 0.5], [1, 0.5]];

/** Tries words in one shape. */
function tailor({ shape, plate, figure: { name, value, line }, isOpen, middle, isByHand, isThin }: Task) {
  // Every third point is enough, and the edge of the plate keeps its margin
  const outline = (isThin ? shape : shape.filter((_, i) => i % 3 === 0)).map(([x, y]): Point => [clamp(x, 12, plate.width - 12), clamp(y, 8, plate.height - 8)]);
  const isInside = insideOf(outline);
  const centre = centreOf(outline);
  const box = boxOf(outline);
  const rim = isByHand ? RIM.slice(0, 12) : RIM;
  const status = isOpen && line ? [line] : [];

  /** The largest size at which the words fit, as near to the centre as they can stand. */
  const fit = (spots: Point[], most: number, least: number, lines: string[], edge: number): Place | undefined => {
    for (let size = most; size >= least; size -= 2) {
      const [small, step] = isLarge(size) ? [16, 25] : [13, 20];
      const width = Math.max(widthOf(value) * size, ...lines.map((text) => lineWidth(text, small))) / 2 + edge;
      const height = (size * 0.74 + lines.length * step) / 2 + edge;
      const isFree = ([x, y]: Point) =>
        rim.every(([a, b]) => {
          const corner: Point = [centre.x + x + a * width, centre.y + y + b * height];
          return isInside(corner) && !isInCircle(corner, middle);
        });
      const spot = spots.find(isFree);
      if (spot) return { x: centre.x + spot[0], y: centre.y + spot[1], size, lines };
    }
  };

  let anywhere: Point[] | undefined;
  return {
    centre,
    plain: [name, ...status],
    broken: [...halves(name), ...status],
    /** Close to the centre of the shape. */
    near: (most: number, least: number, lines: string[], edge: number) => fit(NEAR, most, least, lines, edge),
    /** Wherever there is room in the shape. */
    anywhere: (most: number, least: number, lines: string[], edge: number) =>
      fit((anywhere ??= grid(box.left - centre.x, box.top - centre.y, box.right - centre.x, box.bottom - centre.y)), most, least, lines, edge),
  };
}

/** Says whether the words have enough room, so that the shape can stay as it is. */
export function hasRoom(task: Task) {
  const { largest, isOpen, isByHand, figure } = task;
  const { near, anywhere, plain, broken } = tailor(task);
  const first = near(largest, isOpen ? 20 : Math.min(largest, 26), plain, 15);
  if (isByHand || (first && !(isOpen && first.size < 32))) return first !== undefined;
  const ways = isOpen ? [plain, broken, [...halves(figure.name), ...halves(figure.line)]] : [plain, broken];
  return ways.some((lines) => anywhere(Math.min(largest, 24), Math.min(largest, 20), lines, 12));
}

/** Says whether no word is cut. */
export const isWhole = ({ lines }: Place) => lines.length > 0 && !lines.some((line) => line.endsWith('…'));

/** Puts the words into their shape: as large as they may be, else on two lines, else smaller, and at last cut, with three dots at the end. */
export function placeWords(task: Task): Place {
  const { largest, isOpen, figure } = task;
  const { near, anywhere, plain, broken, centre } = tailor(task);
  const first = near(largest, 20, plain, isLarge(largest) ? 20 : 15);
  if (first && !(isOpen && first.size < 32)) return first;

  const name = halves(figure.name);
  const line = halves(figure.line);
  if (isOpen) {
    // Of all ways to break the lines the one with the largest figure
    const ways = [plain, broken, [figure.name, ...line], [...name, ...line]].map((lines) => anywhere(Math.min(largest, 40), 20, lines, 12));
    const found = [first, ...ways].filter((place) => place !== undefined);
    if (found.length) return found.reduce((best, place) => (place.size > best.size + 2 ? place : best));
  }

  const smallest = isOpen ? [...name, ...line] : name;
  const cut = (letters: number) => plain.map((text) => (text.length > letters ? `${text.slice(0, letters - 1).trimEnd()}…` : text));
  const tries: [least: number, lines: string[], edge: number][] = [
    [20, plain, 12],
    [20, broken, 12],
    [20, smallest, 12],
    [14, plain, 9],
    [14, smallest, 9],
    ...[18, 14, 10, 7].map((letters): [number, string[], number] => [13, cut(letters), 7]),
  ];
  for (const [least, lines, edge] of tries) {
    const place = anywhere(Math.min(largest, 40), least, lines, edge);
    if (place) return place;
  }
  return { x: centre.x, y: centre.y, size: 13, lines: [] };
}

/** Cells and Braid: the words of all figures, while the open one has the word. */
export const wordsIn = (plan: Plan, figures: Figure[], open: number, shapes = plan.shapesOf(plan.stateOf(open))) =>
  shapes.map((shape, i) => {
    const largest = plan.largest[i]!;
    const isOpen = i === open;
    return placeWords({ shape, plate: plan, figure: figures[i]!, largest: isOpen ? Math.max(62, largest) : largest, isOpen, isByHand: plan.isByHand });
  });

/** Names of two short words and figures such as $129.72 always fit into the plate of Cells that was drawn by hand. That was tried, so they need no trial. */
export const areShort = (figures: Figure[]) => figures.every(({ name, value, line }, i) => widthOf(value) <= (i ? 4 : 5.5) && halves(name).every((half) => widthOf(half) <= 5.5) && line.length <= 24);

/** Says whether no word is cut, whichever figure has the word. */
export const holdsAll = (plan: Plan, figures: Figure[]) => figures.every((_, open) => wordsIn(plan, figures, open).every(isWhole));
