import { useId, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { BillItem } from './data';
import { Icon } from './everyday-icon';
import type { Row } from './everyday-line';
import type { BillState } from './use-bill';

type AddLineProps = { bill: BillState; rows: Row[]; onAdd: (item: BillItem) => void };

/** Press the field or type a part of the name. What is on the bill already becomes one more. */
export function AddLine({ bill, rows, onAdd }: AddLineProps) {
  const { labels, money, catalog } = bill;
  const id = useId();
  const [text, setText] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [at, setAt] = useState(0);

  const goods = [...catalog, ...rows.map(({ item }) => item).filter((item) => item.quantity > 0 && !catalog.some((other) => other.id === item.id))];
  const found = goods.filter(({ name }) => name.toLowerCase().includes(text.trim().toLowerCase()));

  const open = (typed = text) => {
    setText(typed);
    setIsOpen(true);
    setAt(0);
  };
  const take = (item: BillItem) => {
    setText('');
    setIsOpen(false);
    onAdd({ ...item, quantity: 1 });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (event.key === 'Escape') {
      if (!isOpen) setText('');
      setIsOpen(false);
    } else if (by && !isOpen) open();
    else if (by) setAt((at + by + found.length) % Math.max(1, found.length));
    else if (event.key !== 'Enter' || !isOpen || !found[at]) return;
    else take(found[at]);
    event.preventDefault();
  };

  return (
    <div className="bill-everyday-add">
      <span className="bill-everyday-sign">
        <Icon name="plus" />
      </span>
      <input
        role="combobox"
        data-key="add"
        aria-label={labels.add}
        aria-expanded={isOpen}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={isOpen && found[at] ? `${id}-${at}` : undefined}
        placeholder={labels.add}
        autoComplete="off"
        spellCheck={false}
        value={text}
        onClick={() => open()}
        onChange={(event) => open(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => {
          setIsOpen(false);
          bill.select(null);
        }}
      />
      {isOpen && (
        // Pressing the list must not take the focus out of the field
        <div className="bill-everyday-drop" onMouseDown={(event) => event.preventDefault()}>
          <ul role="listbox" id={id} aria-label={labels.add}>
            {found.map((item, i) => (
              <li
                key={item.id}
                ref={(option) => {
                  if (i === at) option?.scrollIntoView({ block: 'nearest' });
                }}
                role="option"
                id={`${id}-${i}`}
                aria-selected={i === at}
                onMouseMove={() => i !== at && setAt(i)}
                onClick={() => take(item)}
              >
                <span className="bill-everyday-name">{item.name}</span>
                {item.price !== null && <b>{money(item.price)}</b>}
              </li>
            ))}
          </ul>
          {!found.length && <p>{labels.notFound}</p>}
        </div>
      )}
    </div>
  );
}
