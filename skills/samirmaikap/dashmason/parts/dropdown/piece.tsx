import { useState } from 'react';
import type { CSSProperties } from 'react';
import { useBeforePaint, useDropdown } from './shared';
import type { DropdownProps } from './shared';
import { lines } from './shapes';
import type { Spot, Way } from './shapes';
import './piece.css';

/** As large as it goes, then on two lines, then with dots and the whole name in its title. Never under 16 px. The name of the field, and a single word, may go down to 13 before they break. */
function fit(texts: [HTMLElement, number][]) {
  for (const [text, room] of texts) {
    text.style.fontSize = text.title = '';
    text.toggleAttribute('data-two', false);
    text.style.setProperty('--room', `${room}px`);
  }
  for (const [text, room, full] of texts.map(([one, wide]) => [one, wide, one.offsetWidth] as const)) {
    if (full <= room) continue;
    const size = parseFloat(getComputedStyle(text).fontSize);
    text.style.fontSize = `${Math.max(text.matches('.dropdown-piece-name') || !/\s/.test(text.textContent!) ? 13 : 16, Math.floor((size * room) / full))}px`;
    text.toggleAttribute('data-two', text.offsetWidth > room);
    if (text.scrollHeight > text.offsetHeight + 1) text.title = text.textContent ?? '';
  }
}

/** The field and its open list are one drawing. A design only says how its shapes run. */
export function DropdownPiece({ way, ...props }: DropdownProps & { way: Way }) {
  // These lists have no search line, so letters and Home and End stay theirs
  const dropdown = useDropdown({ ...props, search: undefined });
  const { id, root, items, chosen, open, error } = dropdown;
  const names = [dropdown.label, ...items.map((item) => item.label)];
  const [size, setSize] = useState({ width: 432, words: names.map((name) => name.length * 9), most: 680, measured: false });
  const spot: Spot = { width: size.width, words: size.words, open, wrong: error !== undefined, pick: chosen + 1, count: items.length };
  const place = way.place?.(spot) ?? lines(way, spot);
  const { closed, middle = closed / 2, start = () => 20 } = way;
  const room = (part: number) => way.room?.(part, spot, place) ?? spot.width - start(part, spot) - (part ? 20 : 48);
  const isLong = open && place.high > size.most;
  const written = names.join('\n');

  useBeforePaint(() => {
    const element = root.current!;
    const measure = () => {
      const texts = [...element.querySelectorAll<HTMLElement>('.dropdown-piece-name, .dropdown-piece-word')];
      const before = texts.map((text) => [text.style.fontSize, text.hasAttribute('data-two')] as const);
      for (const text of texts) {
        text.style.fontSize = '';
        text.toggleAttribute('data-two', false);
      }
      const words = texts.map((text) => Math.ceil(text.offsetWidth));
      texts.forEach((text, index) => {
        text.style.fontSize = before[index]![0];
        text.toggleAttribute('data-two', before[index]![1]);
      });
      const next = { width: element.offsetWidth, words, most: Math.max(320, Math.min(680, window.innerHeight - 40)), measured: true };
      setSize((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next));
    };
    measure();
    void document.fonts.ready.then(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [open, written]);

  useBeforePaint(() => {
    if (!size.measured) return;
    const text = (what: string) => [...root.current!.querySelectorAll<HTMLElement>(what)];
    fit([
      ...text('.dropdown-piece-name').map((name): [HTMLElement, number] => [name, way.nameRoom?.(spot) ?? room(0)]),
      ...text('.dropdown-piece-value').map((value): [HTMLElement, number] => [value, room(0)]),
      ...text('.dropdown-piece-word').map((word, index): [HTMLElement, number] => [word, room(index + 1)]),
    ]);
  }, [open, written, chosen, dropdown.text, spot.wrong, size]);

  const drawPart = (part: number) => {
    const isShut = !part && !open;
    const [left, top, right, bottom] = (part && way.ring?.(part, spot)) || [7, 5, 7, 5];
    const wide = isShut ? spot.width : place.w[part]!;
    const high = isShut ? closed : place.h[part]!;
    return {
      style: {
        '--x': `${isShut ? 0 : place.x[part]}px`,
        '--y': `${isShut ? 0 : place.y[part]}px`,
        '--w': size.measured ? `${wide}px` : '100%',
        '--h': `${high}px`,
        '--start': `${start(part, spot)}px`,
        '--ring': `${top}px ${right}px ${bottom}px ${left}px`,
        zIndex: way.layer?.(part, spot) ?? part,
      } as CSSProperties,
      // Until it is measured the drawing is stretched to its place
      shape: (
        <svg className="dropdown-piece-shape" aria-hidden="true" viewBox={size.measured ? undefined : `0 0 ${wide} ${high}`} preserveAspectRatio="none">
          {way.draw(part, spot, place).map((path, index) => (
            <path key={index} d={path} />
          ))}
        </svg>
      ),
    };
  };
  const field = drawPart(0);

  return (
    <div className={`dropdown-piece ${way.look}`} style={{ '--closed': `${closed}px`, '--high': `${open ? Math.min(place.high, isLong ? size.most : Infinity) : closed}px`, '--middle': `${middle}px` } as CSSProperties}>
      <div ref={root} className="dropdown-piece-seat" data-open={open || undefined} data-none={chosen < 0 || undefined} data-long={isLong || undefined} {...dropdown.events}>
        <i className="dropdown-piece-ground" data-list="" />
        <div className="dropdown-piece-object">
          <button {...dropdown.field} className="dropdown-piece-part dropdown-piece-field" data-state={props.disabled ? 'off' : open ? 'open' : error ? 'wrong' : chosen < 0 ? 'none' : 'chosen'} style={field.style} onClick={dropdown.toggle}>
            {field.shape}
            <span className="dropdown-piece-name" id={`${id}label`}>
              {dropdown.label}
            </span>
            <span className="dropdown-piece-value" id={`${id}value`}>
              {dropdown.text}
            </span>
            <svg className="dropdown-piece-arrow" viewBox="0 0 16 16" aria-hidden="true">
              <polyline points="3 5.5 8 10.5 13 5.5" />
            </svg>
          </button>
          {open && (
            <ul {...dropdown.list}>
              {items.map((item, index) => {
                const { style, shape } = drawPart(index + 1);
                return (
                  <li key={item.value} {...dropdown.option(index)} className="dropdown-piece-part" data-state={index === chosen ? 'chosen' : 'open'} style={style}>
                    {shape}
                    <span className="dropdown-piece-word">{item.label}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {dropdown.native}
      </div>
      {dropdown.message && (
        <p className="dropdown-piece-say" id={`${id}say`} role={error ? 'alert' : undefined} data-wrong={error ? '' : undefined}>
          {dropdown.message}
        </p>
      )}
    </div>
  );
}
