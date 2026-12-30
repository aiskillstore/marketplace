import { Fragment, memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FocusEvent, KeyboardEvent, MouseEvent, PointerEvent as Press, ReactNode, RefObject } from 'react';
import { byTime, clamp, clock, endOf, fill, isNow, monthAfter, moveEntry } from './data';
import type { CalendarLabels, Entry } from './data';
import { createPen } from './pen';
import type { DayArea, Drawing, EventArea, Measure, Pen, Zone } from './pen';
import { answerKeys, dayPress, drag, eventPress, Icon, kindClass, NameInput, Popover, stepsOf, tabStop, toHalf, useCalendar } from './shared';
import type { Calendar, CalendarProps, Step } from './shared';
import { box, round } from './shapes';
import type { Box, Point } from './shapes';
import './drawn.css';

type DrawnProps = CalendarProps & {
  /** Draws the month with the pen, and returns how high the drawing is. */
  draw: (pen: Pen) => number;
  /** The days of a week stand below each other. */
  isTurned?: boolean;
  /** The drawing waits until an event is let go, because every day would change its size under the mouse. */
  isStill?: boolean;
};

/** The narrowest drawing: a card of 720 pixels. The server draws this one. */
const NARROWEST = 664;

type Target = { spot: Point; outline?: string };

/** The card of the seven drawings: head, drawing, windows, and all that mouse and keys do. */
export function Drawn({ draw, isTurned = false, isStill = false, ...props }: DrawnProps) {
  const calendar = useCalendar({ ...props, view: 'month' });
  const { id, root, words, kinds, weekStart, selected, now, today, given, held, opened, listDay, isKnown, message } = calendar;
  const [firstHour, lastHour] = calendar.hours;
  const stage = useRef<HTMLDivElement>(null);
  const { width, measure } = useRuler(stage);
  const entries = isStill && given.some((entry) => entry.id === held) ? given : calendar.entries;

  const { pen, height } = useMemo(() => {
    const pen = createPen({ entries, kinds, words, now, selected, weekStart, hours: [firstHour, lastHour], width, measure });
    return { height: draw(pen), pen };
  }, [entries, kinds, words, now, selected, weekStart, firstHour, lastHour, width, measure, draw]);
  const { drawing } = pen;
  const stop = tabStop(calendar, [...drawing.events.map(({ entry, day }) => eventPress(day, entry)), ...drawing.counts.map(({ day, place }) => eventPress(day, undefined, place))]);

  /** The button the mouse is on, and the one the keys are on. */
  const [hovered, setHovered] = useState<string>();
  const [focused, setFocused] = useState<string>();
  /** Where the event would go that the mouse holds. */
  const [target, setTarget] = useState<Target>();
  const areaOf = (name?: string) => (name ? (drawing.events.find(({ entry, day }) => name === `${entry.id} ${day}`) ?? drawing.days.find(({ day }) => name === String(day))) : undefined);
  const nameOf = (node: EventTarget) => {
    const { event, press, date } = (node as HTMLElement).dataset;
    return event ? press : date;
  };

  const spotOf = ({ clientX, clientY }: { clientX: number; clientY: number }): Point => {
    const { left, top } = stage.current!.getBoundingClientRect();
    return [clientX - left, clientY - top];
  };
  const press = (event: MouseEvent<HTMLDivElement>) => {
    setHovered(undefined);
    const button = (event.target as HTMLElement).closest('button')?.dataset;
    const entry = calendar.entries.find(({ id }) => id === button?.event);
    if (entry) return calendar.edit(entry, Number(button?.on));
    if (button?.list) return calendar.openList(Number(button.list));
    const day = button?.date ? Number(button.date) : zoneAt(drawing.zones, spotOf(event))?.day;
    if (day === selected) calendar.openList(day);
    else if (day !== undefined) calendar.go(day);
  };

  /** Takes an event along, or draws a new one on empty room. The days stay where they lay at the start, so nothing runs away from the mouse. */
  const grab = (event: Press<HTMLDivElement>) => {
    const button = (event.target as HTMLElement).closest('button')?.dataset;
    const { zones } = drawing;
    const begin = spotOf(event);
    const zone = zoneAt(zones, begin);
    const entry = calendar.entries.find(({ id }) => id === button?.event);
    if (event.button || button?.list || (!entry && (!zone || event.pointerType === 'touch'))) return;

    const day = zone?.day ?? Number(button?.on);
    let last = entry ?? calendar.createEntry({ first: day, last: day });
    const start = last;
    const look = (event: PointerEvent) => {
      const spot = spotOf(event);
      const over = zoneAt(zones, spot);
      if (over) last = entry ? moveOver(pen, entry, begin, spot, over, zone) : drawOver(pen, start, begin, spot, over, zone!);
      setTarget((old) => ({ spot, outline: entry && over ? outlineOf(over) : old?.outline }));
      return { entry: last };
    };
    setTarget(undefined);
    drag(calendar, event, look, !entry);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'z' && (event.metaKey || event.ctrlKey) && message?.undo && !(event.target instanceof HTMLInputElement)) {
      event.preventDefault();
      calendar.undo();
    } else answerKeys(calendar, event, true, isTurned);
  };
  const onFocus = ({ target }: FocusEvent<HTMLElement>) => {
    if (target.dataset.press) calendar.setCurrent(target.dataset.press);
    setFocused(target.matches(':focus-visible') ? nameOf(target) : undefined);
  };

  const [mouse, keys] = [areaOf(hovered), areaOf(focused)];
  const inHand = calendar.entries.find((entry) => entry.id === held);
  const told = inHand || opened || listDay !== undefined ? undefined : (mouse ?? keys);
  return (
    <section ref={root} className={`cal cal-drawing${held ? ' is-dragging' : ''}`} aria-labelledby={id} onKeyDown={onKeyDown} onFocus={onFocus} onBlur={() => setFocused(undefined)}>
      <div className="cal-card" style={isKnown ? undefined : { visibility: 'hidden' }}>
        <Head calendar={calendar} width={width} measure={measure} />
        <div
          ref={stage}
          className="cal-stage"
          style={{ height }}
          onClick={press}
          onPointerDown={grab}
          onPointerOver={({ target, pointerType }) => setHovered(pointerType === 'touch' ? undefined : nameOf(target))}
          onPointerLeave={() => setHovered(undefined)}
        >
          <Picture drawing={drawing} selected={selected} today={today} words={words} entries={entries} stop={stop} held={held} />
          <svg className="cal-shapes" aria-hidden="true">
            {mouse && !inHand && <path className="cal-mark is-mouse" d={mouse.outline} />}
            {keys && <path className="cal-mark is-ground" d={keys.outline} />}
            {keys && <path className="cal-mark" d={keys.outline} />}
            {inHand && target?.outline && <path className="cal-mark is-target" d={target.outline} />}
          </svg>
          <Notes drawing={drawing} stop={stop} />
          {told && <AreaTip area={told} isNow={!mouse} pen={pen} />}
          {inHand && target && (
            <Tip x={target.spot[0]} top={target.spot[1] - 8} bottom={target.spot[1] + 20} isNow>
              <b>{inHand.label}</b>
              <span>{words.list(words.days(inHand), words.time(inHand))}</span>
            </Tip>
          )}
        </div>
        <ol className="cal-hidden" aria-label={words.month(selected)}>
          {entries
            .filter((entry) => entry.last >= pen.weeks[0]! && entry.first < pen.weeks.at(-1)! + 7)
            .sort((a, b) => a.first - b.first || byTime(a, b))
            .map((entry) => (
              <li key={entry.id}>{words.said(entry, entry.first)}</li>
            ))}
        </ol>
        {opened && <EventWindow key={opened.id} calendar={calendar} entry={opened} />}
        {!opened && listDay !== undefined && <DayWindow key={listDay} calendar={calendar} day={listDay} pen={pen} />}
        <Toast calendar={calendar} />
      </div>
    </section>
  );
}

/** How wide the drawing is, and how wide words are in it. A server knows neither, so it draws the narrowest one and guesses. */
function useRuler(stage: RefObject<HTMLDivElement | null>) {
  const [ruler, setRuler] = useState<{ width: number; measure: Measure }>({ width: NARROWEST, measure: (text, size = 13) => text.length * size * 0.55 });
  useEffect(() => {
    const node = stage.current!;
    const paper = document.createElement('canvas').getContext('2d')!;
    let width = 0;
    const look = () => {
      const { fontFamily } = getComputedStyle(node);
      const measure: Measure = (text, size = 13, weight = 600) => {
        paper.font = `${weight} ${size}px ${fontFamily}`;
        // All digits are as wide as a 0
        return paper.measureText(text.replace(/\d/g, '0')).width;
      };
      setRuler({ width: Math.max(NARROWEST, width), measure });
    };
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a size, and the last one stays
      if (!node.clientWidth || node.clientWidth === width) return;
      width = node.clientWidth;
      look();
    });
    observer.observe(node);
    document.fonts.addEventListener('loadingdone', look);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', look);
    };
  }, [stage]);
  return ruler;
}

// ---------------------------------------------------------------- the mouse

const zoneAt = (zones: Zone[], spot: Point) =>
  zones.find(({ x, y, width, height, contains }) => (contains ? contains(spot) : spot[0] >= x && spot[0] < x + width && spot[1] >= y && spot[1] < y + height));
const outlineOf = ({ x, y, width, height, contains }: Zone) => (contains ? box({ x, y, width, height }, width / 2) : box({ x: x + 2, y: y + 2, width: width - 4, height: height - 4 }, 14));

/** The event over another day, and at the hour under the mouse where the drawing shows hours. Nothing is let go outside of them, so they do not stretch under the mouse. */
function moveOver({ open, shut }: Pen, entry: Entry, begin: Point, spot: Point, over: Zone, zone?: Zone): Entry {
  const moved = moveEntry(entry, zone ? over.day - zone.day : 0);
  if (!over.hourAt || entry.from === undefined) return moved;
  const length = endOf(entry) - entry.from;
  const grip = zone?.hourAt ? zone.hourAt(begin) - entry.from : length / 2;
  const from = clamp(open, toHalf(over.hourAt(spot) - grip), shut - (length || 0.5));
  return { ...moved, from, to: entry.to && from + length };
}

/** A new event from where the mouse began to where it is: over hours, over days, or as long as the way. */
function drawOver({ open, shut, freeOn }: Pen, entry: Entry, begin: Point, spot: Point, over: Zone, zone: Zone): Entry {
  if (zone.hourAt) {
    const start = Math.max(open, toHalf(zone.hourAt(begin) - 0.24));
    const end = toHalf(Math.min(shut, zone.hourAt(spot)));
    const from = Math.min(start, end);
    return { ...entry, from, to: Math.max(start, end, from + 0.5) };
  }
  if (over.day !== zone.day) return { ...entry, first: Math.min(over.day, zone.day), last: Math.max(over.day, zone.day) };
  if (!zone.perHour) return entry;
  const [from, end] = freeOn(zone.day, 0.5) ?? [open, open + 2];
  const length = toHalf(Math.hypot(spot[0] - begin[0], spot[1] - begin[1]) / zone.perHour);
  return { ...entry, from, to: Math.min(end, from + Math.max(0.5, length)) };
}

// ---------------------------------------------------------------- the drawing

const placed = ({ x, y, width, height }: Box): CSSProperties => ({ left: round(x), top: round(y), width: round(width), height: round(height) });

type PictureProps = Pick<Calendar, 'selected' | 'today' | 'words' | 'entries'> & { drawing: Drawing; stop?: string; held?: string };
const Picture = memo(function Picture({ drawing, stop, held, ...calendar }: PictureProps) {
  const id = useId();
  return (
    <>
      <svg className="cal-shapes" style={{ '--lift': `url(#${id}lift)` } as CSSProperties} aria-hidden="true">
        {/* An SVG filter, because Safari leaves out what CSS does to a part of a drawing */}
        <filter id={`${id}lift`} x="-20%" y="-20%" width="140%" height="140%" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feDropShadow className="cal-shade" dx="0" dy="1" stdDeviation="5" />
        </filter>
        {drawing.layers.map(({ name, clip, shapes }) => (
          <Fragment key={name}>
            {clip && (
              <clipPath id={`${id} ${name}`.replaceAll(' ', '-')}>
                <path d={clip} />
              </clipPath>
            )}
            <g clipPath={clip && `url(#${`${id} ${name}`.replaceAll(' ', '-')})`}>
              {shapes.map(({ name, path, className, event }) => (
                <path key={name} d={path} className={`cal-shape ${className}${event && event === held ? ' is-lifted' : ''}`} />
              ))}
            </g>
          </Fragment>
        ))}
      </svg>
      {drawing.days.map(({ day, radius, isRaised, taken, ...area }) => (
        <button key={day} type="button" className={`cal-area${isRaised ? ' is-raised' : ''}`} style={{ ...placed(area), borderRadius: radius }} {...dayPress(calendar, day, taken)} />
      ))}
      {drawing.events.map(({ entry, day, radius, clip, ...area }) => {
        const press = eventPress(day, entry);
        const name = press['data-press'];
        return (
          <button
            key={name}
            type="button"
            className="cal-area is-event"
            style={{ ...placed(area), ...(clip ? { clipPath: `path('${clip}')` } : { borderRadius: radius }) }}
            {...press}
            tabIndex={name === stop ? 0 : -1}
            aria-label={calendar.words.said(entry, day)}
          />
        );
      })}
    </>
  );
});

/** All words. The buttons below them say the same to a screen reader. */
const Notes = memo(function Notes({ drawing, stop }: { drawing: Drawing; stop?: string }) {
  return (
    <>
      <div className="cal-notes" aria-hidden="true">
        {drawing.notes.map(({ className, content, pad, ...place }, i) => (
          <div key={i} className={`cal-note ${className}`} style={{ ...placed(place), paddingInline: pad }}>
            {content}
          </div>
        ))}
      </div>
      {drawing.counts.map(({ day, place, text, ...box }) => {
        const press = eventPress(day, undefined, place);
        const name = press['data-press'];
        return (
          <button key={name} type="button" className="cal-count" style={placed(box)} {...press} tabIndex={name === stop ? 0 : -1}>
            {text}
          </button>
        );
      })}
    </>
  );
});

// ---------------------------------------------------------------- what floats over it

type TipProps = { x: number; top: number; bottom: number; isNow: boolean; children: ReactNode };
/** A short note above a spot, or below it where the card ends. */
function Tip({ x, top, bottom, isNow, children }: TipProps) {
  const place = (node: HTMLDivElement | null) => {
    const stage = node?.parentElement;
    const card = stage?.parentElement;
    if (!node || !card) return;
    const { offsetWidth, offsetHeight } = node;
    const y = top - offsetHeight - 8;
    node.style.left = `${clamp(6 - stage.offsetLeft, x - offsetWidth / 2, card.offsetWidth - stage.offsetLeft - offsetWidth - 8)}px`;
    node.style.top = `${y + stage.offsetTop > -40 ? y : bottom + 8}px`;
  };
  return (
    <div className={`cal-tip${isNow ? ' is-now' : ''}`} ref={place} aria-hidden="true">
      {children}
    </div>
  );
}

/** The whole name, kind and time of an event. A day tells what is on, where its events are too small to be pressed. */
function AreaTip({ area, isNow, pen }: { area: DayArea | EventArea; isNow: boolean; pen: Pen }) {
  const { words, labels, drawing, kind, asideOn, workOn, closedOn } = pen;
  const { day, x, y, width, height } = area;
  const isEvent = 'entry' in area;
  if (!isEvent && drawing.events.some((one) => one.day === day)) return null;
  const all = [...asideOn(day), ...workOn(day)].sort(byTime);
  const closed = closedOn(day);
  const place = isEvent && height > 90 ? { x: area.spot[0], top: area.spot[1] - 24, bottom: area.spot[1] + 24 } : { x: x + width / 2, top: y, bottom: y + height };
  return (
    <Tip {...place} isNow={isNow}>
      {isEvent ? (
        <>
          <b>{area.entry.label}</b>
          <span>{words.facts(area.entry, day)}</span>
        </>
      ) : (
        <>
          <b>{words.dayName(day)}</b>
          {closed && <span>{closed.label}</span>}
          {all.slice(0, 6).map((entry) => (
            <span key={entry.id}>
              <i className={`cal-dot ${kind(entry)}`} />
              {entry.from !== undefined && `${clock(entry.from)} `}
              {entry.label}
            </span>
          ))}
          {all.length > 6 && <span>{fill(labels.more, { count: all.length - 6 })}</span>}
          {!all.length && !closed && <span>{labels.empty}</span>}
        </>
      )}
    </Tip>
  );
}

/** What has just happened, with a way back. After nine seconds it goes, but not under the mouse or while the keys are in it. */
function Toast({ calendar }: { calendar: Calendar }) {
  const { message, setMessage, undo, words } = calendar;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!message) return;
    const quiet = () => {
      if (box.current?.matches(':hover, :focus-within')) timer = setTimeout(quiet, 3000);
      else setMessage(undefined);
    };
    let timer = setTimeout(quiet, 9000);
    return () => clearTimeout(timer);
  }, [message, setMessage]);
  return (
    <div role="status">
      {message && (
        <div ref={box} className={message.undo ? 'cal-toast' : 'cal-hidden'}>
          <p>{message.text}</p>
          {message.undo && (
            <button type="button" onClick={undo}>
              {words.labels.undo}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- head and windows

function Head({ calendar, width, measure }: { calendar: Calendar; width: number; measure: Measure }) {
  const { id, kinds, words, selected, now, go, pageAway, add } = calendar;
  const { labels } = words;
  const time = now && `${words.longDay(now.day)}, ${clock(now.hour)}`;
  // Two rows when one is not wide enough for the longest month, so it does not jump from month to month
  const longest = Math.max(...Array.from({ length: 12 }, (_, i) => measure(words.month(monthAfter(selected, i)), 28, 700)));
  const legend = kinds.reduce((all, { label }) => all + measure(label, 14, 500) + 37, 0);
  const needed = longest + measure(time ?? '', 15, 400) + legend + measure(labels.newEvent, 15) + 158;
  return (
    <div className={`cal-head${width < 900 || needed > width ? ' has-rows' : ''}`}>
      <h3 id={id} aria-live="polite">
        {words.month(selected)}
      </h3>
      <div className="cal-turn">
        <button type="button" aria-label={labels.previousMonth} onClick={() => go(pageAway(-1))}>
          <Icon name="left" />
        </button>
        <button type="button" aria-label={labels.nextMonth} onClick={() => go(pageAway(1))}>
          <Icon name="right" />
        </button>
      </div>
      {now && now.day !== selected ? (
        <button type="button" className="cal-today" onClick={() => go(now.day, true)}>
          {labels.today}
        </button>
      ) : (
        <span className="cal-time">{time}</span>
      )}
      <ul className="cal-legend">
        {kinds.map((kind) => (
          <li key={kind.id}>
            <i className={`cal-dot ${kindClass(kinds, { kind: kind.id })}`} />
            {kind.label}
          </li>
        ))}
      </ul>
      <button type="button" className="cal-main" onClick={() => add(selected)}>
        {labels.newEvent}
      </button>
    </div>
  );
}

function EventWindow({ calendar, entry }: { calendar: Calendar; entry: Entry }) {
  const { id, kinds, words, now, entries, isFresh, change, setAllDay, remove, close } = calendar;
  const { labels } = words;
  const [day, ...rest] = stepsOf(calendar);
  const state = isNow(entry, entry.first, now) ? words.when(entry, entry.first) : words.overOn(entry, entry.first);
  return (
    <Popover calendar={calendar} className="cal-pop" rise={12} label={entry.label}>
      <div className="cal-pop-head">
        <label>
          <span className="cal-hidden">{labels.name}</span>
          <NameInput calendar={calendar} />
        </label>
        <Cross label={labels.close} onClick={() => close(!isFresh)} />
      </div>
      {!entry.closed && (
        <div className="cal-kinds" role="radiogroup" aria-label={labels.kind}>
          {kinds.map((kind) => (
            <label key={kind.id} className={kindClass(kinds, { kind: kind.id })}>
              <input type="radio" name={`${id}kind`} checked={entry.kind === kind.id} onChange={() => change({ kind: kind.id })} />
              <span>{kind.label}</span>
            </label>
          ))}
        </div>
      )}
      <div className="cal-when">
        <Stepper {...day!} labels={labels} />
        <label className="cal-switch">
          {labels.allDay}
          <input type="checkbox" role="switch" checked={entry.from === undefined} onChange={({ target }) => setAllDay(target.checked)} />
          <i />
        </label>
        {rest.map((step) => (
          <Stepper key={step.label} {...step} labels={labels} />
        ))}
      </div>
      <p>{words.list(state, words.meeting(entry, entries))}</p>
      <div className="cal-pop-foot">
        <button type="button" onClick={() => remove(entry)}>
          {labels.remove}
        </button>
        <button type="button" className="cal-main" onClick={() => close()}>
          {labels.done}
        </button>
      </div>
    </Popover>
  );
}

const Stepper = ({ label, value, earlier, later, labels }: Step & { labels: CalendarLabels }) => (
  <div className="cal-stepper" role="group" aria-label={label}>
    <span>{label}</span>
    <button type="button" aria-label={`${label}, ${labels.earlier}`} aria-disabled={!earlier} onClick={earlier}>
      <Icon name="left" />
    </button>
    <output>{value}</output>
    <button type="button" aria-label={`${label}, ${labels.later}`} aria-disabled={!later} onClick={later}>
      <Icon name="right" />
    </button>
  </div>
);
const Cross = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" className="cal-cross" aria-label={label} onClick={onClick}>
    <Icon name="close" />
  </button>
);

function DayWindow({ calendar, day, pen }: { calendar: Calendar; day: number; pen: Pen }) {
  const { kinds, words, close, edit, add } = calendar;
  const { asideOn, workOn, closedOn, takenText } = pen;
  const { labels } = words;
  const all = [...asideOn(day), ...workOn(day)].sort(byTime);
  return (
    <Popover calendar={calendar} className="cal-pop" rise={12} first="li button, .cal-main" label={words.dayName(day)}>
      <div className="cal-pop-head">
        <h4>
          {words.longDay(day)}
          <span>{closedOn(day)?.label ?? takenText(day)}</span>
        </h4>
        <Cross label={labels.close} onClick={() => close()} />
      </div>
      <ul className="cal-list">
        {all.map((entry) => (
          <li key={entry.id}>
            <button type="button" onClick={() => edit(entry, day)}>
              <i className={`cal-dot ${kindClass(kinds, entry)}`} />
              <b>{entry.label}</b>
              <span>{words.list(words.kindOf(entry), entry.last > entry.first ? words.days(entry) : words.when(entry, day), words.overOn(entry, day))}</span>
            </button>
          </li>
        ))}
        {!all.length && <li>{labels.empty}</li>}
      </ul>
      <button type="button" className="cal-main" onClick={() => add(day)}>
        {labels.newEvent}
      </button>
    </Popover>
  );
}
