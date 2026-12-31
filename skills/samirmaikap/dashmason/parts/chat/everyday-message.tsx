import { useState } from 'react';
import { lettersOf } from './data';
import type { Message } from './data';
import { Icon } from './everyday-icon';
import type { ChatState } from './use-chat';

/** Longer texts show three lines at first. */
const LONG = 220;

/** The picture of a person, or the first letters of the name. */
export function Face({ chat, of }: { chat: ChatState; of: string }) {
  const { name, picture } = chat.person(of);
  return (
    <span className="chat-everyday-face" aria-hidden="true">
      {picture ?? lettersOf(name)}
    </span>
  );
}

type MessageRowProps = {
  chat: ChatState;
  message: Message;
  /** The message just above. If this one answers another, its words stand here too. */
  before: Message | undefined;
  /** The Tab key stops here. */
  isStop: boolean;
  onAnswer: (message: Message) => void;
};

/** One message with what can be done with it. */
export function MessageRow({ chat, message, before, isStop, onAnswer }: MessageRowProps) {
  const { labels, me, solved, past } = chat;
  const { id, by, at, text, photo, state, isGone } = message;
  const [isWhole, setIsWhole] = useState(false);
  const isMine = by === me;
  const isWaiting = chat.isWaiting(message);
  const isLong = text.length > LONG;
  const nameOf = (person: string) => (person === me ? labels.you : chat.person(person).name);
  const answered = message.answers === before?.id ? undefined : chat.find(message.answers ?? null);
  const press = { tabIndex: isStop ? 0 : -1, 'data-message': id, 'data-key': `message ${id}` };

  if (isGone) {
    return (
      <li className="chat-everyday-message" data-gone data-mine={isMine || undefined}>
        <p className="chat-everyday-bubble" {...press}>
          {chat.text(message)}
          {past?.of === 'message' && past.id === id && (
            <button type="button" className="chat-everyday-link" data-key="undo" onClick={chat.undo}>
              {labels.undo}
            </button>
          )}
        </p>
      </li>
    );
  }
  return (
    <li className="chat-everyday-message" data-mine={isMine || undefined} data-waits={isWaiting || undefined} data-failed={state === 'failed' || undefined}>
      <Face chat={chat} of={by} />
      <div className="chat-everyday-bubble" role="article" aria-label={chat.aloud(message, chat.noteOn(message).join(', '))} data-photo={photo?.image ? '' : undefined} {...press}>
        <p className="chat-everyday-who">
          <b>{nameOf(by)}</b>
          <span>{state === 'sending' ? labels.sending : chat.when(at)}</span>
          {isMine && state !== 'sending' && (
            <button type="button" className="chat-everyday-link" onClick={() => chat.takeBack(message)}>
              {labels.takeBack}
            </button>
          )}
          {!isMine && !isWaiting && !solved && (
            <button type="button" className="chat-everyday-link" onClick={() => onAnswer(message)}>
              {labels.reply}
            </button>
          )}
        </p>
        {answered && (
          <p className="chat-everyday-quote">
            <b>{nameOf(answered.by)}</b> {chat.text(answered)}
          </p>
        )}
        <p className="chat-everyday-text" data-folded={(isLong && !isWhole) || undefined}>
          {text}
        </p>
        {photo?.image ? (
          <span className="chat-everyday-photo" role="img" aria-label={photo.label}>
            {photo.image}
          </span>
        ) : (
          photo && <p className="chat-everyday-file">{photo.name ?? photo.label}</p>
        )}
        {isLong && (
          <button type="button" className="chat-everyday-link" aria-expanded={isWhole} onClick={() => setIsWhole(!isWhole)}>
            {isWhole ? labels.showLess : labels.showAll}
          </button>
        )}
        {isWaiting && (
          <p className="chat-everyday-state">
            <Icon name="clock" />
            {labels.waits}
            <button type="button" onClick={() => onAnswer(message)}>
              {labels.answer}
            </button>
          </p>
        )}
        {state === 'failed' && (
          <p className="chat-everyday-state">
            <Icon name="alarm" />
            {labels.failed}
            <button type="button" onClick={() => chat.again(message)}>
              {labels.again}
            </button>
          </p>
        )}
      </div>
    </li>
  );
}
