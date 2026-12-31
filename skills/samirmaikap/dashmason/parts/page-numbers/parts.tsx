import type { ReactNode } from 'react';
import type { Pages } from './shared';

/** seen: behind you. here: the page you are on. next: still to come. */
export type State = 'seen' | 'here' | 'next';

/** A list of pages that grows out of a part. */
export type PageList = {
  name: string;
  columns: number;
  /** Width and height of a cell. */
  cell: [number, number];
  items: Choice[];
};
export type Choice = { text: string; say: string; state: State; page: number } | { text: string; say: string; state: State; list: () => PageList };

/** One piece of the bar, from left to right. */
export type Part = {
  key: string;
  x: number;
  w: number;
  state: State;
  content?: ReactNode;
  /** Its name for a screen reader. A part without a name is only a drawing. */
  say?: string;
  /** Where a press goes, */
  page?: number;
  /** or what it opens. */
  list?: () => PageList;
  /** Only for Ruler: the long line at its left edge. */
  tick?: boolean;
};

export type Bar = Pages & {
  width: number;
  /** From 600 px there is room for words. */
  big: boolean;
  /** One page is the whole list. */
  one: boolean;
  /** The width of Previous and of Next. */
  ends: [number, number];
  measure: (text: string, size?: number, weight?: number) => number;
};

export type Words = { text: string; size?: number; weight?: number; /** In bold before it. */ lead?: string; /** Small after it. */ tail?: string };

/** The first wording that fits into the room. */
export function fit({ measure, big }: Bar, room: number, ...wordings: Words[]) {
  const wide = ({ text, size = 15, weight = 600, lead, tail }: Words) =>
    measure(tail ? `${text} ${tail}` : text, size, weight) + (lead ? measure(lead, big ? 17 : 15, 700) + (big ? 8 : 6) : 0);
  const { text, size = 15, weight = 600, lead, tail } = wordings.find((words) => wide(words) <= room) ?? wordings[wordings.length - 1] ?? { text: '' };
  return (
    <span style={{ fontSize: size, fontWeight: weight }}>
      {lead && <b>{lead}</b>}
      {text}
      {tail && <> <small>{tail}</small></>}
    </span>
  );
}

export const Arrow = ({ to }: { to: 'previous' | 'next' }) => (
  <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true">
    <path d={to === 'previous' ? 'M8 2 2 8l6 6' : 'M2 2l6 6-6 6'} />
  </svg>
);

/** Says that a list opens. */
export const Up = () => (
  <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true">
    <path d="M2 6l4-4 4 4" />
  </svg>
);

/** Previous and Next, where there is a page that way. */
export function ends(bar: Bar, content?: { previous: ReactNode; next: ReactNode; width: number }): { previous: Part[]; next: Part[] } {
  const { page, pages, width, labels, range } = bar;
  const [start, end] = content ? [content.width, content.width] : bar.ends;
  return {
    previous: page === 1 ? [] : [{
      key: 'previous', x: 0, w: start, state: 'seen', page: page - 1,
      say: `${labels.previous}, ${range(page - 1)}`,
      content: content?.previous ?? <Arrow to="previous" />,
    }],
    next: page === pages ? [] : [{
      key: 'next', x: width - end, w: end, state: 'next', page: page + 1,
      say: `${labels.next}, ${range(page + 1)}`,
      content: content?.next ?? <>{bar.big && <span>{labels.next}</span>}<Arrow to="next" /></>,
    }],
  };
}

/** The one part of a list that fits on one page. */
export function onlyPart({ measure, whole, width, error }: Bar): Part[] {
  return [{ key: 'here', x: 0, w: Math.min(width, Math.ceil(measure(whole)) + 40), state: 'here', say: error && whole, content: <span>{whole}</span> }];
}

/** The room for the words of the page you are on, the same on every page, so nothing moves when you turn. */
export function roomFor({ measure, labels, big }: Bar, wordings: Words[], air: number) {
  const words = [...wordings, { text: labels.retry }] as Words[];
  return Math.ceil(Math.max(...words.map(({ text, lead }) => measure(text) + (lead ? measure(lead, 17, 700) + 8 : 0))) + (big ? 34 : air));
}

/** With "Show more": the button for the rest. */
export function moreButton({ page, pages, width, total, labels, print, last, measure, loading, error }: Bar, x: number): Part[] {
  if (page === pages) return [];
  const left = labels.left(print(total - last(page)));
  const button = error ? labels.retry : loading ? labels.loading : labels.more(print(last(page + 1) - last(page)));
  const note = error ? labels.notLoaded : left;
  return [{
    key: 'next', x, w: width - x, state: 'next', page: page + 1,
    say: error ? `${error}. ${labels.retry}` : `${button}. ${left}`,
    content: <>{measure(note, 14, 500) + measure(button) + 58 < width - x && <small>{note}</small>}<span>{button}</span>{loading && <Dots />}</>,
  }];
}

/** With "Show more": all that is on the screen, and the button. */
export function moreParts(bar: Bar, content?: (room: number) => ReactNode): Part[] {
  const { page, pages, width, total, labels, print, last, range } = bar;
  const least = roomFor(bar, [{ text: range(pages, !bar.big) }], 18) + 8;
  const here = page === pages ? width : Math.min(width - bar.ends[1], Math.max(least, (width * last(page)) / total));
  return [{
    key: 'here', x: 0, w: here, state: 'here', say: `${range(page)} ${labels.of(print(total))}`,
    content: content?.(here) ?? fit(bar, here - 14, { text: range(page) }, { text: range(page), size: 14 }, { text: range(page, true) }, { text: range(page, true), size: 13 }),
  }, ...moreButton(bar, here)];
}

export const Dots = () => (
  <svg data-dots width="20" height="6" viewBox="0 0 20 6" aria-hidden="true">
    {[3, 10, 17].map((x) => <circle key={x} cx={x} cy="3" r="2.2" />)}
  </svg>
);

type Pieces = {
  /** The width of the page you are on. */
  here: number;
  /** The width of several pages in one part. */
  group: (from: number, to: number) => number;
  /** Air between the page you are on and the word beside it. */
  air?: number;
};
export type Piece = { from: number; to: number; x: number; w: number; state: State };

/** Every page has its part. Where they are too many, the pages next to you stay and the others go into groups. */
export function pieces(bar: Bar, { here, group, air = 0 }: Pieces): Piece[] {
  const { page, pages, width, measure, print } = bar;
  const [start, end] = bar.ends;
  const room = width - start - end - 2 * air;
  const single = Math.max(30, Math.ceil(measure(print(Math.min(pages, page + 1)), 15, 500)) + 12);
  const rest = (room - here) / (pages - 1);
  // With few pages all are as wide as each other
  const [mine, each] = rest > here ? [room / pages, room / pages] : [here, rest];

  let list = each >= 24 ? Array.from({ length: pages }, (_, i) => ({ from: i + 1, to: i + 1, w: each })) : undefined;
  const groups = (from: number, to: number, size: number) => {
    const found: { from: number; to: number; w: number }[] = [];
    for (let at = from; at <= to; ) {
      const until = Math.min(to, Math.ceil(at / size) * size);
      found.push({ from: at, to: until, w: at === until ? single : group(at, until) });
      at = until + 1;
    }
    return found;
  };
  // The pages next to you go into the groups too where the bar is very short. A part is never narrower than 24 px, so smaller steps need no try
  const tries = [1, 0].flatMap((near) => STEPS.filter((step) => step >= 10 && (pages / step) * 24 < room).map((size) => ({ near, size })));
  while (!list && tries.length) {
    const { near, size } = tries.shift() ?? { near: 0, size: 0 };
    const [from, to] = [Math.max(1, page - near), Math.min(pages, page + near)];
    const beside = [...groups(1, from - 1, size), ...groups(from, page - 1, 1), { from: page, to: page, w: 0 }, ...groups(page + 1, to, 1), ...groups(to + 1, pages, size)];
    const spare = room - mine - sum(beside);
    const many = beside.filter(({ from: one, to: other }) => one < other).length;
    if (spare >= 0) list = beside.map((piece) => (piece.from < piece.to ? { ...piece, w: piece.w + spare / many } : piece));
  }
  // Nothing fits beside the page you are on: it takes the whole bar, and opens the list of all pages
  if (!list) return [{ from: page, to: page, x: start, w: width - start - end, state: 'here' }];

  const at = list.findIndex(({ from, to }) => from <= page && page <= to);
  let x = start;
  return list.map(({ from, to, w }, i) => {
    const wide = i === at ? mine + (page === 1 ? air : 0) + (page === pages ? air : 0) : w + (Math.abs(i - at) === 1 ? air : 0);
    const piece: Piece = { from, to, x, w: wide, state: i < at ? 'seen' : i > at ? 'next' : 'here' };
    x += wide;
    return piece;
  });
}
/** How many pages a group can hold. The first ones are close together, the others go on as 1000, 2000, 5000. */
const STEPS = [5, 10, 20, 25, 30, 40, 50, 60, 80, 100, 120, 200, 500, ...[1e3, 1e4, 1e5, 1e6, 1e7].flatMap((step) => [step, 2 * step, 5 * step])];
const sum = (list: { w: number }[]) => list.reduce((all, { w }) => all + w, 0);

/** The pages from one to another as a list, in steps when there are many. */
export function pageList(bar: Bar, from: number, to: number, look: { text?: (page: number) => string; columns?: number; width?: number } = {}): PageList {
  const count = to - from + 1;
  const step = count > 60 ? (STEPS.find((size) => count / size <= 18) ?? count) : 1;
  const { labels, print, page, name } = bar;
  return {
    name: labels.pages(print(from), print(to)),
    columns: look.columns ?? (step > 1 ? 6 : 10),
    cell: [look.width ?? (step > 1 ? 66 : 38), 30],
    items: Array.from({ length: Math.ceil(count / step) }, (_, i) => {
      const at = from + i * step;
      const until = Math.min(to, at + step - 1);
      const state: State = until < page ? 'seen' : at > page ? 'next' : 'here';
      const text = look.text?.(at) ?? (until > at ? labels.shortRange(print(at), print(until)) : print(at));
      return until > at
        ? { text, state, say: labels.pages(print(at), print(until)), list: () => pageList(bar, at, until, look) }
        : { text, state, say: name(at), page: at };
    }),
  };
}

/** Folders, Waves and Nest: Previous, every page with its number, Next. */
export const numberParts = (more: { here?: number; group?: number } = {}) => (bar: Bar): Part[] => {
  if (bar.one) return onlyPart(bar);
  if (bar.more) return moreParts(bar);
  const { page, pages, big, print, range, name, labels, measure } = bar;
  const numbered = (at: number): Words[] => (big ? [false, true] : [true]).map((short) => ({ text: range(at, short), lead: print(at) }));
  const wordings = [pages, pages - 1, 1].filter((at) => at > 0).map((at) => ({ text: range(at, !big), lead: big ? print(at) : undefined }));
  const { previous, next } = ends(bar);
  const list = pieces(bar, {
    here: roomFor(bar, wordings, 14) + (more.here ?? 0),
    air: 9,
    group: (from, to) => Math.ceil(measure(labels.shortRange(print(from), print(to)), 14, 500)) + (more.group ?? 12),
  });
  return [
    ...previous,
    ...list.map(({ from, to, x, w, state }): Part => {
      if (from < to) {
        const text = labels.shortRange(print(from), print(to));
        return { key: `from ${from}`, x, w, state, say: labels.pages(print(from), print(to)), content: fit(bar, w, { text, size: 14, weight: 500 }), list: () => pageList(bar, from, to) };
      }
      const plain: Words[] = from === page
        ? [{ text: range(from, true) }]
        : [{ text: print(from), weight: 500 }, { text: print(from), size: 14, weight: 500 }];
      const alone = list.length === 1;
      return {
        key: from === page ? 'here' : `page ${from}`, x, w, state, page: from, say: name(from),
        content: <>{fit(bar, w - (alone ? 34 : 14), ...numbered(from), ...plain)}{alone && <Up />}</>,
        list: alone ? () => pageList(bar, 1, pages) : undefined,
      };
    }),
    ...next,
  ];
};

/** Headline and Corner: the entries themselves are the words. */
export const wordParts = ({ corner = false } = {}) => (bar: Bar): Part[] => {
  if (bar.one) return onlyPart(bar);
  const { page, pages, more, big, width, total, labels, print, range, name, measure } = bar;
  const of = labels.of(print(total));
  const [large, less] = big ? [26, 22] : [22, 19];
  const headline = (room: number) =>
    fit(bar, room - (more ? 0 : 20) - (corner ? 48 : 28),
      { text: range(page), size: large, weight: 700, tail: of },
      { text: range(page), size: less, weight: 700, tail: of },
      { text: range(page), size: less, weight: 700 },
      { text: range(page, true), size: less, weight: 700 },
      { text: range(page, true), size: 16, weight: 700 },
      { text: range(page, true), size: 14, weight: 700 });
  if (more) return moreParts(bar, headline);

  // Left and right say what comes, in short words where there is little room, or are only arrows
  const least = measure(range(pages, true), 16, 700) + (corner ? 72 : 52);
  const sides = (big ? [false, true] : [true]).map((short) => Math.ceil(Math.max(...[pages, pages - 1].map((at) => measure(range(at, short), big ? 17 : 15)))) + (big ? 58 : 38) + (corner && !big ? 4 : 0));
  const side = sides.find((room) => width - 2 * room >= least) ?? 44;
  const thin = side === 44;
  const middle = width - 2 * side;
  const wide = corner ? middle : Math.min(middle, Math.ceil(measure(range(pages), large, 700) + measure(` ${of}`, 14) + 66));
  const beside = (at: number) =>
    fit(bar, side - (big ? 40 : 38), { text: range(at, !big), size: big ? 17 : 15 }, { text: range(at, true) });
  const { previous, next } = ends(bar, thin ? { width: side, previous: <Arrow to="previous" />, next: <Arrow to="next" /> } : {
    width: side,
    previous: <><Arrow to="previous" />{page > 1 && beside(page - 1)}</>,
    next: <>{page < pages && beside(page + 1)}<Arrow to="next" /></>,
  });
  return [
    ...previous,
    { key: 'here', x: side + (middle - wide) / 2, w: wide, state: 'here', say: name(page), content: <>{headline(wide)}<Up /></>, list: () => entryList(bar, 1, pages) },
    ...next,
  ];
};

/** All pages by what is on them. */
function entryList(bar: Bar, from: number, to: number): PageList {
  const { big, page, labels, first, last, span, name, measure } = bar;
  const count = to - from + 1;
  const step = count > 24 ? (STEPS.find((size) => count / size <= 24) ?? count) : 1;
  const width = big ? 104 : 100;
  return {
    name: labels.allPages,
    columns: big ? 6 : 4,
    cell: [width, 36],
    items: Array.from({ length: Math.ceil(count / step) }, (_, i) => {
      const at = from + i * step;
      const until = Math.min(to, at + step - 1);
      const long = span(first(at), last(until));
      const text = measure(long, 15, 500) <= width - 8 ? long : span(first(at), last(until), true);
      const state: State = until < page ? 'seen' : at > page ? 'next' : 'here';
      return until > at ? { text, state, say: long, list: () => entryList(bar, at, until) } : { text, state, say: name(at), page: at };
    }),
  };
}
