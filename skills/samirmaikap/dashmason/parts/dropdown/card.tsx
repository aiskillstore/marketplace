import type { ReactNode } from 'react';
import { useDropdown } from './shared';
import type { DropdownItem, DropdownProps } from './shared';
import './card.css';

const Icon = ({ children }: { children: ReactNode }) => (
  <span className="dropdown-card-icon" aria-hidden="true">
    {children}
  </span>
);

const line = (path: string, name?: string) => (
  <svg className={name} viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);
const TICK = 'M5 12.5l4.5 4.5L19 7.5';

const initials = ({ label }: DropdownItem) => label.split(/\s+/, 2).map((word) => Array.from(word)[0]).join('');

/** The field with its list under it, for Soft, Sheet and Two-tone. Their stylesheets give it its form. */
export function DropdownCard({ look, ...props }: DropdownProps & { look: string }) {
  const dropdown = useDropdown(props);
  const { id, items, seen, chosen, open, error } = dropdown;
  const icon = items[chosen]?.icon ?? props.icon;
  return (
    <div
      ref={dropdown.root}
      className={`dropdown-card ${look}`}
      data-open={open || undefined}
      data-chosen={chosen >= 0 || undefined}
      data-wrong={error ? '' : undefined}
      data-off={props.disabled || undefined}
      {...dropdown.events}
    >
      <div className="dropdown-card-box" data-icon={!!icon || undefined} onClick={dropdown.toggle}>
        {icon && <Icon>{icon}</Icon>}
        <span className="dropdown-card-name" id={`${id}label`}>
          {dropdown.label}
        </span>
        <span className="dropdown-card-in">
          <button {...dropdown.field} className="dropdown-card-value" id={`${id}value`} title={dropdown.text}>
            {dropdown.text}
          </button>
          {line('M6 9l6 6 6-6', 'dropdown-card-arrow')}
          {line(TICK, 'dropdown-card-done')}
        </span>
        {dropdown.message && (
          <span className="dropdown-card-say" id={`${id}say`} role={error ? 'alert' : undefined}>
            {dropdown.message}
          </span>
        )}
      </div>
      {open && (
        <div className="dropdown-card-drop" data-list="">
          {props.search && (
            <label className="dropdown-card-search">
              {line('M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M15.5 15.5 20 20')}
              <input
                data-search=""
                role="combobox"
                aria-expanded="true"
                aria-autocomplete="list"
                aria-controls={dropdown.list.id}
                aria-activedescendant={dropdown.at.index >= 0 ? `${id}${dropdown.at.index}` : undefined}
                aria-label={props.search}
                placeholder={props.search}
                autoComplete="off"
                spellCheck={false}
                value={dropdown.typed}
                onChange={({ target }) => dropdown.search(target.value)}
              />
            </label>
          )}
          <div {...dropdown.list} className="dropdown-card-options">
            {seen.map((index) => {
              const item = items[index]!;
              return (
                <div key={item.value} {...dropdown.option(index)} className="dropdown-card-option">
                  <Icon>{item.icon ?? initials(item)}</Icon>
                  <span className="dropdown-card-word">{item.label}</span>
                  {line(TICK)}
                </div>
              );
            })}
          </div>
          {props.search && (
            <p className="dropdown-card-nobody" role="status">
              {!seen.length && dropdown.labels.nothing}
            </p>
          )}
        </div>
      )}
      {dropdown.native}
    </div>
  );
}
