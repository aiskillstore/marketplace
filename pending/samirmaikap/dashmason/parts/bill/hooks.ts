import { useEffect, useState } from 'react';
import type { CSSProperties, KeyboardEvent, RefObject } from 'react';

/** A value the bill keeps by itself, until its parent hands one in. */
export function useOwn<Value>(given: Value | undefined, start: Value, tell?: (value: Value) => void) {
  const [own, setOwn] = useState(start);
  const set = (value: Value) => {
    setOwn(value);
    tell?.(value);
  };
  return [given === undefined ? own : given, set] as const;
}

/** How wide an element is, and whether that was measured yet. In a hidden tab it measures 0; then the last width stays until there is room again. */
export function useWidth(element: RefObject<HTMLElement | null>, assumed: number) {
  const [width, setWidth] = useState(assumed);
  const [isMeasured, setIsMeasured] = useState(false);
  useEffect(() => {
    if (!element.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const measured = Math.round(entry?.borderBoxSize[0]?.inlineSize ?? 0);
      if (measured > 0) setWidth(measured);
      requestAnimationFrame(() => setIsMeasured(true));
    });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [element]);
  return { width, isMeasured };
}

/** A field keeps what you type as you type it. When you leave it, or press Enter or Escape, it is written properly. */
export function useTyping(written: string, take: (text: string) => boolean, begin?: () => void) {
  const [text, setText] = useState<string | null>(null);
  const [isWrong, setIsWrong] = useState(false);
  const rest = () => {
    setText(null);
    setIsWrong(false);
  };
  return {
    isWrong,
    field: {
      value: text ?? written,
      style: { '--letters': (text ?? written).length } as CSSProperties,
      inputMode: 'decimal' as const,
      autoComplete: 'off',
      'aria-invalid': isWrong || undefined,
      onFocus: ({ currentTarget }: { currentTarget: HTMLInputElement }) => currentTarget.select(),
      onChange: ({ currentTarget }: { currentTarget: HTMLInputElement }) => {
        begin?.();
        setText(currentTarget.value);
        setIsWrong(!take(currentTarget.value));
      },
      onBlur: rest,
      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        event.preventDefault();
        rest();
        const input = event.currentTarget;
        // Escape may have moved the keys elsewhere
        requestAnimationFrame(() => document.activeElement === input && input.select());
      },
    },
  };
}
