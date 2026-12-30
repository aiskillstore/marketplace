import { useRef } from 'react';
import type { CSSProperties, FocusEvent, PointerEvent as Press, ReactNode } from 'react';
import { clamp, clock, covers, dateOf, endOf, hoursOf, isNow, monthOf, onDay, placeInWeek, SEVEN, weeksOf } from './data';
import type { Entry } from './data';
import { answerKeys, dayPress, drag, eventPress, Icon, kindClass, NameInput, Popover, stepsOf, tabStop, toHalf, useCalendar } from './shared';
import type { Calendar, CalendarProps, EventPress } from './shared';
import './everyday.css';

/** Soft, Sheet and Two-tone are one calendar. `look` is the class that draws it. */

/** The height of an hour in pixels, as in everyday.css. */
const HOUR = 46;
/** So many rows fit into a day of a month. */
const ROWS = 4;

/** An event in the rows of a week: from one day to another, both counted from the first day of the week. */
type Bar = { entry: Entry; from: number; to: number; row: number };

/** Puts events that run beside each other into rows. What a day has no room for is counted. */
function toRows(entries: Entry[], first: number, room: number) {
  const bars: Bar[] = [];
  for (const entry of entries) {
    const from = Math.max(0, entry.first - first);
    const to = Math.min(6, entry.last - first);
    let row = 0;
    while (bars.some((bar) => bar.row === row && bar.from <= to && bar.to >= from)) row++;
    bars.push({ entry, from, to, row });
  }
  const barsOn = (place: number) => bars.filter(({ from, to }) => from <= place && to >= place);
  const full = SEVEN.filter((place) => barsOn(place).some(({ row }) => row >= room));
  const shown = bars.filter(({ from, to, row }) => row < room - 1 || (row < room && !full.some((place) => from <= place && to >= place)));
  const more = full.map((place) => ({ place, count: barsOn(place).filter(({ row }) => row >= room - 1).length }));
  return { shown, more, count: Math.max(0, ...shown.map(({ row }) => row + 1), more.length ? room : 0) };
}

/** A week of a month: what runs over days, then the hours, and at the bottom the series as one rail. */
function planWeek({ entries, inHand }: Calendar, first: number) {
  const inWeek = entries.filter((entry) => entry.first <= first + 6 && entry.last >= first);
  const series = entries.find((entry) => entry.series)?.series;
  const rail = SEVEN.map((place) => inWeek.find((entry) => series && entry.series === series && entry.first === first + place));
  const hasRail = rail.some(Boolean);
  const isTimed = ({ from }: Entry) => Number(from !== undefined);
  const others = inWeek
    .filter((entry) => !rail.includes(entry))
    .sort((a, b) => isTimed(a) - isTimed(b) || Number(b.id === inHand) - Number(a.id === inHand) || (a.from !== undefined ? a.from - b.from! : a.first - b.first || b.last - a.last));
  return { first, rail, hasRail, ...toRows(others, first, hasRail ? ROWS - 1 : ROWS) };
}

/** Events that start together stand side by side. One that starts later lies over the one before it, so both names can be read. */
function layOut(entries: Entry[]) {
  // Nothing is drawn shorter than this
  const endDrawn = (entry: Entry) => Math.max(endOf(entry), entry.from! + 0.6);
  const groups: { entry: Entry; lane: number }[][] = [];
  let end = -1;
  for (const entry of entries) {
    if (entry.from! >= end) groups.push([]);
    const group = groups.at(-1)!;
    let lane = 0;
    while (group.some((other) => other.lane === lane && endDrawn(other.entry) > entry.from!)) lane++;
    group.push({ entry, lane });
    end = Math.max(end, endDrawn(entry));
  }
  return groups.flatMap((group) => {
    const lanes = Math.max(...group.map(({ lane }) => lane)) + 1;
    return group.map(({ entry, lane }) => {
      const later = (other: Entry) => other.from! - entry.from!;
      const beside = group.filter((other) => other.entry !== entry && Math.abs(later(other.entry)) < 0.4).map((other) => other.lane);
      const right = beside.filter((other) => other > lane);
      const over = group.filter((other) => other.lane > lane && later(other.entry) >= 0.4).map((other) => later(other.entry));
      const x = beside.length ? lane / lanes : Math.min(0.5, lane / 4);
      return { entry, x, width: (right.length ? Math.min(...right) / lanes : 1) - x, length: endDrawn(entry) - entry.from!, free: Math.min(24, ...over) };
    });
  });
}

export function Everyday({ look, ...props }: CalendarProps & { look: string }) {
  const calendar = useCalendar(props);
  const { id, root, words, isKnown, entries, selected, today, view, setView, weekStart, held, opened, listDay, go, pageAway, add } = calendar;
  const { labels } = words;
  const isWeek = view === 'week';
  const firstDay = selected - placeInWeek(selected, weekStart);
  const weeks = isWeek ? [firstDay] : weeksOf(selected, weekStart);
  const isEmpty = !entries.some((entry) => entry.first < weeks.at(-1)! + 7 && entry.last >= weeks[0]!);

  const remember = ({ target }: FocusEvent<HTMLElement>) => target.dataset.press && calendar.setCurrent(target.dataset.press);
  return (
    <section ref={root} className={`cal cal-everyday ${look}${held ? ' is-dragging' : ''}`} aria-labelledby={id} onKeyDown={(event) => answerKeys(calendar, event, isWeek)} onFocus={remember}>
      <div className="cal-card" style={isKnown ? undefined : { visibility: 'hidden' }}>
        <header>
          <div className="cal-bar">
            <h3 id={id} aria-live="polite">
              {isWeek ? words.week(firstDay) : words.month(selected)}
            </h3>
            <div className="cal-pages">
              <button type="button" className="cal-button is-only" aria-label={isWeek ? labels.previousWeek : labels.previousMonth} onClick={() => go(pageAway(-1))}>
                <Round icon={<Icon name="left" />} />
              </button>
              <button type="button" className="cal-button is-word" onClick={() => go(today ?? selected)}>
                {labels.today}
              </button>
              <button type="button" className="cal-button is-only" aria-label={isWeek ? labels.nextWeek : labels.nextMonth} onClick={() => go(pageAway(1))}>
                <Round icon={<Icon name="right" />} />
              </button>
            </div>
          </div>
          <div className="cal-bar">
            <div className="cal-views" role="group" aria-label={labels.view}>
              {(['month', 'week'] as const).map((name) => (
                <button key={name} type="button" aria-pressed={view === name} onClick={() => setView(name)}>
                  {view === name && <Icon name="tick" />}
                  {labels[name]}
                </button>
              ))}
            </div>
            <Button icon="plus" isMain onClick={() => add(selected)}>
              {labels.newEvent}
            </Button>
          </div>
        </header>
        <div className="cal-grid">
          {isWeek ? <Week calendar={calendar} first={firstDay} /> : <Month calendar={calendar} weeks={weeks} />}
          {isEmpty && (
            <p className="cal-empty">
              <Round icon={<Icon name="calendar" />} />
              {labels.empty}
            </p>
          )}
        </div>
        <Foot calendar={calendar} />
        {opened && <EventWindow key={opened.id} calendar={calendar} />}
        {!opened && listDay !== undefined && <DayWindow key={listDay} calendar={calendar} day={listDay} />}
      </div>
    </section>
  );
}

function Month({ calendar, weeks }: { calendar: Calendar; weeks: number[] }) {
  const { words, selected } = calendar;
  const plans = weeks.map((first) => planWeek(calendar, first));
  const stop = tabStop(
    calendar,
    plans.flatMap(({ first, shown, more, rail }) => [
      ...shown.map(({ entry, from }) => eventPress(first + from, entry)),
      ...more.map(({ place }) => eventPress(first + place)),
      ...rail.flatMap((entry) => (entry ? eventPress(entry.first, entry) : [])),
    ]),
  );

  const take = (press: Press<HTMLElement>) => {
    const held = grab(calendar, press);
    if (!held?.entry) return;
    const { entry, day: start, dayAt } = held;
    drag(calendar, press, (event) => {
      const day = dayAt(event) ?? start;
      return { entry: { ...entry, first: entry.first + day - start, last: entry.last + day - start }, day };
    });
  };
  return (
    <div className="cal-weeks" onPointerDown={take}>
      <div className="cal-weekdays" aria-hidden="true">
        {SEVEN.map((place) => (
          <span key={place}>{words.weekday(weeks[0]! + place)}</span>
        ))}
      </div>
      {plans.map(({ first, shown, more, rail, hasRail, count }) => {
        const rows = Math.max(1, count) + Number(hasRail);
        return (
          <div key={first} className="cal-week" style={{ '--rows': Math.max(2, rows) } as CSSProperties}>
            {SEVEN.map((place) => (
              <Day key={place} calendar={calendar} day={first + place} place={place} isOut={monthOf(first + place) !== monthOf(selected)} onPress={calendar.openList} />
            ))}
            {shown.map((bar) => (
              <EventBar key={bar.entry.id} calendar={calendar} first={first} bar={bar} stop={stop} />
            ))}
            {more.map(({ place, count: hidden }) => {
              const press = eventPress(first + place);
              return (
                <button
                  key={place}
                  type="button"
                  className={`cal-more${selected === first + place ? ' is-here' : ''}`}
                  style={{ gridColumn: place + 1, gridRow: count + 1 }}
                  {...press}
                  tabIndex={press['data-press'] === stop ? 0 : -1}
                  onClick={() => calendar.openList(first + place)}
                >
                  {words.labels.more.replace('{count}', String(hidden))}
                </button>
              );
            })}
            {rail.map(
              (entry, place) =>
                entry && (
                  <EventButton
                    key={place}
                    calendar={calendar}
                    entry={entry}
                    day={entry.first}
                    stop={stop}
                    className={`is-bar${rail[place - 1] ? ' goes-on-left is-joined' : ''}${rail[place + 1] ? ' goes-on-right' : ''}`}
                    style={{ gridColumn: place + 1, gridRow: rows + 1 }}
                  />
                ),
            )}
          </div>
        );
      })}
    </div>
  );
}

function Week({ calendar, first }: { calendar: Calendar; first: number }) {
  const { words, entries, now, leftAt } = calendar;
  const inWeek = entries.filter((entry) => entry.first <= first + 6 && entry.last >= first);
  const wholeDays = inWeek.filter(({ from }) => from === undefined).sort((a, b) => a.first - b.first || b.last - a.last);
  const bars = toRows(wholeDays, first, wholeDays.length);
  const timed = SEVEN.map((place) => layOut(onDay(inWeek, first + place).filter(({ from }) => from !== undefined)));
  const [open, shut] = hoursOf(inWeek, calendar.hours);
  const stop = tabStop(calendar, [
    ...bars.shown.map(({ entry, from }) => eventPress(first + from, entry)),
    ...timed.flatMap((day) => day.map(({ entry }) => eventPress(entry.first, entry))),
  ]);
  const topLine = useRef<HTMLElement>(null);
  const row = bars.count + 2;
  const at = (hour: number) => ({ gridRow: row, marginTop: (hour - open) * HOUR });
  const today = now && now.day >= first && now.day <= first + 6 ? now : undefined;

  /** Undefined above the hours. */
  const hourAt = ({ clientY }: { clientY: number }) => {
    const hour = open + (clientY - topLine.current!.getBoundingClientRect().top) / HOUR;
    return hour < open ? undefined : hour;
  };
  const pressDay = (day: number, event: { clientY: number; detail: number; timeStamp: number }) => {
    // The Enter key is a press without a place
    const hour = event.detail ? hourAt(event) : undefined;
    if (hour === undefined) calendar.openList(day);
    else if (event.timeStamp === leftAt.current) calendar.go(day);
    else calendar.add(day, Math.floor(hour * 2) / 2);
  };
  const take = (press: Press<HTMLElement>) => {
    const held = grab(calendar, press);
    const start = hourAt(press);
    if (!held) return;
    const { entry, day: startDay, dayAt } = held;
    if (entry) {
      const { from, to = from } = entry;
      drag(calendar, press, (event) => {
        const day = dayAt(event) ?? startDay;
        const moved = { ...entry, first: entry.first + day - startDay, last: entry.last + day - startDay };
        if (from === undefined || to === undefined) return { entry: moved, day };
        const hour = clamp(open, from + toHalf((event.clientY - press.clientY) / HOUR), shut - (to - from || 0.5));
        return { entry: { ...moved, from: hour, to: entry.to && hour + to - from }, day };
      });
    } else if (start !== undefined) {
      const from = Math.floor(start * 2) / 2;
      const drawn = calendar.createEntry({ first: startDay, last: startDay, from });
      drag(calendar, press, (event) => ({ entry: { ...drawn, to: clamp(from + 0.5, toHalf(start + (event.clientY - press.clientY) / HOUR), 24) } }), true);
    }
  };
  return (
    <div className="cal-week has-hours" style={{ '--whole-days': bars.count ? `repeat(${bars.count}, 30px)` : undefined, '--hours': shut - open } as CSSProperties} onPointerDown={take}>
      {SEVEN.map((place) => (
        <Day key={place} calendar={calendar} day={first + place} place={place + 1} weekday={words.weekday(first + place)} onPress={pressDay} />
      ))}
      {Array.from({ length: Math.floor((shut - open) / 2) + 1 }, (_, i) => open + i * 2).flatMap((hour) => [
        <span key={hour} className="cal-hour" style={at(hour)} aria-hidden="true">
          {clock(hour)}
        </span>,
        <i key={`line ${hour}`} ref={hour === open ? topLine : undefined} className="cal-line" style={at(hour)} />,
      ])}
      {today && <i className="cal-line is-now" style={at(today.hour)} />}
      {bars.shown.map((bar) => (
        <EventBar key={bar.entry.id} calendar={calendar} first={first} bar={bar} stop={stop} column={2} />
      ))}
      {timed.flatMap((day, place) =>
        day.map(({ entry, x, width, length, free }) => {
          const room = Math.min(length, free) * HOUR;
          const isLive = isNow(entry, entry.first, now);
          const style = { ...at(entry.from!), gridColumn: place + 2, height: length * HOUR - 2, '--x': x, '--width': width, '--lines': Math.max(1, Math.floor((room - (room > 60 ? 28 : 10)) / 18)) };
          return (
            <EventButton
              key={entry.id}
              calendar={calendar}
              entry={entry}
              day={entry.first}
              stop={stop}
              className={`is-timed${length * HOUR > 60 ? '' : ' is-low'}${isLive ? ' is-live' : ''}`}
              style={style}
              time={room > 60 && (isLive ? words.when(entry, entry.first) : <ShortTime long={words.time(entry)} short={clock(entry.from!)} />)}
            />
          );
        }),
      )}
      {today && (
        <>
          <span className="cal-hour is-now" style={at(today.hour)} aria-hidden="true">
            {clock(today.hour)}
          </span>
          <i className="cal-line is-now is-over" style={{ ...at(today.hour), gridColumn: today.day - first + 2 }} />
        </>
      )}
    </div>
  );
}

/** Where a narrow week has no room for both ends, it shows the first. */
const ShortTime = ({ long, short }: { long: string; short: string }) => (
  <>
    <span className="cal-long">{long}</span>
    <span className="cal-short">{short}</span>
  </>
);

/** What is under the mouse at the start. Where the days lie is measured once, so nothing runs away under the hand. */
function grab({ entries }: Calendar, press: Press<HTMLElement>) {
  const target = (press.target as Element).closest<HTMLElement>('[data-event], [data-date]');
  if (press.button || press.pointerType === 'touch' || !target) return;
  const grid = press.currentTarget;
  const topNow = () => grid.getBoundingClientRect().top;
  const top = topNow();
  const days = [...grid.querySelectorAll<HTMLElement>('[data-date]')].map((day) => ({ day: Number(day.dataset.date), box: day.getBoundingClientRect() }));
  const dayAt = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const y = clientY - topNow() + top;
    return days.find(({ box }) => clientX >= box.left - 4 && clientX < box.right + 4 && y >= box.top - 4 && y < box.bottom + 4)?.day;
  };
  return { entry: entries.find(({ id }) => id === target.dataset.event), day: dayAt(press) ?? Number(target.dataset.on ?? target.dataset.date), dayAt };
}

type DayProps = { calendar: Calendar; day: number; place: number; weekday?: string; isOut?: boolean; onPress: (day: number, event: { clientY: number; detail: number; timeStamp: number }) => void };
function Day({ calendar, day, place, weekday, isOut, onPress }: DayProps) {
  const { selected, today, words } = calendar;
  const className = `cal-day${day === selected ? ' is-picked' : ''}${day === today ? ' is-today' : ''}${isOut ? ' is-out' : ''}`;
  return (
    <button type="button" className={className} style={{ gridColumn: place + 1 }} {...dayPress(calendar, day)} onClick={(event) => onPress(day, event)}>
      <span className="cal-date">
        {weekday}
        <b>{dateOf(day)}</b>
        {day === today && <span>{words.labels.today}</span>}
      </span>
      <span className="cal-room" />
    </button>
  );
}

type EventProps = { calendar: Calendar; entry: Entry; day: number; stop?: EventPress['data-press']; className: string; style: CSSProperties; time?: ReactNode };
function EventButton({ calendar, entry, day, stop, className, style, time }: EventProps) {
  const { selected, opened, held, words } = calendar;
  const press = eventPress(day, entry);
  const said = words.said(entry, day);
  const isHere = selected === day || (entry.from === undefined && covers(entry, selected));
  return (
    <button
      type="button"
      className={`cal-event ${kindClass(calendar.kinds, entry)} ${className}${isHere ? ' is-here' : ''}${entry.id === opened?.id || entry.id === held ? ' is-held' : ''}`}
      style={style}
      {...press}
      tabIndex={press['data-press'] === stop ? 0 : -1}
      title={said}
      aria-label={said}
      onClick={() => calendar.edit(entry, day)}
    >
      <Round icon={iconOf(calendar, entry)} />
      <span className="cal-words">
        <b>{entry.label}</b>
        {time && <span>{time}</span>}
      </span>
    </button>
  );
}

function EventBar({ calendar, first, bar, stop, column = 1 }: { calendar: Calendar; first: number; bar: Bar; stop?: string; column?: number }) {
  const { entry, from, to, row } = bar;
  const className = entry.from === undefined ? `is-bar${entry.first < first ? ' goes-on-left' : ''}${entry.last > first + 6 ? ' goes-on-right is-cut' : ''}` : 'is-small';
  const style = { gridColumn: `${from + column} / span ${to - from + 1}`, gridRow: row + 2 };
  return <EventButton calendar={calendar} entry={entry} day={first + from} stop={stop} className={className} style={style} />;
}

const iconOf = ({ kinds }: Calendar, { closed, kind }: Pick<Entry, 'closed' | 'kind'>) =>
  closed ? <Icon name="lock" /> : (kinds.find(({ id }) => id === kind)?.icon ?? <Icon name="calendar" />);
const Round = ({ icon }: { icon: ReactNode }) => <span className="cal-icon">{icon}</span>;

const Button = ({ icon, isMain, onClick, children }: { icon: 'plus' | 'tick'; isMain?: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" className={`cal-button${isMain ? ' is-main' : ''}`} onClick={onClick}>
    <Round icon={<Icon name={icon} />} />
    <span className="cal-text">{children}</span>
  </button>
);

/** What the colours mean, or what has just happened. */
function Foot({ calendar }: { calendar: Calendar }) {
  const { kinds, words, message, undo } = calendar;
  return (
    <footer role="status">
      {message ? (
        <>
          <p>
            <Round icon={<Icon name="tick" />} />
            {message.text}
          </p>
          {message.undo && (
            <button type="button" className="cal-link" onClick={undo}>
              {words.labels.undo}
            </button>
          )}
        </>
      ) : (
        <ul>
          {kinds.map(({ id, label }) => (
            <li key={id} className={kindClass(calendar.kinds, { kind: id })}>
              <Round icon={iconOf(calendar, { kind: id })} />
              {label}
            </li>
          ))}
        </ul>
      )}
    </footer>
  );
}

function EventWindow({ calendar }: { calendar: Calendar }) {
  const { kinds, words, change, setAllDay, remove, close } = calendar;
  const { labels } = words;
  const entry = calendar.opened!;
  return (
    <Popover calendar={calendar} className="cal-window" label={entry.label}>
      <div className="cal-fields">
        <label className="cal-field">
          <Round icon={iconOf(calendar, entry)} />
          <span className="cal-label">{labels.name}</span>
          <NameInput calendar={calendar} />
        </label>
        {!entry.closed && (
          <label className="cal-field has-arrow">
            <Round icon={<Icon name="tag" />} />
            <span className="cal-label">{labels.kind}</span>
            <select value={entry.kind} onChange={({ target }) => change({ kind: target.value })}>
              {kinds.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            <Icon name="down" />
          </label>
        )}
        {stepsOf(calendar).map(({ label, value, earlier, later, isHour }) => (
          <div key={label} className="cal-field" role="group" aria-label={label}>
            <Round icon={<Icon name={isHour ? 'clock' : 'calendar'} />} />
            <span className="cal-label">{label}</span>
            <output>{value}</output>
            <span className="cal-steps">
              <button type="button" aria-label={`${label}, ${labels.earlier}`} aria-disabled={!earlier} onClick={earlier}>
                <Icon name="minus" />
              </button>
              <button type="button" aria-label={`${label}, ${labels.later}`} aria-disabled={!later} onClick={later}>
                <Icon name="plus" />
              </button>
            </span>
          </div>
        ))}
      </div>
      <div className="cal-end">
        <button type="button" className="cal-link" onClick={() => remove(entry)}>
          {labels.remove}
        </button>
        <label>
          <input type="checkbox" checked={entry.from === undefined} onChange={({ target }) => setAllDay(target.checked)} />
          {labels.allDay}
        </label>
        <Button icon="tick" isMain onClick={() => close()}>
          {labels.done}
        </Button>
      </div>
    </Popover>
  );
}

function DayWindow({ calendar, day }: { calendar: Calendar; day: number }) {
  const { entries, words, close, edit, add } = calendar;
  const list = onDay(entries, day);
  return (
    <Popover calendar={calendar} className="cal-window" label={words.dayName(day)}>
      <div className="cal-top">
        <h4>{words.longDay(day)}</h4>
        <button type="button" aria-label={words.labels.close} onClick={() => close()}>
          <Icon name="close" />
        </button>
      </div>
      {list.length ? (
        <ul>
          {list.map((entry) => (
            <li key={entry.id}>
              <button type="button" className={kindClass(calendar.kinds, entry)} onClick={() => edit(entry, day)}>
                <Round icon={iconOf(calendar, entry)} />
                <span className="cal-text">
                  {entry.label}
                  <span>{words.when(entry, day)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>{words.labels.empty}</p>
      )}
      <div className="cal-end">
        <Button icon="plus" onClick={() => add(day)}>
          {words.labels.newEvent}
        </Button>
      </div>
    </Popover>
  );
}
