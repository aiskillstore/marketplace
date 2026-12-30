import type { CSSProperties } from 'react';
import { Card, Icon, useTags } from './shared';
import type { TagsProps } from './shared';
import './everyday.css';

const PLUS = 'M5 12h14M12 5v14';
const TICK = 'M5 12.5l4.5 4.5L19 7.5';
const CROSS = 'M7 7l10 10M17 7L7 17';
const MISTAKE = 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0';

/** The markup of Soft, Sheet and Two-tone. They differ only in their styles, `look` is the class name. */
export function EverydayTags({ look, ...props }: TagsProps & { look: string }) {
  const tags = useTags(props);
  const { labels, value, disabled } = tags;
  const options = tags.fresh ? [...tags.matches, tags.fresh] : tags.matches;

  return (
    <Card tags={tags}>
      <div className={`tags-everyday ${look}`}>
        <div className="tags-box" data-full={value.length > 0 || undefined} onClick={() => tags.field.ref.current?.focus()}>
          <span className="tags-box-name" aria-hidden="true">
            <span>{labels.on}</span>
            <b>{value.length}</b>
          </span>
          <ul role="list" aria-label={labels.on}>
            {value.map((tag) => {
              const failed = tags.markOf(tag) === 'failed';
              return (
                <li key={tag} className="tags-chip" data-failed={failed || undefined}>
                  <i aria-hidden="true">
                    <Icon path={failed ? MISTAKE : TICK} />
                  </i>
                  <span>{tag}</span>
                  {!disabled && (
                    <button type="button" aria-label={labels.remove(tag)} onClick={() => tags.remove(tag)}>
                      <Icon path={CROSS} />
                    </button>
                  )}
                </li>
              );
            })}
            <li className="tags-new">
              <i aria-hidden="true">
                <Icon path={PLUS} />
              </i>
              <input {...tags.field} style={{ '--letters': tags.field.placeholder.length } as CSSProperties} />
            </li>
          </ul>
        </div>
        {options.length > 0 && !disabled && (
          <div className="tags-options">
            <p aria-hidden="true">{labels.off}</p>
            <ul role="list" aria-label={labels.off}>
              {options.map((tag) => (
                <li key={tag}>
                  <button
                    type="button"
                    data-next={tag === tags.next || undefined}
                    onClick={() => {
                      tags.add(tag);
                      tags.focusOn();
                    }}
                  >
                    <i aria-hidden="true">
                      <Icon path={PLUS} />
                    </i>
                    <span>{tag === tags.fresh ? labels.create(tag) : tag}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}
