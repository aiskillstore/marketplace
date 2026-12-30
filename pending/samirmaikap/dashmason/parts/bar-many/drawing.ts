/** Shapes in the drawing, in pixels from its upper left corner. No React in here. */

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const fix = (value: number) => Number(value.toFixed(2));

export const clamp = (least: number, value: number, most: number) => Math.max(least, Math.min(most, value));

export const sum = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

/** A box with round corners: at the top, and at the foot if you say so. A small box gets smaller ones. */
export function box(x: number, y: number, width: number, height: number, corner = 0, foot = 0) {
  if (width <= 0 || height <= 0) return '';
  const most = Math.min(width / 2, foot ? height / 2 : height);
  const [r, f] = [Math.min(corner, most), Math.min(foot, most)];
  const [right, floor] = [x + width, y + height];
  const turn = (radius: number, toX: number, toY: number) => (radius ? `A${fix(radius)} ${fix(radius)} 0 0 1 ${fix(toX)} ${fix(toY)}` : '');
  return `M${fix(x + r)} ${fix(y)}H${fix(right - r)}${turn(r, right, y + r)}V${fix(floor - f)}${turn(f, right - f, floor)}H${fix(x + f)}${turn(f, x, floor - f)}V${fix(y + r)}${turn(r, x + r, y)}Z`;
}

/** One layer of a column with round shoulders, from `from` to `to` pixels below the top of the column. */
export function layer(x: number, top: number, width: number, from: number, to: number, corner: number) {
  const r = Math.min(corner, width / 2);
  const a = Math.max(0, from);
  /** How far the shoulder leaves the side at this depth. */
  const inset = (depth: number) => (depth < r ? r - Math.sqrt(r * r - (r - depth) ** 2) : 0);
  const low = Math.min(to, r);
  const turn = (toX: number, toY: number) => `A${fix(r)} ${fix(r)} 0 0 1 ${fix(toX)} ${fix(toY)}`;
  // Below the shoulders a layer is a plain box
  const [rightTurn, leftTurn] = a < r ? [turn(x + width - inset(low), top + low), `V${fix(top + low)}${turn(x + inset(a), top + a)}`] : ['', ''];
  return `M${fix(x + inset(a))} ${fix(top + a)}H${fix(x + width - inset(a))}${rightTurn}V${fix(top + to)}H${fix(x + inset(to))}${leftTurn}Z`;
}

/** About how many pixels a text needs in bold, rather too many than too few. It is known before the first drawing, also on a server. */
export function widthOf(text: string, size: number): number {
  const letters = [...text].reduce((sum, letter) => {
    if (/[\s.,:;'’|!ijlI]/.test(letter)) return sum + 0.29;
    if (letter > '\u2e7f') return sum + 1.05;
    if (/[mwMW%@]/.test(letter)) return sum + (letter === 'W' ? 1 : 0.87);
    if (/[-−()frt]/.test(letter)) return sum + 0.4;
    return sum + (/[A-Z€]/.test(letter) ? 0.74 : /\d/.test(letter) ? 0.63 : 0.58);
  }, 0);
  return letters * size;
}

export const widest = (texts: string[], size: number) => Math.max(0, ...texts.map((text) => widthOf(text, size)));
