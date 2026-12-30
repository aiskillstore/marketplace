/* What all tooltips have in common: when a note opens and closes, and the space there is for it. */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { FocusEvent, ReactNode } from 'react';

export interface TooltipProps {
  /** The word or the figure that the note explains. With `kind="button"` the icon on the button. */
  children: ReactNode;
  /** What it means, in one or two sentences. With `kind="button"` the name of the button. */
  note: string;
  /** A word, a figure or a button with an icon. */
  kind?: 'word' | 'figure' | 'button';
  /** What the button does. Only with `kind="button"`. */
  onClick?: () => void;
  /** A sign in the note. Only Soft shows it. */
  icon?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export interface Frame {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const windowFrame = (): Frame => ({ left: 0, top: 0, right: document.documentElement.clientWidth, bottom: innerHeight });

/** The window, cut by everything around the word that hides what sticks out. A card with `data-tooltip-edge` counts to the left and right. */
export function frameOf(tip: HTMLElement): Frame {
  const frame = windowFrame();
  for (let around = tip.parentElement; around && around !== document.body; around = around.parentElement) {
    const isCut = getComputedStyle(around).overflow !== 'visible';
    if (!isCut && !around.hasAttribute('data-tooltip-edge')) continue;
    const { left, top, right, bottom } = around.getBoundingClientRect();
    frame.left = Math.max(frame.left, left);
    frame.right = Math.min(frame.right, right);
    if (!isCut) continue;
    frame.top = Math.max(frame.top, top);
    frame.bottom = Math.min(frame.bottom, bottom);
  }
  return frame;
}

/** Moves an element that is out of the text to a place in the window. */
export function moveTo(element: HTMLElement | SVGElement, x: number, y: number) {
  element.style.translate = '0px 0px';
  const { left, top } = element.getBoundingClientRect();
  element.style.translate = `${x - left}px ${y - top}px`;
}

/** Closes the note that is open now. Only one is open at a time. */
let closeOther: (() => void) | undefined;

/** `place` puts the note where it fits. It sets `data-place` on the tooltip, and the style sheets show the note by that. */
export function useTooltip({ kind = 'word', onClick, open, defaultOpen = false, onOpenChange }: TooltipProps, place: (tip: HTMLElement) => void) {
  const id = useId();
  const tip = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [own, setOwn] = useState(defaultOpen);
  const isOpen = open ?? own;

  const change = (next: boolean) => {
    clearTimeout(timer.current);
    if (next === isOpen) return;
    setOwn(next);
    onOpenChange?.(next);
  };
  const latest = useRef({ change, place });
  const later = (next: boolean, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => latest.current.change(next), ms);
  };

  useLayoutEffect(() => {
    latest.current = { change, place };
    if (isOpen && tip.current) place(tip.current);
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    const host = tip.current;
    if (!isOpen || !host) return;
    const close = () => latest.current.change(false);
    const again = () => latest.current.place(host);
    const onScroll = () => {
      const { left, top, right, bottom } = host.getBoundingClientRect();
      const frame = frameOf(host);
      if (bottom < frame.top || top > frame.bottom || right < frame.left || left > frame.right) close();
      else again();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    // A finger does not leave the word as a mouse does.
    const onPress = ({ target }: PointerEvent) => {
      if (!host.contains(target as Node)) close();
    };
    closeOther?.();
    closeOther = close;
    const size = new ResizeObserver(again);
    size.observe(host);
    addEventListener('keydown', onKey);
    addEventListener('pointerdown', onPress);
    addEventListener('resize', again);
    addEventListener('scroll', onScroll, { passive: true, capture: true });
    document.fonts.addEventListener('loadingdone', again);
    return () => {
      size.disconnect();
      removeEventListener('keydown', onKey);
      removeEventListener('pointerdown', onPress);
      removeEventListener('resize', again);
      removeEventListener('scroll', onScroll, { capture: true });
      document.fonts.removeEventListener('loadingdone', again);
      delete host.dataset.place;
      if (closeOther === close) closeOther = undefined;
    };
  }, [isOpen]);

  return {
    host: {
      ref: tip,
      'data-kind': kind,
      onMouseEnter: () => later(true, 120),
      onMouseLeave: () => {
        if (!isOpen || !tip.current?.querySelector('button:focus-visible')) later(false, 160);
      },
    },
    button: {
      type: 'button' as const,
      [kind === 'button' ? 'aria-labelledby' : 'aria-describedby']: id,
      onFocus: ({ currentTarget }: FocusEvent) => {
        if (currentTarget.matches(':focus-visible')) change(true);
      },
      onBlur: () => {
        if (!tip.current?.matches(':hover')) change(false);
      },
      onClick: () => {
        change(kind !== 'button');
        if (kind === 'button') onClick?.();
      },
    },
    note: { id, role: 'tooltip' as const },
  };
}
