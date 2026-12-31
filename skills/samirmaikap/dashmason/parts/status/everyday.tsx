import { News, Sign, findState, readStatus } from './shared';
import type { Found, StatusLabelsProps, StatusProps } from './shared';

/** The list that Soft, Sheet and Two-tone share. `look` begins every class name, and the stylesheet of the design does the rest. */
export function EverydayStatus({ look, ...props }: StatusProps & { look: string }) {
  const { title, note, payment, progress, action, onAction } = props;
  const { rows, chosen, labels } = readStatus(props);

  return (
    <section className={look}>
      <div className={`${look}-room`}>
        <header className={`${look}-head`}>
          <h2>{title}</h2>
          {note && <p>{note}</p>}
        </header>
        {rows.length ? (
          <ul className={`${look}-list`} role="list">
            {rows.map((row) => (
              <li key={row.item.id} className={`${look}-item`} aria-current={row === chosen || undefined}>
                <b className={`${look}-id`}>{row.item.id}</b>
                <span className={`${look}-name`}>{row.item.name}</span>
                <Label look={look} title={payment.title} state={row.payment} />
                <Label look={look} title={progress.title} state={row.progress} />
              </li>
            ))}
          </ul>
        ) : (
          <p className={`${look}-empty`}>{labels.empty}</p>
        )}
        {chosen && (
          <footer className={`${look}-foot`}>
            <span>{labels.sentence(chosen.item.id, chosen.progress.name)}</span>
            {action && (
              <button className={`${look}-button`} type="button" onClick={() => onAction?.(chosen.item)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 6l6 6-6 6" />
                </svg>
                <span>{action}</span>
              </button>
            )}
          </footer>
        )}
        {chosen && <News of={chosen} title={progress.title} labels={labels} />}
      </div>
    </section>
  );
}

/** The two labels of one item, for a page about this item. */
export function EverydayLabels({ look, payment, progress, item }: StatusLabelsProps & { look: string }) {
  return (
    <div className={`${look} ${look}-pair`}>
      <Label look={look} title={payment.title} state={findState(payment, item.payment)} />
      <Label look={look} title={progress.title} state={findState(progress, item.progress)} />
    </div>
  );
}

function Label({ look, title, state }: { look: string; title: string; state: Found }) {
  return (
    <span className={`${look}-label`} data-tone={state.tone}>
      <span className={`${look}-icon`}>
        <Sign state={state} />
      </span>
      <span className={`${look}-word`}>
        <span className="status-hidden">{title}: </span>
        {state.name}
      </span>
    </span>
  );
}
