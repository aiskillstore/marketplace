import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { lettersOf, otherSide } from './data';
import type { ChatProps, Message, Reader } from './data';
import { useSizes, useThread } from './hooks';
import { useChat } from './use-chat';
import './card.css';

/** What a drawing works with: the chat, and how much room there is. */
export function useCard(props: ChatProps) {
  const element = useRef<HTMLElement>(null);
  const chat = useChat(props, element);
  const { width, parts } = useSizes(element, 1100);
  const [shown, setShown] = useState<{ id: string; from: string } | null>(null);
  return {
    ...chat,
    title: props.title,
    element,
    // A message that never arrived leaves nothing behind when it is taken back
    messages: chat.messages.filter(({ isGone, state }) => !isGone || state !== 'failed'),
    /** Between the edges of the card. */
    width: width - 56,
    isNarrow: width < 980,
    isSmall: !chat.isOpen,
    heightOf: (part: string) => parts[part]?.height ?? 60,
    widthOf: (part: string) => parts[part]?.width ?? 200,
    /** What a message is about. */
    topicOf: ({ topic }: Message) => props.topics?.find(({ id }) => id === topic) ?? { id: '', label: props.title },
    shown,
    show: setShown,
  };
}

export type CardState = ReturnType<typeof useCard>;

/** The most entries that are looked at. More never fit on a card. */
const MOST = 12;

/** The newest entries that fit into a room, and before them the ones that `must` be seen. `spare` is the room that is left over. */
export function fit<Item>(all: Item[], room: number, gap: number, heightOf: (item: Item) => number, must: Item[] = []) {
  const items = all.filter((item, i) => i >= all.length - MOST || must.includes(item));
  const seen = new Set(must);
  let spare = must.reduce((left, item) => left - heightOf(item) - gap, room + gap);
  for (const item of [...items].reverse()) {
    if (seen.has(item)) continue;
    const left = spare - heightOf(item) - gap;
    if (left < 0) break;
    spare = left;
    seen.add(item);
  }
  return { items, shown: items.filter((item) => seen.has(item)), spare };
}

/** What a list of messages takes on a card. */
export const partOf = ({ id }: Pick<Message, 'id'>) => `part ${id}`;

/** About how many lines a text takes. */
export const linesOf = (text: string, width: number, size: number) => (text.length * size * 0.43) / width;

/** Large words get smaller before they are cut: two lines at first, three at the smallest. */
export function largeSize(text: string, width: number, largest: number) {
  let size = largest;
  while (size > Math.max(17, largest * 0.68) && linesOf(text, width, size) > (size > largest * 0.85 ? 2 : 3)) size -= 2;
  return size;
}

type CardProps = {
  card: CardState;
  name: string;
  height: number;
  /** The messages that stand on the card itself. The others are counted in the head. */
  visible: Message[];
  children: ReactNode;
};

/** The frame of a drawn chat: the head, the drawing, and what opens over it. */
/** A soft shadow for a part of a drawing. An SVG filter, because Safari leaves out what CSS does to a part of a drawing. */
export const Shade = ({ id }: { id: string }) => (
  <filter id={id} x="-20%" y="-20%" width="140%" height="140%" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
    <feDropShadow className="chat-shade" dx="0" dy="1" stdDeviation="5" />
  </filter>
);

export function Card({ card, name, height, visible, children }: CardProps) {
  const { element, title, labels, messages, solved, isNarrow, shown, past } = card;
  const [isListing, setIsListing] = useState(false);
  const there = messages.filter(({ isGone }) => !isGone);
  const earlier = there.filter((message) => !visible.includes(message)).length;
  const fresh = messages.filter(card.isNew).length;
  const about = [card.person(card.client).name, !(isNarrow && earlier) && (there.length ? labels.count(there.length) : labels.none.toLowerCase())].filter(Boolean).join(', ');
  const opened = card.find(shown?.id ?? null);

  /** The messages that can be pressed now, in the order of time. */
  const presses = () => {
    const order = messages.map(({ id }) => id);
    const root = element.current?.querySelector(isListing ? '.chat-all' : '.chat-stage');
    return [...(root?.querySelectorAll<HTMLElement>('[data-message]') ?? [])].filter((press) => press.checkVisibility({ visibilityProperty: true })).sort((one, other) => order.indexOf(one.dataset.message!) - order.indexOf(other.dataset.message!));
  };
  // The Tab key stops at one message, the arrows go on from there
  const stop = useRef('');
  useEffect(() => {
    const all = presses();
    const target = all.find(({ dataset }) => dataset.message === stop.current) ?? all.at(-1);
    all.forEach((press) => (press.tabIndex = press === target ? 0 : -1));
  });

  const closeList = () => {
    setIsListing(false);
    card.goTo('all');
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    const isField = target instanceof HTMLTextAreaElement;
    if (event.key === 'Escape') {
      if (shown) {
        card.show(null);
        card.goTo(shown.from);
      } else if (isListing) closeList();
      else if (!isField || !card.escape()) return;
    } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && !isField && past) card.undo();
    else {
      if (!target.dataset.message) return;
      const all = presses();
      const at = all.indexOf(target);
      const to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[event.key];
      if (to === undefined) return;
      all[Math.max(0, Math.min(all.length - 1, to))]!.focus({ preventScroll: !isListing });
    }
    event.preventDefault();
  };
  const onClick = ({ target }: MouseEvent) => {
    if (shown && !(target as HTMLElement).closest('.chat-opened, [data-message]')) card.show(null);
  };

  return (
    <section
      ref={element}
      className={`chat-card chat-${name}`}
      data-narrow={isNarrow || undefined}
      data-small={card.isSmall || undefined}
      aria-label={`${labels.messages}, ${title}`}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onFocus={({ target }) => {
        if (target.dataset.message) stop.current = target.dataset.message;
      }}
    >
      <header className="chat-head">
        <h3 title={title}>{title}</h3>
        <span className="chat-about" title={about}>
          {about}
        </span>
        {past ? (
          <Notice card={card} />
        ) : (
          <>
            {earlier > 0 && (
              <button type="button" className="chat-tool" data-key="all" onClick={() => setIsListing(true)}>
                {labels.earlier(earlier)}
              </button>
            )}
            {fresh > 0 && <b className="chat-fresh">{isNarrow ? labels.freshShort(fresh) : labels.fresh(fresh)}</b>}
            {!solved && there.length > 0 && (
              <button type="button" className="chat-tool" onClick={card.solve}>
                {labels.solve}
              </button>
            )}
          </>
        )}
      </header>
      <div className="chat-place" style={{ height }}>
        <div className="chat-stage" data-covered={isListing || undefined}>
          {children}
        </div>
        {isListing && <AllMessages card={card} onClose={closeList} />}
        {opened && !opened.isGone && <Opened key={opened.id} card={card} message={opened} from={shown!.from} onAnswer={() => setIsListing(false)} />}
      </div>
      <p className="chat-hidden" role="status">
        {card.said}
      </p>
    </section>
  );
}

/** What was just done, and the way back. For a while it takes the place of the buttons. */
function Notice({ card }: { card: CardState }) {
  const { past, labels, solved, me } = card;
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!element.current?.matches(':hover, :focus-within')) card.settle();
    }, 9000);
    return () => clearInterval(timer);
  }, [past]);
  return (
    <div className="chat-notice" ref={element}>
      <span>{past?.of === 'solved' && solved ? labels.solved(card.name(me), card.time(solved.at)) : labels.gone(card.name(me))}</span>
      <button type="button" data-key="undo" onClick={card.undo}>
        {labels.undo}
      </button>
    </div>
  );
}

/** Every message in one list, on both grounds. */
function AllMessages({ card, onClose }: { card: CardState; onClose: () => void }) {
  const { labels, messages } = card;
  const thread = useThread<HTMLOListElement>(messages.length);
  useEffect(() => {
    thread.element.current?.querySelector<HTMLElement>('li:last-child [data-message]')?.focus();
  }, []);
  return (
    <div className="chat-all" role="dialog" aria-label={labels.all}>
      <header>
        <h4>{labels.all}</h4>
        <Close label={labels.close} onClick={onClose} />
      </header>
      <ol ref={thread.element} onScroll={thread.onScroll}>
        {messages.map((message) => (
          <li key={message.id} data-side={message.to}>
            <Entry card={card} message={message} face={17} from={`listed ${message.id}`} />
          </li>
        ))}
      </ol>
      {thread.below > 0 && (
        <button type="button" className="chat-down" onClick={thread.toEnd}>
          {labels.freshShort(thread.below)}
        </button>
      )}
    </div>
  );
}

const Close = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" className="chat-close" aria-label={label} onClick={onClick}>
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5 2.5l11 11M13.5 2.5l-11 11" />
    </svg>
  </button>
);

/** One message with all its words, who can read it, and what can be done with it. It lies on the ground of its side, beside the message. */
function Opened({ card, message, from, onAnswer }: { card: CardState; message: Message; from: string; onAnswer: () => void }) {
  const { labels, me, solved, answered } = card;
  const { by, to, at, state } = message;
  const element = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<CSSProperties>({});

  useLayoutEffect(() => {
    const own = element.current!;
    const stage = own.parentElement!;
    const press = stage.querySelector(`[data-key="${CSS.escape(from)}"]`)!.getBoundingClientRect();
    const edge = stage.getBoundingClientRect();
    const [left, top] = [press.left - edge.left, press.top - edge.top];
    const [below, above] = [top + press.height + 6, top - own.offsetHeight - 6];
    const lowest = stage.offsetHeight - own.offsetHeight - 8;
    const wanted = below < lowest ? below : above > -60 ? above : top;
    setPlace({
      left: Math.max(8, Math.min(stage.offsetWidth - own.offsetWidth - 8, left + Math.min(press.width, 460) / 2 - own.offsetWidth / 2)),
      top: Math.max(-60, Math.min(lowest, wanted)),
    });
  }, [from, card.width]);
  useEffect(() => {
    const own = element.current!;
    (own.querySelector<HTMLElement>('.chat-actions button') ?? own.querySelector<HTMLElement>('.chat-close')!).focus({ preventScroll: true });
  }, [from]);

  const close = () => card.show(null);
  const act = (key: string, label: string, action: () => void) => (
    <button
      type="button"
      key={key}
      onClick={() => {
        close();
        action();
      }}
    >
      {label}
    </button>
  );
  const answer = () => {
    onAnswer();
    card.answer(message);
  };

  return (
    <div
      ref={element}
      className="chat-opened chat-ground"
      data-side={to}
      role="dialog"
      aria-label={card.aloud(message)}
      style={place}
      onBlur={({ relatedTarget, currentTarget }) => {
        if (relatedTarget && !currentTarget.contains(relatedTarget)) close();
      }}
    >
      <header>
        <Face card={card} of={by} radius={20} />
        <div>
          <b>{[`${card.name(by)}, ${card.when(at)}`, ...card.noteOn(message)].join('. ')}</b>
          <span>{card.side(to).reads}</span>
        </div>
        <Close
          label={labels.close}
          onClick={() => {
            close();
            card.goTo(from);
          }}
        />
      </header>
      <p>{message.text}</p>
      {fileOf(message) && <File of={message} />}
      <Photo of={message} />
      <div className="chat-actions">
        {state === 'failed' && act('again', labels.again, () => card.again(message))}
        {!solved && !state && (message === answered ? act('letGo', labels.letGo, card.letGo) : act('answer', labels.answer, answer))}
        {by === me && state !== 'sending' && act('back', labels.takeBack, () => card.takeBack(message))}
      </div>
    </div>
  );
}

/* ---- What the drawings are made of ---- */

/** A person in a round. */
export function Face({ card, of, radius, isNew }: { card: CardState; of: string; radius: number; isNew?: boolean }) {
  return (
    <span className="chat-face" style={{ '--face': `${radius * 2}px` } as CSSProperties} data-new={isNew || undefined} aria-hidden="true">
      <Portrait card={card} of={of} />
    </span>
  );
}

/** The picture of a person, or the first letters of the name. */
export function Portrait({ card, of }: { card: CardState; of: string }) {
  const { name, picture } = card.person(of);
  return (
    <span className="chat-portrait" data-letters={picture ? undefined : ''}>
      {picture ?? lettersOf(name)}
    </span>
  );
}

/** The photo of a message, if it has an `image`. */
export const Photo = ({ of: { photo, isGone } }: { of: Message }) =>
  photo?.image && !isGone ? (
    <span className="chat-photo" role="img" aria-label={photo.label}>
      {photo.image}
    </span>
  ) : null;

/** The name of the file that a message brings, if it has no `image`. */
export const fileOf = ({ photo, isGone }: Message) => (photo && !photo.image && !isGone ? (photo.name ?? photo.label) : undefined);

export const File = ({ of }: { of: Message }) => (
  <span className="chat-file" title={fileOf(of)}>
    {fileOf(of)}
  </span>
);

type EntryProps = {
  card: CardState;
  message: Message;
  /** `line`: the name beside the words. `stack`: above them. `loud`: large words. `apart`: large words under the face. */
  look?: 'line' | 'stack' | 'loud' | 'apart';
  /** Half of how wide the face is. 0 for none. */
  face?: number;
  size?: number;
  /** The most lines before the words are cut. One press shows all of them. */
  most?: number;
  /** The name its press can be found by. */
  from?: string;
  /** The design draws the file in a place of its own. */
  hasNoFile?: boolean;
};

/** A message on a drawing. It can be pressed, and says when it was not sent. */
export function Entry({ card, message, look = 'stack', face = 15, size = 16, most = 4, from = `message ${message.id}`, hasNoFile }: EntryProps) {
  const { id, by, at, isGone, state } = message;
  const note = card.noteOn(message);
  const isLarge = look === 'loud' || look === 'apart';
  const style = { '--face': `${face * 2}px`, '--size': `${size}px`, '--line': `${Math.round(size * (isLarge ? 1.22 : 1.38))}px`, '--most': most } as CSSProperties;
  const when = look === 'line' ? note[0] === card.labels.sending ? note[0] : card.day(at) || card.time(at) : '';
  return (
    <div className={`chat-entry chat-${look}`} style={style} data-gone={isGone || undefined}>
      <button
        type="button"
        className="chat-press"
        data-message={isGone ? undefined : id}
        data-key={from}
        disabled={isGone}
        aria-label={card.aloud(message, note.join(', '))}
        onClick={() => card.show({ id, from })}
      >
        {face > 0 && <Face card={card} of={by} radius={face} isNew={card.isNew(message)} />}
        {look === 'line' ? (
          <span className="chat-who">
            <b>{card.name(by)}</b>
            <span>{when}</span>
          </span>
        ) : (
          <span className="chat-who" data-fresh={card.isNew(message) || undefined}>
            <b>{`${card.name(by)}, ${card.when(at)}`}</b>
            {note.length > 0 && (
              <span>
                {note.map((piece, i) => (
                  <span key={piece}>{i ? `, ${piece}` : piece}</span>
                ))}
              </span>
            )}
          </span>
        )}
        <span className="chat-text">{card.text(message)}</span>
        {!hasNoFile && fileOf(message) && <File of={message} />}
      </button>
      {state === 'failed' && <Again card={card} message={message} />}
    </div>
  );
}

type ListProps = Omit<EntryProps, 'message'> & { list: { items: Message[]; shown: Message[] }; gap: number };

/** Messages under each other. Those without room stay on the page out of sight, so it is known how high they are. */
export const List = ({ list: { items, shown }, gap, ...entry }: ListProps) => (
  <ol className="chat-list" style={{ gap }}>
    {items.map((message) => (
      <li key={message.id} data-part={partOf(message)} data-out={!shown.includes(message) || undefined}>
        <Entry message={message} {...entry} />
        <Photo of={message} />
      </li>
    ))}
  </ol>
);

/** Who reads what is written here. While the card asks, its question stands in this place. */
export function Reads({ card, face = 15 }: { card: CardState; face?: number }) {
  const { reader, client, team, labels, solved, isAsking } = card;
  if (solved) return null;
  const readers = reader === 'client' ? [client] : team;
  return (
    <div className="chat-reads" data-asking={isAsking || undefined}>
      <span className="chat-crowd">
        {readers.slice(0, 6).map((id) => (
          <span key={id}>
            <Face card={card} of={id} radius={face} />
          </span>
        ))}
      </span>
      <b>{isAsking ? labels.check(card.first(client)) : card.side(reader).reads}</b>
    </div>
  );
}

/** Changes who reads what is written. */
export function Swap({ card, isFlat = false }: { card: CardState; isFlat?: boolean }) {
  const { reader, client, solved } = card;
  if (solved) return null;
  const to = otherSide(reader);
  return (
    <button type="button" className="chat-swap" data-side={isFlat ? undefined : to} onClick={() => card.writeTo(to)}>
      {to === 'client' && <Face card={card} of={client} radius={15} />}
      {card.side(to).write}
    </button>
  );
}

/** Three dots and a name, where that side can be seen. */
export function Typing({ card, on }: { card: CardState; on: Reader }) {
  const { writing, labels } = card;
  if (writing?.to !== on) return null;
  return (
    <span className="chat-typing">
      <i />
      <i />
      <i />
      {labels.writing(card.first(writing.by))}
    </span>
  );
}

/** The sheet you write on. */
export function Field({ card, height }: { card: CardState; height: number }) {
  const { labels, reader, solved, draft, isAsking, client } = card;
  if (solved) {
    return (
      <div className="chat-field chat-solved" style={{ height }}>
        <b>{labels.solved(card.name(solved.by), card.time(solved.at))}</b>
        <button type="button" className="chat-tool" data-key="reopen" onClick={card.reopen}>
          {labels.reopen}
        </button>
      </div>
    );
  }
  const { write, reads, send } = card.side(reader);
  return (
    <div className="chat-field" data-side={reader} style={{ height }}>
      <div>
        <textarea
          data-key="field"
          aria-label={`${write}. ${reads}`}
          placeholder={write}
          value={draft}
          onChange={({ target }) => card.write(target.value)}
          onKeyDown={card.onFieldKey}
        />
        <small>
          <span>{labels.keys}</span>
          <span>{labels.keysShort}</span>
        </small>
        <button type="button" className="chat-send" onClick={() => card.send(isAsking)}>
          {isAsking ? labels.yes(card.first(client)) : send}
        </button>
      </div>
    </div>
  );
}

/** Who reads it, the way to the other side, and the field. In a narrow card the way has its own row below. */
export const Write = ({ card, height }: { card: CardState; height: number }) => (
  <div className="chat-write">
    <header>
      <Reads card={card} />
      {!card.isNarrow && <Swap card={card} />}
    </header>
    <Field card={card} height={height} />
    {card.isNarrow && (
      <footer>
        <Swap card={card} />
      </footer>
    )}
  </div>
);

/** A place that opens the words of a message when you point at it. */
export const Tip = ({ card, message }: { card: CardState; message: Message }) => (
  <span className="chat-tip chat-ground" aria-hidden="true">
    <b>{[`${card.name(message.by)}, ${card.when(message.at)}`, ...card.noteOn(message)].join('. ')}</b>
    {card.text(message)}
  </span>
);

/** Sends a message again that did not arrive. */
export const Again = ({ card, message }: { card: CardState; message: Message }) => (
  <button type="button" className="chat-again" onClick={() => card.again(message)}>
    {`${card.labels.failed}. ${card.labels.again}`}
  </button>
);

/** A person who stands free, cut off by what is in front. `width` is that of the shoulders. */
export const Standing = ({ card, of, width }: { card: CardState; of: string; width: number }) => (
  <span className="chat-standing" style={{ '--face': `${width * 0.867}px` } as CSSProperties} aria-hidden="true">
    <Portrait card={card} of={of} />
  </span>
);

/** Stands where the first message will be. */
export const Nothing = ({ card: { labels }, size = 28 }: { card: CardState; size?: number }) => (
  <p className="chat-nothing" style={{ '--size': `${size}px` } as CSSProperties}>
    <b>{labels.none}</b>
    {labels.first}
  </p>
);

/** Where it is, and how round. */
export type Corner = [x: number, y: number, radius: number];

/** A shape with round corners. A corner never takes more than half of a side. */
export function rounded(corners: Corner[]) {
  const steps = corners.map(([x, y, radius], i) => {
    const towards = ([toX, toY]: Corner) => {
      const length = Math.hypot(toX - x, toY - y) || 1;
      const reach = Math.min(radius, length / 2);
      return (part: number) => `${(x + ((toX - x) / length) * reach * part).toFixed(1)} ${(y + ((toY - y) / length) * reach * part).toFixed(1)}`;
    };
    const before = towards(corners.at(i - 1)!);
    const after = towards(corners[(i + 1) % corners.length]!);
    return `${i ? 'L' : 'M'}${before(1)}C${before(0.45)} ${after(0.45)} ${after(1)}`;
  });
  return `${steps.join('')}Z`;
}
