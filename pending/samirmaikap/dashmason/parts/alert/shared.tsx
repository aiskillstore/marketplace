import type { ReactNode } from 'react';

/** What a message means. The words say it, the colour and the sign repeat it. `now` is under way, `done` is finished, `open` needs a look, `bad` went wrong. */
export type Tone = 'open' | 'now' | 'done' | 'bad';

export type AlertItem = {
  /** Different in every message. When "Creating the label" becomes "Shipping label created", keep the id, and it changes in its place. */
  id: string;
  tone: Tone;
  text: string;
  /** The words on its button, such as "Undo". */
  action?: string;
  /** What the message is about: the same words as in `<AlertPlace about>` or in `data-alert-about`. */
  about?: string;
  /** How long it stays. Without it: 10 for `done` with a button and 5 without, 20 for `open`. `now` and `bad` stay until you take them away. */
  seconds?: number;
  /** Any icon that takes its colour from `currentColor`. Coin, Soft, Sheet and Two-tone show it. */
  icon?: ReactNode;
};

export type AlertProps = {
  /** The newest first. */
  items: AlertItem[];
  /** Somebody pressed the button of a message. */
  onAction?: (item: AlertItem) => void;
  /** The time of a message is over, or somebody closed it. Take it out of `items`. */
  onClose?: (item: AlertItem) => void;
  /** The heading in Soft, Sheet and Two-tone, and the button of Pocket. */
  title?: string;
  labels?: Partial<Labels>;
  /** Your page. Only for the designs that stand in it. */
  children?: ReactNode;
};

/** Every word that a design adds to yours. */
export const LABELS = {
  none: 'No new messages',
  past: 'No messages yet',
  count: (count: number) => `${count} new`,
  about: (about: string) => `Message about ${about}`,
  close: (text: string) => `Close: ${text}`,
  key: (action: string) => `Press F8 for ${action}`,
};
export type Labels = typeof LABELS;

/** An icon of 24 by 24 from its path. */
export const icon = (path: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);

export const CROSS = icon('M7 7l10 10M17 7L7 17');

export const SIGNS: Record<Tone, ReactNode> = {
  open: icon('M6 16v-5a6 6 0 0 1 12 0v5l2 2.5H4zM10 21.5h4'),
  now: icon('M5.4 12a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0M11.4 12a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0M17.4 12a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0'),
  done: icon('M5 12.5l4.5 4.5L19 7.5'),
  bad: icon('M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0'),
};
