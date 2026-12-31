/** The outlines of the eight popups that are one piece with their row. No React in here. */

/** A part of the popup in pixels, from the top left corner of the popup. */
export type Box = { x: number; y: number; width: number; height: number; bottom: number };

/** Everything a drawing needs to know: how large the popup is, where its words stand, and where the row is. */
export type Frame = {
  width: number;
  height: number;
  /** It stands at the right edge of the window, as high as the window. */
  panel: boolean;
  title: Box;
  entry: Box;
  head: Box;
  body: Box;
  choices?: Box;
  foot: Box;
  /** The Close button. */
  close?: Box;
  /** The names of the body and of the choices. */
  labels: { body?: Box; choices?: Box };
  /** The row the popup comes from, from the top of the popup. */
  row?: { top: number; bottom: number };
  /** The end of the popup that touches the row. Without one the row stands somewhere beside it. */
  meets?: 'head' | 'foot';
};

/** The parts of a popup. A part takes its colour from what has been filled in there. */
export type Part = 'head' | 'close' | 'body' | 'choices' | 'foot';

/** `ground` has the colour of the page, `lining` is the lighter side of the deep one. */
export type Shape = { part: Part | 'ground' | 'lining'; paths: string[]; shaded?: boolean };

/** All shapes of a popup from back to front. A part that is not there is left out. */
export type Drawing = (Shape | undefined)[];

const round = (value: number) => Number(value.toFixed(2));

/** Path data with every number cut to two digits. */
export const path = (strings: TemplateStringsArray, ...values: (number | string)[]) =>
  String.raw({ raw: strings }, ...values.map((value) => (typeof value === 'number' ? round(value) : value)));

/** The corners from the top left one clockwise, one number for all of them or one for each. */
type Corners = number | [number, number, number, number];

export function box(x: number, y: number, width: number, height: number, corners: Corners = 0): string {
  const [a, b, c, d] = typeof corners === 'number' ? [corners, corners, corners, corners] : corners;
  const [right, bottom] = [x + width, y + height];
  return path`M${x + a} ${y}H${right - b}Q${right} ${y} ${right} ${y + b}V${bottom - c}Q${right} ${bottom} ${right - c} ${bottom}H${x + d}Q${x} ${bottom} ${x} ${bottom - d}V${y + a}Q${x} ${y} ${x + a} ${y}Z`;
}

/** From x and y to the right edge of the popup, and down to `bottom`. */
export const sheet = ({ width }: Frame, x: number, y: number, bottom: number, corners: Corners = 0) =>
  box(x, y, width - x, bottom - y, corners);

type Edge = {
  left: number;
  /** Without it only the left edge meets the row. */
  right?: number;
  /** How far down the edge is deep. */
  top: number;
  bottom: number;
  /** How far the arms reach out, and how high they are. */
  across?: number;
  down?: number;
  /** The corner of the popup above the upper arm. */
  corner?: number;
};

/** Over a row that stands only a little lower, the corner of the popup and the arm share the height. */
const cornerAbove = ({ row }: Frame, top: number, corner: number) => (row && row.top > top ? Math.min(corner, (row.top - top) / 2) : corner);

/** Where the row runs into the popup the corners between them are rounded, so that the two are one piece. */
export function arms(frame: Frame, { left, right, top, bottom, across = 18, down = across, corner = 0 }: Edge): string[] {
  const { row, panel } = frame;
  if (!row || row.top < top - 1 || row.bottom > bottom + 1) return [];
  const ends = [
    { y: row.top, way: -1, height: Math.min(down, row.top - top - cornerAbove(frame, top, corner)) },
    { y: row.bottom, way: 1, height: Math.min(down, bottom - row.bottom) },
  ].filter(({ height }) => height >= 2);
  const arm = (x: number, out: number) =>
    ends.map(({ y, way, height }) => path`M${x + out} ${y + way * height}V${y - way}H${x - out * across}V${y}Q${x} ${y} ${x} ${y + way * height}Z`);
  return [...arm(left, 1), ...(right === undefined || panel ? [] : arm(right, -1))];
}

/** A row that stands lower than the head: a deep edge runs from the head down to it. `out` says how far it stands out. */
export function tie(frame: Frame, options: { top?: number; out?: number; across?: number; down?: number; corner?: number } = {}): string[] {
  const { top = 0, out = 10, across = 18, down = across, corner = 18 + out / 2 } = options;
  const { row, panel, meets, width } = frame;
  if (!row || panel || meets) return [];
  const [left, right] = [-out, width + out];
  return [
    box(left, top, right - left, row.bottom - top, headCorners(frame, corner, top)),
    ...arms(frame, { left, right, top, bottom: row.bottom, across, down, corner }),
  ];
}

/** The deep ground ends a little above the sheets in front of it, or its soft edge would show as a dark line round the popup. */
export const behind = ({ panel, height }: Frame) => (panel ? height : height - 30);

/** The outer corners of a head. Where the head runs on into its row, or into the window, it has none. */
export const headCorners = (frame: Frame, corner: number, top = 0): Corners => {
  const above = frame.panel || frame.meets ? 0 : cornerAbove(frame, top, corner);
  return [above, above, 0, 0];
};
