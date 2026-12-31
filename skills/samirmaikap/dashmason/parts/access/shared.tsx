import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';

/** 0 nothing, 1 see, 2 change, 3 everything. */
export type Step = 0 | 1 | 2 | 3;
export const STEPS = [3, 2, 1, 0] as const;

export type AccessArea = {
  id: string;
  name: string;
  /** Areas with the same group stand together. */
  group?: string;
  /** Shown by Soft, Sheet and Two-tone. */
  icon?: ReactNode;
  /** Whoever gives more rights here is asked first. */
  isRisky?: boolean;
};

export type AccessPerson = {
  id: string;
  name: string;
  /** The id of a role. */
  role: string;
  /** The address of a picture. Shown by Soft, Sheet and Two-tone. */
  picture?: string;
};

export type AccessRole = {
  id: string;
  name: string;
  /** One step for each area, by its id. An area that is not there is closed. */
  rights: Record<string, Step>;
  /** As long as one person alone has this role, nobody can change it. */
  isOwner?: boolean;
};

/** What one person may do on top of the role. */
export type AccessExtra = { person: string; area: string; name: string; limit?: string; isOff?: boolean };

export type AccessRights = { roles: AccessRole[]; extras?: AccessExtra[] };

/** What the person looks at: a person or a role, and an area. */
export type AccessPick = { person?: string; role?: string; area?: string };

export type AccessProps = {
  areas: AccessArea[];
  people: AccessPerson[];
  /** The rights that are active. `onChange` comes when somebody saves, or takes that back. */
  value?: AccessRights;
  defaultValue?: AccessRights;
  onChange?: (value: AccessRights) => void;
  selected?: AccessPick;
  defaultSelected?: AccessPick;
  onSelect?: (selected: AccessPick) => void;
  /** Closed it is one row. In Soft, Sheet and Two-tone the areas are folded away. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  title?: string;
  locale?: string;
  labels?: Partial<AccessLabels>;
};

/* ---- Words ---- */

const LABELS = {
  title: 'Who may do what',
  steps: ['Nothing', 'See', 'Change', 'Everything'],
  /** The steps inside a sentence: "Juno may change Orders". */
  does: ['not open', 'see', 'change', 'do everything in'],
  means: ['Cannot open it', 'Can open and read it', 'Can add and change', 'Can also delete and pay out'],
  /** One, and more than one. */
  person: ['{count} person', '{count} people'],
  role: ['{count} role', '{count} roles'],
  area: ['{count} area', '{count} areas'],
  change: ['{count} change', '{count} changes'],
  waiting: ['{count} change, not active yet', '{count} changes, not active yet'],
  people: 'People',
  areas: 'Areas',
  groups: 'Groups of areas',
  of: '{count} of {all}',
  and: 'and',
  more: '{count} more',
  nobody: 'nobody',
  may: 'may {rights}',
  roleMay: '{role} may',
  everywhere: 'do everything in all areas',
  also: 'also',
  was: 'was {step}',
  gains: '{role} gains: {does} {area}',
  loses: '{role} loses: {does} {area}',
  raised: '{role} gains {area}: {step}, was {was}',
  lowered: '{role} loses {area}: {step}, was {was}',
  risk: '{role} could then {does} {area}. That is {people}.',
  allow: 'Allow it',
  leave: 'Leave it',
  owner: 'You are the only owner. Make someone else an owner first, then you can give this away.',
  undo: 'Undo',
  save: 'Save',
  saved: 'Saved',
  active: 'Active now for {people}',
  takeBack: 'Take back',
  newRole: 'New role',
  roleName: 'Name of this role',
  firstRole: 'Owner',
  copyOf: 'Copy of {role}',
  madeFrom: 'Made from {role}',
  unused: 'nobody has it yet',
  noRole: 'No role',
  noRoles: 'No roles yet',
  noRolesText: 'Start with who may do everything. That is you.',
  find: 'Find a person or an area',
  notFound: 'Nothing found',
  makeSmall: 'Make small',
  makeLarge: 'Open',
  hint: 'Up and down changes the right, left and right goes to the next area.',
  whatMay: 'What may {who} do?',
  whoMay: 'Who may use {area}?',
  like: 'Like everyone in {role}',
  allAreas: 'All areas',
  mixed: 'Mixed',
  rolesBefore: 'Roles before',
  moreRoles: 'More roles',
};

export type AccessLabels = typeof LABELS;

export const fill = (text: string, words: Record<string, string>) => text.replace(/\{(\w+)\}/g, (all, key: string) => words[key] ?? all);

/** The words, and what can be built from them. */
export function wordsOf(labels: Partial<AccessLabels> | undefined, locale: string) {
  const words = { ...LABELS, ...labels };
  const count = (kind: 'person' | 'role' | 'area' | 'change' | 'waiting', number: number) => fill(words[kind][number === 1 ? 0 : 1]!, { count: number.toLocaleString(locale) });
  const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${words.and} ${names.at(-1)}`);
  return {
    ...words,
    count,
    list,
    /** A long list ends in "and 4 more". */
    few: (names: string[], most: number, shown: number) =>
      names.length > most ? `${names.slice(0, shown).join(', ')} ${words.and} ${fill(words.more, { count: `${names.length - shown}` })}` : list(names),
    changed: ({ role, area, now, was, extra, who }: Change) =>
      extra
        ? fill(now ? words.gains : words.loses, { role: who, does: textOf(extra), area: '' }).trim()
        : area
          ? fill(now > was ? words.gains : words.loses, { role: role!.name, does: words.does[Math.max(now, was)]!, area: area.name })
          : `${role!.name || words.roleName}: ${words.unused}`,
  };
}
export type Words = ReturnType<typeof wordsOf>;

export const textOf = ({ name, limit }: AccessExtra, between = ' ') => [name, limit].filter(Boolean).join(between);

/** The letters of a name: the first two words, or the first two letters. */
export const lettersOf = (name: string) => {
  const [first = '', second] = name.trim().split(/\s+/);
  return second ? [...first].slice(0, 1).concat([...second].slice(0, 1)).join('') : [...first].slice(0, 2).join('');
};

export const firstOf = (name: string) => name.split(' ')[0]!;

/* ---- The rights ---- */

/** Nothing is active before it is saved. Until then it is a list of steps on top of the active rights. */
type Edit = { role: string; area: string; step: Step } | { extra: AccessExtra } | { added: AccessRole; from?: string };

/** What waits. `role` with `area`: a step. `role` alone: a new role. `extra`: the extra right of one person. */
export type Change = { key: string; role?: AccessRole; area?: AccessArea; extra?: AccessExtra; who: string; was: Step; now: Step; people: AccessPerson[] };

export type Question = { role: AccessRole; area: AccessArea; step: Step; text: string };

const isSame = (a: AccessExtra, b: AccessExtra) => a.person === b.person && a.area === b.area && a.name === b.name;

function apply(rights: AccessRights, edit: Edit): AccessRights {
  if ('added' in edit) return { ...rights, roles: [...rights.roles, edit.added] };
  if ('extra' in edit) return { ...rights, extras: rights.extras?.map((extra) => (isSame(extra, edit.extra) ? { ...extra, isOff: !extra.isOff } : extra)) };
  return { ...rights, roles: rights.roles.map((role) => (role.id === edit.role ? { ...role, rights: { ...role.rights, [edit.area]: edit.step } } : role)) };
}

/** A value that the component keeps itself, or that comes from outside. */
export function useValue<Value>(given: Value | undefined, start: Value, onChange?: (value: Value) => void) {
  const [own, setOwn] = useState(start);
  return [
    given ?? own,
    (value: Value) => {
      setOwn(value);
      onChange?.(value);
    },
  ] as const;
}

/** Everything the ten designs do, without how they look. */
export function useAccess({ areas, people, value, defaultValue, onChange, selected, defaultSelected, onSelect, locale = 'en-US', labels }: AccessProps) {
  const words = wordsOf(labels, locale);
  const [active, setActive] = useValue(value, defaultValue ?? { roles: [] }, onChange);
  const [pick, setPick] = useValue(selected, defaultSelected ?? {}, onSelect);
  const [edits, setEdits] = useState<Edit[]>([]);
  const [question, setQuestion] = useState<Question>();
  const [note, setNote] = useState<{ is: 'owner' | 'saved'; text: string; before?: AccessRights }>();
  const [said, say] = useState('');

  const rights = edits.reduce(apply, active);
  const { roles, extras = [] } = rights;
  const stepOf = (role: AccessRole | undefined, area: AccessArea): Step => role?.rights[area.id] ?? 0;
  const activeRole = (role: AccessRole) => active.roles.find(({ id }) => id === role.id);
  const teamOf = (role: AccessRole) => people.filter((person) => person.role === role.id);
  const isLocked = (role: AccessRole) => !!role.isOwner && teamOf(role).length === 1;

  const changesOf = (after: AccessRights): Change[] => [
    ...after.roles.flatMap((role): Change[] => {
      const before = activeRole(role);
      const shared = { role, who: role.name, people: teamOf(role) };
      if (!before) return [{ ...shared, key: role.id, was: 0, now: 1 }];
      return areas.flatMap((area) => {
        const [was, now] = [stepOf(before, area), stepOf(role, area)];
        return was === now ? [] : [{ ...shared, key: `${role.id} ${area.id}`, area, was, now }];
      });
    }),
    ...(after.extras ?? []).flatMap((extra): Change[] => {
      const before = active.extras?.find((other) => isSame(other, extra));
      if (!before || !!before.isOff === !!extra.isOff) return [];
      const team = people.filter(({ id }) => id === extra.person);
      return [{ key: `${extra.person} ${extra.area} ${extra.name}`, extra, area: areas.find(({ id }) => id === extra.area), who: team[0]?.name ?? '', was: extra.isOff ? 1 : 0, now: extra.isOff ? 0 : 1, people: team }];
    }),
  ];
  const changes = changesOf(rights);

  const settle = (next: Edit[]) => {
    setEdits(next);
    setNote(undefined);
    setQuestion(undefined);
  };
  /** Adds an edit and says what it changed and how much waits. */
  const add = (edit: Edit, isMine: (change: Change) => boolean) => {
    const after = changesOf(apply(rights, edit));
    const mine = after.find(isMine);
    settle([...edits, edit]);
    say([mine && `${words.changed(mine)}. ${words.count('person', mine.people.length)}.`, after.length ? words.count('waiting', after.length) : words.undo].filter(Boolean).join(' '));
  };
  const setStep = (role: AccessRole, area: AccessArea, step: Step) => add({ role: role.id, area: area.id, step }, (change) => change.role?.id === role.id && change.area === area);

  return {
    words,
    locale,
    rights,
    roles,
    people,
    areas,
    changes,
    question,
    note,
    said,
    say,
    pick,
    stepOf,
    teamOf,
    isLocked,
    isNew: (role: AccessRole) => !activeRole(role),
    /** The step that is active while another one waits. */
    wasOf: (role: AccessRole, area: AccessArea) => {
      const before = activeRole(role);
      const was = stepOf(before, area);
      return before && was !== stepOf(role, area) ? was : undefined;
    },
    extrasOf: (person: AccessPerson) => extras.filter((extra) => extra.person === person.id),
    madeFrom: (role: AccessRole) => edits.flatMap((edit) => ('added' in edit && edit.added.id === role.id && edit.from ? [edit.from] : []))[0],

    select: (next: AccessPick, text?: string) => {
      setPick(next);
      setQuestion(undefined);
      setNote(undefined);
      if (text) say(text);
    },
    /** Gives a role a step. A risky one becomes a question, and the only owner keeps everything. Says if it is done. */
    give: (role: AccessRole, area: AccessArea, step: Step) => {
      setQuestion(undefined);
      if (step === stepOf(role, area) || !roles.includes(role)) return true;
      if (isLocked(role)) {
        setNote({ is: 'owner', text: words.owner });
        say(words.owner);
        return false;
      }
      const team = teamOf(role);
      if (team.length && step > Math.max(stepOf(role, area), stepOf(activeRole(role), area)) && (area.isRisky || step === 3)) {
        const text = fill(words.risk, { role: role.name, does: words.does[step]!, area: area.name, people: words.count('person', team.length) });
        setQuestion({ role, area, step, text });
        say(text);
        return false;
      }
      setStep(role, area, step);
      return true;
    },
    allow: () => question && setStep(question.role, question.area, question.step),
    leave: () => setQuestion(undefined),
    turn: (extra: AccessExtra) => add({ extra }, (change) => !!change.extra && isSame(change.extra, extra)),
    /** A new role is a copy. Without any role it is the one that may do everything. */
    addRole: (from?: AccessRole) => {
      const isTaken = (id: string) => roles.some((role) => role.id === id);
      let id = roles.length ? '' : (people[0]?.role ?? '');
      for (let number = 1; !id || isTaken(id); number++) id = `new-${number}`;
      const start = from ? fill(words.copyOf, { role: from.name }) : words.firstRole;
      let name = start;
      for (let number = 2; roles.some((role) => role.name === name); number++) name = `${start} ${number}`;
      const added: AccessRole = from ? { id, name, rights: { ...from.rights } } : { id, name, isOwner: true, rights: Object.fromEntries(areas.map((area) => [area.id, 3 as const])) };
      settle([...edits, { added, from: from?.name }]);
      setPick({ role: id, area: pick.area });
      say([name, from && fill(words.madeFrom, { role: from.name }), words.unused].filter(Boolean).join('. '));
      return id;
    },
    rename: (id: string, name: string) => setEdits(edits.map((edit) => ('added' in edit && edit.added.id === id ? { ...edit, added: { ...edit.added, name } } : edit))),
    undo: (isAll = false) => {
      const next = isAll ? [] : edits.slice(0, -1);
      const left = changesOf(next.reduce(apply, active)).length;
      settle(next);
      say(left ? words.count('waiting', left) : words.undo);
    },
    save: () => {
      if (!changes.length || roles.some(({ name }) => !name.trim())) return;
      const touched = new Set(changes.flatMap((change) => change.people)).size;
      const text = fill(words.active, { people: words.count('person', touched) });
      settle([]);
      setActive(rights);
      setNote({ is: 'saved', text, before: active });
      say(`${words.saved}. ${text}`);
    },
    takeBack: () => {
      if (!note?.before) return;
      settle([]);
      setActive(note.before);
      say(words.takeBack);
    },
  };
}
export type Access = ReturnType<typeof useAccess>;

/* ---- For both frames ---- */

/** Draws again when the width changes, or when the letters have arrived. */
export function useRedraw(ref: RefObject<HTMLElement | null>) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const again = () => redraw((count) => count + 1);
    const watch = new ResizeObserver(again);
    if (ref.current) watch.observe(ref.current);
    document.fonts.addEventListener('loadingdone', again);
    return () => {
      watch.disconnect();
      document.fonts.removeEventListener('loadingdone', again);
    };
  }, [ref]);
}

/** Gives the keyboard to something that is only there after the next drawing: `focus('save')` finds `data-key="save"`. */
export function useFocus(ref: RefObject<HTMLElement | null>) {
  const next = useRef<string[]>([]);
  useEffect(() => {
    const [found] = next.current.flatMap((key) => ref.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`) ?? []);
    next.current = [];
    found?.focus({ preventScroll: true });
    found?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (found instanceof HTMLInputElement) found.select();
  });
  return (...keys: string[]) => {
    next.current = keys;
  };
}

const PATHS = {
  plus: 'M8 2.5v11M2.5 8h11',
  down: 'M4 6l4 4 4-4',
  up: 'M4 10l4-4 4 4',
  left: 'M10 4L6 8l4 4',
  right: 'M6 4l4 4-4 4',
  less: 'M3 8h10',
  back: 'M6 3L2.5 6.5 6 10M3 6.5h6.5a4 4 0 0 1 0 8H7',
  find: 'M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M10.5 10.5l3 3',
  tick: 'M3 8.5l3.5 3.5L13 4.5',
};

export const Sign = ({ is }: { is: keyof typeof PATHS }) => (
  <svg className="access-sign" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d={PATHS[is]} />
  </svg>
);
