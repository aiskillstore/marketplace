import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode, RefObject, SyntheticEvent } from 'react';

export type PopupItem = {
  id: string;
  label: string;
  /** How many there are. Written behind the name from 2 on. */
  count?: number;
  /** The amount it adds. */
  value?: number;
};

/** What the popup is about, such as the order in the row it came from. */
export type PopupEntry = {
  /** Such as "#4827", where the title does not say it. */
  number?: string;
  name: string;
  total?: number;
};

export type PopupAnswer = {
  /** The ids of the picked items. */
  items: string[];
  choice: string | null;
  /** The picked items added up. In a short question the total of the entry. */
  amount: number;
};

export type PopupStatus = 'ready' | 'sending' | 'sent' | 'failed';

export type PopupProps = {
  title: string;
  entry: PopupEntry;
  /** Things to pick from. Without them the popup is a short question, and `children` says what will happen. */
  items?: PopupItem[];
  /** The ids of the picked items. */
  selected?: string[];
  defaultSelected?: string[];
  onSelect?: (ids: string[]) => void;
  /** One of these can be chosen as well, such as a reason. */
  choices?: string[];
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (choice: string | null) => void;
  /** The text of a short question. */
  children?: ReactNode;
  /** What to know before pressing the main button. */
  hint?: string;
  /** Runs when the main button is pressed. The popup says "sent" when the promise is kept and "failed" when it is not. */
  onSubmit?: (answer: PopupAnswer) => unknown;
  /** How far the sending is, when your page keeps it. */
  status?: PopupStatus;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** A panel at the right edge of the window in place of a popup. A short question is always a popup. */
  panel?: boolean;
  /** The row the popup comes from. Eight of the designs are drawn as one piece with it. */
  row?: RefObject<HTMLElement | null>;
  /** The part of the page that goes quiet in those eight. Default: the element around the popup. */
  page?: RefObject<HTMLElement | null>;
  /** The icons of the two buttons, in Soft, Sheet and Two-tone. */
  icon?: ReactNode;
  keepIcon?: ReactNode;
  /** Default: `en-US`. */
  locale?: string;
  /** Default: `USD`. */
  currency?: string;
  labels?: Partial<PopupLabels>;
};

/** `{amount}`, `{count}`, `{name}` and `{total}` are filled in. */
export const defaultLabels = {
  items: 'Items',
  choices: 'Reason',
  optional: 'optional',
  count: 'qty {count}',
  entry: '{name}, {total}',
  nothing: 'Pick an item first',
  submit: 'Confirm {amount}',
  keep: 'Go back',
  sending: 'Sending {amount}',
  sendingHint: 'You can close this. It goes on without you.',
  sent: 'Sent',
  sentHint: '',
  failed: 'Not sent',
  failedHint: 'Nothing has changed. What you picked is still here.',
  again: 'Try again',
  close: 'Close',
  keepGoing: 'Keep going',
  leave: 'Leave',
  leaveHint: 'Leave without sending? What you picked will be lost.',
  more: '{count} more below',
  end: 'That is all',
  nonePicked: 'Nothing picked',
  page: 'Back',
};
export type PopupLabels = typeof defaultLabels;

/** `empty`: nothing is picked yet. `leaving`: it asks before what was filled in gets lost. */
export type PopupState = 'empty' | 'leaving' | PopupStatus;

/** Runs before the browser paints. On a server there is nothing to paint. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const wait = (time: number) => new Promise((done) => setTimeout(done, time));

/** An answer that comes at once is held back this long, or nobody sees that something was sent. */
const SHORTEST = 400;
/** After every change the popup is deaf for a moment, so the second half of a double click presses nothing. */
const DEAF = 600;

/** A value the popup keeps by itself, until its parent hands one in. */
function useOwn<Value>(given: Value | undefined, start: Value, tell?: (value: Value) => void) {
  const [own, setOwn] = useState(start);
  const set = (value: Value) => {
    setOwn(value);
    tell?.(value);
  };
  return [given === undefined ? own : given, set] as const;
}

/** Fills the `{names}` in a text. A name without a value leaves nothing behind. */
export const fill = (text: string, values: Record<string, string | number | undefined>) =>
  text.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? '')).trim();

/** Everything the eleven designs have in common: opening, picking, sending and leaving. */
export function usePopup(props: PopupProps, asksBeforeLeaving = false) {
  const { items, entry, hint = '', panel = false, locale = 'en-US', currency = 'USD', onSubmit } = props;
  const labels: PopupLabels = { ...defaultLabels, ...props.labels };
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const deafUntil = useRef(0);
  const [open, setOpen] = useOwn(props.open, props.defaultOpen ?? false, props.onOpenChange);
  const [selected, setSelected] = useOwn(props.selected, props.defaultSelected ?? [], props.onSelect);
  const [choice, setChoice] = useOwn(props.value, props.defaultValue ?? null, props.onChange);
  const [status, setStatus] = useOwn<PopupStatus>(props.status, 'ready');
  const [leaving, setLeaving] = useState(false);

  useBeforePaint(() => {
    const popup = dialog.current;
    if (!open || !popup) return;
    const page = document.documentElement;
    // The page keeps the room of its scroll bar, so nothing moves sideways
    page.style.paddingRight = `${window.innerWidth - page.clientWidth}px`;
    page.style.overflow = 'hidden';
    popup.showModal();
    popup.querySelector<HTMLElement>('[data-first]')?.focus();
    return () => {
      popup.close();
      page.style.overflow = page.style.paddingRight = '';
    };
  }, [open]);

  const money = useMemo(() => new Intl.NumberFormat(locale, { style: 'currency', currency }), [locale, currency]);
  const picked = items?.filter((item) => selected.includes(item.id)) ?? [];
  const amount = items ? picked.reduce((sum, { value = 0 }) => sum + value, 0) : (entry.total ?? 0);
  const counts = items ? items.some(({ value }) => value !== undefined) : entry.total !== undefined;
  const values = { amount: counts ? money.format(amount) : undefined };

  const isEmpty = status === 'ready' && items !== undefined && !picked.length;
  const state: PopupState = leaving ? 'leaving' : isEmpty ? 'empty' : status;
  const isBusy = state === 'sending' || state === 'sent';
  const isDeaf = () => performance.now() < deafUntil.current;
  const goDeaf = () => {
    deafUntil.current = performance.now() + DEAF;
  };

  const close = () => {
    setLeaving(false);
    setOpen(false);
  };

  return {
    id,
    dialog,
    open,
    labels,
    items,
    selected,
    hasPicked: picked.length > 0,
    choice,
    state,
    /** It is being sent or it is done: nothing in it can be changed. */
    isBusy,
    isQuestion: !items,
    isPanel: items !== undefined && panel,
    amount: values.amount,
    money: (value: number | undefined) => (value === undefined ? '' : money.format(value)),
    /** One of the labels, with the amount filled in. */
    say: (label: keyof PopupLabels) => fill(labels[label], values),
    hint: {
      empty: hint,
      ready: hint,
      sending: fill(labels.sendingHint, values),
      sent: fill(labels.sentHint, values),
      failed: fill(labels.failedHint, values),
      leaving: labels.leaveHint,
    }[state],

    toggle(item: PopupItem) {
      const others = selected.filter((one) => one !== item.id);
      setSelected(others.length < selected.length ? others : [...selected, item.id]);
      setLeaving(false);
      if (status === 'failed') setStatus('ready');
    },
    choose(next: string) {
      setChoice(next);
      setLeaving(false);
      if (status === 'failed') setStatus('ready');
    },

    async submit() {
      if (isBusy || state === 'empty' || isDeaf()) return;
      setStatus('sending');
      const send = async () => onSubmit?.({ items: picked.map((item) => item.id), choice, amount });
      const [answer] = await Promise.allSettled([send(), wait(SHORTEST)]);
      goDeaf();
      setStatus(answer.status === 'fulfilled' ? 'sent' : 'failed');
    },

    close,
    keepGoing: () => setLeaving(false),
    /** Escape, Close and a press on the page. With something filled in the first one only asks, the second one is the answer. */
    leave() {
      if (leaving) {
        if (isDeaf()) return;
        setSelected([]);
        setChoice(null);
        setStatus('ready');
        close();
      } else if (asksBeforeLeaving && !isBusy && (picked.length || choice)) {
        goDeaf();
        setLeaving(true);
      } else close();
    },
  };
}
export type Popup = ReturnType<typeof usePopup>;

/** What every `<dialog>` of this part needs. */
export function dialogProps(popup: Popup) {
  const { id, dialog, open, isQuestion, leave, close } = popup;
  const isOutside = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const box = dialog.current!.getBoundingClientRect();
    return clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom;
  };
  return {
    ref: dialog,
    'aria-labelledby': `${id}title`,
    'aria-describedby': isQuestion ? `${id}text` : undefined,
    // The browser asks a page only once before it closes a dialog, and a quick second Escape would throw away what was filled in.
    // So the key is taken here, and `cancel` is left for other ways to close, such as the back gesture of a phone
    onKeyDown(event: KeyboardEvent) {
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (!event.repeat) leave();
    },
    onCancel(event: SyntheticEvent) {
      event.preventDefault();
      leave();
    },
    onClose() {
      if (open && !dialog.current?.open) close();
    },
    onMouseDown(event: MouseEvent) {
      if (event.target !== dialog.current || !isOutside(event)) return;
      event.preventDefault();
      leave();
    },
  };
}
