'use client';

import { useEffect, useReducer, useRef, useState } from 'react';
import type { Box, Drawing, Frame, Shape } from './outline';
import { dialogProps, fill, useBeforePaint, usePopup } from './shared';
import type { Popup, PopupProps } from './shared';
import './joined.css';

/** What makes one of the eight designs: its styles, its place and its outline. */
export type Look = {
  name: string;
  /** Beside the row, around it, or hanging under it. */
  place: 'beside' | 'around' | 'under';
  draw: (frame: Frame) => Drawing;
  /** How much of the popup stands above the head. */
  above?: number;
  /** How far the arms go out along the row, when it is more than usual. */
  reach?: number;
  /** The body stays pale, and only the picked lines are light. */
  plain?: boolean;
  /** The amount stands in the head as well. */
  amount?: boolean;
  /** The Close button names the page behind and is there in a short question too. */
  back?: boolean;
  /** In a short question the second button stands in the head. */
  keepInHead?: boolean;
  /** The outline of the main button, when it is more than a box. */
  front?: (frame: Frame) => string;
};

type Paint = 'deep' | 'deep-2' | 'light' | 'light-2' | 'pale' | 'pale-2' | 'ground';

/** A popup drawn as one object with the row it comes from. The words are laid out first, then the outline is drawn round them. */
export function JoinedPopup({ look, ...props }: PopupProps & { look: Look }) {
  const popup = usePopup(props, true);
  const { id, dialog, labels, items, state, isBusy, isQuestion, isPanel, say } = popup;
  const { title, entry, choices } = props;
  const { place, remeasure } = usePlace(popup, props, look);
  const main = useRef<HTMLButtonElement>(null);
  const last = useRef<HTMLButtonElement>(null);

  // The focus goes where the answer is
  useEffect(() => {
    if (!dialog.current?.open) return;
    if (state === 'sending' || state === 'leaving') main.current?.focus();
    if (state === 'sent' || state === 'failed') last.current?.focus();
  }, [dialog, state]);

  const shapes = place ? look.draw(place.frame).filter((shape) => shape !== undefined) : [];
  const paints = paintsOf(popup, look, shapes);
  const word = { empty: 'nothing', ready: 'submit', sending: 'submit', sent: 'sent', failed: 'failed', leaving: 'keepGoing' } as const;
  const wayOn = { empty: null, ready: null, sending: null, sent: isQuestion ? null : 'close', failed: 'again', leaving: 'leave' } as const;
  const running = say(state === 'sent' ? 'sent' : 'sending');
  const spoken = state === 'empty' || state === 'ready' ? '' : [isBusy ? running : say(word[state]), popup.hint].filter(Boolean).join('. ');

  const keep = isQuestion && (
    <button type="button" className="popup-joined-keep" data-first data-longest={labels.keep} onClick={popup.close}>
      {isBusy ? labels.close : labels.keep}
    </button>
  );
  const pressLast = () => {
    if (state === 'leaving') popup.leave();
    else if (state === 'failed') popup.submit();
    else popup.close();
  };
  const pressMain = () => {
    if (state !== 'leaving') return popup.submit();
    popup.keepGoing();
    dialog.current?.querySelector<HTMLElement>('[data-first]')?.focus();
  };

  return (
    <>
      <dialog
        {...dialogProps(popup)}
        className={`popup-joined popup-${look.name}`}
        data-state={state}
        data-panel={isPanel || undefined}
        data-question={isQuestion || undefined}
        data-meets={place?.frame.meets}
        style={place?.style}
      >
        <svg className="popup-joined-art" width="10" height="10" aria-hidden="true">
          {shapes.flatMap(({ part, paths, shaded }) =>
            paths.map((d, index) => <path key={part + index} d={d} data-paint={paints[part]} data-shaded={shaded || undefined} />),
          )}
        </svg>
        <header className="popup-joined-head" data-paint={paints.head}>
          <h2 className="popup-joined-title" id={`${id}title`}>
            {title}
          </h2>
          <p className="popup-joined-entry">
            {entry.number && <b data-number>{entry.number}</b>}
            <span>{entry.name}</span>
            {entry.total !== undefined && <b>{popup.money(entry.total)}</b>}
          </p>
          {look.amount && !isQuestion && <p className="popup-joined-amount">{state === 'empty' ? labels.nonePicked : popup.amount}</p>}
          {(!isQuestion || look.back) && (
            <button type="button" className="popup-joined-close" onClick={popup.leave}>
              {look.back && <span>{labels.page}</span>}
              <span>{labels.close}</span>
            </button>
          )}
          {look.keepInHead && keep}
        </header>
        {items ? (
          <div className="popup-joined-body" data-paint={paints.body} role="group" aria-labelledby={`${id}items`}>
            <p className="popup-joined-label" id={`${id}items`}>
              {labels.items}
            </p>
            <div className="popup-joined-list" onScroll={remeasure}>
              {items.map((item, index) => (
                <label key={item.id}>
                  <input
                    type="checkbox"
                    checked={popup.selected.includes(item.id)}
                    disabled={isBusy}
                    data-first={index === 0 || undefined}
                    onChange={() => popup.toggle(item)}
                  />
                  <span>
                    {item.label} {(item.count ?? 1) > 1 && <i>{fill(labels.count, { count: item.count })}</i>}
                  </span>
                  <b>{popup.money(item.value)}</b>
                </label>
              ))}
            </div>
            {place?.below !== undefined && (
              <p className="popup-joined-more" data-end={place.below === 0 || undefined} aria-hidden="true">
                {place.below ? fill(labels.more, { count: place.below }) : labels.end}
              </p>
            )}
          </div>
        ) : (
          <div className="popup-joined-body" data-paint={paints.body}>
            <div className="popup-joined-text" id={`${id}text`}>
              {props.children}
            </div>
          </div>
        )}
        {items && choices && (
          <div className="popup-joined-choices" data-paint={paints.choices} role="radiogroup" aria-labelledby={`${id}choices`}>
            <p className="popup-joined-label" id={`${id}choices`}>
              {labels.choices} <i>{labels.optional}</i>
            </p>
            <div className="popup-joined-options">
              {choices.map((choice) => (
                <label key={choice}>
                  <input type="radio" name={`${id}choice`} checked={popup.choice === choice} disabled={isBusy} onChange={() => popup.choose(choice)} />
                  <span>{choice}</span>
                </label>
              ))}
            </div>
          </div>
        )}
        <div className="popup-joined-foot" data-paint={paints.foot}>
          <p className="popup-joined-hint" id={`${id}hint`}>
            {popup.hint}
          </p>
          <div className="popup-joined-go">
            {!look.keepInHead && keep}
            <button
              ref={main}
              type="button"
              className="popup-joined-main"
              aria-label={isBusy ? running : say(word[state])}
              aria-describedby={`${id}hint`}
              aria-disabled={isBusy || state === 'empty' || undefined}
              style={look.front && place ? { clipPath: `path("${look.front(place.frame)}")` } : undefined}
              onClick={pressMain}
            >
              <span className="popup-joined-words">{say(word[state])}</span>
              <span className="popup-joined-light" aria-hidden="true">
                {running}
              </span>
            </button>
            <button ref={last} type="button" className="popup-joined-last" data-idle={!wayOn[state] || undefined} onClick={pressLast}>
              {/* All three words lie on each other, so the button is as wide as the longest one */}
              {(['close', 'again', 'leave'] as const).map((name) => (
                <span key={name} aria-hidden={name !== wayOn[state]}>
                  {labels[name]}
                </span>
              ))}
            </button>
          </div>
        </div>
        <p className="popup-joined-spoken" role="status">
          {popup.open && spoken}
        </p>
      </dialog>
      <p className="popup-joined-spoken" role="status">
        {!popup.open && spoken}
      </p>
    </>
  );
}

/** Deep is fixed, light is what you filled in, pale is still empty. When it is sent, all of it is fixed. */
function paintsOf({ state, isQuestion, hasPicked, choice }: Popup, look: Look, shapes: Shape[]): Record<Shape['part'], Paint> {
  const isSent = state === 'sent';
  const body = isSent ? 'deep-2' : !look.plain && (isQuestion || hasPicked) ? 'light' : 'pale';
  const own = isSent ? (isQuestion ? 'deep' : 'deep-2') : 'pale';
  return {
    ground: 'ground',
    lining: 'deep-2',
    head: 'deep',
    close: 'pale',
    body,
    choices: look.plain ? body : isSent ? 'deep' : choice ? 'light-2' : 'pale-2',
    // Without a shape of its own the foot lies on the body
    foot: shapes.some(({ part }) => part === 'foot') ? own : body,
  };
}

type Place = {
  frame: Frame;
  style: { left: number; top: number; [name: `--${string}`]: string };
  /** How many items are still below the edge of the list. Missing when all of them fit. */
  below?: number;
};

/** Where the popup stands and where the words in it stand. It is measured again after every change, before the browser paints. */
function usePlace({ dialog, open, isPanel }: Popup, { row, page }: PopupProps, look: Look) {
  const [place, setPlace] = useState<Place>();
  const [, remeasure] = useReducer((count: number) => count + 1, 0);

  useBeforePaint(() => {
    const [popup, from] = [dialog.current, row?.current];
    const around = page?.current ?? popup?.parentElement;
    if (!open || !popup || !around) return;
    from?.setAttribute('data-popup-row', '');
    around.setAttribute('data-popup-page', '');
    window.addEventListener('resize', remeasure);
    document.fonts.addEventListener('loadingdone', remeasure);
    return () => {
      from?.removeAttribute('data-popup-row');
      around.removeAttribute('data-popup-page');
      around.querySelectorAll('[data-popup-covered]').forEach((words) => words.removeAttribute('data-popup-covered'));
      window.removeEventListener('resize', remeasure);
      document.fonts.removeEventListener('loadingdone', remeasure);
    };
  }, [dialog, open, row, page]);

  useBeforePaint(() => {
    const popup = dialog.current;
    if (!open || !popup) return;
    const next = measure(popup, row, isPanel, look);
    if (JSON.stringify(next) === JSON.stringify(place)) return;
    setPlace(next);
    hideCovered(popup, page?.current ?? popup.parentElement!, next, look);
  });

  return { place, remeasure };
}

function measure(popup: HTMLElement, row: PopupProps['row'], panel: boolean, look: Look): Place {
  const find = (name: string) => popup.querySelector<HTMLElement>(`.popup-joined-${name}`);
  const boxOf = (part: HTMLElement): Box => {
    const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = part;
    return { x, y, width, height, bottom: y + height };
  };
  const partOf = (name: string) => {
    const part = find(name);
    return part ? boxOf(part) : undefined;
  };
  const { offsetWidth: width, offsetHeight: height } = popup;
  const screen = { width: document.documentElement.clientWidth, height: window.innerHeight };
  const from = row?.current?.getBoundingClientRect();
  const above = look.above ?? 0;
  const top = panel ? 0 : topOf(look, height - above, screen.height, from) - above;

  const isAt = (a: number, b?: number) => b !== undefined && !panel && Math.abs(a - b) < 1;
  const meetsHead = look.place === 'beside' ? isAt(top + above, from?.top) : look.place === 'under' && isAt(top, from?.bottom);
  const meetsFoot = look.place === 'under' && isAt(top + height, from?.top);
  const frame: Frame = {
    width,
    height,
    panel,
    title: boxOf(find('title')!),
    entry: boxOf(find('entry')!),
    head: boxOf(find('head')!),
    body: boxOf(find('body')!),
    choices: partOf('choices'),
    foot: boxOf(find('foot')!),
    close: partOf('close'),
    labels: { body: partOf('body .popup-joined-label'), choices: partOf('choices .popup-joined-label') },
    row: from && { top: from.top - top, bottom: from.bottom - top },
    meets: meetsHead ? 'head' : meetsFoot ? 'foot' : undefined,
  };

  const list = find('list');
  const edge = list ? list.scrollTop + list.clientHeight : 0;
  const isBelow = (item: Element) => item instanceof HTMLElement && item.offsetTop - list!.offsetTop + item.offsetHeight / 2 > edge;
  return {
    frame,
    style: {
      left: panel ? screen.width - width : Math.round((screen.width - width) / 2),
      top,
      '--last': `${find('last')?.offsetWidth ?? 0}px`,
      '--room': `${height - frame.head.bottom}px`,
      '--hint': `${find('hint')!.offsetHeight}px`,
    },
    below: list && list.scrollHeight - list.clientHeight > 2 ? [...list.children].filter(isBelow).length : undefined,
  };
}

/** The top of the popup in the window, without what stands above its head. It never leaves the window. */
function topOf({ place, above = 0 }: Look, height: number, screen: number, row: DOMRect | undefined) {
  const middle = (screen - height) / 2;
  if (!row) return middle;
  const room = Math.max(4, Math.min(16, screen - row.bottom));
  const lowest = screen - height - room;
  const within = (top: number) => Math.max(16 + above, Math.min(lowest, top));
  if (place === 'beside') return within(row.top);
  if (place === 'around') return within(Math.min(Math.max(middle, row.bottom + 24 - height), row.top - 24));
  if (row.bottom <= lowest) return within(row.bottom);
  return within(row.top - height >= 16 ? row.top - height : row.top);
}

/** Words of the page that the popup covers or cuts in half go away: half a word cannot be read, and beside the head it looks like a part of it. */
function hideCovered(popup: HTMLElement, page: HTMLElement, { frame, style }: Place, { reach = 0 }: Look) {
  const { width, height, row, panel, meets } = frame;
  const { left, top } = style;
  const areas = [{ left: left - 24, right: left + width + 24, top, bottom: top + height }];
  if (reach && row) {
    const [from, to, tall] = [left - reach / 2, left + width + reach / 2, panel ? 64 : 34];
    areas.push({ left: from, right: to, top: top + row.top - (meets ? 0 : tall), bottom: top + row.top });
    areas.push({ left: from, right: to, top: top + row.bottom, bottom: top + row.bottom + tall });
  }
  const range = document.createRange();
  const texts = document.createTreeWalker(page, NodeFilter.SHOW_TEXT, (node) => (popup.contains(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
  const covered = new Map<Element, boolean>();
  while (texts.nextNode()) {
    const { currentNode: text } = texts;
    if (!text.parentElement || !text.nodeValue?.trim()) continue;
    range.selectNodeContents(text);
    const words = range.getBoundingClientRect();
    const isUnder = areas.some((area) => words.right > area.left && words.left < area.right && words.bottom > area.top && words.top < area.bottom);
    covered.set(text.parentElement, isUnder || covered.get(text.parentElement) === true);
  }
  covered.forEach((isUnder, words) => words.toggleAttribute('data-popup-covered', isUnder));
}
