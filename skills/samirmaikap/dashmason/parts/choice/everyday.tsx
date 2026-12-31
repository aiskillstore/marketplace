import { useChoice } from './shared';
import type { ChoiceProps } from './shared';
import './everyday.css';

/** The list that Soft, Sheet and Two-tone share. The stylesheet of the design does the rest. */
export function EverydayChoice({ look, ...props }: ChoiceProps & { look: string }) {
  const { title, items, action, actionIcon, disabled } = props;
  const choice = useChoice(props);
  const { id, labels, multiple, error, isPicked, isOff } = choice;

  return (
    <div
      ref={choice.group}
      className={`choice-everyday choice-${look}`}
      role={multiple ? 'group' : 'radiogroup'}
      aria-labelledby={id}
      aria-describedby={error && `${id}-error`}
      data-several={multiple || undefined}
      data-wrong={error ? true : undefined}
    >
      <div className="choice-everyday-head">
        <h3 id={id} className="choice-everyday-title">
          {title}
        </h3>
        {multiple && (
          <label className="choice-everyday-all">
            <input className="choice-everyday-input" {...choice.inputOfAll} />
            <span className="choice-everyday-all-words">{labels.all}</span>
            <Box />
          </label>
        )}
      </div>
      <div className="choice-everyday-list">
        {items.map((item) => (
          <label key={item.value} className="choice-everyday-item" data-picked={isPicked(item) || undefined} data-off={isOff(item) || undefined}>
            <input className="choice-everyday-input" {...choice.inputOf(item)} aria-invalid={(multiple && error && true) || undefined} onInvalid={choice.showMissing} />
            <span className="choice-everyday-words">
              <Box />
              <span>
                {item.label} {item.hint && <small className="choice-everyday-hint">{item.hint}</small>}
              </span>
            </span>
            {item.price !== undefined && <span className="choice-everyday-price">{choice.priceOf(item)}</span>}
          </label>
        ))}
      </div>
      {multiple && (
        <div className="choice-everyday-foot">
          <p className="choice-everyday-sum">
            {labels.total}
            <output className="choice-everyday-total">{choice.total}</output>
          </p>
          {action && (
            <button className="choice-everyday-button" disabled={disabled}>
              {actionIcon && (
                <span className="choice-everyday-button-icon" aria-hidden="true">
                  {actionIcon}
                </span>
              )}
              <span className="choice-everyday-button-words">{action}</span>
            </button>
          )}
        </div>
      )}
      <p id={`${id}-error`} className="choice-everyday-error" role="alert">
        {error && (
          <>
            <span className="choice-everyday-sign" aria-hidden="true">
              <Sign path="M12 5v8M12 18v.01" />
            </span>
            {error}
          </>
        )}
      </p>
    </div>
  );
}

/** Square for several, round for only one. The real box or radio lies over the whole line. */
const Box = () => (
  <span className="choice-everyday-box" aria-hidden="true">
    <Sign path="M5 12.5l4.5 4.5L19 7.5" name="yes" />
    <Sign path="M5 12h14" name="partly" />
  </span>
);

const Sign = ({ path, name }: { path: string; name?: string }) => (
  <svg viewBox="0 0 24 24" data-sign={name}>
    <path d={path} />
  </svg>
);
