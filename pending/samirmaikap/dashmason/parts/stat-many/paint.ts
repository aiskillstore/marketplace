import type { Figure } from './data';
import { range, sum } from './geometry';

/** The four colours of a plate, and coral in four steps for what is worse than before. */
export type Tone = 'deep' | 'ink' | 'sky' | 'ice' | 'worse' | 'worse-1' | 'worse-2' | 'worse-3';

const PLAIN: Tone[] = ['deep', 'ink', 'sky', 'ice'];
const CORAL: Tone[] = ['worse', 'worse-1', 'worse-2', 'worse-3'];

type Neighbours = Set<number>[];

/** Gives each of `who` one of four colours. Shapes that touch never share one, and shapes that could meet when another one swells share one only if there is no other way. */
function colour(who: number[], allTouching: Neighbours, allNear: Neighbours, prefersFirst = false) {
  const among = (all: Neighbours) => all.map((others) => [...others].filter((j) => who.includes(j)));
  const [touching, near] = [among(allTouching), among(allNear)];
  let best = new Map(who.map((i, place) => [i, place % 4]));
  let least = Infinity;

  for (let turn = 0; turn < 24; turn++) {
    const chosen = new Map<number, number>();
    const used = [0, 0, 0, 0];
    let tries = 1500;
    const paint = (i: number, tone: number) => {
      chosen.set(i, tone);
      used[tone]!++;
    };
    const taken = (i: number) => new Set(touching[i]!.flatMap((j) => chosen.get(j) ?? []));
    const sharing = (i: number, tone: number | undefined) => near[i]!.filter((j) => chosen.get(j) === tone).length;

    const goOn = (): boolean => {
      const open = who.filter((i) => !chosen.has(i));
      if (!open.length) return true;
      if (!tries--) return false;
      // The one with the fewest colours left comes next
      const urgency = (i: number) => taken(i).size * 100 + touching[i]!.length + ((i * 7 + turn * 5) % 11) / 11;
      const [next] = open.sort((a, b) => urgency(b) - urgency(a));
      const no = taken(next!);
      const order = (a: number, b: number) => sharing(next!, a) - sharing(next!, b) || (prefersFirst ? a - b : used[a]! - used[b]! || ((a + turn) % 4) - ((b + turn) % 4));
      for (const tone of [0, 1, 2, 3].filter((tone) => !no.has(tone)).sort(order)) {
        paint(next!, tone);
        if (goOn()) return true;
        chosen.delete(next!);
        used[tone]!--;
      }
      return false;
    };

    // The most important figure keeps the strongest colour
    if (who[0] === 0) paint(0, 0);
    if (!goOn()) continue;
    const cost = sum(who.map((i) => sharing(i, chosen.get(i)))) + (prefersFirst ? used[2]! + used[3]! * 2 : Math.max(...used)) / 100;
    if (cost < least) [least, best] = [cost, chosen];
    if (cost < 1) break;
  }
  return best;
}

type Canvas = {
  touching: Neighbours;
  near: Neighbours;
  /** The colours of a plate that was drawn by hand. */
  byHand?: Tone[];
  /** Lens: the figures change their places, so every shape has one of the four colours ready. */
  isSwapping?: boolean;
};

/** Two tones for every shape: the plain one, and the coral one that it takes while its figure is worse than before. */
export function tonesOf(trends: Figure['trend'][], { touching, near, byHand, isSwapping }: Canvas) {
  const all = range(trends.length);
  const isWorse = (i: number) => trends[i] === 'worse';
  const plain = colour(all.filter((i) => isSwapping || !isWorse(i)), touching, near);
  const coral = colour(all.filter(isWorse), touching, near, true);
  return all.map((i) => ({ plain: byHand?.[i] ?? PLAIN[plain.get(i) ?? 0]!, worse: CORAL[coral.get(i) ?? 0]! }));
}
