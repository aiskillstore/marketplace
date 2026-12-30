import { useId } from 'react';
import type { CSSProperties } from 'react';
import { Icon, useList } from './shared';
import type { Entry, List, ListProps } from './shared';
import './everyday.css';

/** Soft, Sheet and Two-tone have the same markup. Only their style differs. */
export function EverydayList({ look, ...props }: ListProps & { look: string }) {
  const list = useList(props);
  const { entries, labels } = list;

  return (
    <section ref={list.root} className={`list-everyday ${look}`} aria-label={list.label}>
      <header>
        <h3>{list.title}</h3>
        <p>{list.left}</p>
      </header>
      {entries.length > 0 ? (
        <ul ref={list.list} {...list.keys(false)}>
          {entries.map((entry) => <Row key={entry.id} list={list} entry={entry} />)}
        </ul>
      ) : (
        <div data-none>
          <b>{labels.empty}</b>
          <p>{labels.emptyHint}</p>
        </div>
      )}
      <p role="status">{list.news}</p>
    </section>
  );
}

/** A press opens it, and what it needs is a button under what is in it. */
function Row({ list, entry }: { list: List; entry: Entry }) {
  const { labels, money, print } = list;
  const { id, name, sum, time, say, state, open, back, problem, action, parts = [] } = entry;
  const body = useId();

  return (
    <li data-key={id} data-state={state} data-open={open || undefined}>
      <button
        type="button"
        data-row
        tabIndex={id === list.stop ? 0 : -1}
        aria-expanded={open}
        aria-controls={body}
        onClick={() => {
          list.show(open ? null : id);
          list.focus(id);
        }}
      >
        <span data-words>
          <b>{name}</b>
          <span>
            {state !== 'todo' && <i aria-hidden="true"><Icon name={state === 'done' ? 'tick' : 'bad'} /></i>}
            {state === 'bad' && <em>{problem}. </em>}
            {say}
          </span>
        </span>
        <span data-money>
          <b style={{ '--letters': sum.length } as CSSProperties}>{sum}</b>
          <span>{time}</span>
        </span>
      </button>
      <div id={body} hidden={!open}>
        {parts.length > 0 && (
          <dl>
            {parts.map(({ name: part, count = 1, price }) => (
              <div key={part}>
                <dt>{count > 1 ? `${part}\u00a0×\u00a0${print(count)}` : part}</dt>
                {price !== undefined && <dd>{money(price * count)}</dd>}
              </div>
            ))}
          </dl>
        )}
        <p>{labels.about(entry)}</p>
        {action && (
          <button type="button" data-do data-main={!back || undefined} aria-label={labels.of(back ? labels.undo : action, name)} onClick={() => list.deal(entry)}>
            {back ? labels.undo : action}
          </button>
        )}
      </div>
    </li>
  );
}
