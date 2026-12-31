import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

export const defaultLabels = {
  /** Nothing needs you. */
  well: 'All well',
  calm: 'Nothing to do',
  /** The list is empty. */
  none: 'Nothing to watch yet',
  /** A thing after its button was pressed, when it has no `done` of its own. */
  sent: 'On its way',
  /** Heard by a screen reader, for a thing that waits in the list. */
  waiting: '{name}, {status}, needs you',
  /** Socket: the last line of a long list. */
  more: '{count} more',
  fine: 'All fine',
  oneOpen: '1 needs you',
  open: '{count} need you',
  /** The button that undoes a press. */
  back: 'Take it back',
};

export type StatWellLabels = typeof defaultLabels;

export type StatWellItem = {
  /** What is watched, such as "Payments". Every name only once. */
  name: string;
  /** How it is, in a few words: "4 products low". */
  status: string;
  /** Nothing has to be done. */
  isFine: boolean;
  /** What the button says: "Order more". Left out: there is no button. */
  action?: string;
  /** How it is after the press, such as "Sent again". Default: `labels.sent`. */
  done?: string;
  /** Soft, Sheet and Two-tone: a picture of about 22 px, in `currentColor`. */
  icon?: ReactNode;
};

export type StatWellProps = {
  /** What is watched here. For screen readers. Default: "Is all well". */
  label?: string;
  items: StatWellItem[];
  /** The button of a thing was pressed: its place in `items`. If you return a promise and it fails, the thing needs you again. */
  onAct?: (index: number) => void | Promise<unknown>;
  /** Somebody takes the press back. Left out: it cannot be taken back. */
  onUndo?: (index: number) => void;
  /** Words in place of all things when they could not be loaded. */
  error?: string;
  /** Your words for the texts that the card writes itself. */
  labels?: Partial<StatWellLabels>;
};

type Place = {
  /** The thing in the large place, by its name. */
  front: string | null;
  /** Somebody pressed something, so it stays there when it is fine. */
  isKept: boolean;
  /** The things whose button was pressed. */
  done: string[];
};

/** A thing as the card shows it. */
export type Entry = StatWellItem & { index: number; isWaiting: boolean };

export type Front = {
  name: string;
  status: string;
  icon?: ReactNode;
  /** `open`: it needs you. `well`: it does not. `none`: there is nothing to watch. */
  state: 'open' | 'well' | 'none';
  /** Nothing needs you, and the words say so for all things together. */
  isAll?: boolean;
  button?: { text: string; isBack: boolean; onClick: () => void };
};

/** What stands in the large place, what lies in the list, and what a press does. */
export function useWell({ items, onAct, onUndo, error, ...props }: StatWellProps) {
  const labels = { ...defaultLabels, ...props.labels };
  const [stored, setStored] = useState<Place>(() => settle({ front: null, isKept: false, done: [] }, items));
  const [presses, setPresses] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  // New data may have settled something. React draws again before anybody sees the old state
  const place = error ? stored : settle(stored, items);
  if (place !== stored) setStored(place);

  // The pressed button is gone, so the focus goes to what has taken its place
  useEffect(() => {
    if (presses) (box.current?.querySelector('button') ?? box.current)?.focus({ preventScroll: true });
  }, [presses]);

  const press = (change: (place: Place) => Place) => {
    setStored(change);
    setPresses((count) => count + 1);
  };
  const act = ({ index, name }: Entry) => {
    const answer = onAct?.(index);
    press((now) => ({ front: name, isKept: true, done: [...now.done, name] }));
    Promise.resolve(answer).catch(() => setStored((now) => without(now, name)));
  };
  const undo = ({ index, name }: Entry) => {
    onUndo?.(index);
    press((now) => without(now, name));
  };

  const entries = items.map((item, index): Entry => {
    const isDone = place.done.includes(item.name);
    return { ...item, index, isWaiting: !item.isFine && !isDone, status: isDone ? item.done ?? labels.sent : item.status };
  });
  const shown = entries.find(({ name }) => name === place.front);
  const isBack = Boolean(shown && onUndo && place.done.includes(shown.name));

  const readFront = (): Front => {
    if (error) return { name: error, status: '', state: 'open' };
    if (!items.length) return { name: labels.none, status: '', state: 'none' };
    if (!shown) return { name: labels.well, status: labels.calm, state: 'well', isAll: true };
    const { name, status, icon, action, isWaiting } = shown;
    const button = isBack ? { text: labels.back, isBack, onClick: () => undo(shown) } : isWaiting && action ? { text: action, isBack, onClick: () => act(shown) } : undefined;
    return { name, status, icon, state: isWaiting ? 'open' : 'well', button };
  };
  // What waits for somebody comes first
  const others = error ? [] : entries.filter((entry) => entry !== shown);

  return {
    label: props.label ?? 'Is all well',
    labels,
    front: readFront(),
    list: [...others.filter(({ isWaiting }) => isWaiting), ...others.filter(({ isWaiting }) => !isWaiting)],
    box,
    /** What the button of a waiting thing in the list needs. */
    choose: ({ name, status }: Entry) => ({
      type: 'button' as const,
      'aria-label': fill(labels.waiting, { name, status }),
      onClick: () => press((now) => ({ ...now, front: name, isKept: true })),
    }),
    /** Escape takes the last press back. */
    handleKey: (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !isBack || !shown) return;
      event.preventDefault();
      undo(shown);
    },
  };
}

/** Forgets what the data has settled, and brings the next thing forward only when the last one needs nobody any more. */
function settle(place: Place, items: StatWellItem[]): Place {
  const done = place.done.filter((name) => items.some((item) => item.name === name && !item.isFine));
  const held = items.find(({ name }) => name === place.front);
  const isHeld = held !== undefined && (place.isKept || !held.isFine);
  const next = isHeld ? held : items.find(({ name, isFine }) => !isFine && !done.includes(name));
  const front = next?.name ?? null;
  const isKept = isHeld && place.isKept;
  if (front === place.front && isKept === place.isKept && done.length === place.done.length) return place;
  return { front, isKept, done };
}

const without = (place: Place, name: string): Place => ({ ...place, done: place.done.filter((other) => other !== name) });

/** Puts the texts where the label has their names in braces. */
export const fill = (label: string, texts: Record<string, string | number>) => label.replace(/\{(\w+)\}/g, (braces, name: string) => String(texts[name] ?? braces));

/** About how wide a text is, in its own font size. So it gets its size without being measured, on the server too. */
export const widthOf = (text: string) => [...text].reduce((width, sign) => width + (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uff00-\uff60]/.test(sign) ? 1.1 : 0.58), 0);
