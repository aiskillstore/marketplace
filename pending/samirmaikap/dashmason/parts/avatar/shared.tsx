import { useEffect, useId, useLayoutEffect, useState } from 'react';
import type { KeyboardEvent, ReactNode, RefObject } from 'react';
import './shared.css';

export type AvatarState = 'here' | 'away' | 'invited';

/** A drawn person. `faces.tsx` has twelve of them, and a function that makes more. */
export type AvatarFace = {
  /** The colour of the clothes. A tall shape goes on in it below the shoulders. */
  wear: string;
  /** The colour of words on the clothes, and on the clothes of somebody who is away. */
  ink: string;
  inkAway: string;
  /** Wide hair needs a smaller head in the small pictures. */
  small: number;
  /** How far down the collar goes. Words on the clothes begin below it. */
  neck: number;
  /** Head and shoulders in a space of 120, with the middle of the head at 60, 58. The clothes go on down to 640. */
  draw: (state: AvatarState, isSmall?: boolean) => ReactNode;
};

export type AvatarItem = {
  value: string;
  /** The whole name. */
  label: string;
  /** What this person does. */
  role?: string;
  /** Leave it out for everybody if you do not know it. Then nothing is said about it. */
  state?: AvatarState;
  photo?: string;
  face?: AvatarFace;
  /** The ground behind this person: a colour of `theme.css`, or 6, a pale coral. Default: one after the other. */
  color?: 1 | 2 | 3 | 4 | 5 | 6;
};

export const defaultLabels = {
  one: '1 person',
  many: '{count} people',
  none: 'Nobody yet',
  here: 'here now',
  away: 'away',
  invited: 'invited',
  present: '{count} here now',
  presentShort: '{count} here',
  nobody: 'nobody here now',
  more: '{count} more people',
};

export type AvatarLabels = typeof defaultLabels;

export type AvatarProps = {
  /** What these people work on. */
  title: string;
  items: AvatarItem[];
  /** The value of the person who stands in front. */
  selected?: string;
  defaultSelected?: string;
  onSelect?: (value: string) => void;
  /** Whether the people behind the "+6" are shown. With `size="small"`: whether the list of everybody is open. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** A picture of 44 px with the names beside it, for a table or a list. */
  size?: 'large' | 'small';
  /** With `size="small"`: what stands at the end of the row, such as a number and an amount. */
  children?: ReactNode;
  labels?: Partial<AvatarLabels>;
};

/** Somebody with everything a picture needs to know. */
export type Person = Omit<AvatarItem, 'state' | 'color'> & {
  index: number;
  state: AvatarState;
  color: number;
  first: string;
  /** "Packing, away" */
  say: string;
  /** "away", or nothing if nobody has a state. */
  stands: string;
  letters: string;
  /** Letters of their own in a small picture: long and short. The second "MO" is "May". */
  marks: [string, string];
};

/** A server has no layout to measure. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A value the avatars keep by themselves, until their parent hands one in. */
function useOwn<T>(given: T | undefined, start: T, tell?: (value: T) => void) {
  const [own, setOwn] = useState(start);
  const set = (value: T) => {
    setOwn(value);
    tell?.(value);
  };
  return [given === undefined ? own : given, set] as const;
}

/** Everything the ten designs have in common: who is there, who is chosen, what is open, and the words for it. */
export function useTeam(props: AvatarProps) {
  const { items } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const [selected, select] = useOwn(props.selected, props.defaultSelected ?? items[0]?.value ?? '', props.onSelect);
  const [open, setOpen] = useOwn(props.open, props.defaultOpen ?? false, props.onOpenChange);

  const knows = items.some((item) => item.state);
  const taken = new Set<string>();
  const people = items.map((item, index): Person => {
    const { label, role, state = 'here', color = [2, 1, 4, 3, 6, 5][index % 6]! } = item;
    const words = label.split(/\s+/);
    const first = words[0]!;
    const letters = words.slice(0, 2).map((word) => Array.from(word)[0]).join('');
    const marks: Person['marks'] = taken.has(letters) ? [first.slice(0, 3), first.slice(0, 2)] : [letters, Array.from(letters)[0] ?? ''];
    taken.add(letters);
    const stands = knows ? labels[state] : '';
    return { ...item, index, state, color, first, letters, marks, stands, say: [role, stands].filter(Boolean).join(', ') };
  });

  const count = people.length;
  const here = people.filter(({ state }) => state === 'here').length;
  const fill = (text: string, amount: number) => text.replace('{count}', String(amount));
  const total = !count ? labels.none : count === 1 ? labels.one : fill(labels.many, count);
  return {
    id: useId(),
    labels,
    people,
    on: people.find(({ value }) => value === selected) ?? people[0],
    /** Tells the page only when it is somebody else. */
    select: (value: string) => value !== selected && select(value),
    open,
    setOpen: (next: boolean) => next !== open && setOpen(next),
    total,
    present: !knows || !count ? '' : here ? fill(labels.present, here) : labels.nobody,
    presentShort: !knows || !count ? '' : fill(labels.presentShort, here),
    more: (amount: number) => fill(labels.more, amount),
  };
}

export type Team = ReturnType<typeof useTeam>;

export type Wide = (text: string, size: number, weight?: number) => number;

const guess: Wide = (text, size) => text.length * size * 0.56;

/** How wide the element is, and how wide a text would be in its font. Guessed on the server, measured in the browser, and once more when the font is there. */
export function useRuler(root: RefObject<HTMLElement | null>, start: number) {
  const [width, setWidth] = useState(start);
  const [ruler, setRuler] = useState({ wide: guess });

  useBeforePaint(() => {
    const element = root.current!;
    const pen = document.createElement('canvas').getContext('2d')!;
    const { fontFamily } = getComputedStyle(element);
    const wide: Wide = (text, size, weight = 700) => {
      pen.font = `${weight} ${size}px ${fontFamily}`;
      return pen.measureText(text).width;
    };
    const look = () => setWidth(element.offsetWidth);
    look();
    setRuler({ wide });
    void document.fonts.ready.then(() => setRuler({ wide }));
    const observer = new ResizeObserver(look);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { width, wide: ruler.wide, isReady: ruler.wide !== guess };
}

/** Which photos are there, and which will not come. The letters stay until a photo is there. No photo before the page is alive: nobody would hear that it failed. */
export function usePhotos(isReady: boolean) {
  const [known, setKnown] = useState<Record<string, boolean>>({});
  return (one: Person) => {
    const src = one.photo;
    if (!src || !isReady || one.state === 'invited' || known[src] === false) return undefined;
    const tell = (isThere: boolean) => () => setKnown((last) => ({ ...last, [src]: isThere }));
    return { src, isThere: known[src] === true, events: { onLoad: tell(true), onError: tell(false) } };
  };
}

export type Photos = ReturnType<typeof usePhotos>;

export const isDrawn = (one: Person) => !!one.face && !one.photo;

/** The arrows, Home and End: from place `at` to which other place? */
export function step(event: KeyboardEvent, at: number, count: number) {
  const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: count - 1 }[event.key];
  if (to === undefined || at < 0) return undefined;
  event.preventDefault();
  return (to + count) % count;
}

/** Whoever is away is drawn in two colours of the theme: `--tint-dark` and `--tint-light`. */
export const Tint = ({ id }: { id: string }) => (
  <filter id={id} colorInterpolationFilters="sRGB" x="-20%" y="-5%" width="140%" height="110%">
    <feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .3 .59 .11 0 0" result="light" />
    <feFlood style={{ floodColor: 'var(--tint-light)' }} />
    <feComposite in2="light" operator="in" result="lit" />
    <feFlood style={{ floodColor: 'var(--tint-dark)' }} />
    <feComposite in="lit" operator="over" />
    <feComposite in2="SourceGraphic" operator="in" />
  </filter>
);

/** The shadow of whoever stands in front of the others. An SVG filter, because Safari leaves out what CSS does to a part of a drawing. */
export function Shade({ id }: { id: string }) {
  return (
    <filter id={id} x="-20%" y="-20%" width="140%" height="140%" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
      <feDropShadow dx="0" dy="2" stdDeviation="7" style={{ floodColor: 'var(--shade)' }} />
    </filter>
  );
}

/** A white edge. An SVG filter, because Safari leaves out what CSS does to a part of a drawing. */
export function Edge({ id }: { id: string }) {
  return (
    <filter id={id} x="-20%" y="-20%" width="140%" height="140%" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
      {[[2.5, 0], [-2.5, 0], [0, -2.5]].map(([x, y]) => (
        <feDropShadow key={`${x} ${y}`} dx={x} dy={y} stdDeviation="0" style={{ floodColor: 'var(--white)' }} />
      ))}
    </filter>
  );
}

/** A moon for away, an envelope for invited. */
export const Sign = ({ state, size = 1 }: { state: AvatarState; size?: number }) => (
  <>
    <circle r={12 * size} />
    <path
      transform={size < 1 ? 'scale(.76)' : undefined}
      d={state === 'away' ? 'M3.2 -5.8A6.2 6.2 0 1 0 5.9 3.4A5.4 5.4 0 0 1 3.2 -5.8Z' : 'M-6 -4.2H6V4.2H-6ZM-6 -4L0 .8L6 -4'}
    />
  </>
);
