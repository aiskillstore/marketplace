import type { CSSProperties, ReactNode } from 'react';
import { Days, Hidden, Icon, Title, Turn, useDates } from './shared';
import type { DateProps, Dates, Question } from './shared';
import './everyday.css';

/** What Soft, Sheet and Two-tone share: the calendar is always there, between the days and the time. */
export function EverydayDates({ props, look }: { props: DateProps; look: string }) {
  const dates = useDates(props, { isInline: true });
  const { id, labels, missing } = dates;
  const days = dates.questions.filter(({ field }) => field !== 'time');
  const time = dates.questions.find(({ field }) => field === 'time');
  const picks = dates.fields.includes('to') ? props.picks : undefined;

  return (
    <form ref={dates.form} className={`date date-everyday ${look}`} aria-labelledby={id} action={dates.action} method="post" noValidate onSubmit={dates.submit}>
      <header className="date-header">
        <h3 id={id}>{props.title}</h3>
        <p className="date-count" role="status">
          {missing ?? dates.length.map(({ isNumber, text }) => (isNumber ? <b key={text}>{text}</b> : text))}
        </p>
      </header>

      <fieldset className="date-all" disabled={dates.disabled} onBlur={dates.leave} onKeyDown={dates.escape}>
        {picks && (
          <div className="date-picks">
            {picks.map((pick) => (
              <button key={pick.label} type="button" aria-pressed={dates.isChosen(pick)} onClick={() => dates.choose(pick)}>
                {dates.isChosen(pick) && <Icon path="M5 12.5l4.5 4.5L19 7.5" />}
                {pick.label}
              </button>
            ))}
          </div>
        )}
        <div className="date-fields">
          {days.map((question) => (
            <Row key={question.field} dates={dates} question={question} icon="M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4" />
          ))}
        </div>
        <p id={`${id}-message`} className="date-message" role="status">
          {days.find(({ mistake }) => mistake)?.mistake}
        </p>

        <div className="date-calendar" data-ready={dates.isReady}>
          <div className="date-head">
            <Turn dates={dates} by={-1} />
            <Title dates={dates} />
            <Turn dates={dates} by={1} />
          </div>
          <Days dates={dates} letters={2} write={({ text }) => <span>{text}</span>} />
        </div>

        {time && (
          <Row dates={dates} question={time} icon="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2">
            <div className="date-steps">
              <button type="button" aria-label={labels.earlier} onClick={() => dates.stepTime(-1)}>
                <Icon path="M5 12h14" />
              </button>
              <button type="button" aria-label={labels.later} onClick={() => dates.stepTime(1)}>
                <Icon path="M5 12h14M12 5v14" />
              </button>
            </div>
            <p id={`${id}-time-message`} className="date-message" role="status">
              {time.mistake}
            </p>
          </Row>
        )}
      </fieldset>

      <Hidden dates={dates} />
      {props.children}
      <div className="date-foot">
        <p className="date-notice" role="status">
          {dates.notice}
        </p>
        <button className="date-submit" disabled={dates.disabled}>
          {props.icon && (
            <span className="date-action" aria-hidden="true">
              {props.icon}
            </span>
          )}
          <span>{labels.submit}</span>
        </button>
      </div>
    </form>
  );
}

/** One field: its picture, its name and its answer. */
function Row({ dates, question, icon, children }: { dates: Dates; question: Question; icon: string; children?: ReactNode }) {
  const { field, label, state, length } = question;
  const inputId = `${dates.id}-${field}`;
  return (
    <div className="date-field" data-field={field} data-state={state} style={{ '--length': length } as CSSProperties}>
      <Icon path={icon} />
      <label htmlFor={inputId} className="date-label">
        {label}
      </label>
      <input id={inputId} {...dates.inputOf(question)} />
      {children}
    </div>
  );
}
