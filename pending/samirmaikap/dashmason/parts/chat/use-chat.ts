import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, RefObject } from 'react';
import { wordsFor } from './data';
import type { ChatProps, Message, Reader } from './data';
import { useOwn } from './hooks';

/** Two presses that come faster than this are one press, and no answer to a question. */
const ONE_PRESS = 500;

export type ChatState = ReturnType<typeof useChat>;

/** What a chat does, without how it looks. */
export function useChat(props: ChatProps, card: RefObject<HTMLElement | null>) {
  const { me, client, people, onSend, writing } = props;
  const [messages, setMessages] = useOwn(props.value, props.defaultValue ?? [], props.onChange);
  const [reader, setReader] = useOwn(props.reader, props.defaultReader ?? 'team', props.onReaderChange);
  const [solved, setSolved] = useOwn(props.solved, props.defaultSolved ?? null, props.onSolvedChange);
  const [isOpen, setIsOpen] = useOwn(props.open, props.defaultOpen ?? true, props.onOpenChange);
  const [draft, setDraft] = useState('');
  /** For whom the words in the field were begun. */
  const [begunFor, setBegunFor] = useState<Reader | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [answering, setAnswering] = useState<string | null>(null);
  /** The message whose topic is open. Only Shelf opens one. */
  const [visited, setVisited] = useState<string | null>(null);
  const [seen, setSeen] = useState(props.seen);
  const [past, setPast] = useState<{ of: 'message'; id: string } | { of: 'solved' } | null>(null);
  const [said, setSaid] = useState('');
  const latest = useRef(messages);
  const askedAt = useRef(0);
  /** The `data-key` of what the keys go on at. */
  const [next, goTo] = useState('');

  const words = wordsFor(props, messages.at(-1)?.at);
  const { labels, first, name, side } = words;
  const find = (id: string | null) => messages.find((message) => message.id === id);
  const isAnswered = ({ id }: Message) => messages.some((other) => other.answers === id && !other.isGone && other.state !== 'failed');
  /** The newest question on this side that nobody has answered yet. */
  const waitingFor = (to: Reader) => (solved ? undefined : messages.findLast((message) => message.to === to && message.asks === me && !message.isGone && !isAnswered(message)));
  const isWaiting = (message: Message) => waitingFor(message.to) === message;
  const isNew = ({ at, by }: Message) => !!seen && by !== me && words.isLater(at, seen);
  const answered = find(answering);
  /** Everybody on the team but you. */
  const team = people.map(({ id }) => id).filter((id) => id !== client && id !== me);

  useEffect(() => {
    if (!next) return;
    card.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(next)}"]`)?.focus({ preventScroll: true });
    goTo('');
  }, [next]);

  const change = (after: Message[]) => {
    latest.current = after;
    setMessages(after);
  };
  // What came in from somebody else is read out once
  useEffect(() => {
    const known = new Set(latest.current.map(({ id }) => id));
    latest.current = messages;
    const arrived = messages.filter(({ id, by }) => !known.has(id) && by !== me);
    if (arrived.length) setSaid(arrived.map((message) => words.aloud(message)).join('. '));
  }, [messages]);

  const place = (message: Message) => {
    const isThere = latest.current.some(({ id }) => id === message.id);
    change(isThere ? latest.current.map((other) => (other.id === message.id ? message : other)) : [...latest.current, message]);
  };
  const post = async (message: Message) => {
    place({ ...message, state: 'sending' });
    try {
      await onSend?.(message);
      place(message);
      setSaid(`${labels.sent}. ${side(message.to).to}`);
    } catch {
      place({ ...message, state: 'failed' });
      setSaid(`${labels.failed}: ${message.text}`);
    }
  };

  const write = (text: string) => {
    setDraft(text);
    setIsAsking(false);
    if (!text.trim()) setBegunFor(null);
    else if (!begunFor) setBegunFor(reader);
  };
  const readBy = (to: Reader) => {
    setIsAsking(false);
    if (to === reader) return;
    setReader(to);
    setSaid(side(to).changed);
  };

  /** Words begun for the team ask once before they go to the client. Only a press on the button answers that. */
  const send = (isSure = false) => {
    const text = draft.trim();
    goTo('field');
    if (!text || solved) return;
    if (reader === 'client' && begunFor === 'team' && !(isSure && isAsking && Date.now() - askedAt.current > ONE_PRESS)) {
      if (isAsking) return;
      askedAt.current = Date.now();
      setIsAsking(true);
      setSaid(labels.check(first(client)));
      return;
    }
    const at = props.now ?? new Date().toISOString();
    const question = waitingFor(reader);
    const topic = find(visited);
    const reply = answered ?? (!topic || question?.topic === topic.topic ? question : undefined);
    const about = reply ?? topic ?? messages.findLast((message) => message.to === reader);
    write('');
    setAnswering(null);
    setPast(null);
    setSeen(at);
    void post({ id: Math.random().toString(36).slice(2), by: me, to: reader, at, text, answers: reply?.id, topic: about?.topic });
  };

  return {
    ...words,
    messages,
    team,
    me,
    client,
    reader,
    solved,
    isOpen,
    draft,
    isAsking,
    answered,
    visited: find(visited),
    writing: solved ? null : writing,
    past,
    said,
    find,
    waitingFor,
    isWaiting,
    isNew,
    goTo,
    write,
    setIsOpen,

    /** The message you answer, else the newest question that waits for you on either side. */
    asked: answered ?? messages.findLast(isWaiting),

    /** What there is to say about a message now, in pieces: the last ones can be left out. */
    noteOn(message: Message) {
      if (message.state === 'sending') return [labels.sending];
      if (message === answered) return [labels.answering];
      if (!isWaiting(message)) return [];
      const minutes = words.minutesSince(message.at);
      return minutes > 0 ? [labels.waits, labels.minutes(minutes)] : [labels.waits];
    },
    /** What stands large on a side: the message you answer, else the question that waits, else the last word. */
    mainOf: (to: Reader) => (answered?.to === to ? answered : (waitingFor(to) ?? messages.findLast((message) => message.to === to && !message.isGone))),

    /** What is typed stays, and is never sent by this. */
    writeTo(to: Reader) {
      if (answered && answered.to !== to) setAnswering(null);
      setVisited(null);
      readBy(to);
      goTo('field');
    },
    send,
    /** Enter sends, Shift and Enter makes a new line. A key held down sends once. */
    onFieldKey(event: KeyboardEvent) {
      if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
      event.preventDefault();
      if (!event.repeat) send();
    },
    again(message: Message) {
      void post({ ...message, state: undefined });
    },
    answer(message: Message) {
      setAnswering(message.id);
      setVisited(null);
      readBy(message.to);
      setSaid(`${labels.answering}: ${message.text}`);
      goTo('field');
    },
    letGo() {
      setAnswering(null);
      goTo('field');
    },
    /** Opens the topic of a message. What is sent then belongs to it. */
    visit(message: Message) {
      setVisited(message.id);
      setAnswering(null);
      readBy(message.to);
      goTo('field');
    },
    takeBack(message: Message) {
      place({ ...message, isGone: true });
      if (message === answered) setAnswering(null);
      setPast({ of: 'message', id: message.id });
      setSaid(labels.gone(name(me)));
      goTo('undo');
    },
    solve() {
      const by = { by: me, at: props.now ?? new Date().toISOString() };
      setSolved(by);
      setPast({ of: 'solved' });
      setIsAsking(false);
      setSaid(labels.solved(name(me), words.time(by.at)));
      goTo('reopen');
    },
    reopen() {
      setSolved(null);
      setPast(null);
      setSaid(labels.reopen);
      goTo('field');
    },
    undo() {
      if (!past) return;
      const message = past.of === 'message' ? find(past.id) : undefined;
      if (message) place({ ...message, isGone: false });
      if (past.of === 'solved') setSolved(null);
      setPast(null);
      setSaid(labels.undo);
      goTo(message ? `message ${message.id}` : 'field');
    },
    /** Nothing can be undone any more. */
    settle: () => setPast(null),
    /** The first press on Escape lets go of the question, the next one of the message you answer. */
    escape() {
      if (isAsking) setIsAsking(false);
      else if (answered) setAnswering(null);
      else return false;
      goTo('field');
      return true;
    },
  };
}
