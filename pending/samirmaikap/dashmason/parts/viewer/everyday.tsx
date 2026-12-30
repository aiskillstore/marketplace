import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { initialsOf, Ink, markOf, NOTHING_DRAWN, Spoken, steady, useBeforePaint, useFile, Words } from './shared';
import type { File, Labels, Mark, ViewerProps } from './shared';
import './everyday.css';

const ICONS = {
  before: 'M15 6l-6 6 6 6',
  next: 'M9 6l6 6-6 6',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M15.5 15.5L20 20',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  less: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  open: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  tick: 'M5 12.5l4.5 4.5L19 7.5',
  sign: 'M3 17c3-7 5.5-11 7-10s-3 9-1.5 10 3.5-5 5-5-.5 4 1 4 2-1 3-1 1.5 1 3.5 1',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
  close: 'M7 7l10 10M17 7L7 17',
  mail: 'M3.5 6h17v12h-17zM4 7l8 6 8-6',
  send: 'M12 19V6M6.5 11.5L12 6l5.5 5.5',
  bad: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0',
  retry: 'M18.5 9A7 7 0 1 0 19 13M19 4.5V9h-4.5',
};
type IconName = keyof typeof ICONS;
const Icon = ({ name }: { name: IconName }) => (
  <span className="viewer-round" aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <path d={ICONS[name]} />
    </svg>
  </span>
);

const STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
const LONGEST = { initials: 5, name: 60 };
/** The same labels as in the drawn designs, said in the words of these three. */
const WORDS: Partial<Labels> = { with: (name) => `with ${name}`, signedAt: (time) => `Signed at ${time}`, sentAt: (time) => `Sent at ${time}` };

const Hand = ({ mark }: { mark: Mark }) =>
  'text' in mark ? (
    <span className="viewer-hand" title={mark.text}>
      {mark.text}
    </span>
  ) : (
    <svg className="viewer-hand" viewBox={`0 0 ${mark.width} ${mark.height}`} style={{ aspectRatio: `${mark.width} / ${mark.height}` }} aria-hidden="true">
      <path d={mark.path} />
    </svg>
  );

const Tool = ({ icon, label, off, onClick }: { icon: IconName; label: string; off?: boolean; onClick: () => void }) => (
  <button type="button" aria-label={label} title={label} aria-disabled={off || undefined} onClick={off ? undefined : onClick}>
    <Icon name={icon} />
  </button>
);
const Button = ({ icon, off, children, ...rest }: { icon: IconName; off?: boolean; children: ReactNode; onClick?: () => void }) => (
  <button type="button" className="viewer-button" data-main data-once aria-disabled={off || undefined} {...rest}>
    <Icon name={icon} />
    <span>{children}</span>
  </button>
);
const Link = ({ children, ...rest }: { children: ReactNode; onClick: () => void; 'data-refuse'?: true }) => (
  <button type="button" className="viewer-link" {...rest}>
    {children}
  </button>
);
const Note = ({ icon, tone, title, children }: { icon: IconName; tone?: 'good' | 'bad'; title: string; children: ReactNode }) => (
  <div className="viewer-note" data-tone={tone} data-field tabIndex={-1}>
    <Icon name={icon} />
    <b>{title}</b>
    <p>{children}</p>
  </div>
);

/** One place in a list: who or what, and how far it is. */
const Line = ({ icon, what, children }: { icon: IconName; what: string; children: ReactNode }) => (
  <>
    <Icon name={icon} />
    <span className="viewer-what" title={what}>
      {what}
    </span>
    <span className="viewer-state">{children}</span>
  </>
);

/** Arrow keys, Home and End in a row of buttons that is one stop for Tab. */
const arrows = (event: KeyboardEvent<HTMLElement>, press: (index: number) => void) => {
  const buttons = [...event.currentTarget.querySelectorAll('button')];
  const from = buttons.findIndex((button) => button === event.target);
  const to = { ArrowRight: from + 1, ArrowDown: from + 1, ArrowLeft: from - 1, ArrowUp: from - 1, Home: 0, End: buttons.length - 1 }[event.key];
  if (from < 0 || to === undefined || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  const next = (to + buttons.length) % buttons.length;
  buttons[next]?.focus();
  press(next);
};

/** Scrolls a list until this entry of it can be seen. */
const bringIn = (list: HTMLElement | null, index: number) => {
  const item = list?.children[index]?.getBoundingClientRect();
  if (!list || !item) return;
  const window = list.getBoundingClientRect();
  if (item.top < window.top || item.bottom > window.bottom) list.scrollTop += item.top - window.top - (window.height - item.height) / 2;
};

/** The markup of Soft, Sheet and Two-tone. They differ only in their styles. */
export function EverydayViewer({ look, ...props }: ViewerProps & { look: string }) {
  const file = useFile(props, 'type', WORDS);
  const { title, pages, me, other, labels, root, focusOn, answer, places, left, refused, status, page, open, word, hits, hit, mode, typed, strokes, clock, setFresh, setSpoken, go } = file;

  /** The page of the place that the field is about. */
  const [at, setAt] = useState(refused || answer.sent ? undefined : left[0]?.page);
  const place = places.find((one) => one.page === at);
  const others = left.filter((one) => one !== place);
  const next = others.find((one) => one.page > (at ?? 0)) ?? others[0];
  const locked = status === 'done' || status === 'sent' || status === 'refused';
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');

  const sea = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLOListElement>(null);
  const list = useRef<HTMLDivElement>(null);
  /** Where the last press scrolled to. A new object for every press. */
  const [aim, setAim] = useState<{ to: 'page' | 'place' | 'hit' }>({ to: 'place' });
  const [zoom, setZoom] = useState({ size: 1, fit: false });
  /** What is in the middle of the window, 0 to 1 from the top of all pages. */
  const middle = useRef<number>(undefined);
  const scrolled = useRef(0);
  const seen = useRef(page);

  useBeforePaint(() => {
    const box = sea.current;
    if (!box || middle.current === undefined) return;
    box.scrollTop = middle.current * box.scrollHeight - box.clientHeight / 2;
    // The lines begin in sight
    box.scrollLeft = Math.min((box.scrollWidth - box.clientWidth) / 2, 42 * zoom.size - 20);
    scrolled.current = box.scrollTop;
    middle.current = undefined;
  }, [zoom]);

  const scrollTo = (to: 'page' | 'place' | 'hit') => {
    seen.current = page;
    const box = sea.current;
    const leaf = box?.children[page - 1];
    const spot = to === 'hit' ? box?.querySelector('mark[data-on]') : to === 'place' && leaf?.querySelector('.viewer-lines');
    if (!box || !leaf || (to === 'hit' && !spot)) return;
    const window = box.getBoundingClientRect();
    const top = leaf.getBoundingClientRect().top;
    const goal = spot && (to === 'hit' || spot.getBoundingClientRect().bottom - top >= box.clientHeight - 20) ? spot.getBoundingClientRect() : undefined;
    box.scrollTop += goal ? goal.top - window.top - (window.height - goal.height) * (to === 'hit' ? 0.4 : 0.7) : top - window.top - 16;
    if (goal && (goal.left < window.left || goal.right > window.right)) box.scrollLeft += goal.left - window.left - (window.width - goal.width) / 2;
    scrolled.current = box.scrollTop;
  };
  useBeforePaint(() => scrollTo(aim.to), [aim, open]);
  useBeforePaint(() => {
    if (seen.current !== page) scrollTo('page');
    bringIn(rail.current, page - 1);
  }, [page, open]);
  useBeforePaint(() => bringIn(list.current, places.findIndex((one) => one.page === at)), [at, open]);

  /** Which page is that: the last one that begins above the middle. */
  const onScroll = () => {
    const box = sea.current;
    if (!box || box.scrollTop === scrolled.current) return;
    const window = box.getBoundingClientRect();
    const now = [...box.children].findLastIndex((leaf) => leaf.getBoundingClientRect().top < window.top + window.height / 2) + 1;
    if (!now) return;
    seen.current = now;
    go(now);
  };

  /** The size at which the longest page fits into the window. */
  const whole = () => {
    const box = sea.current;
    if (!box?.clientHeight) return 1;
    const longest = Math.max(...[...box.children].map((leaf) => leaf.getBoundingClientRect().height)) / Number(box.style.getPropertyValue('--zoom'));
    return Math.min(1, (box.clientHeight - 32) / longest);
  };
  const zoomTo = (size: number, fit = false) => {
    const box = sea.current;
    if (!box) return;
    middle.current = (box.scrollTop + box.clientHeight / 2) / box.scrollHeight;
    setZoom({ size, fit });
    if (fit) setAim({ to: 'page' });
  };
  useEffect(() => {
    const box = sea.current;
    if (!box || !zoom.fit) return;
    const observer = new ResizeObserver(() => setZoom((before) => (before.size === whole() ? before : { size: whole(), fit: true })));
    observer.observe(box);
    return () => observer.disconnect();
  }, [zoom.fit, open]);

  const show = (to: number, what: 'page' | 'place' = 'page') => {
    setFresh(undefined);
    go(to);
    setAim({ to: what });
  };
  const choose = (to: number) => {
    setAt(to);
    setAsking(false);
    show(to, 'place');
  };
  const lookAt = (index: number) => {
    if (!hits.length) return;
    const to = (index + hits.length) % hits.length;
    file.lookAt(to);
    setAim({ to: 'hit' });
    setSpoken(`${labels.of(to + 1, hits.length)}, ${labels.page(hits[to]?.page ?? page)}`);
  };
  const search = (text: string) => {
    file.search(text);
    setAim({ to: 'hit' });
  };
  const steps = {
    before: () => show(page - 1),
    next: () => show(page + 1),
    nearer: () => zoomTo(STEPS.find((step) => step > zoom.size + 0.01) ?? 3),
    further: () => zoomTo(STEPS.findLast((step) => step < zoom.size - 0.01) ?? 0.5),
    whole: () => (zoom.fit ? zoomTo(1) : zoomTo(whole(), true)),
    place: () => next && choose(next.page),
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target !== event.currentTarget) return;
    const step = { PageDown: steps.next, PageUp: steps.before, '+': steps.nearer, '=': steps.nearer, '-': steps.further, 0: steps.whole, n: steps.place }[event.key];
    if (!step) return;
    event.preventDefault();
    step();
  };

  const kind = place?.kind ?? 'name';
  const text = typed[kind] ?? (kind === 'name' ? me : initialsOf(me));
  const drawn = strokes[kind] ?? NOTHING_DRAWN;
  // A dot is no name
  const mark: Mark | undefined = mode === 'type' ? (text.trim() ? { text: text.trim() } : undefined) : drawn.lines.some((line) => line.length > 2) ? markOf(drawn) : undefined;
  const nameOf = (page: number) => `${labels.your[places.find((one) => one.page === page)?.kind ?? 'name']}, ${labels.page(page)}`;
  const put = () => {
    if (!place) return;
    if (!mark) {
      focusOn.current = '[data-write]';
      return setSpoken(mode === 'type' ? labels.typeHere[kind] : labels.drawHere);
    }
    if (next) choose(next.page);
    else {
      setAt(undefined);
      focusOn.current = '[data-field]';
    }
    file.sign(place.page, mark);
    setSpoken(`${nameOf(place.page)}: ${labels.signed}. ${next ? `${labels.nextPlace}: ${nameOf(next.page)}` : labels.ready}`);
  };
  const back = () => {
    if (!place) return;
    file.sign(place.page, undefined);
    focusOn.current = '[data-write]';
    setSpoken(`${nameOf(place.page)}: ${labels.toSign}`);
  };
  const finish = (what: () => void, words: string) => {
    what();
    setAt(undefined);
    setAsking(false);
    focusOn.current = '[data-field]';
    setSpoken(words);
  };
  const tell = () => (reason.trim() ? finish(() => file.refuse(reason.trim()), labels.youRefused) : undefined);
  const ask = (asks: boolean) => {
    setAsking(asks);
    focusOn.current = asks ? '[data-write]' : '[data-refuse]';
  };
  const refuse = (
    <Link data-refuse onClick={() => ask(true)}>
      {labels.refuse}
    </Link>
  );

  /** The field where you sign, and what comes after it. */
  const act = () => {
    if (refused)
      return (
        <Note icon="close" tone="bad" title={refused.byMe ? labels.youRefused : `${refused.who} ${labels.refused}`}>
          {`${clock(refused.time)}, “${refused.why}”`}
        </Note>
      );
    if (answer.sent)
      return (
        <Note icon="tick" tone="good" title={labels.sentAt(clock(answer.sent))}>
          {status === 'done' ? (
            labels.sentText
          ) : (
            <>
              <span title={other.name}>{other.name}</span>
              {labels.waits}
            </>
          )}
        </Note>
      );
    if (asking)
      return (
        <>
          <label className="viewer-field" data-look="why">
            <span>{labels.why}</span>
            <textarea data-write rows={3} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} onKeyDown={(event) => event.key === 'Escape' && ask(false)} />
          </label>
          <div className="viewer-do">
            <Button icon="mail" off={!reason.trim()} onClick={tell}>
              {labels.tell(other.name.split(' ')[0] ?? '')}
            </Button>
            <Link onClick={() => ask(false)}>{labels.cancel}</Link>
          </div>
        </>
      );
    const end = !left.length && (
      <Button icon="send" onClick={() => finish(file.send, labels.sent)}>
        {labels.send}
      </Button>
    );
    const onward = (
      <Button
        icon="next"
        onClick={() => {
          steps.place();
          focusOn.current = '[data-write]';
        }}
      >
        {labels.nextPlace}
      </Button>
    );
    if (place?.mine)
      return (
        <>
          <div className="viewer-field" data-look="signed" data-field tabIndex={-1}>
            <Hand mark={place.mine.mark} />
            <span className="viewer-when">{labels.signedAt(clock(place.mine.time))}</span>
          </div>
          <div className="viewer-do">
            {end || onward}
            <button type="button" className="viewer-link" data-back onClick={back}>
              {labels.back}
            </button>
          </div>
        </>
      );
    if (!place)
      return (
        <>
          {end ? (
            <Note icon="tick" tone="good" title={labels.ready}>
              {labels.readyText}
            </Note>
          ) : (
            <Note icon="sign" title={labels.toSign}>
              {left.map((one) => labels.page(one.page)).join(', ')}
            </Note>
          )}
          <div className="viewer-do">
            {end || onward}
            {refuse}
          </div>
        </>
      );
    return (
      <>
        <div className="viewer-switch" role="group" aria-label={labels.your[kind]}>
          {(['type', 'draw'] as const).map((way) => (
            <button key={way} type="button" aria-pressed={mode === way} onClick={() => file.setMode(way)}>
              {labels[way]}
            </button>
          ))}
        </div>
        <div className="viewer-field" data-field tabIndex={-1}>
          {mode === 'type' ? (
            <input
              data-write
              aria-label={labels.typeHere[kind]}
              value={text}
              maxLength={LONGEST[kind]}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => file.setTyped(kind, event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.repeat || event.nativeEvent.isComposing) return;
                event.preventDefault();
                put();
              }}
            />
          ) : (
            <>
              <Ink strokes={drawn} onChange={(lines) => file.setStrokes(kind, lines)} label={labels.drawHere} />
              {drawn.lines.length ? (
                <Link
                  onClick={() => {
                    file.setStrokes(kind, NOTHING_DRAWN);
                    focusOn.current = '[data-write]';
                  }}
                >
                  {labels.again}
                </Link>
              ) : (
                <span className="viewer-hint">{labels.drawHere}</span>
              )}
            </>
          )}
        </div>
        <div className="viewer-do">
          <Button icon="tick" off={!mark} onClick={put}>
            {labels.put}
          </Button>
          {refuse}
        </div>
      </>
    );
  };

  const about = `${status === 'broken' ? '' : `${labels.pageCount(pages.length)}, `}${labels.with(other.name)}`;
  const heading = (
    <div className="viewer-name">
      <h3 title={title}>{title}</h3>
      <p title={about}>{about}</p>
    </div>
  );
  if (status === 'broken')
    return (
      <section ref={root} className={`viewer-card viewer-everyday viewer-${look}`} aria-label={title}>
        <div className="viewer-bar">{heading}</div>
        <div className="viewer-broken">
          <Icon name="bad" />
          <b>{labels.broken}</b>
          <p>{props.error}</p>
          {props.onRetry && (
            <Button icon="retry" onClick={props.onRetry}>
              {labels.retry}
            </Button>
          )}
        </div>
      </section>
    );

  const sum = places.length > 0 && (
    <p className="viewer-sum">
      <b>{labels.of(places.length - left.length, places.length)}</b> <span>{labels.placesSigned}</span>
    </p>
  );
  const many = pages.length > 1;
  const undone = refused?.byMe ? labels.notSigned : labels.toSign;
  const theirs = refused && !refused.byMe ? labels.refused : labels.waits;
  const last = Object.values(other.signed ?? {}).at(-1);
  const signedAll = places.every((one) => one.theirs);
  const count = labels.of(page, pages.length);
  const number = count.indexOf(String(page));
  const size = open ? labels.close : labels.open;

  return (
    <section ref={root} className={`viewer-card viewer-everyday viewer-${look}`} data-small={!open || undefined} data-one={!many || undefined} data-plain={!places.length || undefined} aria-label={title} {...steady}>
      <div className="viewer-bar">
        {heading}
        {open && (
          <>
            {many && (
              <div className="viewer-group" role="group" aria-label={labels.turn}>
                <Tool icon="before" label={labels.before} off={page === 1} onClick={steps.before} />
                <span className="viewer-total">
                  <span>
                    {count.slice(0, number)}
                    <b>{number < 0 ? count : page}</b>
                    {number >= 0 && count.slice(number + String(page).length)}
                  </span>
                </span>
                <Tool icon="next" label={labels.next} off={page === pages.length} onClick={steps.next} />
              </div>
            )}
            <div className="viewer-group" role="group" aria-label={`${labels.nearer}, ${labels.further}`}>
              <Tool icon="minus" label={labels.further} off={zoom.size <= 0.5} onClick={steps.further} />
              <button type="button" className="viewer-total" title={labels.whole} aria-pressed={zoom.fit} onClick={steps.whole}>
                {Math.round(zoom.size * 100)}%
              </button>
              <Tool icon="plus" label={labels.nearer} off={zoom.size >= 3} onClick={steps.nearer} />
            </div>
            {pages.some(({ blocks, text }) => blocks || text) && (
              <div className="viewer-group" data-find={word.trim() && !hit ? 'none' : ''}>
                <Icon name="search" />
                <span>
                  <input
                    value={word}
                    placeholder={labels.search}
                    aria-label={labels.search}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(event) => search(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing) return;
                      const step = { Enter: event.shiftKey ? -1 : 1, ArrowDown: 1, ArrowUp: -1 }[event.key];
                      if (step && hit) lookAt(hits.indexOf(hit) + step);
                      if (event.key === 'Escape' && word) search('');
                      if (step) event.preventDefault();
                    }}
                  />
                  {word.trim() && <small>{hit ? labels.of(hits.indexOf(hit) + 1, hits.length) : labels.noHit}</small>}
                  {hit && (
                    <span>
                      <Tool icon="up" label={labels.hitBefore} onClick={() => lookAt(hits.indexOf(hit) - 1)} />
                      <Tool icon="down" label={labels.nextHit} onClick={() => lookAt(hits.indexOf(hit) + 1)} />
                    </span>
                  )}
                </span>
              </div>
            )}
          </>
        )}
        {!open && sum}
        <button
          type="button"
          className="viewer-button"
          data-main={!open || undefined}
          data-only={open || undefined}
          aria-expanded={open}
          aria-label={size}
          title={size}
          onClick={() => {
            setFresh(undefined);
            file.setOpen(!open);
          }}
        >
          <Icon name={open ? 'less' : 'open'} />
          {!open && <span>{size}</span>}
        </button>
      </div>

      {open && (
        <div className="viewer-body">
          {many && (
            <ol ref={rail} className="viewer-rail" aria-label={labels.allPages} onKeyDown={(event) => arrows(event, (index) => show(index + 1))}>
              {pages.map((_, index) => {
                const number = index + 1;
                const here = places.find((one) => one.page === number);
                const found = hits.filter((one) => one.page === number).length;
                return (
                  <li key={number} className="viewer-thumb" data-on={page === number || undefined}>
                    <div aria-hidden="true">
                      <Leaf file={file} page={number} at={at} undone={undone} theirs={theirs} />
                    </div>
                    <button
                      type="button"
                      tabIndex={page === number ? 0 : -1}
                      aria-current={page === number ? 'page' : undefined}
                      aria-label={[labels.page(number), here && `${labels.your[here.kind]}: ${here.mine ? labels.signed : undone}`, found > 0 && labels.hits(found)].filter(Boolean).join(', ')}
                      onClick={() => show(number)}
                    >
                      <b>{number}</b>
                      {found > 0 && <span>{labels.hits(found)}</span>}
                      {here && <i data-done={!!here.mine || undefined}>{here.mine && <Icon name="tick" />}</i>}
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
          <div ref={sea} className="viewer-sea" style={{ '--zoom': zoom.size } as CSSProperties} tabIndex={0} role="group" aria-label={labels.allPages} onScroll={onScroll} onKeyDown={onKeyDown}>
            {pages.map((_, index) => (
              <Leaf
                key={index}
                file={file}
                page={index + 1}
                at={at}
                undone={undone}
                theirs={theirs}
                onPlace={() => {
                  choose(index + 1);
                  if (!locked) focusOn.current = '[data-write], [data-back]';
                }}
              />
            ))}
          </div>
          {places.length > 0 && (
            <div className="viewer-side">
              {sum}
              <div ref={list} className="viewer-lines" role="group" aria-label={labels.yourPlaces} onKeyDown={(event) => arrows(event, (index) => places[index] && choose(places[index].page))}>
                {places.map((one) => (
                  <button key={one.page} type="button" className="viewer-line" data-done={!!one.mine || undefined} aria-current={one === place || undefined} tabIndex={one === (place ?? places[0]) ? 0 : -1} onClick={() => choose(one.page)}>
                    <Line icon={one.mine ? 'tick' : 'sign'} what={labels.kind[one.kind]}>
                      <span className="viewer-when">{one.mine ? labels.signedAt(clock(one.mine.time)) : undone}</span>
                      <span className="viewer-where">{labels.page(one.page)}</span>
                    </Line>
                  </button>
                ))}
                <div className="viewer-line" data-done={signedAll || undefined}>
                  <Line icon={signedAll ? 'tick' : 'clock'} what={other.name}>
                    <span className="viewer-when">{signedAll && last ? labels.signedAt(clock(last.time)) : theirs}</span>
                  </Line>
                </div>
              </div>
              <div className="viewer-act">{act()}</div>
            </div>
          )}
        </div>
      )}
      <Spoken file={file} />
    </section>
  );
}

/** One page with its places. Without `onPlace` it is a small one that you only look at. */
function Leaf({ file, page, at, undone, theirs, onPlace }: { file: File; page: number; at?: number; undone: string; theirs: string; onPlace?: () => void }) {
  const { pages, places, other, labels, fresh, clock, day } = file;
  const { picture, blocks = [] } = pages[page - 1] ?? {};
  const place = places.find((one) => one.page === page);
  const when = (time: string) => (place?.kind === 'name' ? `${day(time)}, ` : '') + clock(time);
  let piece = 0;
  const words = () => <Words file={file} page={page} piece={piece++} />;

  const line = (mine: boolean) => {
    const signature = mine ? place?.mine : place?.theirs;
    return (
      <Line icon={signature ? 'tick' : mine ? 'sign' : 'clock'} what={mine ? labels.your[place?.kind ?? 'name'] : other.name}>
        {signature && <Hand mark={signature.mark} />}
        <span className="viewer-when">{signature ? when(signature.time) : mine ? undone : theirs}</span>
        {!signature && <i className="viewer-slot" />}
      </Line>
    );
  };
  const own = {
    className: 'viewer-line',
    'data-done': !!place?.mine || undefined,
    'data-fresh': fresh === page || undefined,
    'aria-current': at === page || undefined,
  };

  return (
    <article className="viewer-leaf" data-own={!!picture || undefined} aria-label={onPlace && labels.page(page)}>
      {picture ? (
        <div className="viewer-own">{picture}</div>
      ) : (
        <>
          <h4>{words()}</h4>
          {blocks.map((block, index) =>
            'items' in block ? (
              <ul key={index}>
                {block.items.map((_, row) => (
                  <li key={row}>
                    <span>{words()}</span>
                    <b>{words()}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p key={index}>
                <b>{words()}</b>
                {words()}
              </p>
            ),
          )}
          <span className="viewer-footing" aria-hidden="true">
            {page}
          </span>
        </>
      )}
      {place && (
        <div className="viewer-lines" data-kind={place.kind}>
          {onPlace ? (
            <button type="button" {...own} aria-label={`${labels.your[place.kind]}, ${place.mine ? labels.signedAt(when(place.mine.time)) : undone}`} onClick={onPlace}>
              {line(true)}
            </button>
          ) : (
            <div {...own}>{line(true)}</div>
          )}
          <div className="viewer-line" data-done={!!place.theirs || undefined}>
            {line(false)}
          </div>
        </div>
      )}
    </article>
  );
}
