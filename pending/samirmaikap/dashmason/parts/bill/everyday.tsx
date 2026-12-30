import { useRef, useState } from 'react';
import type { CSSProperties, FocusEvent, ReactNode } from 'react';
import { amountOf, countOf } from './data';
import type { BillItem, BillProps } from './data';
import { AddLine } from './everyday-add';
import { Icon } from './everyday-icon';
import { LineRow } from './everyday-line';
import type { Row } from './everyday-line';
import { useBill } from './use-bill';
import type { BillState } from './use-bill';
import './everyday.css';

/** So many lines stay when the bill is folded, and it scrolls when there are more than four. */
const [FOLDED, MOST] = [3, 4];

/** The bill that Soft, Sheet and Two-tone share: the lines at the left, the sums at the right. The look is all CSS. */
export function EverydayBill({ look, ...props }: BillProps & { look: 'bill-soft' | 'bill-sheet' | 'bill-two-tone' }) {
  const card = useRef<HTMLElement>(null);
  const count = (props.value ?? props.defaultValue)?.items.length ?? 0;
  const state = useBill({ ...props, defaultOpen: props.defaultOpen ?? count <= MOST }, card);
  // With a real minus sign, which is as wide as a figure
  const bill = { ...state, money: (amount: number) => state.money(amount).replace('-', '−') };
  const { items, labels, isOpen, isLocked } = bill;
  const { rows, takeOut, putBack } = useRows(bill);

  const amounts = items.map((item) => amountOf(item, bill));
  const longest = Math.max(0, ...amounts.map((amount) => bill.money(amount).length));

  /** Waits until a line is drawn, then brings it into view. */
  const show = (query: string, isFocused = false) =>
    requestAnimationFrame(() => {
      const element = card.current?.querySelector<HTMLElement>(query);
      element?.scrollIntoView({ block: 'nearest' });
      if (isFocused) element?.focus();
    });

  const add = (item: BillItem) => {
    const gone = rows.find((row) => row.isGone && row.item.id === item.id);
    if (gone) putBack(gone);
    else bill.add(item);
    if (isOpen) bill.select(item.id);
    else bill.unfold(item.id);
    bill.goTo('add');
    show('[data-picked]');
  };
  const askPrice = () => {
    const missing = items.find(({ price }) => price === null);
    if (!missing) return;
    if (!isOpen) bill.unfold(missing.id);
    show('[data-tone="missing"] .bill-everyday-price input', true);
  };

  return (
    <section ref={card} className={`bill-everyday ${look}`} aria-label={[props.title, props.note].filter(Boolean).join(', ')}>
      <div className="bill-everyday-card">
        <header className="bill-everyday-head">
          <h3>{props.title}</h3>
          <p>{[props.note, rows.length > 0 && countOf(items, bill)].filter(Boolean).join(', ')}</p>
        </header>
        <div className="bill-everyday-body" data-scrolls={(isOpen && rows.length > MOST) || undefined} data-long={longest > 7 || undefined} style={{ '--longest': longest } as CSSProperties}>
          <div className="bill-everyday-left">
            {rows.length > 0 ? (
              <ul className="bill-everyday-lines" onBlur={(event: FocusEvent<HTMLElement>) => !event.currentTarget.contains(event.relatedTarget) && bill.select(null)}>
                {rows.slice(0, isOpen ? undefined : FOLDED).map((row) => (
                  <LineRow key={row.item.id} row={row} bill={bill} most={Math.max(...amounts.map(Math.abs))} onTakeOut={takeOut} onPutBack={putBack} />
                ))}
              </ul>
            ) : (
              <div className="bill-everyday-empty">
                <b>{labels.empty}</b>
                {!isLocked && bill.catalog.length > 0 && <p>{labels.addFirst}</p>}
              </div>
            )}
            <div className="bill-everyday-foot">
              {isLocked && (
                <p className="bill-everyday-shut">
                  <span className="bill-everyday-sign">
                    <Icon name="lock" />
                  </span>
                  <span>{labels.whyLocked}</span>
                </p>
              )}
              {!isLocked && bill.catalog.length > 0 && <AddLine bill={bill} rows={rows} onAdd={add} />}
              {rows.length > MOST && (
                <button type="button" className="bill-everyday-rest" data-key="fold" aria-expanded={isOpen} onClick={() => (isOpen ? bill.fold() : bill.unfold(null))}>
                  {isOpen ? labels.fold : labels.more(rows.length - FOLDED)}
                </button>
              )}
            </div>
          </div>
          <Sums bill={bill} hasShipping={props.shipping !== undefined} hasTax={props.taxRate !== undefined} onAskPrice={askPrice} />
        </div>
        <p className="bill-everyday-hidden" role="status">
          {bill.said}
        </p>
      </div>
    </section>
  );
}

/** A line that was taken out keeps its place, with the way back. */
function useRows(bill: BillState) {
  const [gone, setGone] = useState<{ item: BillItem; after: string | undefined }[]>([]);

  const rows: Row[] = bill.items.map((item) => ({ item }));
  // The last one that went stood among those that had gone before, so it takes its place first
  for (const { item, after } of [...gone].reverse())
    if (!bill.find(item.id)) rows.splice(rows.findIndex((row) => row.item.id === after) + 1, 0, { item, isGone: true });

  return {
    rows,
    takeOut(item: BillItem, isFocused: boolean) {
      const before = rows[rows.findIndex((row) => row.item.id === item.id) - 1];
      setGone([...gone.filter((other) => other.item.id !== item.id), { item, after: before?.item.id }]);
      bill.remove(item);
      bill.goTo(isFocused ? `undo ${item.id}` : '');
    },
    putBack({ item }: Row) {
      bill.putBack(item, rows.filter((row) => !row.isGone || row.item.id === item.id).map((row) => row.item));
      bill.goTo(item.id);
    },
  };
}

type SumsProps = { bill: BillState; hasShipping: boolean; hasTax: boolean; onAskPrice: () => void };

function Sums({ bill, hasShipping, hasTax, onAskPrice }: SumsProps) {
  const { items, sums, labels, money, percent, discount, hasDiscount, isLocked } = bill;
  const isMissing = items.some(({ price }) => price === null);
  const isPaid = sums.paid > 0 && !sums.left && !sums.owed;
  const isPartlyPaid = sums.paid > 0 && !isPaid;
  const row = (name: ReactNode, amount: number) => (
    <div>
      <dt>{name}</dt>
      <dd>{money(amount)}</dd>
    </div>
  );
  const discountWords = discount && (
    <span>
      <span>{hasDiscount ? labels.discount : labels.discountOff}</span>
      <small>
        {discount.code}, {percent(discount.rate)}
      </small>
    </span>
  );
  const total = money(isPartlyPaid ? (isMissing ? sums.total - sums.paid : sums.owed || sums.left) : sums.total);

  return (
    <div className="bill-everyday-sums" data-missing={isMissing || undefined} data-empty={!items.length || undefined}>
      <dl>
        {row(labels.subtotal, sums.subtotal)}
        {discount && (
          <div className="bill-everyday-discount">
            <dt>
              {isLocked ? (
                discountWords
              ) : (
                <button
                  type="button"
                  role="switch"
                  aria-checked={hasDiscount}
                  data-key="discount"
                  onClick={() => {
                    bill.switchDiscount(!hasDiscount);
                    bill.goTo('discount');
                  }}
                >
                  <i className="bill-everyday-switch">
                    <Icon name="tick" />
                  </i>
                  {discountWords}
                </button>
              )}
            </dt>
            <dd>{money(-sums.discount)}</dd>
          </div>
        )}
        {hasShipping && row(labels.shipping, sums.shipping)}
        {hasTax && row(labels.tax, sums.tax)}
        {isPartlyPaid && row(labels.total, sums.total)}
        {isPartlyPaid && row(labels.paid, -sums.paid)}
      </dl>
      <div className="bill-everyday-total">
        <span>{isMissing ? labels.totalSoFar : !isPartlyPaid ? labels.total : sums.owed ? labels.owed : labels.left}</span>
        <b style={{ '--letters': total.length } as CSSProperties}>{total}</b>
        {(isLocked || isPaid) && (
          <small>
            <Icon name="tick" />
            {labels.locked}
          </small>
        )}
        {isMissing && !isLocked && (
          <button type="button" className="bill-everyday-link" onClick={onAskPrice}>
            {labels.enterPrice}
          </button>
        )}
      </div>
    </div>
  );
}
