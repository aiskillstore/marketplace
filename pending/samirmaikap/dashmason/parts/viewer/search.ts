import type { ViewerPage } from './shared';

/** Where a word was found: from `start` to `end` in one piece of a page. */
export type Hit = { page: number; piece: number; start: number; end: number };

/** The words of a page, cut as they are drawn. The search looks in these. */
export const piecesOf = ({ title, blocks = [], text }: ViewerPage, money: (amount: number) => string) => [
  title,
  ...blocks.flatMap((block) => ('items' in block ? block.items.flatMap(({ label, value }) => [label, typeof value === 'number' ? money(value) : value]) : [block.label, block.text])),
  ...(text ? [text] : []),
];

/** Small letters without accents, and for each of them where it stood in the text. */
function plain(text: string) {
  const at: number[] = [];
  let letters = '';
  let index = 0;
  for (const letter of text) {
    const easy = letter.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[‘’]/, "'").replace(/\s/, ' ');
    at.push(...Array<number>(easy.length).fill(index));
    letters += easy;
    index += letter.length;
  }
  return { letters, at: [...at, index] };
}

export function find(texts: string[][], word: string): Hit[] {
  const wanted = plain(word).letters.trim().replace(/ +/g, ' ');
  if (!wanted) return [];
  return texts.flatMap((pieces, index) =>
    pieces.flatMap((text, piece) => {
      const { letters, at } = plain(text);
      const hits: Hit[] = [];
      for (let from = letters.indexOf(wanted); from >= 0; from = letters.indexOf(wanted, from + wanted.length))
        hits.push({ page: index + 1, piece, start: at[from] ?? 0, end: at[from + wanted.length] ?? text.length });
      return hits;
    }),
  );
}
