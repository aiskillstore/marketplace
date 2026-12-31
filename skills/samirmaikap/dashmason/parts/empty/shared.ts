import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';

/** The words for one and for many. A language with more forms than two adds them, such as `few`. */
export type EmptyUnit = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

/** One step on the way from everything to nothing, such as "All orders", 142. */
export type EmptyStep = {
  label: string;
  /** How many are left after this step. */
  count: number;
  /** When this step counts something else than your list, such as the products of a new shop. */
  unit?: EmptyUnit;
};

export type EmptyProps = {
  /** The heading of the card. Without it there is no card, only the drawing, to stand in a card of yours. */
  title?: string;
  /** Words at the top right. */
  note?: string;
  /** Your tabs, search or filters. They stand under the title, and beside it in Soft, Sheet and Two-tone. */
  filters?: ReactNode;
  /** Your list. While the last step counts 0 it is hidden, and the drawing stands in its place. */
  children?: ReactNode;
  /** The steps from everything down to your list. The last one counts your list, the one before it is what the button brings back. With one step alone the drawing makes no promise. */
  steps: EmptyStep[];
  /** What the steps count. Default: `{ one: 'entry', other: 'entries' }`. */
  unit?: EmptyUnit;
  /** What is empty, such as "No order matches". */
  message: string;
  /** Why it is empty, in one sentence. */
  hint?: string;
  /** The words on the button. */
  action: string;
  onAction?: () => void;
  /** A link for the button to copy, such as the address of a new shop. Soft, Sheet and Two-tone show it. */
  link?: string;
  /** The first entry the button brings back. It looks out of Pocket. */
  first?: { label: string; note: string };
  /** The icon on the button in Soft, Sheet and Two-tone. Default: an arrow, or with `link` the sign for copying. */
  icon?: ReactNode;
  /** The thing on your page that the button changes, such as the filter. Lead ties the button to it. */
  goal?: RefObject<HTMLElement | null>;
  /** Default: `en-US`. */
  locale?: string;
  labels?: Partial<EmptyLabels>;
};

/** `{count}` is a number with its unit, such as "142 orders". */
export const defaultLabels = {
  shows: 'Shows {count}',
  /** Under the first entry in Pocket. Here `{count}` is the number of the others. */
  more: '{note}, and {count} more',
  only: '{note}, the only one',
  /** The one step that Stream shows when nothing has come in yet. */
  soFar: '{step} so far',
  copied: 'Link copied',
  /** When the browser does not let the button copy: the link on the page is marked, to be copied by hand. */
  marked: 'Link marked',
  notCopied: 'Not copied',
  notCopiedHint: 'It could not be copied. The link is {link}',
};
export type EmptyLabels = typeof defaultLabels;

/** Puts values into the `{places}` of a text. */
export const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (place, name: string) => values[name] ?? place);

/** Runs before the browser paints. On a server there is nothing to paint. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** A screen reader is told once the typing has stopped for this long. */
const PAUSE = 700;

/** Everything the twelve designs have in common: the words, the button, and where the cursor goes. */
export function useEmpty(props: EmptyProps) {
  const { steps, unit = { one: 'entry', other: 'entries' }, message, hint, link, goal, locale = 'en-US' } = props;
  const labels: EmptyLabels = { ...defaultLabels, ...props.labels };
  const here = steps.at(-1) ?? { label: '', count: 0 };
  const before = steps.at(-2);
  const next = before ?? here;
  const isEmpty = here.count === 0;

  const number = (count: number) => new Intl.NumberFormat(locale).format(count);
  const unitOf = (step: EmptyStep) => {
    const words = step.unit ?? unit;
    return words[new Intl.PluralRules(locale).select(step.count)] ?? words.other;
  };
  const many = (step: EmptyStep) => `${number(step.count)} ${unitOf(step)}`;

  const shows = before && fill(labels.shows, { count: many(before) });
  const listName = many(here);

  const list = useRef<HTMLDivElement>(null);
  const address = useRef<HTMLParagraphElement>(null);
  const [copy, setCopy] = useState<'copied' | 'marked' | 'notCopied'>();
  const [spoken, setSpoken] = useState('');
  const [hadList, setHadList] = useState(!isEmpty);
  if (!isEmpty && !hadList) setHadList(true);

  const isPressed = useRef(false);
  const news = isEmpty ? [`${message}.`, hint, `${props.action}.`, shows && `${shows}.`].filter(Boolean).join(' ') : listName;
  const told = useRef(news);
  useEffect(() => {
    if (told.current === news) return;
    // The button is gone, so the cursor moves on to the list. Its name says how many there are
    if (!isEmpty && isPressed.current && document.activeElement === document.body) {
      told.current = news;
      list.current?.focus();
      return;
    }
    const timer = setTimeout(() => {
      told.current = news;
      setSpoken(news);
    }, PAUSE);
    return () => clearTimeout(timer);
  }, [news, isEmpty]);

  const press = async () => {
    isPressed.current = true;
    setSpoken('');
    props.onAction?.();
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopy('copied');
      setSpoken(labels.copied);
    } catch {
      const shown = address.current ?? goal?.current;
      if (shown) getSelection()?.selectAllChildren(shown);
      setCopy(shown ? 'marked' : 'notCopied');
      setSpoken(fill(labels.notCopiedHint, { link }));
    }
  };

  return { props, labels, steps, here, next, isEmpty, hadList, number, unitOf, shows, listName, list, address, spoken, press, copy, action: copy ? labels[copy] : props.action };
}

export type Empty = ReturnType<typeof useEmpty>;
