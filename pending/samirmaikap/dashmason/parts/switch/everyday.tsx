import { useSwitches } from './shared';
import type { SwitchProps } from './shared';
import './everyday.css';

/** The list that Soft, Sheet and Two-tone share. The stylesheet of the design does the rest. */
export function EverydaySwitch({ look, ...props }: SwitchProps & { look: 'soft' | 'sheet' | 'two-tone' }) {
  const { id, group, labels, news, shown, inputOf } = useSwitches({ ...props, labels: { working: 'Saving', ...props.labels } });

  return (
    <div ref={group} className={`switch-everyday switch-${look}`} role="group" aria-labelledby={id}>
      <h3 id={id} className="switch-everyday-title">
        {props.title}
      </h3>
      <div className="switch-everyday-list">
        {shown.map(({ item, isOn, sign }, index) => {
          const message = { on: '', off: '', working: labels.working, failed: `${labels.failed}. ${labels.again}`, locked: item.hint }[sign];
          return (
            <label key={item.value} className="switch-everyday-item" data-on={isOn || undefined} data-sign={sign}>
              <input className="switch-everyday-input" {...inputOf(item, index)} />
              {item.icon && (
                <span className="switch-everyday-icon" aria-hidden="true">
                  {item.icon}
                </span>
              )}
              <span className="switch-everyday-words">
                <span id={`${id}-${index}-name`}>{item.label}</span>
                <small id={`${id}-${index}-message`} className="switch-everyday-message">
                  {message}
                </small>
              </span>
              <span className="switch-everyday-state" aria-hidden="true">
                {look === 'two-tone' ? (
                  <>
                    <b>{labels.off}</b>
                    <b>{labels.on}</b>
                  </>
                ) : (
                  <>
                    <span className="switch-everyday-word">{isOn ? labels.on : labels.off}</span>
                    <span className="switch-everyday-track">
                      <span className="switch-everyday-knob">
                        <svg viewBox="0 0 24 24">
                          <path d={sign === 'working' ? 'M12 4a8 8 0 1 0 8 8' : sign === 'locked' ? 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3' : 'M5 12.5l4.5 4.5L19 7.5'} />
                        </svg>
                      </span>
                    </span>
                  </>
                )}
              </span>
            </label>
          );
        })}
      </div>
      <p className="switch-everyday-hidden" role="status">
        {news}
      </p>
    </div>
  );
}
