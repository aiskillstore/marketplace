import type { ReactNode } from 'react';
import { defaultLabels, useStatus } from './shared';
import type { ButtonItem, ButtonProps, ButtonStatus } from './shared';

/** The set that Soft, Sheet and Two-tone share. `look` begins every class name, and the stylesheet of the design does the rest. */
export function EverydaySet({ look, ...props }: ButtonProps & { look: string }) {
  const { items, label, children } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const { status, press } = useStatus(props);
  const alone = items.length === 1;
  const busy = status === 'working' || status === 'done';
  const reason = items.find(({ disabled, hint }) => disabled && hint)?.hint;

  if (!items.length) return <>{children}</>;

  return (
    <div className={look} data-alone={alone || undefined}>
      {children && <div className={`${look}-text`}>{children}</div>}
      <div className={`${look}-row`} role={alone ? undefined : 'group'} aria-label={alone ? undefined : label}>
        {items.map((item, index) => {
          const state = index ? 'rest' : status;
          return (
            <Button
              key={index}
              look={look}
              item={item}
              state={state}
              isMain={index === 0 && !item.iconOnly && (!alone || (item.kind ?? 'main') === 'main')}
              words={state === 'rest' ? item.label : labels[state]}
              onClick={(event) => {
                if (index) return item.onClick?.(event);
                if (busy) return event.preventDefault();
                press(event);
              }}
            />
          );
        })}
      </div>
      {reason && <p className={`${look}-hint`}>{reason}</p>}
      <p className={`${look}-hidden`} role="status">
        {status !== 'rest' && labels[status]}
      </p>
    </div>
  );
}

type PieceProps = {
  look: string;
  item: ButtonItem;
  state: ButtonStatus;
  isMain: boolean;
  words: string;
  onClick: NonNullable<ButtonItem['onClick']>;
};

function Button({ look, item, state, isMain, words, onClick }: PieceProps) {
  const icon = state === 'rest' ? (item.icon ?? (item.iconOnly && <Sign name="more" />)) : <Sign name={state} />;
  const shared = {
    className: `${look}-one`,
    'data-main': isMain || undefined,
    'data-state': state,
    'data-icon-only': item.iconOnly || undefined,
    'aria-label': item.label,
    'aria-disabled': state === 'working' || state === 'done' || undefined,
    'aria-expanded': item.open,
    onClick,
  };
  const content: ReactNode = (
    <>
      {icon && (
        <span className={`${look}-icon`} aria-hidden="true">
          {icon}
        </span>
      )}
      {!item.iconOnly && <span className={`${look}-word`}>{words}</span>}
    </>
  );

  return item.href && !item.disabled ? (
    <a href={item.href} {...shared}>
      {content}
    </a>
  ) : (
    <button type={item.type ?? 'button'} disabled={item.disabled} {...shared}>
      {content}
    </button>
  );
}

const SIGNS = {
  working: 'M12 4a8 8 0 1 0 8 8',
  done: 'm5 12.5 4.5 4.5L19 7.5',
  failed: 'M12 5v8M12 18v.01',
  more: 'M6 12v.01M12 12v.01M18 12v.01',
};

const Sign = ({ name }: { name: keyof typeof SIGNS }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3.2 : 2} strokeLinecap="round" strokeLinejoin="round">
    <path d={SIGNS[name]} />
  </svg>
);
