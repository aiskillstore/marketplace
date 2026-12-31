import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import './shared.css';

export type TagItem = {
  /** The name of the tag. It is also its value, so every name is there once. */
  label: string;
};

export type TagsProps = {
  title: string;
  /** Words at the top right, such as the order that these tags belong to. */
  note?: string;
  /** The tags to choose from, in the order they are shown. */
  items: TagItem[];
  /** The names of the tags that are on, in the order they were added. */
  value?: string[];
  defaultValue?: string[];
  onChange?: (value: string[]) => void;
  /** The tags are sent under this name in a form, one entry for each tag. */
  name?: string;
  /** A form is not sent before one tag is on. */
  required?: boolean;
  disabled?: boolean;
  /** Stands in the line under the tags while there is nothing else to say. */
  hint?: string;
  /** Tags that are on but could not be saved. */
  failed?: string[];
  onRetry?: (tags: string[]) => void;
  labels?: Partial<Labels>;
};

/** Every word the part adds to yours. */
const LABELS = {
  field: 'Add a tag',
  locked: 'Tags are locked',
  on: 'Tags that are on',
  off: 'Suggestions',
  empty: 'No tags yet',
  add: (tag: string) => `Add ${tag}`,
  remove: (tag: string) => `Take off ${tag}`,
  create: (tag: string) => `Create “${tag}”`,
  count: (tags: number) => (tags ? `${tags} ${tags === 1 ? 'tag' : 'tags'} on` : 'Press a tag to add it'),
  added: (tag: string, tags: number) => `${tag} added, ${tags} on`,
  removed: (tag: string, tags: number) => `${tag} taken off, ${tags || 'none'} on`,
  already: (tag: string) => `${tag} is already on`,
  enterAdds: (tag: string) => `Enter adds ${tag}`,
  enterCreates: 'No tag has this name yet. Enter creates it',
  required: 'Add at least one tag',
  failed: (tags: string[]) => (tags.length === 1 ? `${tags[0]} was not saved.` : `${tags.length} tags were not saved.`),
  retry: 'Try again',
  saved: (tags: string[], count: number) => `${tags.join(', ')} saved, ${count} on`,
};
export type Labels = typeof LABELS;

export type Mark = 'failed' | 'here' | 'quiet';

/** A tag made while typing. It stands behind the tag that was the last one on at that moment. */
type Made = { label: string; after: string | undefined };

/** What the thirteen designs have in common: which tags are on, the typing, the keys and the line under the tags. */
export function useTags({ items, value: given, defaultValue = [], onChange, required = false, disabled = false, hint, failed = [], onRetry, ...props }: TagsProps) {
  const id = useId();
  const card = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const goTo = useRef<string>(undefined);
  const [own, setOwn] = useState(defaultValue);
  const [made, setMade] = useState<Made[]>([]);
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(-1);
  const [notice, setNotice] = useState('');
  const [added, setAdded] = useState<string>();

  const labels: Labels = { ...LABELS, ...props.labels };
  const value = given ?? own;
  const names = items.map(({ label }) => label);
  const all = made
    .filter(({ label }) => !names.includes(label))
    .reduce((list, { label, after }) => list.toSpliced(list.indexOf(after ?? '') + 1, 0, label), names);
  const strangers = value.filter((tag) => !all.includes(tag));
  const tags = [...strangers, ...all];

  const typed = query.trim();
  const known = tags.find((tag) => tag.toLowerCase() === typed.toLowerCase());
  const matches = tags.filter((tag) => !value.includes(tag) && tag.toLowerCase().includes(typed.toLowerCase()));
  const fresh = typed && !known ? typed : undefined;
  const options = fresh ? [...matches, fresh] : matches;
  const next = options[at];
  const already = known && value.includes(known) ? known : undefined;
  const lost = value.filter((tag) => failed.includes(tag));

  const change = (tags: string[], text: string) => {
    setOwn(tags);
    onChange?.(tags);
    setNotice(text);
    setAt(-1);
  };
  const add = (tag: string | undefined) => {
    if (!tag) return;
    if (!tags.includes(tag)) setMade([...made, { label: tag, after: tags.findLast((one) => value.includes(one)) }]);
    change([...value, tag], labels.added(tag, value.length + 1));
    setQuery('');
    setAdded(tag);
  };
  const remove = (tag: string) => change(value.filter((one) => one !== tag), labels.removed(tag, value.length - 1));

  // The browser stops the form and shows these words at the field
  useEffect(() => field.current?.setCustomValidity(required && !value.length ? labels.required : ''));

  // The button that was pressed may stand elsewhere now
  useEffect(() => {
    if (goTo.current === undefined) return;
    const buttons = [...(card.current?.querySelectorAll<HTMLButtonElement>('button[value]') ?? [])];
    (buttons.find((button) => button.value === goTo.current) ?? field.current)?.focus();
    goTo.current = undefined;
  });

  const say = () => {
    if (disabled) return hint ?? labels.count(value.length);
    if (already) return labels.already(already);
    if (next) return next === fresh ? labels.enterCreates : labels.enterAdds(next);
    return notice || (hint ?? labels.count(value.length));
  };

  return {
    id,
    card,
    title: props.title,
    note: props.note,
    name: props.name,
    labels,
    disabled,
    value,
    /** The tag that was added last. */
    added,
    /** Every tag in its own place. Only the ones that are on while nothing can be changed. */
    tags: disabled ? tags.filter((tag) => value.includes(tag)) : tags,
    /** The tags that can be added. */
    rest: disabled ? [] : tags.filter((tag) => !value.includes(tag)),
    typed,
    /** Why a tag looks different: it was not saved, Enter adds it or it is on already, or it does not match the typing. */
    markOf: (tag: string): Mark | undefined => {
      if (lost.includes(tag) && !disabled) return 'failed';
      if (tag === next || tag === already) return 'here';
      return value.includes(tag) || matches.includes(tag) ? undefined : 'quiet';
    },
    /** The tags that match the typing and can be added. */
    matches,
    /** The new name that Enter or a press would create. */
    fresh,
    /** The tag, or the new name, that Enter adds. */
    next,
    failed: lost,
    message: say(),
    add,
    remove,
    /** Where the keys go after a press: to the button of this tag, or without one back to the field. */
    focusOn: (tag = '') => {
      goTo.current = tag;
    },
    retry:
      onRetry &&
      (() => {
        setNotice(labels.saved(lost, value.length));
        field.current?.focus();
        onRetry(lost);
      }),
    field: {
      ref: field,
      value: query,
      disabled,
      placeholder: disabled ? labels.locked : labels.field,
      autoComplete: 'off',
      spellCheck: false,
      'aria-label': labels.field,
      'aria-describedby': `${id}-line`,
      onChange: ({ target }: { target: HTMLInputElement }) => {
        setQuery(target.value);
        setAt(target.value.trim() ? 0 : -1);
        setNotice('');
      },
      onKeyDown: (event: KeyboardEvent) => {
        if (event.nativeEvent.isComposing) return;
        const last = value.at(-1);
        if (event.key === 'Enter') {
          event.preventDefault();
          add(next);
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          if (options.length) setAt(event.key === 'ArrowDown' ? (at + 1) % options.length : (at < 1 ? options.length : at) - 1);
        } else if (event.key === 'Backspace' && !query && !event.repeat && last) {
          remove(last);
        } else if (event.key === 'Escape' && (query || at >= 0)) {
          event.stopPropagation();
          setQuery('');
          setAt(-1);
        }
      },
    },
  };
}
export type Tags = ReturnType<typeof useTags>;

/** The card round every design: heading, the drawing as `children`, and the line that says what just happened. */
export function Card({ tags, children }: { tags: Tags; children: ReactNode }) {
  const { id, labels, failed, retry } = tags;
  return (
    <section ref={tags.card} className="tags-card" aria-labelledby={id} data-disabled={tags.disabled || undefined}>
      <header className="tags-head">
        <h3 id={id}>{tags.title}</h3>
        {tags.note && <p>{tags.note}</p>}
      </header>
      {children}
      <p className="tags-line" id={`${id}-line`} role="status">
        {failed.length > 0 && !tags.disabled ? (
          <>
            <strong>{labels.failed(failed)}</strong>{' '}
            {retry && (
              <button type="button" onClick={retry}>
                {labels.retry}
              </button>
            )}
          </>
        ) : (
          tags.message
        )}
      </p>
      {tags.name && tags.value.map((tag) => <input key={tag} type="hidden" name={tags.name} value={tag} disabled={tags.disabled} />)}
    </section>
  );
}

export const Icon = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);
