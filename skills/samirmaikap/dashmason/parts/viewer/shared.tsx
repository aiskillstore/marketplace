import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from 'react';
import { find, piecesOf } from './search';
import type { Hit } from './search';
import './shared.css';

/** A name: one line, with the size of the box it was drawn in, or letters. */
export type Mark = { path: string; width: number; height: number } | { text: string };
/** Times are ISO text, for example "2026-12-19T11:48:00Z". */
export type Signature = { mark: Mark; time: string };
/** Signatures by the number of their page, counted from 1. */
export type Signed = Record<number, Signature>;
export type Refusal = { why: string; page: number; time: string };
/** What you did with the file. Plain data, so it can be stored as it is. */
export type Answer = { signed?: Signed; sent?: string; refused?: Refusal };

export type Kind = 'initials' | 'name';
export type Block = { label: string; text: string } | { items: { label: string; value: number | string }[] };
export type ViewerPage = {
  title: string;
  /** What stands on the page: a small heading with text, or a list. A number in a list is money. */
  blocks?: Block[];
  /** Instead of `blocks` a page of your own, 600 by 776. It is drawn more than once, small ones too. */
  picture?: ReactNode;
  /** The words on your `picture`, for the search. */
  text?: string;
  /** Both of you sign on this page. */
  place?: Kind;
};

export type ViewerProps = {
  title: string;
  /** What it is about, beside the name of the other one. */
  label?: string;
  pages: ViewerPage[];
  /** Your name. */
  me: string;
  /** Who signs with you, and what they have done so far. */
  other: { name: string; signed?: Signed; refused?: Refusal };
  value?: Answer;
  defaultValue?: Answer;
  onChange?: (value: Answer, what: 'signed' | 'back' | 'sent' | 'refused') => void;
  /** The page you see, counted from 1. Without it the file opens where your first name is missing. */
  page?: number;
  defaultPage?: number;
  onPageChange?: (page: number) => void;
  /** Shut, only the head and a small picture of the file are left. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Your handwriting from the last time. The seven drawn designs offer it. */
  marks?: Partial<Record<Kind, Mark>>;
  /** Why the file could not be opened. */
  error?: string;
  /** These four show a button each. The three everyday designs have only the last one. */
  onRemind?: () => void;
  onReply?: (text: string) => void;
  onAskNew?: () => void;
  onRetry?: () => void;
  locale?: string;
  currency?: string;
  timeZone?: string;
  labels?: Partial<Labels>;
};

const many = (count: number, one: string, more: string) => `${count} ${count === 1 ? one : more}`;
const list = (words: (string | number)[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** Every word the part adds to yours. */
const LABELS = {
  you: 'You',
  with: (name: string) => `With ${name}`,
  page: (page: number) => `Page ${page}`,
  pages: (from: number, to: number) => `${from} to ${to}`,
  pageCount: (count: number) => many(count, 'page', 'pages'),
  turn: 'Page',
  allPages: 'All pages',
  of: (at: number, all: number) => `${at} of ${all}`,
  before: 'Page before',
  next: 'Next page',
  nearer: 'Nearer',
  further: 'Further',
  whole: 'Whole page',
  open: 'Open',
  close: 'Make it small',

  search: 'Search in the file',
  clear: 'Clear',
  hits: (count: number) => many(count, 'hit', 'hits'),
  found: (count: number, pages: number[]) => many(count, 'hit', 'hits') + (pages.length > 5 ? `, ${pages.length} pages` : ` ${pages.length > 1 ? 'on pages' : 'on page'} ${list(pages)}`),
  noHit: 'Not in this file',
  hitBefore: 'Hit before',
  nextHit: 'Next hit',

  places: (count: number) => many(count, 'place', 'places'),
  /** These two stand beside or under a number. */
  left: (count: number): string => (count === 1 ? 'place left' : 'places left'),
  signed: 'signed',
  placesSigned: 'places signed',
  yourPlaces: 'places',
  toSign: 'Still to sign',
  notSigned: 'Not signed',
  waits: 'Not signed yet',
  nothing: 'Nothing to sign',
  your: { initials: 'Your initials', name: 'Your name and date' },
  kind: { initials: 'Initials', name: 'Name and date' },
  small: { initials: 'initials', name: 'name and date' },
  nextPlace: 'Next place',
  sign: 'Sign',
  draw: 'Draw',
  type: 'Type',
  drawHere: 'Draw here with the mouse',
  typeHere: { initials: 'Type your initials', name: 'Type your name' },
  again: 'Start again',
  put: 'Put it here',
  back: 'Take back',
  takenBack: 'Taken back',
  signedAt: (time: string) => `Signed ${time}`,

  ready: 'All signed',
  readyText: 'You can still take a name back.',
  send: 'Send',
  sent: 'Sent',
  sentAt: (time: string) => `Sent, ${time}`,
  sentText: 'Both of you get a copy.',
  remind: 'Send a reminder',
  reminded: (time: string) => `Reminder sent, ${time}`,
  refuse: 'Do not sign',
  why: 'Why not?',
  whyHere: 'What has to change?',
  tell: (name: string) => `Tell ${name}`,
  youRefused: 'You did not sign',
  refused: 'did not sign',
  reply: 'Write an answer',
  replyHere: 'Your answer',
  replied: (time: string) => `Answer sent, ${time}`,
  cancel: 'Cancel',

  broken: 'This file could not be opened',
  retry: 'Try again',
  askNew: 'Ask for a new file',
  askedNew: (time: string) => `You asked for a new file, ${time}`,
};
export type Labels = typeof LABELS;

/** The spot on a page where both sign. */
export type Place = { page: number; kind: Kind; mine?: Signature; theirs?: Signature };
export type Point = [x: number, y: number];
/** What is drawn in the field, in the measure of the field. */
export type Strokes = { lines: Point[][]; width: number; height: number };
export const NOTHING_DRAWN: Strokes = { lines: [], width: 0, height: 0 };

/** A server has no layout to measure. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export const now = () => new Date().toISOString();

/** What the ten designs have in common: the page you are on, who signed what, the search, the names you make, and what is said aloud. */
export function useFile(props: ViewerProps, startWith: 'draw' | 'type', words?: Partial<Labels>) {
  const { title, pages, me, other, error, locale = 'en-US', currency = 'USD', timeZone = 'UTC' } = props;
  const labels: Labels = { ...LABELS, ...words, ...props.labels };
  const root = useRef<HTMLElement>(null);
  const focusOn = useRef<string>(undefined);

  const [ownAnswer, setOwnAnswer] = useState(props.defaultValue ?? {});
  const answer = props.value ?? ownAnswer;
  const places: Place[] = pages.flatMap(({ place }, index) => (place ? [{ page: index + 1, kind: place, mine: answer.signed?.[index + 1], theirs: other.signed?.[index + 1] }] : []));
  const left = places.filter(({ mine }) => !mine);
  const refused = answer.refused ? { ...answer.refused, byMe: true, who: me } : other.refused && { ...other.refused, byMe: false, who: other.name };
  const status = error !== undefined || !pages.length ? 'broken' : refused ? 'refused' : answer.sent ? (places.every(({ theirs }) => theirs) ? 'done' : 'sent') : !places.length ? 'read' : left.length ? 'open' : 'ready';

  const [ownPage, setOwnPage] = useState(props.defaultPage ?? left[0]?.page ?? places.at(-1)?.page ?? 1);
  const page = Math.min(Math.max(props.page ?? ownPage, 1), Math.max(pages.length, 1));
  const [ownOpen, setOwnOpen] = useState(props.defaultOpen ?? true);
  const open = props.open ?? ownOpen;

  const money = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone });

  const [word, setWord] = useState('');
  const [hitAt, setHitAt] = useState(0);
  const texts = useMemo(() => pages.map((one) => piecesOf(one, new Intl.NumberFormat(locale, { style: 'currency', currency }).format)), [pages, locale, currency]);
  const hits = useMemo(() => find(texts, word), [texts, word]);
  const hit: Hit | undefined = hits[Math.min(hitAt, hits.length - 1)];

  const [mode, setMode] = useState(startWith);
  const [typed, setTyped] = useState<Partial<Record<Kind, string>>>({});
  const [strokes, setStrokes] = useState<Partial<Record<Kind, Strokes>>>({});
  const [fresh, setFresh] = useState<number>();
  const [spoken, setSpoken] = useState('');

  // After a press the focus goes where the next step is, and never gets lost with a button that has gone
  useEffect(() => {
    const wanted = focusOn.current;
    if (wanted === undefined) return;
    focusOn.current = undefined;
    const lost = !document.activeElement || document.activeElement === document.body;
    const next = (wanted && root.current?.querySelector<HTMLElement>(wanted)) || (wanted || lost ? root.current?.querySelector<HTMLElement>('[data-field]') : null);
    next?.focus({ preventScroll: true });
  });

  const change = (next: Answer, what: 'signed' | 'back' | 'sent' | 'refused') => {
    setOwnAnswer(next);
    props.onChange?.(next, what);
  };
  const go = (to: number) => {
    const next = Math.min(Math.max(to, 1), pages.length);
    if (next === page) return;
    setOwnPage(next);
    props.onPageChange?.(next);
  };
  const lookAt = (index: number, found: Hit[] = hits) => {
    if (!found.length) return;
    const next = (index + found.length) % found.length;
    setHitAt(next);
    go(found[next]?.page ?? page);
  };

  return {
    props, title, pages, me, other, labels, root, focusOn, answer, places, left, refused, status, page, open, word, hits, hit, texts, mode, typed, strokes, fresh, spoken,
    money: money.format,
    clock: (time: string) => clock.format(new Date(time)),
    // British English writes "Sept", all other months have three letters
    day: (time: string) => day.format(new Date(time)).replace(/\bSept\b(?!\.)/, 'Sep'),
    setMode, setFresh, setSpoken, go, lookAt,
    setTyped: (kind: Kind, text: string) => setTyped({ ...typed, [kind]: text }),
    setStrokes: (kind: Kind, next: Strokes) => setStrokes({ ...strokes, [kind]: next }),
    setOpen: (next: boolean) => {
      setOwnOpen(next);
      props.onOpenChange?.(next);
    },
    /** Looks for a word and stands on its first hit from this page on. */
    search: (next: string) => {
      setWord(next);
      const found = find(texts, next);
      lookAt(Math.max(0, found.findIndex((one) => one.page >= page)), found);
      if (!found.length) setHitAt(0);
    },
    /** `undefined` takes the name back. */
    sign: (on: number, mark: Mark | undefined) => {
      const { [on]: _, ...signed } = answer.signed ?? {};
      change({ ...answer, signed: mark ? { ...signed, [on]: { mark, time: now() } } : signed }, mark ? 'signed' : 'back');
      setFresh(mark && on);
    },
    send: () => change({ ...answer, sent: now() }, 'sent'),
    refuse: (why: string) => change({ ...answer, refused: { why, page, time: now() } }, 'refused'),
    /** Your next open place after this page, round to the first one. */
    nextPlace: left.find((place) => place.page > page) ?? left[0],
  };
}
export type File = ReturnType<typeof useFile>;

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => [...word][0] ?? '')
    .join('')
    .slice(0, 5);

/** The second half of a double click must not send, and a key that is held down must not either. */
export const steady = {
  onClickCapture: (event: MouseEvent) => {
    if (event.detail > 1 && event.target instanceof Element && event.target.closest('[data-once]')) event.stopPropagation();
  },
  onKeyDownCapture: (event: KeyboardEvent) => {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ') && event.target instanceof Element && event.target.closest('button')) event.preventDefault();
  },
};

/** One piece of a page, with the hits of the search marked. */
export function Words({ file: { texts, hits, hit }, page, piece }: { file: File; page: number; piece: number }) {
  const text = texts[page - 1]?.[piece] ?? '';
  const parts: ReactNode[] = [];
  let from = 0;
  for (const one of hits) {
    if (one.page !== page || one.piece !== piece) continue;
    parts.push(
      text.slice(from, one.start),
      <mark key={one.start} data-on={one === hit || undefined}>
        {text.slice(one.start, one.end)}
      </mark>,
    );
    from = one.end;
  }
  return parts.length ? [...parts, text.slice(from)] : text;
}

const round = ([x, y]: Point) => `${+x.toFixed(1)} ${+y.toFixed(1)}`;

/** From the middle of one step to the middle of the next, so there are no corners. One point is a dot. */
const curve = (line: Point[]) => {
  const [first = [0, 0], second] = line;
  if (!second) return `M${round(first)}h.1`;
  if (line.length === 2) return `M${round(first)}L${round(second)}`;
  return line.slice(1, -1).reduce((path, point, index) => {
    const after = line[index + 2] ?? point;
    const end: Point = index === line.length - 3 ? after : [(point[0] + after[0]) / 2, (point[1] + after[1]) / 2];
    return `${path}Q${round(point)} ${round(end)}`;
  }, `M${round(first)}`);
};

/** The lines cut close, so that they fill the box they are put in. */
export const markOf = ({ lines }: Strokes): Mark => {
  const [across, down] = [lines.flat().map(([x]) => x), lines.flat().map(([, y]) => y)];
  const [x, y] = [Math.min(...across) - 3, Math.min(...down) - 3];
  return {
    path: lines.map((line) => curve(line.map(([a, b]) => [a - x, b - y]))).join(''),
    width: Math.ceil(Math.max(...across) + 3 - x),
    height: Math.ceil(Math.max(...down) + 3 - y),
  };
};

/** The field you draw in, with mouse, pen or finger. Backspace takes the last stroke back. */
export function Ink({ strokes, onChange, label }: { strokes: Strokes; onChange: (strokes: Strokes) => void; label: string }) {
  const field = useRef<HTMLDivElement>(null);
  const pointer = useRef<number>(undefined);
  const [live, setLive] = useState<Strokes>();
  const { lines, width, height } = live ?? strokes;

  // Where the pointer is in the measure of the lines, also when the field has another size than when they began
  const point = ({ clientX, clientY }: { clientX: number; clientY: number }): Point => {
    const box = field.current?.getBoundingClientRect();
    if (!box) return [0, 0];
    const scale = Math.min(box.width / (width || box.width), box.height / (height || box.height));
    return [(clientX - box.left) / scale, (clientY - box.top - (box.height - (height || box.height) * scale) / 2) / scale];
  };
  const longer = (before: Strokes, points: Point[], least: number) => {
    const line = [...(before.lines.at(-1) ?? [])];
    for (const next of points) {
      const last = line.at(-1);
      if (!last || Math.hypot(next[0] - last[0], next[1] - last[1]) > least) line.push(next);
    }
    return { ...before, lines: [...before.lines.slice(0, -1), line] };
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const box = field.current;
    if (live || event.button || !event.isPrimary || !box?.clientWidth) return;
    box.setPointerCapture(event.pointerId);
    pointer.current = event.pointerId;
    const size = lines.length ? { width, height } : { width: box.clientWidth, height: box.clientHeight };
    setLive({ ...size, lines: [...lines, [point(event)]] });
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!live || pointer.current !== event.pointerId) return;
    const steps = event.nativeEvent.getCoalescedEvents();
    const points = (steps.length ? steps : [event]).map(point);
    setLive((before) => before && longer(before, points, 1.5));
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!live || pointer.current !== event.pointerId) return;
    onChange(longer(live, [point(event)], 0.1));
    setLive(undefined);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const back = event.key === 'Backspace' || (event.key === 'z' && (event.ctrlKey || event.metaKey));
    if (!back || live || !lines.length) return;
    event.preventDefault();
    onChange({ ...strokes, lines: lines.slice(0, -1) });
  };

  return (
    <div
      ref={field}
      className="viewer-ink"
      data-write
      role="application"
      aria-label={label}
      tabIndex={0}
      data-empty={!lines.length || undefined}
      {...{ onPointerDown, onPointerMove, onPointerUp, onKeyDown }}
      onPointerCancel={() => setLive(undefined)}
    >
      <svg viewBox={`0 0 ${width || 1} ${height || 1}`} preserveAspectRatio="xMinYMid meet" aria-hidden="true">
        <path d={lines.map(curve).join('')} />
      </svg>
    </div>
  );
}

export function Spoken({ file }: { file: File }) {
  return (
    <p className="viewer-spoken" role="status">
      {file.spoken}
    </p>
  );
}
