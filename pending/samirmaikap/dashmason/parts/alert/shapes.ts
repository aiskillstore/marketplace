import type { Tone } from './shared';

export type Box = { x: number; y: number; w: number; h: number };

/** What a drawing knows about its message. All boxes are measured from the left upper corner of the row, or of the message when it stands in the menu. */
export type Space = {
  tone: Tone;
  box: Box;
  text: Box;
  /** The button, null when there is none. */
  button: Box | null;
  /** The entry in the menu that the message is joined to. */
  entry: Box | null;
  /** Where an edge can rest in the row without cutting a letter, and how much room it has there. */
  columns: [x: number, room: number][];
  inMenu: boolean;
  /** How much of its time is left, from 1 to 0. */
  left: number;
  /** How much of the first shout is left, from 1 to 0. For `done` it is its whole time. A message that failed calms down but stays. */
  loud: number;
  /** Moves on while something is under way. */
  phase: number;
  /** Nothing glides. */
  isCalm: boolean;
};

/** A name for the stylesheet and a path, from back to front. */
export type Shape = [part: string, path: string];

export const NOTHING = 'M0 0';
export const short = (value: number) => +value.toFixed(2);

type Corner = [x: number, y: number, radius?: number];

/** Any outline from its corners. */
export const outline = (corners: Corner[]) =>
  `${corners
    .map(([x, y, radius = 0], index) => {
      const toward = ([nextX, nextY]: Corner = [x, y]) => {
        const far = Math.hypot(nextX - x, nextY - y) || 1;
        const part = Math.min(radius, far / 2) / far;
        return `${short(x + (nextX - x) * part)} ${short(y + (nextY - y) * part)}`;
      };
      const curve = radius ? `Q${short(x)} ${short(y)} ${toward(corners[(index + 1) % corners.length])}` : '';
      return `${index ? 'L' : 'M'}${toward(corners.at(index - 1))}${curve}`;
    })
    .join('')}Z`;

/** A box with one radius, or with one for each corner. */
export const box = (x: number, y: number, w: number, h: number, a = 0, b = a, c = a, d = a) =>
  w <= 0 || h <= 0 ? NOTHING : outline([[x, y, a], [x + w, y, b], [x + w, y + h, c], [x, y + h, d]]);

/** A box whose ends are round. */
export const pill = (x: number, y: number, w: number, h: number) => {
  const r = short(h / 2);
  const arc = `A${r} ${r} 0 0 1`;
  return `M${short(x + r)} ${short(y)}H${short(x + w - r)}${arc} ${short(x + w - r)} ${short(y + h)}H${short(x + r)}${arc} ${short(x + r)} ${short(y)}Z`;
};

export const buttonShape = ({ button }: Space, radius: number): Shape[] => (button ? [['button', box(button.x, button.y, button.w, button.h, radius)]] : []);

/** In the menu: the entry, a band down its left side, and the message below. One outline. */
export function hook({ box: { x, y, w, h }, entry }: Space, radius = 14, arm = 12) {
  if (!entry) return box(x, y, w, h, radius);
  const right = entry.x + entry.w;
  const inner = radius * 0.7;
  return outline([
    [entry.x, entry.y, radius],
    [right, entry.y, radius],
    [right, entry.y + entry.h, radius],
    [entry.x + arm, entry.y + entry.h, inner],
    [entry.x + arm, y, inner],
    [right, y, radius],
    [right, y + h, radius],
    [entry.x, y + h, radius],
  ]);
}

export const inMenu = (space: Space, radius: number, arm?: number): Shape[] => [['ground', hook(space, radius, arm)], ...buttonShape(space, Math.max(0, radius - 4))];

/** Where the edge that goes through the row is now. It rests only between two columns, and takes one short step for each of them. */
export function edge({ columns, box: { x }, loud, tone, isCalm }: Space): [x: number, room: number] {
  const rests = [...columns, [x, 4] as [number, number]];
  const last = rests.length - 1;
  const step = (1 - loud) * (tone === 'done' ? last : last + 0.2);
  const index = Math.min(last, Math.floor(step + 1e-6));
  const part = isCalm ? 1 : Math.min(1, Math.max(0, (step - index) / 0.2));
  const [to, room] = rests[index] ?? [x, 4];
  const [from] = rests[Math.max(0, index - 1)] ?? [x];
  return [from + (to - from) * part * part * (3 - 2 * part), room];
}

/** Where the free part between the words and the button begins. */
export const freeFrom = ({ text }: Space) => text.x + text.w + 16;
