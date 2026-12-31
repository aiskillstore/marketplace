import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { capital, isDrawn, step, Tint, useBeforePaint, usePhotos, useTeam } from './shared';
import type { AvatarProps, Person, Photos } from './shared';
import './card.css';

/** So many people stand there before you ask for more. */
const FIRST = 5;

const SIGNS = {
  here: 'M5 12.5l4.5 4.5L19 7.5',
  away: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
  invited: 'M3.5 6h17v12h-17zM4 7l8 6 8-6',
  nobody: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 0 1 0 6M18 14.5c2 .8 3 2.8 3 5.5',
};

const Icon = ({ name }: { name: keyof typeof SIGNS }) => (
  <svg className="avatar-card-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={SIGNS[name]} />
  </svg>
);

type FaceProps = { one: Person; tint: string; photos: Photos; isSmall?: boolean };

/** A drawn face, a photo, or the letters: until a photo is there, and when it does not load. */
function Face({ one, tint, photos, isSmall }: FaceProps) {
  const photo = photos(one);
  const filter = one.state === 'away' ? `url(#${tint})` : undefined;
  return (
    <span className="avatar-card-face" data-state={one.state} aria-hidden="true">
      {isDrawn(one) ? (
        <svg viewBox={isSmall ? '8 -4 104 104' : '-10 -9 140 140'}>
          <g filter={filter}>{one.face!.draw(one.state)}</g>
        </svg>
      ) : (
        !photo?.isThere && <b>{one.marks[0]}</b>
      )}
      {photo && <img src={photo.src} alt="" style={{ filter }} {...photo.events} />}
    </span>
  );
}

/** The same with a sign at its edge: a tick, a clock or an envelope. */
const Signed = (props: FaceProps) => (
  <>
    <Face {...props} />
    {props.one.stands && (
      <span className="avatar-card-sign" data-state={props.one.state} aria-hidden="true">
        <Icon name={props.one.state} />
      </span>
    )}
  </>
);

const State = ({ one }: { one: Person }) =>
  one.stands && (
    <span className="avatar-card-state" data-state={one.state}>
      <span>
        <Icon name={one.state} />
      </span>
      {capital(one.stands)}
    </span>
  );

const Nobody = () => (
  <span className="avatar-card-face" data-state="nobody" aria-hidden="true">
    <Icon name="nobody" />
  </span>
);

/** Gives one filter to everybody who is away. */
const Tints = ({ id }: { id: string }) => (
  <svg className="avatar-card-tint" aria-hidden="true">
    <Tint id={id} />
  </svg>
);

/** The card and the row that Soft, Sheet and Two-tone share. The stylesheet of a design gives them their shape. */
export const AvatarCard = (props: AvatarProps & { look: string }) => (props.size === 'small' ? <Row {...props} /> : <Card {...props} />);

function Card({ look, ...props }: AvatarProps & { look: string }) {
  const team = useTeam(props);
  const { id, people, on, open, setOpen } = team;
  const group = useRef<HTMLDivElement>(null);
  const [isReady, setReady] = useState(false);
  const photos = usePhotos(isReady);
  const [next, setNext] = useState<{ value: string }>();
  const tint = `${id}away`;

  // The one you are on is always among the first
  const first = new Set([on, ...people].slice(0, FIRST + 1).filter((one, index, all) => all.indexOf(one) === index).slice(0, FIRST));
  const shown = open || people.length <= FIRST ? people : people.filter((one) => first.has(one));
  const rest = people.filter((one) => !shown.includes(one));

  const go = (value: string) => {
    team.select(value);
    setNext({ value });
  };

  useEffect(() => setReady(true), []);

  useBeforePaint(() => {
    if (!next) return;
    const at = shown.findIndex(({ value }) => value === next.value);
    (group.current!.children[at] as HTMLElement | undefined)?.focus();
  }, [next]);

  return (
    <section className={`avatar-root avatar-card ${look}`} aria-labelledby={`${id}title`}>
      <Tints id={tint} />
      <header>
        <h3 id={`${id}title`}>{props.title}</h3>
        {on && <p>{[team.total, team.present].filter(Boolean).join(', ')}</p>}
      </header>
      <div className="avatar-card-all">
        <div className="avatar-card-one">
          <div className="avatar-card-portrait">{on ? <Face one={on} tint={tint} photos={photos} /> : <Nobody />}</div>
          <div className="avatar-card-words">
            <b>{on ? on.label : team.labels.none}</b>
            {on?.role && <span>{on.role}</span>}
            {on && <State one={on} />}
          </div>
        </div>
        {on && (
          <div className="avatar-card-row" data-open={open || undefined} style={{ '--columns': Math.min(shown.length, 7) } as CSSProperties}>
            <div
              ref={group}
              className="avatar-card-people"
              role="radiogroup"
              aria-labelledby={`${id}title`}
              onKeyDown={(event) => {
                const to = step(event, [...event.currentTarget.children].indexOf(event.target as Element), shown.length);
                if (to !== undefined) go(shown[to]!.value);
              }}
            >
              {shown.map((one, index) => (
                <button key={one.value} type="button" role="radio" aria-checked={one === on} tabIndex={one === on ? 0 : -1} title={one.label} aria-label={[one.label, one.say].filter(Boolean).join(', ')} style={{ zIndex: shown.length - index }} onClick={() => go(one.value)}>
                  <Signed one={one} tint={tint} photos={photos} />
                </button>
              ))}
            </div>
            {rest.length > 0 && (
              <button
                type="button"
                className="avatar-card-more"
                aria-label={team.more(rest.length)}
                onClick={() => {
                  setOpen(true);
                  go(rest[0]!.value);
                }}
              >
                +{rest.length}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function Row({ look, title, children, ...props }: AvatarProps & { look: string }) {
  const { id, people, labels, open, setOpen, total, present } = useTeam({ title, ...props });
  const button = useRef<HTMLButtonElement>(null);
  const [isReady, setReady] = useState(false);
  const photos = usePhotos(isReady);
  const tint = `${id}away`;
  const count = people.length;
  const shown = people.slice(0, count > 3 ? 2 : 3);

  useEffect(() => setReady(true), []);

  const line = (
    <>
      <span className="avatar-card-who">
        <span className="avatar-card-heads" aria-hidden="true">
          {shown.map((one, index) => (
            <span key={one.value} style={{ zIndex: 9 - index }}>
              <Signed one={one} tint={tint} photos={photos} isSmall />
            </span>
          ))}
          {!count && (
            <span>
              <Nobody />
            </span>
          )}
          {count > 3 && <span className="avatar-card-count">+{count - 2}</span>}
        </span>
        <span className="avatar-card-said">
          <span className="avatar-card-unseen">{title}: </span>
          {count === 1 ? people[0]!.label : count ? total : labels.none}
          <span className="avatar-card-unseen">{count > 1 ? present && `, ${present}` : count > 0 && people[0]!.stands && `, ${people[0]!.stands}`}</span>
        </span>
      </span>
      {children && <span className="avatar-card-end">{children}</span>}
    </>
  );

  return (
    <div
      className={`avatar-root avatar-card-item ${look}`}
      data-open={open || undefined}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        setOpen(false);
        button.current?.focus();
      }}
    >
      <Tints id={tint} />
      {count ? (
        <button ref={button} type="button" className="avatar-card-line" aria-expanded={open} onClick={() => setOpen(!open)}>
          {line}
        </button>
      ) : (
        <div className="avatar-card-line">{line}</div>
      )}
      {open && count > 0 && (
        <ul className="avatar-card-list">
          {people.map((one) => (
            <li key={one.value}>
              <b>{one.label}</b>
              <span>{one.role}</span>
              <State one={one} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
