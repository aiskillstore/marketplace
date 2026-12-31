/** A piece of the line, in pixels from its left end. `turn` counts the pieces of one kind. */
export type Piece = { kind: 'field' | 'on' | 'sum' | 'plus' | 'add'; key: string; x: number; width: number; turn: number };

/** What is open, and the piece it hangs from. */
export type Drop = { x: number; width: number; height: number; from: Piece; deep: boolean };

/** Everything as it was measured. The first piece is the field. */
export type Room = { width: number; height: number; pieces: Piece[]; level: number; drop: Drop | null };

export type Mood = {
  /** Somebody types or has typed. */
  awake: boolean;
  /** Some rows are gone. */
  cut: boolean;
  /** How many of all rows are left, from 0 to 1. */
  share: number;
};

/** Its colours, its path, and a key. */
export type Shape = [tone: string, path: string, key: string];

export type Way = {
  /** The class of the design. */
  look: string;
  /** What lies behind the words. */
  draw: (room: Room, mood: Mood) => Shape[];
  /** The piece you pressed and what it opened, as one shape. */
  open: (room: Room, drop: Drop) => Shape[];
  /** How far what opens reaches past its piece. */
  side?: number;
  /** Filters stand over their columns, whether they are on or not. */
  columns?: boolean;
};

/** The height of the line. */
export const HIGH = 56;

export const round = (value: number) => Math.round(value * 100) / 100;

type Corner = [x: number, y: number, radius: number];

/** An outline with straight sides, where every corner has its own radius. */
export function outline(points: Corner[]) {
  const corners = points.filter(([x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length]!;
    return Math.hypot(x - nextX, y - nextY) > 0.01;
  });
  const path = corners.map(([x, y, radius], index) => {
    const [fromX, fromY] = corners.at(index - 1)!;
    const [toX, toY] = corners[(index + 1) % corners.length]!;
    const before = Math.hypot(fromX - x, fromY - y);
    const after = Math.hypot(toX - x, toY - y);
    const bend = Math.min(radius, before / 2, after / 2);
    const start = `${round(x + ((fromX - x) * bend) / before)} ${round(y + ((fromY - y) * bend) / before)}`;
    const end = `${round(x + ((toX - x) * bend) / after)} ${round(y + ((toY - y) * bend) / after)}`;
    return `${index ? 'L' : 'M'}${start}Q${round(x)} ${round(y)} ${end}`;
  });
  return `${path.join('')}Z`;
}

/** The radii run clockwise from the upper left corner. */
export const box = (x: number, y: number, width: number, height: number, a: number, b = a, c = a, d = a) =>
  outline([[x, y, a], [x + width, y, b], [x + width, y + height, c], [x, y + height, d]]);

export const isOn = ({ kind }: Piece) => kind === 'on' || kind === 'sum';

export function toneOf(piece: Piece, mood: Mood) {
  if (piece.kind === 'field') return mood.awake ? 'light' : 'rest';
  return (isOn(piece) ? 'deep' : 'pale') + (piece.turn % 2 ? ' alt' : '');
}

export const dropTone = ({ deep }: Drop) => (deep ? 'deep' : 'pale');

/** What opens, with `corner` round its corners and `inner` where it meets its piece. `top` goes round the piece itself. */
export function bridge({ x, width, height, from }: Drop, corner: number, inner: number, top: number) {
  const right = x + width;
  const bottom = HIGH + height;
  const pieceRight = from.x + from.width;
  return outline([
    [from.x, 0, top],
    [pieceRight, 0, top],
    ...(right - pieceRight > 1 ? ([[pieceRight, HIGH, inner], [right, HIGH, corner]] satisfies Corner[]) : []),
    [right, bottom, corner],
    [x, bottom, corner],
    ...(from.x - x > 1 ? ([[x, HIGH, corner], [from.x, HIGH, inner]] satisfies Corner[]) : []),
  ]);
}

/** `top` stays round only where the piece is the last one of the line. */
export const atEnd = ({ pieces }: Room, { from }: Drop, radius: number) => (from.key === pieces.at(-1)?.key ? radius : 0);

/** The filters as blocks that touch. */
export const blocks = ({ pieces }: Room, mood: Mood, corner: number) =>
  pieces.slice(1).map((piece, index, { length }): Shape => [toneOf(piece, mood), box(piece.x, 0, piece.width, HIGH, 0, index < length - 1 ? 0 : corner, 0, 0), piece.key]);

/** The ground on which the rows lie. */
export const ground = ({ width, height }: Room, corner: number): Shape => ['body', box(0, 0, width, height, corner), 'body'];
