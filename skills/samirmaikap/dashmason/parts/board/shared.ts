import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from 'react';

export type BoardStage = {
  value: string;
  label: string;
  /** Any icon that takes its colour from `currentColor`. Only Soft, Sheet and Two-tone show it. */
  icon?: ReactNode;
};

export type BoardItem = {
  value: string;
  /** Who or what it is, such as "Lena Fischer". */
  label: string;
  /** What stands there when there is little room. Default: the first word of `label`. */
  short?: string;
  /** The stage where it lies at the start. */
  stage: string;
  amount: number;
  /** A few words about it, such as "2 items". */
  note?: string;
  /** How long it has been waiting, such as "4 min". */
  wait?: string;
  /** It waits too long. */
  late?: boolean;
  /** Its number, such as "#4829". */
  number?: string;
  /** An <img> or an <svg>. Default: the initials. */
  picture?: ReactNode;
  /** Why it cannot go on, such as "Payment failed". It can still go back. */
  blocked?: string;
};

/** For each stage the values of its cards, from top to bottom. */
export type BoardValue = Record<string, string[]>;

export type BoardMove = { item: string; from: string; to: string; at: number };

/** Every word that a person reads. */
export const defaultLabels = {
  count: (count: number) => `${count} ${count === 1 ? 'card' : 'cards'}`,
  more: (count: number) => `${count} more`,
  waiting: (time: string) => `waiting ${time}`,
  longest: 'Waiting the longest',
  lands: 'Lands here',
  none: 'Nothing here',
  move: 'Move to',
  undo: 'Undo',
  close: 'Close',
  notYet: 'Not yet',
  solve: 'Mark as solved',
  solved: (who: string) => `${who} can move on now`,
  goes: (who: string, stage: string) => `${who} goes to ${stage}`,
  cannot: (who: string, stage: string) => `${who} cannot go to ${stage} yet`,
  done: (who: string, stage: string) => `${who} is in ${stage} now`,
  back: (who: string, stage: string) => `${who} is back in ${stage}`,
  drop: 'Let go to put it there',
  keys: 'Arrow keys choose the place, Enter puts it down, Escape puts it back',
  place: (stage: string, place: number, count: number) => `${stage}, place ${place} of ${count}`,
  sorted: (stage: string) => `${stage} sorts itself by amount`,
};

export type BoardProps = {
  title: string;
  /** From left to right. Up to seven. */
  stages: BoardStage[];
  items: BoardItem[];
  /** Which cards lie in which stage. Give it together with `onChange` to steer from outside. */
  value?: BoardValue;
  /** Default: every card in its own `stage`, in the order of `items`. */
  defaultValue?: BoardValue;
  onChange?: (value: BoardValue, move: BoardMove) => void;
  /** The card that is open, and shows more. */
  selected?: string | null;
  defaultSelected?: string | null;
  onSelect?: (value: string | null) => void;
  /** With this, a blocked card has a button that frees it. */
  onSolve?: (value: string) => void;
  locale?: string;
  currency?: string;
  /** Writes an amount. Default: money. */
  format?: (amount: number) => string;
  labels?: Partial<typeof defaultLabels>;
};

/** The card in the hand. Stages are numbers here, counted from the left. */
export type Held = {
  value: string;
  from: number;
  start: number;
  to: number;
  at: number;
  /** The stage that it may not go to, while somebody tries. */
  refused?: number;
  by: 'mouse' | 'keys';
};

type State = {
  own?: BoardValue;
  selected: string | null;
  held?: Held;
  /** The card that landed last. Undo brings it back to its old place, and has none itself. */
  landed?: { value: string; text: string; to: number; undo?: { stage: number; at: number } };
  /** The card that Tab stops at. */
  current?: string;
  solved: string[];
  /** For a screen reader. */
  news: string;
};

/** State that an event can read again right after it has set it. */
export function useNow<T>(start: T) {
  const [state, setState] = useState(start);
  const now = useRef(state);
  const set = (change: Partial<T>) => {
    now.current = { ...now.current, ...change };
    setState(now.current);
  };
  return { state, now, set };
}

export const sum = <T>(list: T[], of: (one: T) => number) => list.reduce((all, one) => all + of(one), 0);

/** Before the browser paints. On a server there is nothing to do. */
export const useBrowserEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;

type Options = {
  /** The cards sort themselves by amount, so only the stage can be chosen. */
  isSorted?: boolean;
  /** The keys or a press go to this card, so it has to be in sight. */
  onReach?: (item: BoardItem, lists: BoardItem[][]) => void;
};

/** What lies where, and everything a mouse, a finger or a key can do with it. */
export function useBoard(props: BoardProps, { isSorted, onReach }: Options = {}) {
  const { stages, items, locale = 'en-US', currency = 'USD', onChange, onSelect, onSolve } = props;
  const id = useId();
  const root = useRef<HTMLElement>(null);
  const { state, now, set } = useNow<State>({ own: props.defaultValue, selected: props.defaultSelected ?? null, solved: [], news: '' });
  const labels = { ...defaultLabels, ...props.labels };
  const money = props.format ?? new Intl.NumberFormat(locale, { style: 'currency', currency }).format;

  /** What an event wants to do once the new board stands on the page. */
  const afterwards = useRef<() => void>(undefined);
  useBrowserEffect(() => {
    afterwards.current?.();
    afterwards.current = undefined;
  });

  // A card that was freed here counts as free until its own `blocked` is gone.
  const solved = state.solved.filter((value) => items.some((item) => item.value === value && item.blocked));
  if (solved.length < state.solved.length) set({ solved });
  const cards = items.map((item) => (solved.includes(item.value) ? { ...item, blocked: undefined } : item));
  const find = (value?: string | null) => cards.find((item) => item.value === value);

  const listsOf = (value?: BoardValue) => {
    const rest = new Map(cards.map((item) => [item.value, item]));
    const lists = stages.map((stage) =>
      (value?.[stage.value] ?? []).flatMap((one) => {
        const item = rest.get(one);
        return item && rest.delete(one) ? [item] : [];
      }),
    );
    rest.forEach((item) => lists[stages.findIndex((stage) => stage.value === item.stage)]?.push(item));
    return lists;
  };
  const lists = listsOf(props.value ?? state.own);
  const stageOf = (value: string, all = lists) => all.findIndex((list) => list.some((item) => item.value === value));
  const inOrder = (list: BoardItem[]) => (isSorted ? [...list].sort((a, b) => b.amount - a.amount) : list);
  const mayGo = (item: BoardItem, to: number) => !item.blocked || to <= stageOf(item.value);

  const selected = props.selected === undefined ? state.selected : props.selected;
  const held = state.held && find(state.held.value) ? state.held : undefined;
  // The card in the hand can go away, when somebody else has dealt with it.
  if (state.held && !held) set({ held });
  // Somebody who steers from outside may have said no.
  const landed = state.landed && stageOf(state.landed.value) === state.landed.to ? state.landed : undefined;

  const cardOf = (value: string) => [...root.current!.querySelectorAll<HTMLElement>('[data-value]')].find((one) => one.dataset.value === value);
  const focus = (item: BoardItem, mayScroll = true) => {
    set({ current: item.value });
    afterwards.current = () => {
      const button = cardOf(item.value);
      button?.focus({ preventScroll: true });
      if (mayScroll) button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
  };
  const reach = (item: BoardItem, all = lists) => {
    onReach?.(item, all);
    focus(item);
  };
  const select = (value: string | null) => {
    if (value === selected) return;
    set({ selected: value });
    onSelect?.(value);
  };
  /** Goes to the first thing that the open card offers. */
  const goInside = () => {
    afterwards.current = () => root.current?.querySelector<HTMLElement>('[data-action]:enabled')?.focus();
  };

  const put = (item: BoardItem, to: number, at: number) => {
    const from = stageOf(item.value);
    const start = lists[from]!.findIndex((one) => one.value === item.value);
    if (from === to && start === at) return lists;
    const next = lists.map((list) => list.filter((one) => one.value !== item.value));
    next[to]!.splice(at, 0, item);
    const value = Object.fromEntries(stages.map((stage, index) => [stage.value, next[index]!.map((one) => one.value)]));
    set({ own: value });
    onChange?.(value, { item: item.value, from: stages[from]!.value, to: stages[to]!.value, at });
    return next;
  };

  const pick = (item: BoardItem, by: Held['by']) => {
    const from = stageOf(item.value);
    const at = lists[from]!.findIndex((one) => one.value === item.value);
    select(null);
    set({
      held: { value: item.value, from, start: at, to: from, at, by },
      landed: undefined,
      news: `${labels.goes(item.label, stages[from]!.label)}. ${by === 'keys' ? labels.keys : ''}`,
    });
    focus(item, false);
  };

  const aim = (to: number, at: number) => {
    const { held } = now.current;
    const item = find(held?.value);
    const stage = stages[to];
    if (!held || !item || !stage) return;
    // In another list it is a new element, so the keys have to follow it.
    focus(item, held.by === 'keys');
    if (!mayGo(item, to)) {
      if (held.refused === to) return;
      return set({ held: { ...held, refused: to, to: held.from, at: held.start }, news: `${labels.cannot(item.label, stage.label)}. ${item.blocked}` });
    }
    const most = lists[to]!.length - (to === held.from ? 1 : 0);
    const place = Math.max(0, Math.min(at, most));
    const isOther = to !== held.to || held.refused !== undefined;
    if (!isOther && place === held.at) return;
    set({
      held: { ...held, to, at: place, refused: undefined },
      news: !isSorted ? labels.place(stage.label, place + 1, most + 1) : isOther ? labels.goes(item.label, stage.label) : labels.sorted(stage.label),
    });
  };

  const goBack = () => {
    const { held } = now.current;
    const item = find(held?.value);
    set({ held: undefined });
    if (!held || !item) return;
    set({ news: labels.back(item.label, stages[held.from]!.label) });
    focus(item);
  };

  const land = () => {
    const { held } = now.current;
    const item = find(held?.value);
    if (!held || !item || held.refused !== undefined || (held.to === held.from && held.at === held.start)) return goBack();
    const { from, start, to, at } = held;
    const next = put(item, to, at);
    const stage = stages[to]!.label;
    const text = labels.done(item.label, stage);
    set({
      held: undefined,
      landed: to === from ? undefined : { value: item.value, text, to, undo: { stage: from, at: start } },
      news: to === from ? labels.place(stage, at + 1, next[to]!.length) : text,
    });
    // After a pull the board stays as it is, even where the card is out of sight now.
    if (held.by === 'keys') reach(item, next);
    else focus(item);
  };

  const undo = () => {
    const item = find(landed?.value);
    if (!item || !landed?.undo) return;
    const { stage, at } = landed.undo;
    const next = put(item, stage, at);
    const text = labels.back(item.label, stages[stage]!.label);
    set({ landed: { value: item.value, text, to: stage }, news: text });
    reach(item, next);
  };

  /** A press on the button of a stage. */
  const moveTo = (item: BoardItem, to: number) => {
    const from = stageOf(item.value);
    const start = lists[from]!.findIndex((one) => one.value === item.value);
    put(item, to, 0);
    const text = labels.done(item.label, stages[to]!.label);
    select(null);
    set({ landed: { value: item.value, text, to, undo: { stage: from, at: start } }, news: text });
    afterwards.current = () => root.current?.querySelector<HTMLElement>('[data-undo]')?.focus();
  };

  const solve = (item: BoardItem) => {
    set({ solved: [...now.current.solved, item.value], news: labels.solved(item.label) });
    onSolve?.(item.value);
    goInside();
  };

  const close = (item: BoardItem) => {
    select(null);
    reach(item);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const { key } = event;
    const { held } = now.current;
    if (key === 'Escape') {
      const open = find(selected);
      if (held) {
        event.preventDefault();
        pressed.current = undefined;
        goBack();
      } else if (open) close(open);
      else if (landed) {
        const wasInside = document.activeElement?.closest('[data-undo]');
        set({ landed: undefined });
        if (wasInside) reach(find(landed.value)!);
      }
      return;
    }
    const item = find((event.target as HTMLElement).dataset.value);
    if (!item) return;

    const side = { ArrowLeft: -1, ArrowRight: 1 }[key];
    // A pile that sorts itself has its largest card at the bottom.
    const step = { ArrowUp: isSorted ? 1 : -1, ArrowDown: isSorted ? -1 : 1 }[key];
    const isEnter = key === 'Enter';
    if (key === ' ' || side || step || key === 'Home' || key === 'End' || (isEnter && (held || event.repeat))) event.preventDefault();
    if (event.repeat && (key === ' ' || isEnter)) return;

    if (held) {
      if (held.by !== 'keys') return;
      if (key === ' ' || isEnter) land();
      else if (key === 'Tab') goBack();
      else if (side) aim(held.to + side, held.at);
      else if (step && isSorted) set({ news: labels.sorted(stages[held.to]!.label) });
      else if (step) aim(held.to, held.at + step);
      return;
    }
    if (key === ' ') return pick(item, 'keys');
    let stage = stageOf(item.value);
    const place = inOrder(lists[stage]!).findIndex((one) => one.value === item.value);
    let next: BoardItem | undefined;
    if (step) next = inOrder(lists[stage]!)[place + step];
    if (key === 'Home') next = inOrder(lists[stage]!)[0];
    if (key === 'End') next = inOrder(lists[stage]!).at(-1);
    if (side) {
      do stage += side;
      while (lists[stage]?.length === 0);
      const list = inOrder(lists[stage] ?? []);
      next = list[Math.min(place, list.length - 1)];
    }
    if (next) reach(next);
  };

  /** A press opens a card, a pull takes it along. */
  const pressed = useRef<{ item: BoardItem; x: number; y: number }>(undefined);

  const pullOf = (over: (x: number, y: number) => void) => {
    const end = (finish: () => void) => () => {
      pressed.current = undefined;
      if (now.current.held?.by === 'mouse') finish();
    };
    return {
      onPointerMove: (event: PointerEvent) => {
        const { clientX: x, clientY: y } = event;
        if (!event.buttons) pressed.current = undefined;
        const from = pressed.current;
        if (from && !now.current.held && Math.hypot(x - from.x, y - from.y) > 6) {
          event.currentTarget.setPointerCapture(event.pointerId);
          pick(from.item, 'mouse');
        }
        if (now.current.held?.by === 'mouse') over(x, y);
      },
      onPointerUp: end(land),
      onPointerCancel: end(goBack),
    };
  };

  const late = cards.find((item) => item.late);

  return {
    id,
    root,
    labels,
    money,
    lists,
    held,
    landed,
    selected: held ? undefined : find(selected),
    current: state.current,
    news: state.news,
    /** The first card that waits too long. */
    late,
    now,
    find,
    stageOf,
    mayGo,
    aim,
    undo,
    moveTo,
    solve: onSolve && solve,
    close,
    onKeyDown,
    // Firefox presses a button when Space goes up again.
    onKeyUp: (event: KeyboardEvent) => {
      if (event.key === ' ' && (event.target as HTMLElement).dataset.value) event.preventDefault();
    },
    pullOf,
    /** The button of a card. */
    buttonOf: (item: BoardItem) => ({
      type: 'button' as const,
      'data-value': item.value,
      'aria-label': [item.label, money(item.amount), item.note, item.wait && labels.waiting(item.wait), item.blocked, item === late && labels.longest].filter(Boolean).join(', '),
      'aria-expanded': selected === item.value,
      onFocus: () => {
        if (now.current.current !== item.value) set({ current: item.value });
      },
      onPointerDown: ({ button, clientX: x, clientY: y }: PointerEvent) => {
        if (!button && !now.current.held) pressed.current = { item, x, y };
      },
      onClick: ({ detail }: MouseEvent) => {
        if (now.current.held) return;
        set({ landed: undefined, current: item.value });
        if (selected === item.value) return select(null);
        select(item.value);
        onReach?.(item, lists);
        if (!detail) goInside();
      },
    }),
  };
}

export type Board = ReturnType<typeof useBoard>;

/** What stands there when there is little room. */
export const shortOf = ({ short, label }: BoardItem) => short ?? label.split(' ')[0]!;

export const initialsOf = ({ label }: BoardItem) =>
  label
    .split(' ')
    .filter((word) => /^[\p{L}\p{N}]/u.test(word))
    .slice(0, 2)
    .map((word) => word[0])
    .join('');
