import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentProps, CSSProperties, RefObject } from 'react';
import { Card } from './shared';
import type { Tags } from './shared';
import './pieces.css';

const CROSS = 'M2 2l8 8M10 2l-8 8';
const PLUS = 'M6 1v10M1 6h10';

type DrawingProps = ComponentProps<'div'> & { design: string; tags: Tags; box?: RefObject<HTMLDivElement | null> };

/** The card of a drawn design. `design` is the end of its class name. */
export function Drawing({ design, tags, box, ...rest }: DrawingProps) {
  return (
    <Card tags={tags}>
      <div {...rest} ref={box} className={`tags-drawing tags-${design}`} />
    </Card>
  );
}

/** Where you type. The button that creates a new tag stands inside it. */
export function Field({ tags, style }: { tags: Tags; style?: CSSProperties }) {
  const { fresh } = tags;
  return (
    <div className="tags-field" style={style}>
      <input {...tags.field} />
      {fresh && (
        <button
          type="button"
          className="tags-create"
          data-next={tags.next === fresh || undefined}
          onClick={() => {
            tags.add(fresh);
            tags.focusOn();
          }}
        >
          {tags.labels.create(fresh)}
        </button>
      )}
    </div>
  );
}

type ListProps = {
  tags: Tags;
  /** The tags that are on, those that can be added, or all of them in their own places. */
  show: 'on' | 'off' | 'all';
  /** Words in place of the tags while none is on. With `failed` they also stand before tags that were not saved. */
  empty?: boolean | 'failed';
  /** What a design works out for a tag. */
  styleOf?: (name: string) => CSSProperties;
};

export function List({ tags, show, empty, styleOf }: ListProps) {
  const { labels } = tags;
  const names = { on: tags.value, off: tags.rest, all: tags.tags }[show];
  return (
    <ul className="tags-list" role="list" data-show={show} aria-label={{ on: labels.on, off: labels.off, all: tags.title }[show]}>
      {empty && names.every((name) => empty === 'failed' && tags.markOf(name) === 'failed') && <li className="tags-none">{labels.empty}</li>}
      {names.map((name) => (
        <Tag key={name} tags={tags} name={name} style={styleOf?.(name)} />
      ))}
    </ul>
  );
}

type TagProps = { tags: Tags; name: string; style?: CSSProperties };

function Tag({ tags, name, style }: TagProps) {
  const { labels, typed, disabled } = tags;
  const [text, cut] = useCut();
  const on = tags.value.includes(name);
  const start = tags.matches.includes(name) ? name.toLowerCase().indexOf(typed.toLowerCase()) : -1;
  const end = start + typed.length;

  return (
    <li
      className="tags-tag"
      data-on={on || undefined}
      data-mark={tags.markOf(name)}
      data-new={(on && tags.added === name) || undefined}
      data-cut={cut ? name : undefined}
      tabIndex={cut && disabled ? 0 : undefined}
      style={style}
    >
      <span ref={text} className="tags-name" data-text={name}>
        {typed && start >= 0 ? (
          <>
            {name.slice(0, start)}
            <u>{name.slice(start, end)}</u>
            {name.slice(end)}
          </>
        ) : (
          name
        )}
      </span>
      {!disabled && (
        <button
          type="button"
          value={name}
          aria-label={on ? labels.remove(name) : labels.add(name)}
          onClick={() => {
            (on ? tags.remove : tags.add)(name);
            tags.focusOn(typed ? undefined : name);
          }}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d={on ? CROSS : PLUS} />
          </svg>
        </button>
      )}
    </li>
  );
}

/** Whether a name ends in dots. Then the whole name unfolds under the pointer and for the keys, and Escape folds it again. */
function useCut() {
  const ref = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false);
  const [shut, setShut] = useState(false);

  useEffect(() => {
    const text = ref.current;
    if (!text) return;
    const measure = () => setCut(text.scrollWidth > text.clientWidth || text.scrollHeight > text.clientHeight + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!cut) return;
    const tag = ref.current?.parentElement;
    const fold = (event: KeyboardEvent) => event.key === 'Escape' && tag?.matches(':hover, :focus-within') && setShut(true);
    const unfold = () => setShut(false);
    document.addEventListener('keydown', fold);
    tag?.addEventListener('pointerleave', unfold);
    tag?.addEventListener('focusout', unfold);
    return () => {
      document.removeEventListener('keydown', fold);
      tag?.removeEventListener('pointerleave', unfold);
      tag?.removeEventListener('focusout', unfold);
    };
  }, [cut]);

  return [ref, cut && !shut] as const;
}

export type Place = { line: number; left: number; top: number; width: number };

/** A server has no layout to measure. */
export const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** The width of a box and where the tags in it stand, for the shapes that CSS cannot work out by itself. */
export function useMeasure(tags: string[]) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(432);
  const [places, setPlaces] = useState<Place[]>([]);
  const names = tags.join('\n');

  useBeforePaint(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => {
      if (!element.clientWidth) return;
      const all = [...element.querySelectorAll<HTMLElement>('.tags-tag')];
      const tops = [...new Set(all.map((tag) => tag.offsetTop))];
      const found = all.map((tag) => ({ line: tops.indexOf(tag.offsetTop), left: tag.offsetLeft, top: tag.offsetTop, width: tag.offsetWidth }));
      setWidth(element.clientWidth);
      setPlaces((before) => (JSON.stringify(before) === JSON.stringify(found) ? before : found));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.querySelectorAll('.tags-tag').forEach((tag) => observer.observe(tag));
    return () => observer.disconnect();
  }, [names]);

  return { box, width, places };
}
