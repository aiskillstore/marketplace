import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentProps, KeyboardEvent, ReactNode } from 'react';
import { STEPS, fill, firstOf, textOf, useAccess, useFocus, useRedraw, useValue } from './shared';
import type { AccessArea, AccessPerson, AccessPick, AccessProps, AccessRole, Change, Step } from './shared';
import './shared.css';
import './table.css';

const PATHS = {
  plus: 'M5 12h14M12 5v14',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  tick: 'M5 12.5l4.5 4.5L19 7.5',
  back: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6',
  bad: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 0 1 0 6M18 14.5c2 .8 3 2.8 3 5.5',
};
const MOST_CHANGES = 4;

const Icon = ({ is, className = '' }: { is: keyof typeof PATHS; className?: string }) => (
  <span className={`access-table-icon ${className}`} aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[is]} />
    </svg>
  </span>
);

const Button = ({ icon, className = '', children, ...props }: ComponentProps<'button'> & { icon: keyof typeof PATHS }) => (
  <button type="button" className={`access-table-button ${className}`} {...props}>
    <Icon is={icon} className="access-table-round" />
    {children && <span>{children}</span>}
  </button>
);

/** Three bars that grow. */
const Bars = ({ step }: { step: Step }) => (
  <span className="access-table-bars" data-step={step} aria-hidden="true">
    <i />
    <i />
    <i />
  </span>
);

const Face = ({ person }: { person: AccessPerson }) => (
  <span className="access-table-face" aria-hidden="true">
    {person.picture ? <img src={person.picture} alt="" /> : <b>{person.name.split(' ', 2).map(([letter]) => letter)}</b>}
  </span>
);

/** A sentence in which some of the words are bold. */
const Rich = ({ text, words }: { text: string; words: Record<string, ReactNode> }) =>
  text.split(/\{(\w+)\}/).map((part, at) => <Fragment key={at}>{at % 2 ? words[part] : part}</Fragment>);

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The table under Soft, Sheet and Two-tone: the areas on the left, the roles beside each other with their people on top. */
export function Table({ look, ...props }: AccessProps & { look: string }) {
  const access = useAccess(props);
  const { words, roles, people, areas, changes, question, note, pick, stepOf, wasOf, teamOf, isLocked, say } = access;
  const id = useId();
  const root = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const focus = useFocus(root);
  const [isOpen, setOpen] = useValue(props.open, props.defaultOpen ?? true, props.onOpenChange);
  const groups = [...new Set(areas.map(({ group = '' }) => group))];
  const [openGroups, setOpenGroups] = useState(groups.slice(0, 1));
  const [asked, setAsked] = useState<{ role: AccessRole['id']; area: AccessArea }>();
  const [naming, setNaming] = useState<{ role: AccessRole['id']; before: AccessPick }>();
  const [stop, setStop] = useState('0,0');
  // The server does not know the width: it draws for a usual one
  const [width, setWidth] = useState(1052);
  const [end, setEnd] = useState<'left' | 'right' | ''>('left');

  /* ---- What stands in front: a person, a role or an area ---- */

  const roleOf = (person: AccessPerson) => roles.find((role) => role.id === person.role);
  const given = { role: roles.find((role) => role.id === pick.role), area: areas.find((area) => area.id === pick.area) };
  const person = people.find((one) => one.id === pick.person) ?? (given.role || given.area ? undefined : people[0]);
  const picked = person ? undefined : (given.role ?? (given.area ? undefined : roles[0]));
  const front = person ? { person, role: roleOf(person) } : picked ? { role: picked } : { area: given.area };
  const toFront = person ? `person ${person.id}` : picked ? `role ${picked.id}` : `area ${given.area?.id}`;

  const names = (some: AccessPerson[]) => (!some.length ? words.nobody : some.length > 3 ? words.count('person', some.length) : words.list(some.map(({ name }) => name)));
  const few = (some: string[]) => (some.length > 6 ? words.few(some, 6, 4) : some.join(', '));
  const extrasIn = (some: AccessPerson[], of?: AccessArea) =>
    some.flatMap((one) => access.extrasOf(one).flatMap((extra) => (extra.isOff || (of && extra.area !== of.id) ? [] : [{ who: one, text: textOf(extra, ', ') }])));

  /** The answer in words: who or what is at each step. */
  const answerOf = (to: { person?: AccessPerson; role?: AccessRole; area?: AccessArea }) => {
    const { role } = to;
    const team = role ? teamOf(role) : [];
    const from = role && access.madeFrom(role);
    return {
      title: to.area ? fill(words.whoMay, { area: to.area.name }) : fill(words.whatMay, { who: to.person?.name ?? role!.name }),
      text: to.area ? '' : to.person ? (team.length > 1 ? fill(words.like, { role: role!.name }) : (role?.name ?? words.noRole)) : from ? fill(words.madeFrom, { role: from }) : names(team),
      lines: STEPS.map((step) => ({
        step,
        names: (to.area ? people.filter((one) => stepOf(roleOf(one), to.area!) === step) : areas.filter((one) => stepOf(role, one) === step)).map(({ name }) => name),
      })).filter((line) => line.names.length),
      extras: extrasIn(to.area ? people : to.person ? [to.person] : team, to.area).map(({ who, text }) => ({ key: `${who.id} ${text}`, who: to.person ? capital(words.also) : `${who.name} ${words.also}`, text })),
    };
  };
  const show = (to: { person?: AccessPerson; role?: AccessRole; area?: AccessArea }) => {
    const { title, text, lines, extras } = answerOf(to);
    const said = [title, text, ...lines.map((line) => `${words.steps[line.step]} ${few(line.names)}`), ...extras.map((extra) => `${extra.who} ${extra.text}`)];
    access.select(to.person ? { person: to.person.id } : to.role ? { role: to.role.id } : { area: to.area!.id }, said.filter(Boolean).join('. '));
  };

  /* ---- Changing a right ---- */

  const askedRole = roles.find((role) => role.id === asked?.role);
  const close = () => {
    setAsked(undefined);
    access.leave();
  };
  const closeToCell = () => {
    close();
    focus(`cell ${asked?.role} ${asked?.area.id}`);
  };
  const ask = (role: AccessRole, of: AccessArea) => {
    setAsked({ role: role.id, area: of });
    if (isLocked(role)) say(words.owner);
    else focus(`step ${stepOf(role, of)}`);
  };
  /** The role that was changed comes forward, except when an area stands there. */
  const finish = () => {
    closeToCell();
    if (!front.area && front.role !== askedRole) access.select({ role: askedRole!.id });
  };
  const set = (step: Step) => (access.give(askedRole!, asked!.area, step) ? finish() : focus('leave'));

  // The open list stands under its right, or above it when there is no room
  const place = () => {
    const box = list.current;
    const cell = root.current?.querySelector('[data-asked]')?.getBoundingClientRect();
    if (!box || !cell) return;
    const around = box.parentElement!.getBoundingClientRect();
    const under = cell.bottom - around.top + 6;
    const above = cell.top - around.top - box.offsetHeight - 6;
    box.style.left = `${Math.max(0, Math.min(cell.left - around.left, around.width - box.offsetWidth))}px`;
    box.style.top = `${under + box.offsetHeight <= around.height + 40 || above < 0 ? under : above}px`;
  };
  const isAsked = !!asked;
  const closing = useRef(close);
  closing.current = close;
  useEffect(() => {
    if (!isAsked) return;
    const leave = ({ target }: PointerEvent) => {
      if (!list.current?.contains(target as Node) && !(target as Element).closest('[data-asked]')) closing.current();
    };
    document.addEventListener('pointerdown', leave);
    return () => document.removeEventListener('pointerdown', leave);
  }, [isAsked]);

  /* ---- Width: much room, little, or too many roles. Then they slide and the areas stay ---- */

  const PADDING = 48;
  const isWide = 130 + roles.length * 108 > width;
  const isRoomy = (width - 216) / roles.length >= 139;
  const slide = () => {
    const { scrollLeft = 0, scrollWidth = 0, clientWidth = 0 } = scroller.current ?? {};
    setEnd(scrollLeft < 2 ? 'left' : scrollLeft > scrollWidth - clientWidth - 2 ? 'right' : '');
    place();
  };
  useRedraw(root);
  useLayoutEffect(() => {
    if (root.current) setWidth(root.current.clientWidth - PADDING);
    slide();
  });

  /* ---- A new role gets its name in the table ---- */

  const add = () => {
    setNaming({ role: access.addRole(front.role ?? roles.at(-1)), before: pick });
    focus('name');
  };
  const name = (role: AccessRole, text: string) => {
    let next = text.trim() || role.name;
    while (roles.some((other) => other !== role && other.name === next)) next += ' 2';
    access.rename(role.id, next);
    setNaming(undefined);
  };
  const nameKeys = (event: KeyboardEvent<HTMLInputElement>, role: AccessRole) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      name(role, event.currentTarget.value);
      focus(`role ${role.id}`);
    } else if (event.key === 'Escape') {
      access.undo();
      access.select(naming!.before, words.undo);
      setNaming(undefined);
      focus('add');
    }
  };

  /* ---- Keyboard ---- */

  /** The next button in that direction. A place without a button is passed over. */
  const walk = (event: KeyboardEvent) => {
    const from = (event.target as HTMLElement).dataset.at?.split(',').map(Number);
    if (!from) return;
    const [y, x] = from as [number, number];
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-at]')].map((button) => {
      const [row, column] = button.dataset.at!.split(',').map(Number) as [number, number];
      return { button, down: row - y, right: column - x };
    });
    const row = all.filter(({ down }) => !down);
    const column = all.filter(({ right }) => !right);
    const next = {
      ArrowUp: () => column.filter(({ down }) => down < 0).at(-1),
      ArrowDown: () => column.find(({ down }) => down > 0),
      ArrowLeft: () => row.filter(({ right }) => right < 0).at(-1),
      ArrowRight: () => row.find(({ right }) => right > 0),
      Home: () => row[0],
      End: () => row.at(-1),
    }[event.key];
    if (!next) return;
    event.preventDefault();
    next()?.button.focus();
  };
  const listKeys = (event: KeyboardEvent) => {
    const at = STEPS.findIndex((step) => (event.target as HTMLElement).dataset.key === `step ${step}`);
    const next = { ArrowDown: at + 1, ArrowUp: at + 3, Home: 0, End: 3 }[event.key];
    if (next !== undefined) list.current!.querySelectorAll<HTMLElement>('[role=option]')[next % 4]!.focus();
    else if (event.key === 'Enter' || event.key === ' ') set(STEPS[at]!);
    else if (event.key === 'Tab') return closeToCell();
    else return;
    event.preventDefault();
  };
  const spot = (row: number, column: number) => ({ 'data-at': `${row},${column}`, tabIndex: stop === `${row},${column}` ? 0 : -1 });

  /* ---- The table ---- */

  const lines = !isOpen
    ? []
    : groups.flatMap((group) => {
        const all = areas.filter((one) => (one.group ?? '') === group);
        const isShown = !group || openGroups.includes(group);
        return [...(group ? [{ group, all, isShown }] : []), ...(isShown ? all.map((one) => ({ area: one })) : [])];
      });
  const tall = Math.max(1, ...roles.map((role) => teamOf(role).length));
  const band = lines.findIndex((line) => 'area' in line && line.area === front.area);

  const head = (role: AccessRole, at: number) => (
    <div key={role.id} role="columnheader" className="access-table-head" data-front={role === front.role || undefined} style={{ gridArea: `1 / ${at + 2}` }}>
      {naming?.role === role.id ? (
        <input data-key="name" aria-label={words.roleName} maxLength={40} autoComplete="off" spellCheck={false} defaultValue={role.name} onKeyDown={(event) => nameKeys(event, role)} onBlur={(event) => name(role, event.currentTarget.value)} />
      ) : (
        <button type="button" className="access-table-role" data-key={`role ${role.id}`} aria-pressed={role === picked} {...spot(0, at + 1)} onClick={() => show({ role })}>
          <span className="access-table-cut" title={role.name}>
            {role.name}
          </span>
          {isLocked(role) && <Icon is="lock" />}
        </button>
      )}
      <div className="access-table-team">
        {teamOf(role).map((one, row) => (
          <button key={one.id} type="button" data-key={`person ${one.id}`} aria-pressed={one === person} aria-label={`${one.name}, ${role.name}`} title={one.name} {...spot(row + 1, at + 1)} onClick={() => show({ person: one, role })}>
            <Face person={one} />
            <span className="access-table-cut">{isRoomy ? one.name : firstOf(one.name)}</span>
          </button>
        ))}
        {!teamOf(role).length && <span>{capital(words.nobody)}</span>}
      </div>
    </div>
  );

  const cell = (role: AccessRole, of: AccessArea, row: number, column: number) => {
    const step = stepOf(role, of);
    const was = wasOf(role, of);
    const extras = extrasIn(teamOf(role), of);
    const isUp = role === askedRole && of === asked?.area;
    const says = [`${role.name}, ${of.name}: ${words.steps[step]}`, was !== undefined && fill(words.was, { step: words.steps[was]! }), ...extras.map(({ who, text }) => `${who.name} ${words.also} ${text}`)].filter(Boolean).join(', ');
    return (
      <div key={role.id} role="gridcell" className="access-table-cell" data-front={role === front.role || undefined} data-area={of === front.area || undefined} style={{ gridArea: `${row + 2} / ${column + 2}` }}>
        <button
          type="button"
          data-key={`cell ${role.id} ${of.id}`}
          data-asked={isUp || undefined}
          data-changed={was !== undefined || undefined}
          aria-haspopup={isLocked(role) ? undefined : 'listbox'}
          aria-expanded={isLocked(role) ? undefined : isUp}
          aria-disabled={isLocked(role) || undefined}
          aria-label={says}
          title={says}
          {...spot(row + 1 + tall, column + 1)}
          onClick={() => (isUp ? closeToCell() : ask(role, of))}
        >
          <Bars step={step} />
          <span className="access-table-step">{words.steps[step]}</span>
          {!!extras.length && <Icon is="plus" className="access-table-extra" />}
          {was !== undefined && <Icon is={step > was ? 'up' : 'down'} className="access-table-mark" />}
        </button>
      </div>
    );
  };

  const changeOf = ({ role, area: of, now, was, people: team }: Change) => {
    const from = access.madeFrom(role!);
    return {
      icon: !of ? ('plus' as const) : now > was ? ('up' as const) : ('down' as const),
      text: of ? (
        <Rich text={now > was ? words.raised : words.lowered} words={{ role: <b>{role!.name}</b>, area: <b>{of.name}</b>, step: words.steps[now], was: words.steps[was] }} />
      ) : (
        <>
          <b>{words.newRole}</b> {role!.name}
        </>
      ),
      small: !of && from ? fill(words.madeFrom, { role: from }) : capital(names(team)),
    };
  };

  const title = props.title ?? words.title;
  const answer = !!roles.length && answerOf(front);
  const newRole = (className = '') => (
    <Button icon="plus" className={className} data-key="add" onClick={add}>
      {words.newRole}
    </Button>
  );
  return (
    <section ref={root} className={`access access-table ${look}`} aria-labelledby={id}>
      <header>
        <div>
          <h3 id={id}>{title}</h3>
          {!!roles.length && (
            <p>
              {words.count('role', roles.length)}, {words.count('person', people.length)}
            </p>
          )}
        </div>
        {!!roles.length && (
          <div className="access-table-tools">
            {isWide &&
              (['left', 'right'] as const).map((side) => (
                <Button key={side} icon={side} aria-label={side === 'left' ? words.rolesBefore : words.moreRoles} aria-disabled={end === side} onClick={() => scroller.current!.scrollBy({ left: side === 'left' ? -240 : 240 })} />
              ))}
            {newRole()}
          </div>
        )}
      </header>

      {roles.length ? (
        <div
          className="access-table-frame"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && asked) closeToCell();
          }}
          onBlur={({ relatedTarget }) => {
            if (asked && relatedTarget && !list.current?.contains(relatedTarget) && !relatedTarget.hasAttribute('data-asked')) close();
          }}
        >
          <div ref={scroller} className="access-table-scroll" data-wide={isWide || undefined} onScroll={slide}>
            <div
              role="grid"
              aria-label={title}
              className="access-table-grid"
              data-roomy={isRoomy || undefined}
              style={{ '--count': roles.length } as object}
              onKeyDown={walk}
              onFocus={({ target }) => target.dataset.at && setStop(target.dataset.at)}
            >
              {roles.map((role, at) => (
                <i key={role.id} className="access-table-column" data-front={role === front.role || undefined} style={{ '--column': at + 2, '--rows': lines.length + 1 } as object} />
              ))}
              {front.area && band >= 0 && <i className="access-table-band" style={{ '--row': band + 2 } as object} />}
              <div role="row">
                <div role="columnheader" className="access-table-corner">
                  <button type="button" data-key="all" aria-expanded={isOpen} {...spot(0, 0)} onClick={() => (close(), setOpen(!isOpen))}>
                    <span className="access-table-cut">{words.allAreas}</span>
                    <Icon is="down" className="access-table-arrow" />
                  </button>
                </div>
                {roles.map(head)}
              </div>
              {lines.map((line, row) =>
                'group' in line ? (
                  <div key={`group ${line.group}`} role="row">
                    <div role="rowheader" className="access-table-name" style={{ gridArea: `${row + 2} / 1` }}>
                      <button type="button" aria-expanded={line.isShown} {...spot(row + 1 + tall, 0)} onClick={() => setOpenGroups(line.isShown ? openGroups.filter((group) => group !== line.group) : [...openGroups, line.group])}>
                        {line.all[0]!.icon && <span className="access-table-icon access-table-round" aria-hidden="true">{line.all[0]!.icon}</span>}
                        <span className="access-table-cut" title={line.group}>
                          {line.group}
                        </span>
                        <Icon is="down" className="access-table-arrow" />
                      </button>
                    </div>
                    {roles.map((role, at) => {
                      const [step, ...other] = new Set(line.all.map((one) => stepOf(role, one)));
                      return (
                        <div key={role.id} role="gridcell" className="access-table-sum" data-front={role === front.role || undefined} style={{ gridArea: `${row + 2} / ${at + 2}` }}>
                          {other.length ? (
                            words.mixed
                          ) : (
                            <>
                              <Bars step={step!} />
                              {words.steps[step!]}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div key={line.area.id} role="row">
                    <div role="rowheader" className="access-table-name" data-grouped={!!line.area.group || undefined} data-area={line.area === front.area || undefined} style={{ gridArea: `${row + 2} / 1` }}>
                      <button type="button" data-key={`area ${line.area.id}`} aria-pressed={line.area === front.area} {...spot(row + 1 + tall, 0)} onClick={() => show({ area: line.area })}>
                        {line.area.icon && <span className="access-table-icon access-table-round" aria-hidden="true">{line.area.icon}</span>}
                        <span className="access-table-cut" title={line.area.name}>
                          {line.area.name}
                        </span>
                      </button>
                    </div>
                    {roles.map((role, at) => cell(role, line.area, row, at))}
                  </div>
                ),
              )}
            </div>
          </div>
          {askedRole && asked && (
            <div ref={list} className="access-table-list">
              {question ? (
                <div role="alertdialog" aria-label={question.text} className="access-table-question">
                  <p>
                    <Icon is="bad" />
                    <span>{question.text}</span>
                  </p>
                  <button type="button" onClick={() => (access.allow(), finish())}>
                    {words.allow}
                  </button>
                  <button type="button" data-key="leave" onClick={closeToCell}>
                    {words.leave}
                  </button>
                </div>
              ) : isLocked(askedRole) ? (
                <p className="access-table-why">
                  <Icon is="lock" className="access-table-round" />
                  <span>{words.owner}</span>
                </p>
              ) : (
                <ul role="listbox" aria-label={`${askedRole.name}, ${asked.area.name}`} onKeyDown={listKeys}>
                  {STEPS.map((step) => (
                    <li key={step} role="option" tabIndex={-1} data-key={`step ${step}`} aria-selected={step === stepOf(askedRole, asked.area)} onClick={() => set(step)}>
                      <Bars step={step} />
                      <span>
                        <b>{words.steps[step]}</b>
                        <small>{words.means[step]}</small>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="access-table-none">
          <Icon is="people" />
          <div>
            <b>{words.noRoles}</b>
            <p>{words.noRolesText}</p>
          </div>
          {newRole('access-table-main')}
        </div>
      )}

      {answer && (
        <div className="access-table-answer">
          <span className="access-table-who">{person ? <Face person={person} /> : front.area?.icon ? <span className="access-table-icon" aria-hidden="true">{front.area.icon}</span> : <Icon is="people" />}</span>
          <div>
            <p>
              <b>{answer.title}</b> <span>{answer.text}</span>
            </p>
            <ul>
              {answer.lines.map((line) => (
                <li key={line.step}>
                  <Bars step={line.step} />
                  <span>
                    <b>{words.steps[line.step]}</b> {few(line.names)}
                  </span>
                </li>
              ))}
              {answer.extras.map((extra) => (
                <li key={extra.key}>
                  <Icon is="plus" className="access-table-extra" />
                  <span>
                    <b>{extra.who}</b> {extra.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {changes.length ? (
        <div className="access-table-waiting">
          <b>{words.count('waiting', changes.length)}</b>
          <ul>
            {changes.slice(0, MOST_CHANGES).map((change) => {
              const { icon, text, small } = changeOf(change);
              return (
                <li key={change.key}>
                  <Icon is={icon} className="access-table-mark" />
                  <span>
                    {text}
                    <small>{small}</small>
                  </span>
                </li>
              );
            })}
            {changes.length > MOST_CHANGES && (
              <li className="access-table-rest">
                {words.and} {fill(words.more, { count: `${changes.length - MOST_CHANGES}` })}
              </li>
            )}
          </ul>
          <div>
            <Button icon="back" onClick={() => (access.undo(true), focus(toFront, 'all'))}>
              {words.undo}
            </Button>
            <Button icon="tick" className="access-table-main" onClick={() => (access.save(), focus(toFront, 'all'))}>
              {words.save}
            </Button>
          </div>
        </div>
      ) : (
        note?.is === 'saved' && (
          <p className="access-table-saved">
            <Icon is="tick" />
            <span>
              <b>{words.saved}</b> {note.text}
            </span>
          </p>
        )
      )}
      <p className="access-hidden" role="status">
        {access.said}
      </p>
    </section>
  );
}
