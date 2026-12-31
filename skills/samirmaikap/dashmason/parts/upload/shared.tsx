'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, DragEvent, MouseEvent, ReactNode } from 'react';
import { createWords } from './data';
import type { FactText, Fitting, Photo, UploadProps } from './data';
import { widthOf } from './shapes';
import { useWidth } from './width';
import './shared.css';

export type { Photo, SendOptions, UploadLabels, UploadProps } from './data';

/** What the line below the photos says. `aside` is only heard: a photo that arrives does not wipe out a fault. */
type News = { text: string; isFault?: boolean; aside?: string };

const hasFiles = ({ dataTransfer }: { dataTransfer: DataTransfer | null }) => dataTransfer?.types.includes('Files') ?? false;

/** Everything a design needs: the photos, the words about them, and what happens. */
export function useUpload(props: UploadProps, max = 6) {
  const { onChange, disabled = false, name, required = false, defaultValue = [] } = props;
  const id = useId();
  const card = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const cardWidth = useWidth(card, 480);
  const isNarrow = cardWidth < 480;
  const words = createWords(props, max);
  const { labels, fill, tell } = words;

  const [own, setOwn] = useState(defaultValue);
  const photos = props.value ?? own;
  /* A photo arrives long after it was chosen. Then what counts is how things are by that time */
  const latest = useRef({ photos, onChange });
  useEffect(() => {
    latest.current = { photos, onChange };
  });
  const change = (update: (photos: Photo[]) => Photo[]) => {
    const next = update(latest.current.photos);
    latest.current.photos = next;
    setOwn(next);
    latest.current.onChange?.(next);
  };

  const [ownSelected, setOwnSelected] = useState(props.defaultSelected ?? null);
  const selected = props.selected === undefined ? ownSelected : props.selected;
  const select = (photo: Photo | null) => {
    const next = photo && photo.id;
    if (next === selected || disabled) return;
    setOwnSelected(next);
    props.onSelect?.(next);
  };

  const [message, setMessage] = useState<News>({ text: '' });
  const [held, setHeld] = useState(0);
  const shut = words.shut(photos);
  const refuse = () => shut && setMessage({ text: `${shut.filter(Boolean).join('. ')}.`, isFault: true });
  const withCount = (text: string) => `${text} ${words.count(latest.current.photos)}.`;

  /* Sending. Whoever removes a photo stops it */
  const stops = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const running = stops.current;
    return () => running.forEach((stop) => stop.abort());
  }, []);

  const deliver = async ({ id: sending, file, name: called }: Photo) => {
    if (!props.send || !file) return;
    const stop = new AbortController();
    const update = (part: Partial<Photo>) => {
      if (!stop.signal.aborted) change((all) => all.map((photo) => (photo.id === sending ? { ...photo, ...part } : photo)));
    };
    stops.current.set(sending, stop);
    update({ state: 'sending', sent: undefined });
    try {
      const value = await props.send(file, { signal: stop.signal, onProgress: (sent) => update({ sent }) });
      if (stop.signal.aborted) return;
      update({ state: 'in', sent: undefined, value });
      const text = withCount(tell(labels.arrived, [called]));
      setMessage((now) => (now.isFault ? { ...now, aside: text } : { text }));
    } catch {
      if (stop.signal.aborted) return;
      update({ state: 'failed', sent: undefined });
      setMessage({ text: tell(labels.failed, [called]), isFault: true });
    }
  };

  const take = (file: File): Photo => {
    const photo: Photo = { id: Math.random().toString(36).slice(2), name: file.name, size: file.size, file };
    return { ...photo, state: words.isTooBig(photo) ? 'failed' : props.send ? 'sending' : 'in' };
  };

  /** Adds files, or puts the first one in the place of a photo that failed. */
  const add = (files: File[], old?: Photo) => {
    if (disabled) return refuse();
    if (!files.length) return;
    const right = files.filter((file) => words.isRightType(file.name));
    const wrong = files.filter((file) => !right.includes(file));
    const added = right.slice(0, old ? 1 : Math.max(0, max - latest.current.photos.length)).map(take);
    const [first] = added;
    if (old && first) first.id = old.id;
    if (first) change((all) => (old ? all.map((photo) => (photo.id === old.id ? first : photo)) : [...all, ...added]));
    select(null);
    const leftOut = old ? [] : right.slice(added.length);
    const news = words.report(added, wrong.map((file) => file.name), leftOut.map((file) => file.name));
    setMessage(news.isFault || props.send ? news : { text: withCount(news.text) });
    added.filter(({ state }) => state === 'sending').forEach(deliver);
  };

  /** After a photo is removed the keys go on with its neighbour, or with "Choose files". */
  const [goal, setGoal] = useState<{ at: number } | null>(null);
  useEffect(() => {
    if (!goal) return;
    const buttons = card.current?.querySelectorAll<HTMLElement>('.upload-remove') ?? [];
    (buttons[Math.min(goal.at, buttons.length - 1)] ?? input.current)?.focus({ preventScroll: true });
  }, [goal]);

  const remove = (photo: Photo, button: HTMLElement) => {
    const buttons = [...(card.current?.querySelectorAll('.upload-remove') ?? [])];
    stops.current.get(photo.id)?.abort();
    change((all) => all.filter((each) => each.id !== photo.id));
    setGoal({ at: buttons.indexOf(button) });
    setMessage({ text: withCount(tell(photo.state === 'sending' ? labels.stopped : labels.removed, [photo.name])) });
  };

  /* The browser's own field holds the files that are in, so a normal form sends them and checks them */
  const stateOf = (photo: Photo) => photo.state ?? 'in';
  const arrived = photos.filter((photo) => stateOf(photo) === 'in');
  const files = arrived.flatMap(({ file, value }) => (file && value === undefined ? file : []));
  useEffect(() => {
    if (!input.current) return;
    const holder = new DataTransfer();
    files.forEach((file) => holder.items.add(file));
    input.current.files = holder.files;
    const reason = photos.some(({ state }) => state === 'sending') ? labels.wait : photos.some(({ state }) => state === 'failed') ? labels.fix : '';
    input.current.setCustomValidity(fill(reason));
  });

  useEffect(() => {
    const form = input.current?.form;
    const reset = () => {
      stops.current.forEach((stop) => stop.abort());
      change(() => defaultValue);
      setMessage({ text: '' });
    };
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  });

  /* The whole card takes a drop. A file let go beside it must not make the browser leave the page */
  useEffect(() => {
    const refuseDrop = (event: globalThis.DragEvent) => {
      if (event.defaultPrevented || !hasFiles(event) || !event.dataTransfer) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'none';
    };
    document.addEventListener('dragover', refuseDrop);
    return () => document.removeEventListener('dragover', refuseDrop);
  }, []);

  const drag = {
    onDragOver: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = shut ? 'none' : 'copy';
      setHeld([...event.dataTransfer.items].filter(({ kind }) => kind === 'file').length || 1);
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeld(0);
    },
    onDrop: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setHeld(0);
      add([...event.dataTransfer.files]);
    },
  };

  const line = (): News => {
    if (held && shut) return { text: `${shut.filter(Boolean).join('. ')}.`, isFault: true };
    if (message.text) return message;
    return props.error ? { text: props.error, isFault: true } : { text: words.count(photos) };
  };

  return {
    id,
    card,
    input,
    isNarrow,
    /** So narrow that some designs need another order. */
    isTight: cardWidth < 442,
    /** How wide the stage is: the card without its margins. */
    width: cardWidth - (isNarrow ? 32 : 48),
    words,
    labels,
    photos,
    stateOf,
    disabled,
    shut,
    /** Files are held over the card, and there is room for them. */
    held: shut ? 0 : held,
    room: max - photos.length,
    /** The photo that stands large, if somebody chose one. */
    chosen: photos.find((photo) => photo.id === selected),
    select,
    add,
    deliver,
    remove,
    drag,
    message: line(),
    field: {
      name: files.length ? name : undefined,
      required: required && !photos.length,
      // The file window opens by itself, unless there is no room
      onClick: (event: MouseEvent) => {
        if (!shut) return;
        event.preventDefault();
        refuse();
      },
    },
    /** What the form sends for the photos that are on the server already. */
    values: arrived.flatMap(({ id: key, file, value }) => (file && value === undefined ? [] : { key, name, value: value ?? key })),
  };
}

export type Upload = ReturnType<typeof useUpload>;

type CardProps = {
  upload: Upload;
  look: string;
  title: string;
  note?: string;
  children: ReactNode;
  /** What stands below the photos, if not the button and the message. */
  footer?: ReactNode;
};

/** The card around every design: the title, the photos, the button and the line that says how things are. */
export function UploadCard({ upload, look, title, note, children, footer }: CardProps) {
  const { id, message, photos, held, disabled } = upload;
  return (
    <section
      ref={upload.card}
      className={`upload ${look}`}
      aria-labelledby={id}
      data-empty={!photos.length || undefined}
      data-held={held > 0 || undefined}
      data-off={disabled || undefined}
      {...upload.drag}
    >
      <div className="upload-inside">
        <header className="upload-header">
          <h3 id={id}>{title}</h3>
          <p>{note}</p>
        </header>
        <div className="upload-body">{children}</div>
        {footer ?? (
          <footer className="upload-footer">
            <Choose upload={upload} />
            <Message upload={upload} />
          </footer>
        )}
      </div>
      <p className="upload-heard" aria-live="polite">
        {message.aside}
      </p>
      {upload.values.map(({ key, name, value }) => (
        <input key={key} type="hidden" name={name} value={value} disabled={disabled} />
      ))}
    </section>
  );
}

/** The line that says how things are, or what just happened. */
export function Message({ upload: { id, message } }: { upload: Upload }) {
  return (
    <p id={`${id}-message`} className="upload-message" role="status" data-fault={message.isFault}>
      {message.text}
    </p>
  );
}

/** The browser's own file field, lying over a button that looks as drawn. */
export function Choose({ upload, children }: { upload: Upload; children?: ReactNode }) {
  const { id, words, labels, shut } = upload;
  const text = words.fill(labels.choose);
  return (
    <label className="upload-choose" data-shut={shut && true}>
      <input
        ref={upload.input}
        id={`${id}-files`}
        type="file"
        multiple
        accept={words.accept}
        aria-label={text}
        aria-describedby={`${id}-message`}
        aria-disabled={shut && true}
        {...upload.field}
        onChange={(event) => upload.add([...(event.currentTarget.files ?? [])])}
      />
      {children}
      <span>{text}</span>
    </label>
  );
}

/** Where something lies on the stage. */
export type Place = readonly [left: number, top: number, width: number, height: number];
export const placed = (place?: Place): CSSProperties | undefined => place && { position: 'absolute', left: place[0], top: place[1], width: place[2], height: place[3] };

type ItemProps = {
  upload: Upload;
  photo: Photo;
  look?: string;
  place?: Place;
  fact?: FactText;
  /** How large the number in the fact is, in pixels. */
  big?: number;
  /** How wide the fact can be, in pixels. Its number gets smaller where it has to, and a long fact gives way to its short form. */
  room?: number;
  /** Shows the photo itself before its name, if there is one. */
  hasPicture?: boolean;
  children?: ReactNode;
};

/** One photo with its words and buttons. */
export function Item({ upload, photo, look = '', place, fact = upload.words.fact(photo), big = 15, room = Infinity, hasPicture, children }: ItemProps) {
  const { words, labels } = upload;
  const { fill } = words;
  const { name } = photo;
  const state = upload.stateOf(photo);
  const isTooBig = words.isTooBig(photo);
  const other = useRef<HTMLInputElement>(null);
  const size = Math.min(big, room / widthOf(fact.number));
  const isLong = widthOf(fact.number) * size + widthOf(fact.full.replace(fact.number, '')) * 15 > room;
  return (
    <li
      className={`upload-photo ${look}`}
      style={{ ...placed(place), '--big': `${size}px` } as CSSProperties}
      data-state={state}
      onClick={() => upload.select(photo)}
      onFocus={(event) => event.target.matches(':focus-visible') && upload.select(photo)}
    >
      {children}
      <Name name={name}>{hasPicture && <Picture photo={photo} />}</Name>
      <Fact text={isLong ? fact.short : fact.full} number={fact.number} />
      {state === 'failed' && !upload.disabled && (
        <button
          type="button"
          className="upload-replace"
          aria-label={fill(isTooBig || !photo.file ? labels.replaceName : labels.retryName, { name })}
          onClick={() => (isTooBig || !photo.file ? other.current?.click() : upload.deliver(photo))}
        >
          {fill(isTooBig || !photo.file ? labels.replace : labels.retry)}
        </button>
      )}
      <input
        ref={other}
        type="file"
        hidden
        accept={words.accept}
        onChange={(event) => {
          upload.add([...(event.currentTarget.files ?? [])], photo);
          event.currentTarget.value = '';
        }}
      />
      {!upload.disabled && (
        <button type="button" className="upload-remove" aria-label={fill(state === 'sending' ? labels.stop : labels.remove, { name })} onClick={(event) => upload.remove(photo, event.currentTarget)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 4L12 12M12 4L4 12" />
          </svg>
        </button>
      )}
    </li>
  );
}

/** Where there is no room a name loses its middle, never its last letters and its type. */
export function Name({ name, children }: { name: string; children?: ReactNode }) {
  const cut = Math.max(1, name.lastIndexOf('.') - 3);
  return (
    <b className="upload-name" title={name}>
      {children}
      <span className="upload-heard">{name}</span>
      <span aria-hidden="true">{name.slice(0, cut)}</span>
      <span aria-hidden="true">{name.slice(cut)}</span>
    </b>
  );
}

/** What stands beside a name, with its number apart, so a design can make it large. */
export function Fact({ text, number, unit = '' }: { text: string; number: string; unit?: string }) {
  const [before = '', ...rest] = number ? text.split(number) : [text];
  const after = rest.join(number);
  return (
    <span className="upload-fact">
      {before}
      {rest.length > 0 && (
        <strong>
          {number.slice(0, number.length - unit.length)}
          {unit && <small>{unit}</small>}
        </strong>
      )}
      {/* Where the number has a line of its own, nobody sees the comma */}
      {after.startsWith(',') && <i>,</i>}
      {after.replace(/^,/, '')}
    </span>
  );
}

/** A text, and a shorter one. The style shows the one that fits. */
export function Fit({ text: { full, short } }: { text: Fitting }) {
  if (full === short) return full;
  return (
    <>
      <span className="upload-full">{full}</span>
      <span className="upload-short">{short}</span>
    </>
  );
}

/** The photo itself, as a small square. What the browser cannot show, a TIF for one, has only its name. */
function Picture({ photo: { src, file } }: { photo: Photo }) {
  const [own, setOwn] = useState<string>();
  useEffect(() => {
    if (src || !file) return;
    const address = URL.createObjectURL(file);
    setOwn(address);
    return () => URL.revokeObjectURL(address);
  }, [src, file]);

  const image = useRef<HTMLImageElement>(null);
  const [broken, setBroken] = useState<string>();
  const address = src ?? own;
  useEffect(() => {
    image.current?.decode().catch(() => setBroken(address));
  }, [address]);

  return address && address !== broken ? <img ref={image} className="upload-picture" src={address} alt="" draggable={false} /> : null;
}

/** The next empty place. It takes a press as well as a drop. */
export function DropPlace({ upload, place, look = '' }: { upload: Upload; place?: Place; look?: string }) {
  if (!upload.room) return null;
  const [title, more] = upload.disabled && upload.shut ? upload.shut.map((text) => ({ full: text, short: text })) : upload.words.place(upload.photos, upload.held);
  return (
    <li className={`upload-place ${look}`} style={placed(place)}>
      <label htmlFor={`${upload.id}-files`}>
        {title && (
          <b>
            <Fit text={title} />
          </b>
        )}
        {more && !upload.disabled && (
          <span>
            <Fit text={more} />
          </span>
        )}
      </label>
    </li>
  );
}
