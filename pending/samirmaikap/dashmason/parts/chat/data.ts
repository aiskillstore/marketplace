import type { ReactNode } from 'react';

/** Who can read a message: only the team, or the client as well. */
export type Reader = 'team' | 'client';

export type Person = {
  id: string;
  name: string;
  /** What everybody calls them. Without it the first word of the name. */
  short?: string;
  /** Head and shoulders with nothing behind them, square. Without it the first letters of the name stand there. */
  picture?: ReactNode;
};

export type Message = {
  id: string;
  /** The `id` of a person. */
  by: string;
  to: Reader;
  /** An ISO date with its time. */
  at: string;
  text: string;
  /** The `id` of the message this one answers. */
  answers?: string;
  /** The `id` of the person who has to answer. It waits until an answer is there. */
  asks?: string;
  /** The `id` of a topic. */
  topic?: string;
  /** What it shows, in words, and the name of its file. The name stands there as a small piece, or the photo itself if you hand in an `image`. */
  photo?: { label: string; name?: string; image?: ReactNode };
  /** On its way, or it did not arrive. */
  state?: 'sending' | 'failed';
  /** Taken back. Nobody sees the words any more, only that there was a message. */
  isGone?: boolean;
};

/** Something a message can be about. Shelf and Stem sort the talk by it. */
export type Topic = {
  id: string;
  label: string;
};

export type Solved = { by: string; at: string };

export type ChatProps = {
  /** What the talk is about, such as an order. */
  title: string;
  people: Person[];
  /** The `id` of the person who sits in front of it. */
  me: string;
  /** The `id` of the client. Everybody else belongs to the team. */
  client: string;
  /** The messages, the oldest first. */
  value?: Message[];
  defaultValue?: Message[];
  onChange?: (value: Message[]) => void;
  /** Takes a message to your server. If the promise fails, the message says so and can be sent again. */
  onSend?: (message: Message) => Promise<unknown> | void;
  /** Who will read what is being written. */
  reader?: Reader;
  /** Default: `team`, in Zip `client`. */
  defaultReader?: Reader;
  onReaderChange?: (reader: Reader) => void;
  /** Who solved it and when. `null` while it is open. */
  solved?: Solved | null;
  defaultSolved?: Solved | null;
  onSolvedChange?: (solved: Solved | null) => void;
  /** `false` for the small form. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Who is writing at the moment, and to whom. */
  writing?: { by: string; to: Reader } | null;
  /** An ISO date with its time. Later messages count as new. Without it none does. */
  seen?: string;
  /** An ISO date with its time, for "2 min" and "Yesterday". Without it the newest message counts as now. */
  now?: string;
  topics?: Topic[];
  /** Default: `en-US`. */
  locale?: string;
  /** The zone for times that end in `Z` or an offset. Other times are shown as you write them. Default: `UTC`. */
  timeZone?: string;
  labels?: Partial<ChatLabels>;
};

/** Every word the chat adds to yours. */
export const defaultLabels = {
  messages: 'Messages',
  /** The words of each side. `reads` stands where you write, before you write. */
  team: {
    only: 'Team only',
    to: 'To the team',
    reads: 'Only the team can read this',
    write: 'Write to the team',
    send: 'Send to the team',
    changed: 'Now only the team can read it',
  },
  client: (name: string) => ({
    only: `With ${name}`,
    to: `To ${name}`,
    reads: `${name} can read this`,
    write: `Write to ${name}`,
    send: `Send to ${name}`,
    changed: `Now ${name} can read it`,
  }),
  you: 'You',
  yesterday: 'Yesterday',
  count: (messages: number) => (messages === 1 ? '1 message' : `${messages} messages`),
  earlier: (messages: number) => `${messages} earlier`,
  fresh: (messages: number) => `${messages} new since you were here`,
  freshShort: (messages: number) => `${messages} new`,
  below: (messages: number) => `New: ${messages === 1 ? '1 message' : `${messages} messages`}`,
  all: 'All messages',
  none: 'No messages yet',
  first: 'Write the first one',
  calm: 'Nothing waits for you',
  /** A topic nobody has written about. Only in Stem. */
  noneOn: 'Nothing here yet',
  waits: 'Waits for you',
  minutes: (minutes: number) => `${minutes} min`,
  writing: (name: string) => `${name} is writing`,
  keys: 'Enter sends, Shift and Enter makes a new line',
  keysShort: 'Enter sends',
  /** Words begun for the team are about to go to the client. */
  check: (name: string) => `Written for the team. Send it to ${name}?`,
  yes: (name: string) => `Yes, send to ${name}`,
  sending: 'Sending',
  sent: 'Sent',
  failed: 'Not sent',
  again: 'Try again',
  answer: 'Answer',
  answering: 'You answer this',
  reply: 'Reply',
  replyTo: (name: string) => `Reply to ${name}`,
  letGo: 'Do not answer this',
  takeBack: 'Take back',
  gone: (name: string) => `${name} took a message back`,
  undo: 'Undo',
  solve: 'Mark as solved',
  solved: (name: string, time: string) => `Solved by ${name === 'You' ? 'you' : name}, ${time}`,
  reopen: 'Open again',
  showAll: 'Show all',
  showLess: 'Show less',
  close: 'Close',
};

export type ChatLabels = typeof defaultLabels;

export const otherSide = (reader: Reader): Reader => (reader === 'team' ? 'client' : 'team');

/** The first letters of a name, for a person without a picture. */
export const lettersOf = (name: string) =>
  name
    .split(/[\s-]+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('');

/** Messages that answer each other lie in one talk. */
export function talksOf(messages: Message[]) {
  const talks: Message[][] = [];
  for (const message of messages) {
    const talk = message.answers && talks.find((other) => other.some(({ id }) => id === message.answers));
    if (talk) talk.push(message);
    else talks.push([message]);
  }
  return talks;
}

/** The messages about one topic. What the team said about it and what the client can read never lie together. */
export function topicsOf(messages: Message[]) {
  const topics = new Map<string, Message[]>();
  for (const message of messages) {
    const key = `${message.topic} ${message.to}`;
    topics.set(key, [...(topics.get(key) ?? []), message]);
  }
  return [...topics.values()];
}

/** The last message of a topic that was not taken back. */
export const lastOf = (topic: Message[]) => topic.findLast(({ isGone }) => !isGone) ?? topic.at(-1)!;

/** Reads a time as the clock on the wall shows it, so that a server and a browser in different zones write the same. */
function clockReader(timeZone: string) {
  // Swedish writes a time as 2026-12-19 14:06:00, which can be read back
  const clock = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'medium' });
  return (iso: string) => Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(iso) ? `${clock.format(Date.parse(iso)).replace(' ', 'T')}Z` : `${iso}Z`);
}

const DAY = 86_400_000;

export type ChatWords = ReturnType<typeof wordsFor>;

/** Everything the chat says, in the words and the language of its props. */
export function wordsFor({ people, me, client, labels: given, locale = 'en-US', timeZone = 'UTC', now }: ChatProps, newest: string | undefined) {
  const labels: ChatLabels = { ...defaultLabels, ...given };
  const read = clockReader(timeZone);
  const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const present = now ?? newest;
  const today = present ? Math.floor(read(present) / DAY) : 0;

  const person = (id: string): Person => people.find((other) => other.id === id) ?? { id, name: id };
  const first = (id: string) => person(id).short ?? person(id).name.split(' ')[0]!;
  const name = (id: string) => (id === me ? labels.you : first(id));
  const side = (reader: Reader) => (reader === 'team' ? labels.team : labels.client(first(client)));
  const time = (iso: string) => clock.format(read(iso));
  /** Empty for today. */
  const day = (iso: string) => {
    const ago = today - Math.floor(read(iso) / DAY);
    // British English writes "Sept", all other months have three letters
    return ago <= 0 ? '' : ago === 1 ? labels.yesterday : date.format(read(iso)).replace(/\bSept\b(?!\.)/, 'Sep');
  };
  const when = (iso: string) => [day(iso), time(iso)].filter(Boolean).join(' ');

  return {
    labels,
    person,
    first,
    name,
    side,
    time,
    day,
    when,
    isLater: (one: string, other: string) => read(one) > read(other),
    /** Whole minutes from then to now. */
    minutesSince: (iso: string) => (now ? Math.floor((read(now) - read(iso)) / 60_000) : 0),
    text: (message: Message) => (message.isGone ? labels.gone(name(message.by)) : message.text),
    /** A message as one sentence, for a screen reader. */
    aloud(message: Message, note = '') {
      const { by, to, at, text, photo, state } = message;
      const about = message.isGone ? [labels.gone(name(by))] : [text, photo?.label, photo?.name, state === 'failed' && labels.failed];
      return [`${name(by)} ${when(at)}`, note, to === 'team' ? labels.team.only : side(to).reads].filter(Boolean).join(', ').concat(`: ${about.filter(Boolean).join(', ')}`);
    },
  };
}
