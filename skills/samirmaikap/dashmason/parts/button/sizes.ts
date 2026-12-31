import { HEIGHT } from './set';
import type { Kind, Plan } from './set';

/** How wide the main button is when its words begin at `textX`. It has room for its longest words beside the last bit, whatever it shows. */
export const mainWidth = ({ names: [name = 0], news, last }: Plan, textX: number) => Math.max(textX + news + 10 + last, textX + name + 16);

type RowSizes = {
  /** The space between two buttons. Below zero they reach into each other. */
  gap: number;
  /** The width of the button without words. */
  more: number;
  /** The space round the words of a small button. */
  around: number;
  /** What the shape of a cut takes from each side of it. */
  bite: number;
};

/** One row: the small buttons are as wide as their words, and the main one takes the rest. */
export function rowOf(plan: Plan, { gap, more, around, bite }: RowSizes) {
  const widths = plan.names.map((name, index) => (plan.kinds[index] === 'more' ? more : name + around)).slice(1);
  const small = widths.reduce((sum, width) => sum + gap + width, 0);
  const need = mainWidth(plan, 18) + 2 * bite + small;
  const main = Math.max(plan.width, need) - small;

  const places = [{ x: 0, width: main }];
  for (const width of widths) {
    const before = places[places.length - 1]!;
    places.push({ x: before.x + before.width + gap, width });
  }
  return { need, places, cut: main - plan.last - bite };
}

/** One button that stands alone, wide enough for the longest of its words. */
export function aloneSize(kind: Kind, { names: [name = 0], news, last }: Plan, bite = 0) {
  if (kind === 'more') return { width: HEIGHT };
  if (kind !== 'main') return { width: Math.max(name, news) + 34 };
  const end = last + bite;
  const width = Math.max(name + 40, 30 + news + bite + end);
  return { width, textX: 20, cut: width - end };
}
