import { Fragment, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { ChatProps, Message, Reader } from './data';
import { Icon } from './everyday-icon';
import { Face, MessageRow } from './everyday-message';
import { Writing } from './everyday-writing';
import { useThread } from './hooks';
import { useChat } from './use-chat';
import type { ChatState } from './use-chat';
import './everyday.css';

/** So many older messages come with one press. */
const PAGE = 20;

/** The chat that Soft, Sheet and Two-tone share: the talk above, the field below. The look is all CSS. */
export function EverydayChat({ look, ...props }: ChatProps & { look: 'chat-soft' | 'chat-sheet' | 'chat-two-tone' }) {
  const card = useRef<HTMLElement>(null);
  const chat = useChat(props, card);
  const { labels, solved, isOpen, past } = chat;
  // A message that never arrived leaves nothing behind when it is taken back, only the way back
  const messages = chat.messages.filter(({ id, isGone, state }) => !isGone || state !== 'failed' || (past?.of === 'message' && past.id === id));
  const count = messages.filter(({ isGone }) => !isGone).length;

  return (
    <section
      ref={card}
      className={`chat-everyday ${look}`}
      data-small={!isOpen || undefined}
      aria-label={`${labels.messages}, ${props.title}`}
      onKeyDown={(event) => event.key === 'Escape' && chat.escape() && event.preventDefault()}
    >
      <div className="chat-everyday-card">
        <header className="chat-everyday-head">
          <div>
            <h3>{labels.messages}</h3>
            <p>{[props.title, count > 0 && labels.count(count)].filter(Boolean).join(', ')}</p>
          </div>
          {count > 0 && !solved && isOpen && (
            <button type="button" className="chat-everyday-button" onClick={chat.solve}>
              <Icon name="tick" />
              <span>{labels.solve}</span>
            </button>
          )}
          {messages.length > 0 && (
            <button type="button" className="chat-everyday-button" aria-expanded={isOpen} aria-label={isOpen ? labels.showLess : labels.showAll} onClick={() => chat.setIsOpen(!isOpen)}>
              <Icon name={isOpen ? 'up' : 'down'} />
            </button>
          )}
        </header>
        <div className="chat-everyday-body">
          <Thread key={String(isOpen)} chat={chat} messages={messages} />
          {isOpen && !solved && <Writing chat={chat} />}
          {isOpen && solved && (
            <div className="chat-everyday-solved">
              <Icon name="tick" />
              <b>{labels.solved(chat.first(solved.by), chat.time(solved.at))}</b>
              <button type="button" className="chat-everyday-link" data-key="reopen" onClick={chat.reopen}>
                {labels.reopen}
              </button>
            </div>
          )}
        </div>
        <p className="chat-everyday-hidden" role="status">
          {chat.said}
        </p>
      </div>
    </section>
  );
}

type Stretch = { to: Reader; messages: Message[]; isNew: boolean; goesOn: boolean };

/** The talk, cut wherever other people can read it, and before the first new message. */
function stretchesOf(messages: Message[], firstNew: Message | undefined) {
  const stretches: Stretch[] = [];
  for (const message of messages) {
    const last = stretches.at(-1);
    const goesOn = last?.to === message.to;
    if (goesOn && message !== firstNew) last.messages.push(message);
    else stretches.push({ to: message.to, messages: [message], isNew: message === firstNew, goesOn });
  }
  return stretches;
}

/** The messages. In the small form only the one that waits for you, or the last one. */
function Thread({ chat, messages }: { chat: ChatState; messages: Message[] }) {
  const { labels, side, isOpen, me, solved, writing } = chat;
  const thread = useThread<HTMLDivElement>(messages.length, !!writing);
  const news = messages.filter(chat.isNew);
  // What you have read is folded away, but for the last one: there the talk goes on
  const [from, setFrom] = useState(() => Math.max(0, news[0] ? messages.indexOf(news[0]) - 1 : messages.length - PAGE));
  const [stop, setStop] = useState('');
  const [isUp, setIsUp] = useState(false);
  /** How far it was to the end before older messages came. */
  const rest = useRef(0);

  const newest = messages.at(-1);
  useEffect(() => {
    if (newest?.by === me) thread.toEnd();
  }, [newest?.id]);
  // What you were reading stays where it is
  useEffect(() => {
    const element = thread.element.current;
    if (!element || !rest.current) return;
    element.scrollTop = element.scrollHeight - rest.current;
    element.querySelector<HTMLElement>('[data-message][tabindex="0"]')?.focus({ preventScroll: true });
  }, [from]);

  if (!newest) {
    return (
      <div className="chat-everyday-empty">
        <Icon name="mail" />
        <b>{labels.none}</b>
        <p>{labels.first}</p>
      </div>
    );
  }

  const visible = isOpen ? messages.slice(from) : [messages.findLast(chat.isWaiting) ?? newest];
  const stretches = stretchesOf(visible, isOpen ? news[0] : undefined);
  const typing = isOpen ? writing : null;
  if (typing && stretches.at(-1)?.to !== typing.to) stretches.push({ to: typing.to, messages: [], isNew: false, goesOn: false });
  // The Tab key stops at one message, the arrows go on from there
  const stopsAt = visible.some(({ id }) => id === stop) ? stop : visible.at(-1)?.id;

  const showEarlier = () => {
    const { scrollHeight, scrollTop } = thread.element.current!;
    rest.current = scrollHeight - scrollTop;
    setStop(messages[from - 1]!.id);
    setFrom(Math.max(0, from - PAGE));
  };
  const answer = (message: Message) => {
    if (!isOpen) chat.setIsOpen(true);
    chat.answer(message);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const message = chat.find(target.dataset.message ?? null);
    if (!message) return;
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-message]')];
    const at = all.indexOf(target);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key];
    if (to !== undefined) all[to]?.focus();
    else if (solved || message.isGone || message.state) return;
    else if (event.key === 'Enter' && message.by !== me) answer(message);
    else if (event.key === 'Delete' && message.by === me) chat.takeBack(message);
    else return;
    event.preventDefault();
  };

  return (
    <>
      <div
        ref={thread.element}
        className="chat-everyday-thread"
        data-up={isUp || undefined}
        onScroll={({ currentTarget }) => {
          thread.onScroll();
          setIsUp(currentTarget.scrollTop > 4);
        }}
        onFocus={({ target }) => target.dataset.message && setStop(target.dataset.message)}
        onKeyDown={onKeyDown}
      >
        {isOpen && from > 0 && (
          <p className="chat-everyday-earlier">
            <button type="button" className="chat-everyday-link" onClick={showEarlier}>
              {labels.earlier(from)}
            </button>
          </p>
        )}
        {stretches.map((stretch) => (
          <Fragment key={stretch.messages[0]?.id ?? 'typing'}>
            {stretch.isNew && (
              <p className="chat-everyday-new">
                <span>{labels.fresh(news.length)}</span>
              </p>
            )}
            <section className="chat-everyday-stretch" data-to={stretch.to} data-goes-on={stretch.goesOn || undefined} aria-label={side(stretch.to).only}>
              <h4>
                <span>
                  <Icon name={stretch.to === 'team' ? 'lock' : 'mail'} />
                  {side(stretch.to).only}
                </span>
              </h4>
              <ol>
                {stretch.messages.map((message) => (
                  <MessageRow key={message.id} chat={chat} message={message} before={messages[messages.indexOf(message) - 1]} isStop={message.id === stopsAt} onAnswer={answer} />
                ))}
                {typing && stretch === stretches.at(-1) && (
                  <li className="chat-everyday-typing">
                    <Face chat={chat} of={typing.by} />
                    <p>
                      {labels.writing(chat.person(typing.by).name)}
                      <i />
                      <i />
                      <i />
                    </p>
                  </li>
                )}
              </ol>
            </section>
          </Fragment>
        ))}
      </div>
      {thread.below > 0 && (
        <button
          type="button"
          className="chat-everyday-below"
          onClick={() => {
            thread.toEnd();
            chat.goTo('field');
          }}
        >
          <Icon name="down" />
          {labels.below(thread.below)}
        </button>
      )}
    </>
  );
}
