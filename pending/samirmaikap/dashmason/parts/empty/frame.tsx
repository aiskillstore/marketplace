import type { CSSProperties, ReactNode } from 'react';
import type { Empty } from './shared';
import './frame.css';

/** The card: heading, filters, and the place that holds either your list or the drawing. */
export function EmptyFrame({ look, empty, style, children }: { look: string; empty: Empty; style?: CSSProperties; children: ReactNode }) {
  const { title, note, filters } = empty.props;
  return (
    <section className={`empty empty-${look}`} aria-label={title} style={style}>
      <div className={title ? 'empty-card' : undefined}>
        {(title || filters) && (
          <header className="empty-head">
            {title && <h3>{title}</h3>}
            {note && <p>{note}</p>}
            {filters && <div className="empty-filters">{filters}</div>}
          </header>
        )}
        <div className="empty-place">
          {empty.isEmpty && (
            <div className="empty-scene" data-new={empty.hadList || undefined}>
              {children}
            </div>
          )}
          <div className="empty-list" role="group" aria-label={empty.listName} tabIndex={-1} ref={empty.list} hidden={empty.isEmpty}>
            {empty.props.children}
          </div>
        </div>
        <p className="empty-spoken" role="status">
          {empty.spoken}
        </p>
      </div>
    </section>
  );
}
