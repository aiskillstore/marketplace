export type Photo = {
  id: string;
  /** The name of the file, such as "front.jpg". */
  name: string;
  /** In bytes, as in `file.size`. */
  size?: number;
  /** Default: `in`. */
  state?: 'in' | 'sending' | 'failed';
  /** While it is sent: how many bytes have arrived. */
  sent?: number;
  /** The address of the photo itself. Only Waves, Soft, Sheet and Two-tone show it, small and before the name. There a photo that was chosen here shows itself. */
  src?: string;
  /** The file, if it was chosen here. */
  file?: File;
  /** What the form sends for a photo that is already on your server. Default: its `id`. */
  value?: string;
};

/** A text with places to fill in. With a `{count}` it can have one form for each plural of your language. */
export type Label = string | ({ other: string } & Partial<Record<Intl.LDMLPluralRule, string>>);

export const defaultLabels = {
  choose: 'Choose files',
  replace: 'Replace',
  retry: 'Retry',
  /** The empty place. The second of each pair is for where there is little room. */
  drop: 'Drop photos here',
  dropMore: 'Drop here',
  upTo: 'Up to {max}, {size} each',
  more: { one: '{count} more, {size} at most', other: '{count} more, {size} each' },
  moreShort: '{count} more',
  letGo: { one: 'Let go to add {count} photo', other: 'Let go to add {count} photos' },
  letGoShort: 'Let go to add',
  room: 'Room for {count}',
  /** While nothing can be added. */
  off: 'No photos can be added now',
  then: 'Then you can add photos',
  taken: 'All {max} places are taken',
  removeFirst: 'Remove one first',
  /** How many there are. */
  none: 'No photos yet',
  in: '{count} of {max} in',
  sending: { one: '{count} on its way', other: '{count} on their way' },
  tooBig: '{count} too big',
  notSent: '{count} not sent',
  allIn: 'All {max} in. Remove one to add another',
  /** One photo. */
  partOf: '{part} of {size}',
  soFar: '{size} so far',
  waiting: 'On its way',
  isTooBig: '{size}, too big',
  isOver: '{size}, limit is {max}',
  isAbove: 'Over {max}',
  isNotSent: 'Not sent',
  /** What just happened. */
  started: { one: '{name} is on the way.', other: '{count} photos are on the way.' },
  arrived: { one: '{name} is in.', other: '{count} photos are in.' },
  removed: '{name} removed.',
  stopped: '{name} stopped.',
  failed: '{name} could not be sent.',
  wrongType: { one: '{name} is not a photo. Use {types}.', other: '{count} files are not photos. Use {types}.' },
  over: { one: '{name} is over {size}. Replace it with a smaller file.', other: '{count} photos are over {size}. Replace them with smaller files.' },
  leftOut: { one: 'Only {max} photos fit. {name} was left out.', other: 'Only {max} photos fit. {count} photos were left out.' },
  /** The same faults, when there are several at once. */
  wrongTypeShort: { one: '{count} not a photo', other: '{count} not photos' },
  leftOutShort: '{count} left out, only {max} fit',
  /** Why the form cannot be sent yet. */
  wait: 'Some photos are still on their way.',
  fix: 'Replace or remove the photos that are not in.',
  /** Only heard by a screen reader. */
  remove: 'Remove {name}',
  stop: 'Stop {name}',
  replaceName: 'Replace {name} with a smaller file',
  retryName: 'Send {name} again',
} satisfies Record<string, Label>;

export type UploadLabels = Record<keyof typeof defaultLabels, Label>;

export type SendOptions = {
  /** Tell how many bytes have arrived, as often as you like. Without it the photo only says that it is on its way. */
  onProgress: (sent: number) => void;
  /** Aborted when somebody removes the photo. */
  signal: AbortSignal;
};

export type UploadProps = {
  /** What is collected, such as "Photos". */
  title: string;
  /** Words at the top right, such as "Stoneware mug, oat". */
  note?: string;
  value?: Photo[];
  defaultValue?: Photo[];
  onChange?: (value: Photo[]) => void;
  /** Only for Stage and Shelf: the `id` of the photo that stands large. `null` lets the design choose. */
  selected?: string | null;
  defaultSelected?: string | null;
  onSelect?: (id: string | null) => void;
  /** Sends one photo at once and answers with what the form sends for it, such as its address. Without it the files go with the form. */
  send?: (file: File, options: SendOptions) => Promise<string>;
  /** The name in the form data. */
  name?: string;
  /** The form is not sent without a photo. */
  required?: boolean;
  disabled?: boolean;
  /** What has to happen before photos can be added, such as "Save the product first". Shown while `disabled`. */
  hint?: string;
  /** A mistake that you found. It goes when somebody changes the photos. */
  error?: string;
  /** Only for Soft, Sheet and Two-tone: how many photos fit. The other designs always have six places. */
  max?: number;
  /** The largest file, in bytes. Default: 10 MB. */
  maxSize?: number;
  /** The kinds of files, as people write them. Default: `['JPG', 'PNG', 'WebP', 'TIF']`. */
  accept?: string[];
  /** How sizes and numbers are written. Default: `en-US`. */
  locale?: string;
  /** Your words for the texts that the card writes itself. */
  labels?: Partial<UploadLabels>;
};

/** A text, and a shorter one for where there is little room. */
export type Fitting = { full: string; short: string };

/** What stands beside a name. `number` is the part of it that a design can make large. */
export type FactText = Fitting & { number: string };

const endings: Record<string, string[]> = { JPG: ['.jpg', '.jpeg'], TIF: ['.tif', '.tiff'] };

/** How much of a photo is in, from 0 to 1. Nobody can know it without the size, or if `send` does not say how much has arrived. */
export const shareOf = ({ size, sent }: Photo) => (size && sent !== undefined ? Math.min(1, sent / size) : undefined);

/** A long name loses its middle, never its end. */
const shorten = (name: string) => (name.length < 23 ? name : `${name.slice(0, 11)}…${name.slice(-10)}`);

export type Words = ReturnType<typeof createWords>;

/** Everything that is written by itself, in the language of `locale`. */
export function createWords({ locale = 'en-US', accept = ['JPG', 'PNG', 'WebP', 'TIF'], maxSize = 10_000_000, hint, disabled, ...props }: UploadProps, max: number) {
  const labels: UploadLabels = { ...defaultLabels, ...props.labels };
  const number = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: 'percent' });
  const plural = new Intl.PluralRules(locale);
  const types = new Intl.ListFormat(locale, { type: 'disjunction' }).format(accept);
  const allowed = accept.flatMap((type) => endings[type.toUpperCase()] ?? `.${type.toLowerCase()}`);

  /** A size that is too big is rounded up, so 10.01 MB never reads as 10 MB. */
  const size = (bytes: number, isOver = false) => {
    const unit = bytes < 100_000 ? 'kilobyte' : bytes < 999_950_000 ? 'megabyte' : 'gigabyte';
    const steps = { kilobyte: 1, megabyte: 10, gigabyte: 10 }[unit];
    const amount = (bytes / { kilobyte: 1e3, megabyte: 1e6, gigabyte: 1e9 }[unit]) * steps;
    const rounded = isOver || unit === 'kilobyte' ? Math.max(0, Math.ceil(amount - 1e-6)) : Math.round(amount);
    return new Intl.NumberFormat(locale, { style: 'unit', unit }).format(rounded / steps).replace(' ', '\u00a0');
  };

  /** Fills the places in a label. `{max}` and `{size}` are the limits, unless something else is given. */
  const fill = (label: Label, values: Record<string, string | number> = {}) => {
    const text = typeof label === 'string' ? label : (label[plural.select(Number(values.count))] ?? label.other);
    const all: Record<string, string | number> = { max, size: size(maxSize), types, ...values };
    return text.replace(/\{(\w+)\}/g, (place, key: string) => {
      const value = all[key];
      return typeof value === 'number' ? number.format(value) : (value ?? place);
    });
  };

  /** "front.jpg is in", or "2 photos are in". */
  const tell = (label: Label, names: string[]) => fill(label, { count: names.length, name: shorten(names[0] ?? '') });

  const isTooBig = (photo: Photo) => (photo.size ?? 0) > maxSize;
  /** The limit as a part of a photo that is too big. */
  const limitOf = ({ size = maxSize }: Photo) => maxSize / size;

  /** The line beside a name: how big it is, how much of it is in, or what is wrong. `tooBig` is the label for a photo that is too big. */
  const fact = (photo: Photo, tooBig: 'isTooBig' | 'isOver' | 'isAbove' = 'isTooBig'): FactText => {
    const whole = photo.size === undefined ? undefined : size(photo.size, isTooBig(photo));
    const same = (text: string, number = text) => ({ full: text, short: text, number });
    if (photo.state === 'failed') return whole && isTooBig(photo) ? { full: fill(labels[tooBig], { size: whole, max: size(maxSize) }), short: whole, number: whole } : same(fill(labels.isNotSent), '');
    if (photo.state !== 'sending') return same(whole ?? '');
    const share = shareOf(photo);
    if (share === undefined || !whole) return photo.sent === undefined ? same(fill(labels.waiting), '') : same(fill(labels.soFar, { size: size(photo.sent) }), size(photo.sent));
    const part = percent.format(share);
    return { full: fill(labels.partOf, { part, size: whole }), short: part, number: part };
  };

  /** "3 of 6 in, 1 on its way, 1 too big" */
  const count = (photos: Photo[]) => {
    if (!photos.length) return fill(labels.none);
    const failed = photos.filter(({ state }) => state === 'failed');
    const sending = photos.filter(({ state }) => state === 'sending').length;
    const tooBig = failed.filter(isTooBig).length;
    const isIn = photos.length - failed.length - sending;
    if (isIn >= max) return fill(labels.allIn);
    const parts: [Label, number][] = [[labels.sending, sending], [labels.tooBig, tooBig], [labels.notSent, failed.length - tooBig]];
    return [fill(labels.in, { count: isIn }), ...parts.filter(([, amount]) => amount).map(([label, amount]) => fill(label, { count: amount }))].join(', ');
  };

  /** Why nothing can be added, as a title and what to do about it. */
  const shut = (photos: Photo[]): [string, string] | undefined => {
    if (disabled) return hint ? [hint, fill(labels.then)] : [fill(labels.off), ''];
    return photos.length >= max ? [fill(labels.taken), fill(labels.removeFirst)] : undefined;
  };

  /** What the empty place says. `held` is the number of files that somebody holds over the card. */
  const place = (photos: Photo[], held: number): [Fitting, Fitting] => {
    const room = max - photos.length;
    if (held) {
      const text = fill(labels.room, { count: room });
      return [{ full: fill(labels.letGo, { count: Math.min(held, room) }), short: fill(labels.letGoShort) }, { full: text, short: text }];
    }
    const title = fill(photos.length ? labels.dropMore : labels.drop);
    const more = fill(photos.length ? labels.more : labels.upTo, { count: room });
    return [{ full: title, short: title }, { full: more, short: photos.length ? fill(labels.moreShort, { count: room }) : more }];
  };

  /** What came of the files that somebody chose. One fault gets its whole sentence, several share one line. */
  const report = (added: Photo[], wrong: string[], leftOut: string[]) => {
    const tooBig = added.filter(isTooBig).map(({ name }) => name);
    const good = added.filter((photo) => !isTooBig(photo));
    const started = good.length ? tell(good[0]?.state === 'sending' ? labels.started : labels.arrived, good.map(({ name }) => name)) : '';
    const isFull = leftOut.length > 0 && !added.length;
    const faults: [names: string[], full: string, short: string][] = [
      [wrong, tell(labels.wrongType, wrong), tell(labels.wrongTypeShort, wrong)],
      [tooBig, tell(labels.over, tooBig), tell(labels.tooBig, tooBig)],
      [leftOut, isFull ? `${fill(labels.taken)}. ${fill(labels.removeFirst)}.` : tell(labels.leftOut, leftOut), tell(labels.leftOutShort, leftOut)],
    ];
    const found = faults.filter(([names]) => names.length);
    if (!found.length) return { text: started };
    if (found.length > 1) return { text: `${started} ${found.map(([, , short]) => short).join(', ')}.`.trim(), isFault: true };
    const text = found.map(([, full]) => full).join('');
    return { text: leftOut.length ? text : `${started} ${text}`.trim(), isFault: true };
  };

  return {
    labels,
    fill,
    size,
    tell,
    fact,
    count,
    shut,
    place,
    report,
    isTooBig,
    limitOf,
    /** For the browser's own file window. */
    accept: allowed.join(),
    isRightType: (name: string) => allowed.some((ending) => name.toLowerCase().endsWith(ending)),
  };
}
