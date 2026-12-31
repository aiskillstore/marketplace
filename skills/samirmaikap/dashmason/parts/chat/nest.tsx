'use client';

import type { ChatProps, Message } from './data';
import { talksOf } from './data';
import { Card, Entry, Field, File, fileOf, fit, largeSize, linesOf, Nothing, partOf, Photo, Reads, Swap, Typing, useCard } from './card';
import type { CardState } from './card';
import './nest.css';

const GAP = 10;
/** What a level keeps free below and beside the next one. */
const INSET = 8;

/** The answer lies in the question, the thanks in the answer. An open question has an empty place. */
export function ChatNest(props: ChatProps) {
  const card = useCard(props);
  const { messages, reader, width, isNarrow, isSmall, writing } = card;
  const height = isSmall ? 400 : 600;
  const main = card.mainOf(reader);
  const isQuestion = !card.solved && !!main && (card.answered === main || card.isWaiting(main));
  const most = isSmall ? 3 : 4;

  const talks = talksOf(messages.filter((message) => message !== main))
    .slice(-8)
    .map((talk) => talk.slice(-3));
  // The longest talk stands beside the others, in larger words
  const longest = !isNarrow && talks.length > 1 ? talks.findLast((talk) => talk.length === Math.max(...talks.map(({ length }) => length))) : undefined;
  const largest = [21, 20, 19, 18, 17].find((size) => longest && longest.reduce((sum, { text }, i) => sum + 62 + Math.min(most, Math.ceil(linesOf(text, 253 - 16 * i, size) * 1.1)) * size * 1.38, 0) < height) ?? 16;

  const heightOf = (talk: Message[]) =>
    talk.reduce((sum, message) => sum + 30 + card.heightOf(partOf(message)), 0) + INSET * (talk.length - 1) + (talk.length > 1 || talk[0]!.isGone || !talk[0]!.photo ? 0 : fileOf(talk[0]!) ? 52 : isSmall ? 84 : 116);
  const side = fit(
    talks.filter((talk) => talk !== longest),
    height,
    GAP,
    heightOf,
  );
  const visible = [...side.shown.flat(), ...(longest ?? []), ...(main ? [main] : [])];

  const isAlone = !talks.length;
  const column = isAlone ? width : isNarrow ? 372 : 384;
  const isWide = column > 500;
  const face = isSmall || isNarrow ? 13 : 15;

  return (
    <Card card={card} name="nest" height={height} visible={visible}>
      <div className="chat-nest-all">
        {!isAlone && (
          <ol className="chat-nest-talks">
            {side.items.map((talk) => (
              <li key={talk[0]!.id} data-out={!side.shown.includes(talk) || undefined}>
                <Talk card={card} talk={talk} air={side.spare / side.shown.length} radius={30} face={face} size={isNarrow ? 15 : 16} most={most} />
              </li>
            ))}
          </ol>
        )}
        {longest && (
          <div className="chat-nest-longest">
            <Talk card={card} talk={longest} air={height - heightOf(longest)} radius={36} face={face} size={largest} most={most} />
          </div>
        )}
        <div className="chat-nest-open" data-side={reader} data-question={isQuestion || undefined} style={{ width: column }}>
          <div className="chat-nest-main">
            {main ? (
              <Entry card={card} message={main} look={isSmall ? 'loud' : 'apart'} face={isSmall ? 25 : 28} size={largeSize(main.text, column - (isSmall ? 110 : 48), isSmall ? 22 : 32)} most={3} />
            ) : (
              <Nothing card={card} size={isSmall ? 24 : 32} />
            )}
            {writing && <Typing card={card} on={reader} />}
          </div>
          <div className="chat-nest-write chat-ground" data-side={reader} data-depth="1">
            <Reads card={card} />
            <Field card={card} height={isSmall ? (isWide ? 92 : 104) : isWide ? 110 : 164} />
            <Swap card={card} />
          </div>
        </div>
      </div>
    </Card>
  );
}

type TalkProps = { card: CardState; talk: Message[]; level?: number; air: number; radius: number; face: number; size: number; most: number };

/** Every message lies in the one it answers. What is left over is shared by all of them. */
function Talk({ level = 0, ...props }: TalkProps) {
  const { card, talk, air, radius, ...entry } = props;
  const [message, ...rest] = talk;
  if (!message) return null;
  const isAlone = !level && !rest.length;
  return (
    <div className="chat-nest-talk chat-ground" data-side={message.to} data-depth={level || undefined} style={{ flexGrow: talk.length, borderRadius: radius - level * 6 }}>
      <div className="chat-nest-message" style={{ paddingTop: isAlone ? undefined : 16 + Math.min(12, air / (level + talk.length) / 4) }}>
        <div data-part={partOf(message)}>
          <Entry card={card} message={message} {...entry} hasNoFile={isAlone} />
        </div>
      </div>
      {isAlone && fileOf(message) && <File of={message} />}
      {isAlone && <Photo of={message} />}
      <Talk {...props} talk={rest} level={level + 1} />
    </div>
  );
}
