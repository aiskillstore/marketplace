import { useLayoutEffect, useRef } from 'react';
import { CROSS, LABELS, SIGNS } from './shared';
import type { AlertProps } from './shared';

/** The list that Soft, Sheet and Two-tone share. `look` begins every class name, and the stylesheet of the design does the rest. */
export function EverydayAlert({ look, title = 'Messages', items, onAction, onClose, labels: own }: AlertProps & { look: string }) {
  const labels = { ...LABELS, ...own };
  const root = useRef<HTMLElement>(null);
  const focused = useRef<HTMLElement | null>(null);

  // When the message you stand in goes away, you stand on the next one.
  useLayoutEffect(() => {
    if (!focused.current || focused.current.isConnected || document.activeElement !== document.body) return;
    focused.current = null;
    root.current?.querySelector<HTMLElement>(`.${look}-close, .${look}-none`)?.focus();
  }, [items, look]);

  return (
    <section
      className={look}
      ref={root}
      onFocus={({ target }) => {
        focused.current = target;
      }}
      onBlur={() => {
        focused.current = null;
      }}
    >
      <div className={`${look}-room`}>
        <header className={`${look}-head`}>
          <h2>{title}</h2>
          <p aria-live="polite">{items.length > 0 && labels.count(items.length)}</p>
        </header>
        {items.length ? (
          <ul className={`${look}-list`} role="list">
            {items.map((item) => (
              <li key={item.id} className={`${look}-item`} data-tone={item.tone} role={item.tone === 'bad' ? 'alert' : undefined}>
                <span className={`${look}-icon`} aria-hidden="true">{item.icon ?? SIGNS[item.tone]}</span>
                <span className={`${look}-body`}>
                  <span className={`${look}-text`}>{item.text}</span>
                  {item.action && <button className={`${look}-action`} type="button" onClick={() => onAction?.(item)}>{item.action}</button>}
                  <button className={`${look}-close`} type="button" aria-label={labels.close(item.text)} onClick={() => onClose?.(item)}>{CROSS}</button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={`${look}-none`} tabIndex={-1}>{labels.none}</p>
        )}
      </div>
    </section>
  );
}
