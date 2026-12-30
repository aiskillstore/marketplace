import { useEffect, useId, useRef } from 'react';
import { Icon } from './everyday-icon';
import { Face } from './everyday-message';
import type { ChatState } from './use-chat';

/** Where you write. It has the form of what the words turn into: closed for the team, open for the client. */
export function Writing({ chat }: { chat: ChatState }) {
  const { labels, reader, client, answered, isAsking, side, first } = chat;
  const group = useId();
  const words = side(reader);
  const field = useRef<HTMLTextAreaElement>(null);

  // The field grows with its words. Where CSS cannot do that yet, as in Firefox, its height is set here.
  useEffect(() => {
    const element = field.current;
    if (!element || CSS.supports('field-sizing', 'content')) return;
    element.style.height = '0';
    element.style.height = `${element.scrollHeight}px`;
  }, [chat.draft]);

  return (
    <div className="chat-everyday-writing" data-to={reader}>
      <div className="chat-everyday-readers" role="radiogroup" aria-label={words.reads}>
        {(['team', 'client'] as const).map((to) => (
          <label key={to}>
            <input
              type="radio"
              name={group}
              className="chat-everyday-hidden"
              data-key={`reader ${to}`}
              checked={to === reader}
              onChange={() => {
                chat.writeTo(to);
                chat.goTo(`reader ${to}`);
              }}
            />
            <Icon name={to === 'team' ? 'lock' : 'mail'} />
            <span>{side(to).to}</span>
          </label>
        ))}
      </div>
      <div className="chat-everyday-field">
        <p className="chat-everyday-reads">
          {reader === 'team' ? <Icon name="lock" /> : <Face chat={chat} of={client} />}
          <b>{words.reads}</b>
        </p>
        {isAsking && (
          <div className="chat-everyday-over">
            <Icon name="alarm" />
            <b>{labels.check(first(client))}</b>
            <button type="button" className="chat-everyday-link" onClick={() => chat.writeTo('team')}>
              {labels.team.to}
            </button>
          </div>
        )}
        {answered && !isAsking && (
          <div className="chat-everyday-over">
            <Icon name="back" />
            <p>
              <b>{labels.replyTo(first(answered.by))}</b> {answered.text}
            </p>
            <button type="button" className="chat-everyday-close" aria-label={labels.letGo} onClick={chat.letGo}>
              <Icon name="close" />
            </button>
          </div>
        )}
        <div className="chat-everyday-line">
          <textarea
            ref={field}
            rows={1}
            data-key="field"
            aria-label={`${words.write}. ${words.reads}`}
            placeholder={words.write}
            value={chat.draft}
            onChange={({ target }) => chat.write(target.value)}
            onKeyDown={chat.onFieldKey}
          />
          <button type="button" className="chat-everyday-button chat-everyday-send" onClick={() => chat.send(isAsking)}>
            <Icon name="send" />
            <span>{words.send}</span>
          </button>
        </div>
        <p className="chat-everyday-keys">{labels.keys}</p>
      </div>
    </div>
  );
}
