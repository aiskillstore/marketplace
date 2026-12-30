import { useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { amountOf, countOf, shareOfPaid } from './data';
import type { BillItem, BillProps } from './data';
import { short } from './geometry';
import { useTyping, useWidth } from './hooks';
import { chooseLines, dearest, lettersFor } from './layout';
import type { Design, Extra, Line, LineWords, Place, Room } from './layout';
import { DISCOUNT, useBill } from './use-bill';
import type { BillState } from './use-bill';
import './card.css';

/** Below this width of the card a drawing takes its narrow form. */
const NARROW = 1060;

type CardProps = BillProps & { design: Design };

/** The frame of a drawn bill: the head, and under it every piece at the place its design gives it. */
export function BillCard({ design, ...props }: CardProps) {
  const card = useRef<HTMLElement>(null);
  const { width, isMeasured } = useWidth(card, 1100);
  const bill = useBill(props, card);
  const { items, labels, selected, notice, isOpen, isLocked } = bill;

  const isNarrow = width < NARROW;
  const isSmall = !isOpen;
  const inner = width - (isNarrow ? 48 : 64);
  const room = items.length > 0 ? roomFor(design, bill, { width: inner, isNarrow, isSmall }, props) : null;
  const { height, places, shapes = [] } = room ? (isSmall && design.layOutSmall ? design.layOutSmall(room) : design.layOut(room)) : { height: isSmall ? 72 : 200, places: [] };
  const outlines = places.flatMap(({ outline, of, tone }) => (outline ? [{ key: `outline ${keyOf(of)}`, path: outline, tone, className: undefined }] : []));
  const bar = isOpen && !isLocked && drawBar(bill, !!design.hasDesk);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const isTyping = target instanceof HTMLInputElement;
    const line = target.matches('.bill-pick') && isOpen && !isLocked ? bill.find(target.dataset.key ?? null) : undefined;
    if (event.key === 'Escape' && (isTyping || selected || notice)) {
      if (isTyping) bill.revert();
      bill.close();
    } else if (isTyping) return;
    else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') bill.undo();
    else if (!line || event.metaKey || event.ctrlKey || event.altKey) return;
    else if (['ArrowUp', '+', '='].includes(event.key)) bill.step(line, 1);
    else if (['ArrowDown', '-'].includes(event.key)) bill.step(line, -1);
    else if (['Delete', 'Backspace'].includes(event.key)) bill.remove(line);
    else return;
    event.preventDefault();
  };

  return (
    <section
      ref={card}
      className={`bill-card bill-${design.name}`}
      data-narrow={isNarrow || undefined}
      data-small={isSmall || undefined}
      data-moving={isMeasured || undefined}
      aria-label={[props.title, props.note].filter(Boolean).join(', ')}
      onKeyDown={onKeyDown}
    >
      <header className="bill-head">
        {bar || (
          <h3>
            <span>{props.title}</span>
            {props.note && <small>{props.note}</small>}
          </h3>
        )}
        {!bar && <Tools bill={bill} />}
      </header>
      <div className="bill-field" style={{ height: short(height) }}>
        <svg className="bill-shapes" width={inner} height={short(height)} aria-hidden="true">
          {[...shapes, ...outlines].map(({ key, path, tone, className = '' }) => (
            <path key={key} d={path} className={`bill-on-${tone} ${className}`} />
          ))}
        </svg>
        {room ? (
          <ul>
            {places.map((place) => (
              <Piece key={keyOf(place.of)} place={place} bill={bill} room={room} design={design} />
            ))}
          </ul>
        ) : (
          <div className="bill-empty bill-on-tray">
            <b>{labels.empty}</b>
            {isOpen && !isLocked && <Catalog bill={bill} />}
          </div>
        )}
      </div>
      <p className="bill-hidden" role="status">
        {bill.said}
      </p>
    </section>
  );
}

const keyOf = (of: Place['of']) => (typeof of === 'string' ? of : of.rest ? 'rest' : `line ${of.id}`);

/** Puts together what a drawing works with. */
function roomFor(design: Design, bill: BillState, field: Pick<Room, 'width' | 'isNarrow' | 'isSmall'>, { shipping, taxRate, discount }: BillProps): Room {
  const { items, sums, selected, notice, page, labels, isLocked } = bill;
  const always = selected ?? (notice?.of === 'added' ? notice.id : undefined);
  const lines = chooseLines(items, items.map((item) => amountOf(item, bill)), { most: design.most(field.isNarrow, field.isSmall), page, always, nameOf: labels.more }).map((line): Line => ({ ...line, words: wordsOfLine(line, bill) }));
  const extras: Extra[] = [];
  if (shipping !== undefined) extras.push({ of: 'shipping', amount: sums.shipping });
  if (taxRate !== undefined) extras.push({ of: 'tax', amount: sums.tax });
  const widthOf = (amount: number) => bill.money(amount).length * 7.2;
  const isPaid = sums.paid > 0 && !sums.left && !sums.owed;
  return {
    ...field,
    lines,
    open: lines.find(({ id }) => id === always) ?? dearest(lines.filter(({ rest }) => !rest)),
    selected: lines.find(({ id }) => id === selected),
    sums,
    extras,
    size: [...lines.map(({ size }) => size), ...extras.map(({ amount }) => Math.abs(amount))].reduce((sum, size) => sum + size) || 1,
    rate: discount?.rate ?? 0,
    isLocked,
    widthOf,
    hasCode: widthOf(-sums.discount) < 90,
    totalWidth: field.isNarrow ? 170 : 232,
    total: { name: items.some(({ price }) => price === null) ? labels.totalSoFar : labels.total, note: isPaid ? labels.locked : countOf(items, bill), amount: bill.money(sums.total) },
    isPartPaid: sums.paid > 0 && !isPaid,
  };
}

/* ---- The head ---- */

const ICONS = {
  less: 'M6 12h12',
  more: 'M12 6v12M6 12h12',
  close: 'M7 7l10 10M17 7L7 17',
  down: 'M6 9.5l6 6 6-6',
  up: 'M6 14.5l6-6 6 6',
  lock: 'M8 11V8a4 4 0 0 1 8 0v3M6 11h12v8H6z',
};

const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg className="bill-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);

function Tools({ bill: { labels, isOpen, isLocked, catalog, ...bill } }: { bill: BillState }) {
  if (!isOpen)
    return (
      <button type="button" className="bill-tool" data-key="fold" onClick={() => bill.unfold(null)}>
        <Icon name="down" />
        {labels.open}
      </button>
    );
  return (
    <>
      {isLocked && (
        <span className="bill-locked" title={labels.whyLocked}>
          <Icon name="lock" />
          {labels.locked}
        </span>
      )}
      {!isLocked && catalog.length > 0 && (
        <button type="button" className="bill-tool" data-key="add" onClick={() => bill.showCatalog(true)}>
          <Icon name="more" />
          {labels.add}
        </button>
      )}
      <button type="button" className="bill-tool" data-key="fold" aria-label={labels.fold} title={labels.fold} onClick={bill.fold}>
        <Icon name="up" />
      </button>
    </>
  );
}

/** Stands in place of the title: the line you are changing, what can be added, or what just happened and the way back. */
function drawBar(bill: BillState, hasDesk: boolean) {
  const { labels, money, percent, selected, discount, sums, notice } = bill;
  const item = bill.find(selected);
  const frame = (content: ReactNode, className = '') => (
    <div className={`bill-bar bill-on-tray ${className}`}>
      {content}
      <button type="button" className="bill-close" aria-label={labels.close} onClick={bill.close}>
        <Icon name="close" />
      </button>
    </div>
  );
  const note = (text: string, key: string, action: string, act: () => void) =>
    frame(
      <>
        <span className="bill-name">
          <b>{text}</b>
        </span>
        <button type="button" className="bill-go" data-key={key} onClick={act}>
          {action}
        </button>
      </>,
    );

  if (notice?.of === 'adding')
    return frame(
      <>
        <span className="bill-name">
          <b>{labels.add}</b>
        </span>
        <Catalog bill={bill} />
      </>,
      'bill-adding',
    );
  if (selected === DISCOUNT && discount && bill.hasDiscount)
    return frame(
      <>
        <span className="bill-name">
          <b>{labels.discount}</b>
          <small>
            {discount.code}, {percent(discount.rate)}
          </small>
        </span>
        <strong>{money(-sums.discount)}</strong>
        <button type="button" className="bill-go" data-key="first" onClick={() => bill.switchDiscount(false)}>
          {labels.switchOff}
        </button>
      </>,
    );
  if (item && !hasDesk)
    return frame(
      <>
        <span className="bill-name" title={item.name}>
          <b>{item.name}</b>
        </span>
        <Fields item={item} bill={bill} />
        <strong>{item.price === null ? labels.missing : money(amountOf(item, bill))}</strong>
        <button type="button" className="bill-go" onClick={() => bill.remove(item)}>
          {labels.remove}
        </button>
      </>,
    );
  if (notice?.of === 'removed') return note(labels.removed(notice.name), 'undo', labels.undo, bill.undo);
  if (notice?.of === 'added') return note(labels.added(notice.name), 'undo', labels.undo, bill.undo);
  if (notice?.of === 'discount') return note(labels.discountOff, 'discount on', labels.switchOn, () => bill.switchDiscount(true));
  return null;
}

function Catalog({ bill: { items, catalog, discount, hasDiscount, money, percent, ...bill } }: { bill: BillState }) {
  return (
    <span className="bill-catalog">
      {catalog.map((item, i) => (
        <button key={item.id} type="button" data-key={i ? undefined : 'first'} onClick={() => bill.add(item)}>
          <b>{item.name}</b> {item.price !== null && money(item.price)}
        </button>
      ))}
      {items.length > 0 && discount && !hasDiscount && (
        <button type="button" onClick={() => bill.switchDiscount(true)}>
          <b>{discount.code}</b> {percent(discount.rate)}
        </button>
      )}
    </span>
  );
}

/* ---- The pieces ---- */

type PieceProps = { place: Place; bill: BillState; room: Room; design: Design };

/** One thing on the bill. All of it can be pressed, and its own buttons lie on top of that. */
function Piece({ place, bill, room, design }: PieceProps) {
  const [isCut, setIsCut] = useState(false);
  const { of, className, parts = ['name', 'note', 'counter', 'amount'], tone, x, y, width, height, corner = 0, isClear, outline, style } = place;
  const { selected, notice } = bill;
  if (of === 'desk') return <Desk place={place} bill={bill} room={room} />;

  const line = typeof of === 'string' ? undefined : of;
  const { name, note, amount, aloud } = line ? { name: line.name, ...line.words } : wordsOfSum(of as SumName, bill);
  const key = line ? (line.rest ? 'rest' : line.id) : of === 'discount' ? DISCOUNT : undefined;
  const isPicked = !!key && selected === key;
  const isNew = !!line && notice?.of === 'added' && notice.id === line.id;
  const act = !bill.isOpen
    ? () => bill.unfold(line?.rest ? null : (key ?? null))
    : line?.rest
      ? bill.turnPage
      : key && !bill.isLocked
        ? (isByKeys: boolean) => {
            bill.select(isPicked && design.hasDesk !== 'always' ? null : key);
            if (isByKeys) bill.goTo('first');
          }
        : undefined;
  // A name that is cut short shows whole while you point at it
  const measure = (piece: HTMLElement) => setIsCut([...piece.querySelectorAll('.bill-name, .bill-name > *')].some((word) => word.scrollWidth > word.clientWidth + 1 || word.scrollHeight > word.clientHeight + 2));

  return (
    <li
      className={`bill-piece bill-on-${tone} ${className}`}
      data-of={line ? 'line' : of}
      data-clear={isClear || outline ? true : undefined}
      data-picked={(isPicked && !!line && !design.hasDesk) || isNew || undefined}
      data-far={x > room.width / 2 || undefined}
      style={{ left: short(x), top: short(y), width: short(width), height: short(height), borderRadius: typeof corner === 'number' ? short(corner) : corner, ...lettersFor(place, name, amount, note), ...style } as CSSProperties}
      onPointerEnter={(event) => measure(event.currentTarget)}
      onFocus={(event) => measure(event.currentTarget)}
    >
      {act ? (
        <button type="button" className="bill-pick" data-key={key} aria-label={aloud} aria-pressed={bill.isOpen && !line?.rest ? isPicked : undefined} onClick={(event) => act(event.detail === 0)} />
      ) : (
        (line || !parts.includes('name')) && <span className="bill-pick" tabIndex={0} role="img" aria-label={aloud} />
      )}
      {of === 'total' ? (
        <Total bill={bill} room={room} hasNote={parts.includes('note')} />
      ) : (
        <>
          {parts.includes('name') && (
            <span className="bill-name">
              <b>{name}</b>
              {note && parts.includes('note') && <small>{note}</small>}
            </span>
          )}
          {line && !line.rest && !bill.isLocked && parts.includes('counter') && (
            <Counter item={line} bill={bill}>
              <b>{bill.number(line.quantity)}</b>
            </Counter>
          )}
          {parts.includes('amount') && <strong>{amount}</strong>}
        </>
      )}
      {(isCut || !parts.includes('name')) && (
        <span className="bill-tip" aria-hidden="true">
          {[name, !line && note].filter(Boolean).join(', ')}
          <b>{amount}</b>
        </span>
      )}
    </li>
  );
}

type SumName = 'subtotal' | 'discount' | 'shipping' | 'tax' | 'total';

function wordsOfLine({ name, quantity, price, amount, rest }: Omit<Line, 'words'>, { labels, money, number, isLocked }: BillState): LineWords {
  if (rest) return { note: '', amount: money(amount), aloud: `${name}, ${money(amount)}`, counter: 0 };
  const one = price === null ? labels.missing : money(price);
  const isSingle = quantity === 1 || price === null;
  const written = price === null ? labels.missing : money(amount);
  return {
    note: amount < 0 ? labels.returned : isSingle ? '' : isLocked ? labels.times(number(quantity), one) : labels.each(one),
    amount: written,
    aloud: `${name}, ${labels.times(number(quantity), one)}, ${written}`,
    counter: isLocked ? 0 : 68 + Math.max(18, number(quantity).length * 10),
  };
}

function wordsOfSum(of: SumName, { labels, money, percent, sums, discount }: BillState) {
  const name = labels[of];
  const note = of === 'discount' && discount ? `${discount.code}, ${percent(discount.rate)}` : '';
  const amount = money(of === 'discount' ? -sums.discount : sums[of]);
  return { name, note, amount, aloud: [name, note, amount].filter(Boolean).join(', ') };
}

function Total({ bill: { labels, money, sums }, room: { total, isPartPaid, isSmall }, hasNote }: { bill: BillState; room: Room; hasNote: boolean }) {
  return (
    <>
      {sums.paid > 0 && <i className="bill-paid" style={{ '--share': shareOfPaid(sums) } as CSSProperties} />}
      <span className="bill-name">
        <b>{total.name}</b>
        {hasNote && (
          <small>
            {sums.paid > 0 && !isPartPaid && <Icon name="lock" />}
            {total.note}
          </small>
        )}
      </span>
      {isPartPaid && !isSmall && (
        <>
          <Amount name={labels.paid} value={money(sums.paid)} />
          <Amount name={sums.owed ? labels.owed : labels.left} value={money(sums.owed || sums.left)} />
        </>
      )}
      <strong>{total.amount}</strong>
    </>
  );
}

const Amount = ({ name, value }: { name: string; value: string }) => (
  <span className="bill-pay">
    <small>{name}</small>
    <b>{value}</b>
  </span>
);

/** The line you are changing, large and with its fields. */
function Desk({ place, bill, room: { open, isSmall } }: Omit<PieceProps, 'design'>) {
  const { className, tone, x, y, width, height, corner = 0, isClear } = place;
  const { labels, isLocked } = bill;
  const { name } = open;
  const { note, amount, aloud } = open.words;
  const canChange = !isSmall && !isLocked;
  return (
    <li className={`bill-piece bill-on-${tone} ${className}`} data-of="desk" data-clear={isClear || undefined} data-still={!canChange || undefined} style={{ left: short(x), top: short(y), width: short(width), height: short(height), borderRadius: corner, ...lettersFor(place, name, amount) } as CSSProperties}>
      {isSmall && <button type="button" className="bill-pick" aria-label={aloud} onClick={() => bill.unfold(open.id)} />}
      <span className="bill-name">
        <b>{name}</b>
        {!isSmall && (isLocked || open.amount < 0) && <small>{isLocked ? labels.times(bill.number(open.quantity), bill.money(open.price ?? 0)) : note}</small>}
      </span>
      {canChange && <Fields item={open} bill={bill} />}
      <strong>{amount}</strong>
      {canChange && (
        <button type="button" className="bill-remove" onClick={() => bill.remove(open)}>
          {labels.remove}
        </button>
      )}
    </li>
  );
}

/** Less and more, with the number between them. */
function Counter({ item, bill: { labels, ...bill }, children }: { item: BillItem; bill: BillState; children: ReactNode }) {
  const isLast = item.quantity === 1;
  return (
    <span className="bill-counter">
      <button type="button" aria-label={`${isLast ? labels.remove : labels.oneLess}, ${item.name}`} onClick={() => bill.step(item, -1)}>
        <Icon name="less" />
      </button>
      {children}
      <button type="button" aria-label={`${labels.oneMore}, ${item.name}`} onClick={() => bill.step(item, 1)}>
        <Icon name="more" />
      </button>
    </span>
  );
}

/** How many, and the price of one. What you type counts at once. */
function Fields({ item, bill }: { item: BillItem; bill: BillState }) {
  const { labels } = bill;
  // On a desk the dearest line can be changed without being picked
  const pick = () => bill.selected !== item.id && bill.select(item.id);
  const quantity = useTyping(bill.number(item.quantity), (text) => bill.typeQuantity(item, text), pick);
  const price = useTyping(item.price === null ? '' : bill.money(item.price), (text) => bill.typePrice(item, text), pick);
  const isPriceBad = price.isWrong || item.price === null;
  return (
    <>
      <span className="bill-entry" data-wrong={quantity.isWrong || undefined}>
        <small>{quantity.isWrong ? labels.enterNumber : labels.quantity}</small>
        <Counter item={item} bill={bill}>
          <input {...quantity.field} data-key="first" aria-label={`${labels.quantity}, ${item.name}`} />
        </Counter>
      </span>
      <label className="bill-entry" data-wrong={isPriceBad || undefined}>
        <small>{isPriceBad ? labels.enterPrice : labels.price}</small>
        <input {...price.field} className="bill-price" />
      </label>
    </>
  );
}
