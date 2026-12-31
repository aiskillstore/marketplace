import type { CSSProperties, KeyboardEvent } from 'react';
import { amountOf } from './data';
import type { BillItem } from './data';
import { Icon } from './everyday-icon';
import { useTyping } from './hooks';
import type { BillState } from './use-bill';

export type Row = { item: BillItem; isGone?: boolean };

type LineRowProps = {
  row: Row;
  bill: BillState;
  /** The dearest line. Its bar has the full length. */
  most: number;
  /** `isFocused`: the keys go on at the way back. */
  onTakeOut: (item: BillItem, isFocused: boolean) => void;
  onPutBack: (row: Row) => void;
};

export function LineRow({ row, bill, most, onTakeOut, onPutBack }: LineRowProps) {
  const { item, isGone } = row;
  const { labels, money, isLocked } = bill;
  const amount = amountOf(item, bill);
  const isMissing = item.price === null;
  const isReturned = item.quantity < 0;
  const tone = isGone ? 'gone' : isMissing ? 'missing' : isReturned ? 'returned' : undefined;

  // Enter keeps what was typed, and Escape puts back what stood there before
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    if (event.key === 'Escape') bill.revert();
    if (event.key === 'Enter') bill.select(item.id);
  };

  return (
    <li
      className="bill-everyday-line"
      data-tone={tone}
      data-picked={(!isGone && bill.selected === item.id) || undefined}
      style={{ '--share': most ? Math.abs(amount) / most : 0 } as CSSProperties}
      onFocus={() => !isGone && bill.select(item.id)}
      onKeyDown={onKeyDown}
    >
      {isGone ? (
        <span className="bill-everyday-gone">
          <span className="bill-everyday-name" title={labels.removed(item.name)}>
            {labels.removed(item.name)}
          </span>
          <button type="button" className="bill-everyday-link" data-key={`undo ${item.id}`} onClick={() => onPutBack(row)}>
            {labels.undo}
          </button>
        </span>
      ) : (
        <>
          <span className="bill-everyday-words">
            <b className="bill-everyday-name" title={item.name}>
              {item.name}
            </b>
            {isLocked || isReturned ? (
              <span className="bill-everyday-note">
                {isReturned && `${labels.returned}, `}
                {labels.times(bill.number(Math.abs(item.quantity)), isMissing ? labels.missing : money(item.price ?? 0))}
              </span>
            ) : (
              <Price item={item} bill={bill} />
            )}
            {!isLocked && <Quantity item={item} bill={bill} onTakeOut={onTakeOut} />}
          </span>
          <span className="bill-everyday-amount">
            <i className="bill-everyday-bar" />
            <b>{isMissing ? labels.missing : money(amount)}</b>
          </span>
        </>
      )}
    </li>
  );
}

type FieldProps = { item: BillItem; bill: BillState };

/** The price of one, written into "$24.00 each". */
function Price({ item, bill: { labels, money, symbol, ...bill } }: FieldProps) {
  const { field, isWrong } = useTyping(item.price === null ? '' : money(item.price), (text) => bill.typePrice(item, text));
  const [before, after] = labels.each('|').split('|');
  return (
    <label className="bill-everyday-note">
      {before}
      <span className="bill-everyday-price" data-wrong={isWrong || item.price === null || undefined}>
        <input
          {...field}
          style={{ '--letters': Math.max(1, field.value.length) } as CSSProperties}
          placeholder={symbol}
          aria-label={`${labels.price}, ${item.name}`}
          aria-invalid={isWrong || item.price === null || undefined}
        />
      </span>
      {after}
    </label>
  );
}

/** Less, how many, and more. At one the first button takes the line out, and so does a typed 0. */
function Quantity({ item, bill, onTakeOut }: FieldProps & Pick<LineRowProps, 'onTakeOut'>) {
  const { labels } = bill;
  const { field, isWrong } = useTyping(bill.number(item.quantity), (text) => bill.typeQuantity(item, text));
  const isLast = item.quantity <= 1;
  const isNothing = bill.read(field.value) === 0;

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const by = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (event.key === 'Enter' && isNothing) onTakeOut(item, true);
    if (!by) return field.onKeyDown(event);
    event.preventDefault();
    field.onBlur();
    if (by > 0 || !isLast) bill.step(item, by);
  };

  return (
    <span className="bill-everyday-quantity" data-wrong={isWrong || undefined}>
      <button type="button" data-key={item.quantity < 0 ? item.id : undefined} tabIndex={isLast ? 0 : -1} aria-label={`${isLast ? labels.remove : labels.oneLess}, ${item.name}`} onClick={() => (isLast ? onTakeOut(item, true) : bill.step(item, -1))}>
        <Icon name={isLast ? 'trash' : 'minus'} />
      </button>
      {item.quantity > 0 && (
        <>
          <input
            {...field}
            role="spinbutton"
            data-key={item.id}
            aria-label={`${labels.quantity}, ${item.name}`}
            aria-valuenow={item.quantity}
            onKeyDown={onKeyDown}
            onBlur={() => {
              field.onBlur();
              if (isNothing) onTakeOut(item, false);
            }}
          />
          <button type="button" tabIndex={-1} aria-label={`${labels.oneMore}, ${item.name}`} onClick={() => bill.step(item, 1)}>
            <Icon name="plus" />
          </button>
        </>
      )}
    </span>
  );
}
