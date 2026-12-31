import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { usePages } from './shared';
import type { PageNumbersProps } from './shared';
import './everyday.css';

const ICONS = {
  previous: 'M15 6l-6 6 6 6',
  next: 'M9 6l6 6-6 6',
  tick: 'M5 12.5l4.5 4.5L19 7.5',
  bad: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0',
  retry: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6',
};
const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <i data-icon={name}>
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>
  </i>
);

/** Soft, Sheet and Two-tone have the same markup. Only their style differs. */
export function EverydayPages({ look, ...props }: PageNumbersProps & { look: string }) {
  const pages = usePages({ ...props, more: false });
  const { page, pages: count, total, labels, print, range, name, loading, error, go } = pages;
  const { title, children } = props;
  const failed = error !== undefined;
  const [typed, setTyped] = useState('');

  const end = (to: 'previous' | 'next') => {
    const there = page + (to === 'next' ? 1 : -1);
    const off = there < 1 || there > count;
    return (
      <button type="button" data-to={to} aria-disabled={off || undefined} aria-label={off ? labels[to === 'next' ? 'last' : 'first'] : `${labels[to]}, ${range(there)}`} onClick={() => !off && go(there)}>
        {to === 'next' && <span>{labels.next}</span>}
        <Icon name={to} />
      </button>
    );
  };
  const jump = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    // The bar can stand in a form of yours, and Enter must not send that
    event.preventDefault();
    const to = parseInt(typed.replace(/\D/g, ''), 10);
    setTyped('');
    if (to >= 0) go(to);
  };

  return (
    <section className={`page-numbers-everyday ${look}`} data-card={title !== undefined || children !== undefined || undefined}>
      {title !== undefined && (
        <header>
          <h3>{title}</h3>
          <p>{total > 0 ? `${range(page)} ${labels.of(print(total))}` : pages.count}</p>
        </header>
      )}
      <div data-box>
        {(children !== undefined || (failed && count === 1)) && (
          <div data-entries aria-busy={loading}>
            <div inert={failed}>{children}</div>
            {failed && (
              <div data-error>
                <b><Icon name="bad" />{error}</b>
                <button type="button" onClick={() => go(page)}><Icon name="retry" /><span>{labels.retry}</span></button>
              </div>
            )}
          </div>
        )}
        {count === 1 ? (
          <p data-whole>{total > 0 && <Icon name="tick" />}<span>{pages.whole}</span></p>
        ) : (
          <nav aria-label={props.label ?? 'Pages'}>
            {end('previous')}
            {/* Two lines of numbers, one for much room and one for little. The style shows one of them */}
            {(['wide', 'narrow'] as const).map((room) => (
              <div key={room} data-room={room}>
                {places(page, count, room).map((at, i) =>
                  at === undefined ? <span key={`gap ${i}`} aria-hidden="true">…</span> : (
                    <button
                      key={at}
                      type="button"
                      aria-current={at === page ? 'page' : undefined}
                      data-bad={(at === page && failed) || undefined}
                      aria-label={at === page && failed ? `${error}. ${labels.retry}` : name(at)}
                      onClick={() => (at !== page || failed) && go(at)}
                    >
                      {at === page && <span data-word>{failed ? <Icon name="bad" /> : labels.onPage}</span>}
                      <span>{at}</span>
                    </button>
                  ),
                )}
              </div>
            ))}
            {end('next')}
          </nav>
        )}
      </div>
      {count > 20 && (
        <label>
          <span>{labels.goTo}</span>
          <input inputMode="numeric" autoComplete="off" enterKeyHint="go" placeholder={`1–${count}`} value={typed} onChange={(event) => setTyped(event.target.value)} onKeyDown={jump} />
        </label>
      )}
      <p role="status">{pages.news}</p>
    </section>
  );
}

/** Always as many places, so nothing jumps when you turn. A place without a number stands for the pages left out. */
function places(page: number, count: number, room: 'wide' | 'narrow'): (number | undefined)[] {
  const long = count > 9999;
  const most = room === 'wide' ? (long ? 5 : 7) : long ? 1 : 5;
  const run = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (count <= most) return run(1, count);
  if (most === 1) return [page];
  if (page <= (most + 1) / 2) return [...run(1, most - 2), undefined, count];
  if (page >= count - (most - 1) / 2) return [1, undefined, ...run(count - most + 3, count)];
  const beside = (most - 5) / 2;
  return [1, undefined, ...run(page - beside, page + beside), undefined, count];
}
