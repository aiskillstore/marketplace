import { useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';

export type ButtonStatus = 'rest' | 'working' | 'done' | 'failed';

export type ButtonItem = {
  /** What the button does, such as "Create shipping label". */
  label: string;
  /** Any icon that takes its colour from `currentColor`. */
  icon?: ReactNode;
  /** Shows the icon alone, three dots if there is none. The label is still read aloud. For the last button of a set. */
  iconOnly?: boolean;
  /** For the first button: return a promise, and the button shows that it works until the promise answers. */
  onClick?: (event: MouseEvent<HTMLElement>) => unknown;
  /** Makes the button a link. */
  href?: string;
  /** `submit` sends the form that the button stands in. */
  type?: 'button' | 'submit';
  disabled?: boolean;
  /** Why the button is switched off. */
  hint?: string;
  /** For a button that opens something, such as a menu: whether it is open now. */
  open?: boolean;
  /** How loud a button is that stands alone. In a set the order decides. Default: `main`. */
  kind?: 'main' | 'second' | 'quiet';
};

export const defaultLabels = {
  working: 'Working',
  done: 'Done',
  failed: 'Not done',
  undo: 'Undo',
  /** Only heard by a screen reader, after Undo. */
  undone: 'Undone',
  again: 'Try again',
};

export type ButtonLabels = typeof defaultLabels;

export type ButtonProps = {
  /** The first one is the main action. Up to four. */
  items: ButtonItem[];
  /** What the buttons belong to, such as "Order #4827". For a screen reader. */
  label?: string;
  /** What the first button shows. Leave it out and the button follows the promise of its `onClick`. */
  status?: ButtonStatus;
  defaultStatus?: ButtonStatus;
  onStatusChange?: (status: ButtonStatus) => void;
  /** Takes the action back. Without it there is no Undo. */
  onUndo?: () => void;
  /** Your words for the texts that the buttons write themselves. */
  labels?: Partial<ButtonLabels>;
  /** The padding of the card that the buttons stand in. Horizon and Arc reach over it to the edge of the card. */
  padding?: number;
  /** What stands above the buttons. Arc puts it beside them where there is room. */
  children?: ReactNode;
};

/** Even a quick answer is shown at work for this long, or the button would only flicker. */
const SHORTEST = 400;

/** What the first button shows, and what happens when somebody presses it. */
export function useStatus({ items, status, defaultStatus = 'rest', onStatusChange, onUndo }: ButtonProps) {
  const [own, setOwn] = useState(defaultStatus);

  const change = (next: ButtonStatus) => {
    setOwn(next);
    onStatusChange?.(next);
  };

  return {
    status: status ?? own,

    async press(event: MouseEvent<HTMLElement>) {
      const answer = items[0]?.onClick?.(event);
      if (!(answer instanceof Promise)) return;
      change('working');
      const [{ status: end }] = await Promise.allSettled([answer, new Promise((done) => setTimeout(done, SHORTEST))]);
      change(end === 'fulfilled' ? 'done' : 'failed');
    },

    undo() {
      onUndo?.();
      change('rest');
    },
  };
}
