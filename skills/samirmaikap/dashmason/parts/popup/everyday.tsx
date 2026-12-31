'use client';

import type { ReactNode } from 'react';
import { dialogProps, fill, usePopup } from './shared';
import type { PopupProps, PopupState } from './shared';
import './everyday.css';

/** The popup that Soft, Sheet and Two-tone share. The stylesheet of the design does the rest. */
export function EverydayPopup({ look, ...props }: PopupProps & { look: string }) {
  const popup = usePopup(props);
  const { id, labels, items, state, isBusy, isQuestion, isPanel, say } = popup;
  const { title, entry, choices, hint, icon, keepIcon } = props;
  const isReady = state === 'ready' || state === 'empty';
  const word = { empty: 'nothing', ready: 'submit', leaving: 'submit', sending: 'sending', sent: 'close', failed: 'again' } as const;
  const signs: Partial<Record<PopupState, keyof typeof SIGNS>> = { sending: 'sending', sent: 'close', failed: 'again' };
  const sign = signs[state];
  const mainIcon = sign ? <Sign name={sign} /> : icon;
  const result = state === 'sending' || state === 'sent' || state === 'failed' ? [say(state), popup.hint].filter(Boolean).join('. ') : '';

  return (
    <dialog
      {...dialogProps(popup)}
      className={`popup-everyday popup-${look}`}
      data-state={state}
      data-panel={isPanel || undefined}
      data-question={isQuestion || undefined}
    >
      <header className="popup-everyday-head">
        <div>
          <h2 className="popup-everyday-title" id={`${id}title`}>
            {title}
          </h2>
          <p className="popup-everyday-entry">{fill(labels.entry, { name: entry.name, total: popup.money(entry.total) })}</p>
        </div>
        <button type="button" className="popup-everyday-close" aria-label={labels.close} onClick={popup.close}>
          <Icon>
            <Sign name="close" />
          </Icon>
        </button>
      </header>
      <div className="popup-everyday-body">
        {state === 'sent' && (
          <div className="popup-everyday-done">
            <Icon>
              <Sign name="tick" />
            </Icon>
            <b>{labels.sent}</b>
            <p>{popup.hint}</p>
          </div>
        )}
        {state !== 'sent' && isQuestion && (
          <div className="popup-everyday-text" id={`${id}text`}>
            {props.children}
          </div>
        )}
        {state !== 'sent' && items && (
          <div className="popup-everyday-items" role="group" aria-label={labels.items}>
            {items.map((item, index) => (
              <label key={item.id} className="popup-everyday-item">
                <input
                  type="checkbox"
                  checked={popup.selected.includes(item.id)}
                  disabled={isBusy}
                  data-first={(isReady && index === 0) || undefined}
                  onChange={() => popup.toggle(item)}
                />
                <span className="popup-everyday-name">
                  <Icon>
                    <Sign name="tick" />
                  </Icon>
                  <span>
                    {item.label} {(item.count ?? 1) > 1 && <small>{fill(labels.count, { count: item.count })}</small>}
                  </span>
                </span>
                {item.value !== undefined && <b className="popup-everyday-value">{popup.money(item.value)}</b>}
              </label>
            ))}
          </div>
        )}
        {state !== 'sent' && items && choices && (
          <div role="radiogroup" aria-labelledby={`${id}choices`}>
            <p className="popup-everyday-label" id={`${id}choices`}>
              {labels.choices} <small>{labels.optional}</small>
            </p>
            <div className="popup-everyday-choices">
              {choices.map((choice) => (
                <label key={choice}>
                  <input type="radio" name={`${id}choice`} checked={popup.choice === choice} disabled={isBusy} onChange={() => popup.choose(choice)} />
                  <Icon>
                    <Sign name="tick" />
                  </Icon>
                  <span>{choice}</span>
                </label>
              ))}
            </div>
          </div>
        )}
        {state === 'failed' && (
          <div className="popup-everyday-failed">
            <Icon>
              <Sign name="failed" />
            </Icon>
            <p>
              <b>{labels.failed}.</b> {popup.hint}
            </p>
          </div>
        )}
        <div className="popup-everyday-go">
          {isQuestion && isReady && (
            <button type="button" className="popup-everyday-button" data-first onClick={popup.close}>
              {keepIcon && <Icon>{keepIcon}</Icon>}
              <span>{labels.keep}</span>
            </button>
          )}
          <button
            type="button"
            className="popup-everyday-button popup-everyday-main"
            aria-describedby={hint && state !== 'sent' ? `${id}hint` : undefined}
            aria-disabled={state === 'sending' || state === 'empty' || undefined}
            data-first={!isReady || undefined}
            onClick={state === 'sent' ? popup.close : popup.submit}
          >
            {mainIcon && <Icon>{mainIcon}</Icon>}
            <span>{say(word[state])}</span>
          </button>
        </div>
        {hint && state !== 'sent' && (
          <p className="popup-everyday-hint" id={`${id}hint`}>
            {hint}
          </p>
        )}
      </div>
      <p className="popup-everyday-spoken" role="status">
        {popup.open && result}
      </p>
    </dialog>
  );
}

const Icon = ({ children }: { children: ReactNode }) => (
  <span className="popup-everyday-icon" aria-hidden="true">
    {children}
  </span>
);

const SIGNS = {
  tick: 'm5 12.5 4.5 4.5L19 7.5',
  close: 'm7 7 10 10M17 7 7 17',
  failed: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0 .6.6 0 1 0-1.2 0',
  again: 'M4 11a8 8 0 0 1 14-4l2 2M20 4v5h-5M20 13a8 8 0 0 1-14 4l-2-2M4 20v-5h5',
  sending: 'M12 4a8 8 0 1 0 8 8',
};

const Sign = ({ name }: { name: keyof typeof SIGNS }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" data-sign={name}>
    <path d={SIGNS[name]} />
  </svg>
);
