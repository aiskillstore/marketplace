// A dashboard as the website shows it: every page of the menu, in the colours, the step and the industry that were picked.
// What was picked stands in dashboard.json beside dashboard.tsx. The files can be made again from it at any time,
// so a later change knows which of them are still ours and touches nothing else.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Wrong, add as addDesigns, base, build as buildPage, camel, columnsOf, command, arrange, filesOf, findDesign, findPart, lookFile, untouched, ownFile, print, readMix, readPackages, shop, short, tell as tellPage, typesIn } from './core.mjs';
import { Code, propsOf, readPacks, signOf, titleOf } from './example.mjs';
import { AMOUNTS, pairs, recoloured } from './look.mjs';
import { PAGES, chosenIn, like, mixOf } from './pages.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const { version } = JSON.parse(readFileSync(join(here, '../package.json'), 'utf8'));
let words;
const packs = () => (words ??= readPacks(join(here, 'packs.json')));
const Camel = (key) => camel(`-${key}`);
/** Three parts have the name of something that JavaScript has already. */
const partName = (id) => ({ date: 'DatePicker', map: 'PlacesMap', switch: 'Switches' })[id] ?? Camel(id);
const and = (list) => list.join(', ').replace(/, ([^,]*)$/, ' and $1');

/* ---- What was picked ---- */

/** How a look is said, and what is not said when it is as it comes. */
const PLAIN = { colours: '', theme: 'light', amount: 'full', industry: 'ecommerce' };

function checkColours(text) {
  const name = String(text).trim().toLowerCase().replace(/^%23/, '#');
  if (!name || name === 'our blue') return '';
  if (Object.hasOwn(pairs(), name)) return name;
  const hex = name.replace(/^#/, '');
  if (/^[0-9a-f]{6}$/.test(hex)) return `#${hex}`;
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${[...hex].map((one) => one + one).join('')}`;
  throw new Wrong(`"${name.slice(0, 40)}" is no colour we know. Take one of these pairs: ${Object.keys(pairs()).join(', ')}. Or a colour of your own with six letters and numbers, such as 0f7b4f.`);
}
const oneOf = (what, list) => (text) => {
  const name = String(text).trim().toLowerCase();
  if (list().includes(name)) return name;
  throw new Wrong(`"${name.slice(0, 40)}" is no ${what} we know. There ${list().length > 1 ? 'are' : 'is'}: ${list().join(', ')}.`);
};
const CHECK = { industry: oneOf('industry', () => Object.keys(packs().list)), colours: checkColours, theme: oneOf('theme', () => ['light', 'dark']), amount: oneOf('strength of colour', () => AMOUNTS) };
/** The look of a dashboard. What was asked for beside the address wins, then the address does not matter, right or wrong. */
const lookFor = ({ brand, colours = brand, theme, amount, industry }, found = {}) => {
  const asked = { colours, theme, amount, industry };
  return Object.fromEntries(Object.entries(PLAIN).map(([key, plain]) => [key, asked[key] || found[key] ? CHECK[key](asked[key] || found[key]) : plain]));
};
const NAMES = { colors: 'colours', colour: 'colours', color: 'colours' };

/** The address of a dashboard, also from the middle of a sentence. Nothing when the text holds none. */
function readAddress(text, options) {
  if (!/[?&#]mix=/i.test(text)) return undefined;
  if (text.length > 20_000) throw new Wrong('This address is much longer than one of ours. Copy it again on the website.');
  const token = text.replace(/,\s+(?=[a-z-]+[/-][a-z])/gi, ',').split(/[\s"'<>`“”„«»]+/).find((one) => /[?&#]mix=/i.test(one)).replace(/[.,;:!?)\]}*]+$/, '');
  const found = {};
  for (const pair of token.slice(token.search(/[?#]/) + 1).split(/&(?:amp;)?/)) {
    const [, name, value] = /^#?([a-z]+)=(.*)$/i.exec(pair) ?? [];
    if (!name) continue;
    let read;
    try {
      read = decodeURIComponent(value.replace(/(?!^)#.*$/, ''));
    } catch {
      throw new Wrong('This address is damaged. Copy it again on the website.');
    }
    const key = NAMES[name.toLowerCase()] ?? name.toLowerCase();
    if (!(key in found)) found[key] = read;
  }
  if (!found.mix?.trim()) throw new Wrong('This address holds no designs. Put a dashboard together on the website and copy its address there.');
  // The website shows more designs than are free. All that is missing in one answer, not one after the other
  const have = (name, find) => { try { return !!find(name); } catch { return false; } };
  const gone = [...new Set(found.mix.toLowerCase().split(',').map((one) => one.trim()))].filter((one) => /^[a-z-]+\/[a-z0-9-]+$/.test(one) && have(one.split('/')[0], findPart) && !have(one, findDesign));
  if (gone.length) throw new Wrong(`The free project does not have ${gone.length} ${gone.length > 1 ? 'designs' : 'design'} of this dashboard: ${and(gone)}. Nothing was written. Ask whether others may take ${gone.length > 1 ? 'their' : 'its'} place: "${command} list ${[...new Set(gone.map((one) => one.split('/')[0]))].join(' ')}" shows which there are, and their names go into the address. If only free ones were picked, the address is cut off: copy it again on the website.`);
  return { mix: found.mix, look: lookFor(options, found) };
}

/** The designs of a mix, as dashboard.json keeps them: by part. "chart" is the one on the front page. */
function designsOf(mix) {
  let list;
  try {
    list = readMix(mix);
  } catch (error) {
    if (error instanceof Wrong) error.message += ' If this comes from an address of the website, it may be cut off: copy it again there.';
    throw error;
  }
  const chosen = chosenIn(list.filter(({ own }) => !own), about);
  return Object.fromEntries(Object.entries(chosen).filter(([, pick]) => pick).map(([key, pick]) => [PART[key] ?? key, key === 'chart' ? `${pick.part.id}/${pick.design.name}` : pick.design.name]));
}
/** What a whole dashboard has. */
const FRAME = { 'side-menu': 'a side menu', header: 'a header', stat: 'number cards', chart: 'a line chart or a bar chart', table: 'a table' };
const PART = { menu: 'side-menu', head: 'header' }, KEY = { 'side-menu': 'menu', header: 'head' };
const about = ({ part, design }) => ({ part: part.id, name: design.name, daily: design.name.startsWith('everyday-'), free: !!design.free, least: design.room });

const full = (part, name) => (part === 'chart' ? name : `${part}/${name}`);

/** Every design once, so two of them can be compared. */
const every = new Map();
function get(name) {
  if (!every.has(name)) every.set(name, findDesign(name));
  return every.get(name);
}
/** The designs of a part, in the order of the website: the unique ones first. */
const of = (id) => {
  const names = findPart(id).designs.map(({ name }) => name), daily = (name) => name.startsWith('everyday-');
  return [...names.filter((name) => !daily(name)), ...names.filter(daily)].map((name) => get(`${id}/${name}`));
};

/** The designs, as like() asks for them. */
function lookOf(designs) {
  const chosen = Object.fromEntries(Object.entries(designs).map(([part, name]) => [KEY[part] ?? part, get(full(part, name))]));
  // Where one of the five is missing, the others say how it looks
  const any = chosen.table ?? chosen.stat ?? chosen.chart ?? chosen.menu ?? Object.values(chosen)[0];
  for (const key of ['menu', 'head', 'stat', 'chart', 'table']) chosen[key] ??= any;
  return { chosen, of, about };
}

/** Every part of every page has its design from now on, so a later change of one part changes no other. */
function settled(designs) {
  const look = lookOf(designs), all = designsOf(mixOf(look).map(({ part, design }) => `${part.id}/${design.name}`).join());
  return { ...all, ...designs };
}

/** The address that shows this dashboard on the website. */
export function addressOf(state) {
  const look = Object.entries(PLAIN).filter(([key, plain]) => state[key] !== plain).map(([key]) => `&${key}=${state[key].replace('#', '')}`);
  return `${shop.replace(/\/$/, '')}/?mix=${mixOf(lookOf(state.designs)).map(({ part, design }) => `${part.id}/${design.name}`).join()}${look.join('')}`;
}

/* ---- The pages ---- */

/** The parts of a page of the website, as a mix says them. */
const written = (rows) => rows.map((row) => row.map(([, ...parts]) => parts.map((part) => part.split(':')[0]).join(' + ')).join(' | ')).join(', ');
const slug = (title) => title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '');

/** Gives every page its file name and address. */
function named(entries) {
  const taken = new Set(['index']);
  return entries.map((entry, index) => {
    let id = slug(entry.title) || `page-${index + 1}`;
    if (/^\d/.test(id)) id = `page-${id}`;
    const first = id;
    for (let n = 2; taken.has(id); n++) id = `${first}-${n}`;
    taken.add(id);
    return { ...entry, id, component: `${Camel(id)}Page` };
  });
}

/** "table | list + pie/soft" as rows of columns. "chart" is the chart of the front page. */
function readParts(text) {
  const names = (part, sign) => part.split(sign).map((one) => one.trim()).filter(Boolean);
  const read = (name) => {
    if (name === 'chart') return { chart: true };
    if (name.startsWith('own/')) return readMix(name)[0];
    if (/[/]/.test(name)) return findDesign(name);
    return { part: findPart(name) };
  };
  const items = /[|+]/.test(text)
    ? names(text, ',').flatMap((line, row) => names(line, '|').flatMap((stack, column) => names(stack, '+').map((name) => ({ ...read(name), row, column }))))
    : names(text, /[\s,]+/).map(read);
  for (const { part } of items) {
    if (part && ['frame', 'top'].includes(part.place)) throw new Wrong(`The ${part.name.toLowerCase()} stands round every page already. Name only what is on the page, such as "table, bar-chart".`);
    if (part?.place === 'loose') throw new Wrong(`"${part.id}" opens from another part or stands inside one, so it has no place of its own on a page. "add" puts it into the project, and you put it where it belongs.`);
  }
  if (!items.length) throw new Wrong('Say what is on the page, such as "table, bar-chart" or "table | list + pie".');
  return items;
}

/** The widest place of a part on the pages of the website. */
const widest = (id) => Math.max(0, ...PAGES.flatMap(({ rows }) => rows.flat()).filter(([, ...parts]) => parts.some((text) => text.split(':')[0] === id)).map(([width]) => width)) || 720;

/** The rows of a page: columns with their width on a page of 1,220 px, and the design of every part. */
function layout(entry, look) {
  const site = PAGES.find(({ id }) => id === entry.page);
  const chartId = look.about(look.chosen.chart).part, chart = /chart/.test(chartId) ? chartId : 'line-chart';
  const place = (item, width) => {
    const id = item.chart ? chart : item.part.id;
    if (item.own) return { ...item, width };
    const pick = item.design ? { part: item.part, design: item.design } : like(id, width, look);
    return { ...item, part: pick.part, design: pick.design, asked: !!item.design, width };
  };
  if (site && written(site.rows) === entry.parts) return site.rows.map((row) => row.map(([width, ...parts]) => ({ width, items: parts.map((text) => {
    const [name, rows, whose] = text.split(':');
    return place({ ...(name === 'chart' ? { chart: true } : { part: findPart(name) }), rows: +rows || 7, whose }, width);
  }) })));
  const items = readParts(entry.parts).map((item) => ({ ...(item.chart ? { ...item, part: findPart(chart) } : item), needs: item.design?.room ?? 0 }));
  const rows = arrange(items, true);
  return rows.map((row, index) => {
    // A page of the website keeps its widths when parts are added to it
    const given = site?.rows[index]?.length === row.length && row.length > 1 ? site.rows[index].map(([width]) => width) : undefined;
    const names = columnsOf(row), even = (1220 - 20 * (row.length - 1)) / row.length;
    const widths = given ?? (row.length === 1 ? [1220] : names.map((name) => (name === 'even' || row.length > 2 ? Math.floor(even) : name === 'narrow' ? 480 : 720)));
    return row.map((column, at) => ({ width: widths[at], items: column.map((item) => {
      const inSite = site?.rows.flat().flatMap(([, ...parts]) => parts).find((text) => text.split(':')[0] === (item.chart ? 'chart' : item.part.id))?.split(':') ?? [];
      return place({ ...item, rows: +inSite[1] || 9, whose: inSite[2] }, widths[at]);
    }) }));
  });
}

/* ---- The files ---- */

const NOTE = '// Example data, all made up. Put the data of your project in its place.\n';

/** Collects what the data of a file has to import. */
function printer(at) {
  const imports = new Map();
  const add = (file, name, type = false) => {
    const line = `${type ? 'import type' : 'import'} { * } from '${/^(react$|\.)/.test(file) ? file : `${at}parts/${file}`}';`;
    imports.set(line, (imports.get(line) ?? new Set()).add(name));
  };
  const examples = new Set(), icons = new Set();
  return {
    add, examples, icons,
    print: (value) => print(value, {
      code: (one) => {
        if (!(one instanceof Code)) return undefined;
        for (const [name, file] of Object.entries(one.from)) add(file, name), examples.add(file);
        return one.text;
      },
      icon: (name) => icons.add(name),
    }),
    imports: () => [...imports].map(([line, names]) => line.replace('*', [...names].sort().join(', '))).sort((a, b) => a.startsWith('import type') - b.startsWith('import type') || (a < b ? -1 : 1)).join('\n'),
  };
}

/** All files of a dashboard but the designs themselves, and which designs it needs. The same state gives the same files, letter for letter. */
function filesFor(state, { data = {}, icons = 'lucide-react' } = {}) {
  const look = lookOf(state.designs), industry = state.industry;
  const entries = named(state.pages);
  const link = (page) => `#${(entries.find((entry) => entry.page === page) ?? entries[0]).id}`;
  const files = new Map(), examples = new Set(['signs']), own = new Set(), uses = new Map(), missing = [], tight = [];
  files.set('dashboard.css', readFileSync(join(here, 'dashboard.css'), 'utf8'));
  // A page of its own, made from a mix and data. It stays as it is, and the menu comes round it with the second page
  if (state.single && entries.length === 1) return { files, uses: [], own: [], missing, tight, entries };

  // The design of a part has the name of the part. Where a narrow place takes another one, its name says which.
  const mainOf = (id) => (['side-menu', 'header', 'stat', 'table'].includes(id) ? look.chosen[{ 'side-menu': 'menu', header: 'head' }[id] ?? id] : like(id, widest(id), look));
  const nameOf = (pick) => {
    const main = mainOf(pick.part.id), same = main.part.id === pick.part.id && main.design.name === pick.design.name;
    const name = partName(pick.part.id) + (same ? '' : Camel(short(pick.part, pick.design).split('/')[1]));
    uses.set(name, pick);
    return name;
  };
  const propsType = (name, { design }) => `ComponentProps<typeof ${name}${design.shape ?? ''}>`;
  const context_ = { packs: packs(), industry, href: link };

  /* The menu and the header. A dashboard that was one page gets them in files of their own */
  const single = state.single, round = single !== 'menu', hasHeader = !single || !!state.designs.header, frame = single ? 'frame' : 'dashboard';
  const menu = look.chosen.menu.part.id === 'side-menu' ? look.chosen.menu : like('side-menu', 1420, look), head = look.chosen.head.part.id === 'header' ? look.chosen.head : like('header', 1220, look);
  const { groups: _, ...brand } = propsOf('side-menu', about(menu), context_);
  if (round) {
    const out = printer('./');
    nameOf(menu), out.add('react', 'ComponentProps', true), out.add('./designs', 'SideMenu', true);
    if (hasHeader) nameOf(head), out.add('./designs', 'Header', true);
    const lines = [`export const menu = ${out.print(brand)} satisfies Omit<ComponentProps<typeof SideMenu>, 'groups'>;`, hasHeader && `/** The name of the page comes from the menu. \`results\` is what the search looks through. */\nexport const header = ${out.print(propsOf('header', about(head), context_))} satisfies Omit<ComponentProps<typeof Header>, 'title'>;`].filter(Boolean);
    files.set(`${frame}-data.tsx`, `${NOTE}${out.imports()}\n\n${lines.join('\n\n')}\n`);
    out.examples.forEach((one) => examples.add(one));
  }

  /* The pages */
  for (const entry of entries) {
    if (entry.file) continue;
    const out = printer('../'), rows = layout(entry, look), parts = new Set(), values = [], seen = {}, lines = [], owns = [];
    const given = data[entry.id] ?? {};
    const tag = (item) => {
      if (item.own) return own.add(item.own), owns.push(item.own), [`<${Camel(item.own)} />`];
      const id = item.part.id, nth = (seen[id] = (seen[id] ?? 0) + 1), key = nth > 1 ? `${id}-${nth}` : id, name = nameOf(item), field = partName(id)[0].toLowerCase() + partName(id).slice(1) + (nth > 1 ? nth : '');
      const props = given[key] ?? propsOf(id, about(item), { ...context_, rows: item.rows, whose: item.whose });
      if (!props) missing.push({ key, field, path: `pages/${entry.id}-data.tsx` });
      else if (!given[key] && !entry.page && id === 'table') props.title = entry.title;
      parts.add(name);
      out.add('../designs', name, true);
      const second = entry.page && !given[key] && propsOf(`${id}-2`, about(item), context_), all = second ? [[field, props], [`${field}2`, second]] : [[field, props ?? {}]];
      values.push(...all.map(([field, props]) => `export const ${field}: ${propsType(name, item)} = ${out.print(props)};`));
      return all.map(([field]) => `<${name} {...data.${field}} />`);
    };
    for (const row of rows) {
      if (row.length === 1) { lines.push(...row[0].items.flatMap(tag)); continue; }
      lines.push('<div className="dashboard-row">');
      for (const { width, items } of row) {
        // It is as wide as on the website. On a screen of 1,440 px it is 14% narrower, which every design still stands. With less room it goes below the others
        if (!entry.page) for (const { part, design } of items) if (design?.room > width) tight.push({ page: entry.title, key: short(part, design), needs: design.room, gets: Math.round(width * 0.87) });
        const least = Math.floor(Math.min(width, Math.max(...items.map(({ design }) => design?.room ?? 340))) * 0.86);
        lines.push(`  <div style={{ flex: '${Math.max(1, width - least)} 1 ${least}px' }}>`, ...items.flatMap(tag).map((line) => `    ${line}`), '  </div>');
      }
      lines.push('</div>');
    }
    out.add('react', 'ComponentProps', true);
    const list = [`import { ${[...parts].sort().join(', ')} } from '../designs';`, ...[...new Set(owns)].map((name) => `import { ${Camel(name)} } from '../${name}';`), `import * as data from './${entry.id}-data';`].filter((line) => !line.includes('{  }'));
    if (!values.length) list.pop();
    files.set(`pages/${entry.id}.tsx`, `${list.join('\n')}\n\nexport function ${entry.component}() {\n  return (\n    <>\n${lines.map((line) => `      ${line}`).join('\n')}\n    </>\n  );\n}\n`);
    if (values.length) files.set(`pages/${entry.id}-data.tsx`, `${NOTE}${out.icons.size ? `import { ${[...out.icons].sort().join(', ')} } from '${icons}';\n` : ''}${out.imports()}\n\n${values.join('\n\n')}\n`);
    out.examples.forEach((one) => examples.add(one));
  }

  /* The menu and its pages in one list */
  if (round) {
    const out = printer('../');
    out.add('react', 'ComponentProps', true), out.add('react', 'ComponentType', true), out.add('../designs', 'SideMenu', true);
    const line = (entry) => {
      const { label: _, href: __, ...rest } = (entry.page && propsOf('side-menu', about(menu), { ...context_, href: (page) => page }).groups.flatMap(({ items }) => items).find(({ href }) => href === entry.page)) || { icon: signOf('page') };
      return `    { label: ${out.print(entry.title)}, href: '#${entry.id}', ${Object.entries(rest).map(([key, value]) => `${key}: ${out.print(value)}`).join(', ')}, ${entry.file ? 'whole: true, ' : ''}Page: ${entry.component} },`;
    };
    const inGroup = PAGES.map(({ id }) => id), GROUPS = [['home'], ['orders', 'products', 'customers', 'inventory', 'discounts'], ['analytics', 'payouts'], ['settings']], LABEL = [, 'Selling', 'Knowing'];
    const blocks = GROUPS.map((ids, index) => {
      const mine = entries.filter(({ page }) => (page ? ids.includes(page) : index === 1)).sort((a, b) => (a.page ? inGroup.indexOf(a.page) : 99) - (b.page ? inGroup.indexOf(b.page) : 99));
      return mine.length ? `  {${LABEL[index] ? `\n    label: '${LABEL[index]}',` : ''}\n    items: [\n${mine.map((entry) => `  ${line(entry)}`).join('\n')}\n    ],\n  },` : '';
    }).filter(Boolean);
    out.examples.forEach((one) => examples.add(one));
    files.set('pages/index.tsx', `// The menu and its pages. A new page needs one import and one line here.
${out.imports()}
${entries.map(({ component, id, file }) => `import { ${file ? `Dashboard as ${component}` : component} } from '${file ? '../dashboard' : `./${id}`}';`).join('\n')}

type Group = ComponentProps<typeof SideMenu>['groups'][number];
/** A line of the menu, and the page it opens. */
type Entry = Group['items'][number] & { href: string; Page: ComponentType${single ? '; /** It brings its own header. */ whole?: boolean' : ''} };

export const groups: (Group & { items: Entry[] })[] = [
${blocks.join('\n')}
];
`);
  }

  files.set('designs.ts', `/* The design of every part. All pages take them from here, so a part looks the same wherever it stands.
   For another design change its line, or let the helper do it: ${command} change table/soft */
${[...uses].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, { part, design }]) => `export { ${design.component === name ? name : `${design.component} as ${name}`} } from './parts/${part.id}/${design.main}';`).join('\n')}

export const theme: 'light' | 'dark' = '${state.theme}';
`);
  if (round) files.set(`${frame}.tsx`, framePage({ ...state, hasHeader }));
  else files.set('pages/address.ts', ADDRESS);
  for (const name of own) files.set(`${name}.tsx`, ownFile(name));
  for (const name of examples) {
    const found = example(name);
    for (const { file, text } of found) files.set(`parts/${file}`, recoloured(text, state.colours));
  }
  return { files, uses: [...uses.values()], own: [...own], missing, tight, entries };
}

/** A file with signs or pictures that the example data shows. The faces come with the design that shows them. */
function example(name) {
  const found = ['tsx', 'ts', 'css'].map((type) => `${name}.${type}`).filter((file) => existsSync(join(here, '../parts', file)));
  if (found.length) return found.map((file) => ({ file, text: readFileSync(join(here, '../parts', file), 'utf8') }));
  if (name !== 'avatar/faces') throw Error(`parts/${name} is missing`);
  return [];
}

const LISTEN = `const listen = (change: () => void) => {
  addEventListener('hashchange', change);
  return () => removeEventListener('hashchange', change);
};`;
const ADDRESS = `import { useSyncExternalStore } from 'react';

${LISTEN}

/** What stands behind the # of the address, such as #customers. Back, forward and a saved link work with it. */
export const useAddress = () => useSyncExternalStore(listen, () => location.hash, () => '');
`;

/** The menu round everything, the header on top, and the page that was asked for. */
const framePage = ({ next, single, hasHeader }) => `${next ? "'use client';\n\n" : ''}import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ${hasHeader ? 'Header, ' : ''}SideMenu, theme } from './designs';
import { ${hasHeader ? 'header, ' : ''}menu } from './${single ? 'frame' : 'dashboard'}-data';
import { groups } from './pages';
import { glide } from './parts/glide';
import './parts/font.css';
import './parts/theme.css';
import './parts/look.css';
import './dashboard.css';

// The page stands behind the # of the address, so back, forward and a saved link work. If your project has a router, use that instead.
${LISTEN}

/** A page begins at its top. */
const toTop = (main: HTMLElement | null) => main?.scrollIntoView();

export function ${single ? 'Frame' : 'Dashboard'}() {
  const address = useSyncExternalStore(listen, () => location.hash, () => '');
  const pages = groups.flatMap(({ items }) => items);
  const { label, href, ${single ? 'whole, ' : ''}Page } = pages.find((page) => page.href === address.split('/')[0]) ?? pages[0]!; // #orders/4827 opens the orders
  const [folded, setFolded] = useState(false);
  // On a small screen the menu begins folded in.
  useEffect(() => setFolded(matchMedia('(max-width: 720px)').matches), []);
  // What opens, closes or moves glides there. Another page is there at once.
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => glide(frame.current), [href]);

  return (
    <div ref={frame} className="dashboard-frame" data-theme={theme}>
      <SideMenu {...menu} groups={groups} current={href} folded={folded} onFoldedChange={setFolded}>
${(single ? ['{whole ? (', '  <Page key={href} />', ') : (', '  <main key={href} ref={toTop} className="dashboard">', hasHeader ? '    <Top title={label} />' : '    <h1 className="dashboard-title">{label}</h1>', '    <Page />', '  </main>', ')}'] : ['<main key={href} ref={toTop} className="dashboard">', '  <Top title={label} />', '  <Page />', '</main>']).map((line) => `        ${line}`).join('\n')}
      </SideMenu>
    </div>
  );
}
${hasHeader ? `
function Top({ title }: { title: string }) {
  const [words, setWords] = useState('');
  const { results, ...search } = header.search;
  const wanted = words.trim().toLowerCase();
  return (
    <Header
      {...header}
      title={title}
      search={{ ...search, value: words, onChange: setWords, results: wanted ? results.filter(({ code, label }) => \`\${code} \${label}\`.toLowerCase().includes(wanted)) : undefined }}
    />
  );
}
` : ''}`;

const LOOK = 'parts/look.css', lookOfState = ({ colours, amount }) => ({ colours: colours || undefined, amount });

/** Puts designs into a project. In one of our dashboards look.css learns what they take from its colours. */
export async function add(designs, where) {
  const report = await addDesigns(designs, where), { folder } = report, file = join(folder, LOOK);
  if (!existsSync(join(folder, FILE)) || !existsSync(file)) return report;
  const { state } = load(where.project ?? '.', relative(resolve(where.project ?? '.'), folder) || '.'), now = readFileSync(file, 'utf8'), next = lookFile(lookOfState(state), folder);
  if (now !== next) untouched(now) ? (writeFileSync(file, next), report.written.push(file)) : report.kept.push(file);
  return report;
}

/* ---- dashboard.json ---- */

const FILE = 'dashboard.json';
const saved = (state) => `${JSON.stringify({
  about: 'What this dashboard is made of. The helper reads it before it adds a page or changes the look, so keep it beside dashboard.tsx.',
  ...(!state.single && { address: addressOf(state) }), ...(!(state.single && state.industry === PLAIN.industry) && { industry: state.industry }), colours: state.colours || 'our blue', theme: state.theme, amount: state.amount,
  designs: state.designs, pages: state.pages, ...(state.single && { single: state.single }), version,
}, null, 2)}\n`;

/** Every folder below the project that holds a dashboard.json. */
function findSaved(folder, deep = 4) {
  const names = existsSync(folder) ? readdirSync(folder, { withFileTypes: true }) : [];
  return [...(names.some((one) => one.isFile() && one.name === FILE) ? [folder] : []), ...(deep ? names.filter((one) => one.isDirectory() && !/^(\.|node_modules$|dist$|build$|out$|public$)/.test(one.name)).flatMap((one) => findSaved(join(folder, one.name), deep - 1)) : [])];
}

function load(project, to) {
  const found = to ? [resolve(project, to)].filter((folder) => existsSync(join(folder, FILE))) : findSaved(resolve(project));
  if (found.length > 1) throw new Wrong(`This project has more than one dashboard: ${found.map((folder) => relative(resolve(project), folder) || '.').join(', ')}. Say which one with "to".`);
  if (!found.length) return undefined;
  const [folder] = found, where = join(relative(resolve(project), folder), FILE);
  let read;
  try {
    read = JSON.parse(readFileSync(join(folder, FILE), 'utf8'));
  } catch {
    throw new Wrong(`${where} is damaged, so the helper cannot tell what this dashboard is made of. Bring it back from an earlier version of your project.`);
  }
  const designs = Object.fromEntries(Object.entries(read.designs ?? {}).map(([part, name]) => [part, get(full(part, String(name))) && String(name)]));
  const pages = (Array.isArray(read.pages) ? read.pages : []).filter((one) => typeof one?.title === 'string' && typeof one.parts === 'string');
  if (!Object.keys(designs).length || !pages.length) throw new Wrong(`${where} has no designs or no pages. Bring it back from an earlier version of your project.`);
  const look = Object.fromEntries(Object.entries(PLAIN).map(([key, plain]) => [key, read[key] && read[key] !== 'our blue' ? CHECK[key](read[key]) : plain]));
  return { folder, state: { ...look, designs, pages, single: [true, 'menu'].includes(read.single) ? read.single : undefined, next: 'next' in readPackages(project) } };
}

/* ---- Writing ---- */

/** The lines that differ, for somebody who puts them in by hand. */
function difference(old, now) {
  const a = old.split('\n'), b = now.split('\n');
  const long = a.map(() => new Uint16Array(b.length + 1)).concat([new Uint16Array(b.length + 1)]);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) long[i][j] = a[i] === b[j] ? long[i + 1][j + 1] + 1 : Math.max(long[i + 1][j], long[i][j + 1]);
  const lines = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && a[i] === b[j]) i++, j++;
    else if (j < b.length && (i === a.length || long[i][j + 1] > long[i + 1][j])) lines.push(`+ ${b[j++]}`);
    else lines.push(`- ${a[i++]}`);
  }
  return lines;
}

/** What a file with data gives to its page. */
const gives = (text) => [...text.matchAll(/^export const (\w+)/gm)].map(([, name]) => name).join();

/** Writes all of it, or puts back what was there. */
function writeAll(folder, files) {
  const before = [];
  try {
    for (const [path, text] of files) {
      const file = join(folder, path);
      before.push([file, existsSync(file) ? readFileSync(file) : null]);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
  } catch (error) {
    for (const [file, text] of before) text === null ? rmSync(file, { force: true }) : writeFileSync(file, text);
    throw new Wrong(`Nothing was written, because a file could not be saved: ${error.message}`);
  }
}

/**
 * Takes the project from one state to the next. A file that is still as we wrote it is written anew.
 * One that the project has changed stays as it is, and the report names the lines that belong in it.
 */
async function move(project, folder, before, after, { force = false, data, icons, more = [] } = {}) {
  const old = before && filesFor(before), next = filesFor(after, { data, icons });
  const text = (path) => (existsSync(join(folder, path)) ? readFileSync(join(folder, path), 'utf8') : undefined);
  // A page of before has its data in the project already
  const missing = next.missing.filter(({ field, path }) => !text(path)?.includes(`export const ${field}`)).map(({ key }) => key);
  if (missing.length) throw new Wrong(`There is no example data for ${and(missing)}. Give the props in the data: { "${missing[0]}": { ... } }. "guide ${missing[0]}" shows them.`);

  // The designs.
  const there = ({ part, design }) => before && existsSync(join(folder, 'parts', part.id, `${design.main}.tsx`));
  const wanted = [...next.uses, ...more].filter((pick) => pick.design.free || !there(pick));
  const fetched = await Promise.all(wanted.map(filesOf));
  const files = new Map(base.map((path) => [`parts/${path}`, readFileSync(join(here, '../parts', path))]));
  for (const { path, text: content } of fetched.flat()) files.set(`parts/${path}`, content);
  const designFiles = new Set(files.keys());
  next.files.set(LOOK, lookFile(lookOfState(after), folder, fetched.flat()));
  old?.files.set(LOOK, untouched(text(LOOK) ?? '') ? text(LOOK) : lookFile(lookOfState(before), folder));
  for (const [path, content] of next.files) files.set(path, content);

  const report = { folder, project, state: after, written: [], kept: [], entries: next.entries, own: next.own, tight: next.tight.filter(({ page }) => !old?.entries.some(({ title }) => title === page)), uses: next.uses, types: typesIn(project) };
  if (!before && !force) {
    const ours = existsSync(join(folder, 'parts/theme.css')) && readFileSync(join(folder, 'parts/theme.css'), 'utf8').includes('--ui-brand');
    const foreign = [...files].filter(([path, content]) => (!ours || !path.startsWith('parts/')) && existsSync(join(folder, path)) && !readFileSync(join(folder, path)).equals(Buffer.from(content))).map(([path]) => path);
    if (foreign.length) throw new Wrong(`${foreign.slice(0, 4).join(', ')}${foreign.length > 4 ? ` and ${foreign.length - 4} more` : ''} in ${folder} ${foreign.length > 1 ? 'are' : 'is'} there already and not from us, so nothing was written. Name another folder with "to", such as ${posix.join(relative(project, folder).replaceAll('\\', '/') || '.', 'admin')}, or replace them with "force".`);
  }
  const list = [];
  for (const [path, content] of files) {
    const now = text(path), was = old?.files.get(path);
    if (now !== undefined && Buffer.from(content).equals(readFileSync(join(folder, path)))) continue;
    if (now === undefined) {
      // A file that we wrote and that is gone was taken away or renamed by the project
      if (was !== undefined && !designFiles.has(path)) { if (was !== content) report.kept.push({ path, gone: true, lines: difference(was, content) }); continue; }
      list.push([path, content]);
    } else if (force || now === was) list.push([path, content]);
    else if (designFiles.has(path)) before || report.kept.push({ path, lines: [] });
    // Data that the project put in is its own: another design sorts our example another way, and that is of no use to it
    else if (was !== undefined && /-data\.tsx$/.test(path) && gives(was) === gives(content)) continue;
    else if (was !== undefined && was !== content) report.kept.push({ path, lines: difference(was, content).filter((line) => !line.includes('/* Written by the helper, ')) });
    else if (was === undefined && !next.own.some((name) => path === `${name}.tsx`)) report.kept.push({ path, lines: difference('', content) });
  }
  const json = saved(after);
  if (text(FILE) !== json) list.push([FILE, json]);
  writeAll(folder, list);
  report.written = list.map(([path]) => path);
  // What no part of the page takes any more
  if (old) report.idle = old.uses.filter(({ part, design }) => !next.uses.some((one) => one.part.id === part.id && one.design.name === design.name)).map(({ part, design }) => `parts/${part.id}/${design.main}.tsx`);
  return report;
}

/* ---- The start of the app ---- */

/** Shows the dashboard at the start of an app that is still as new. Everywhere else it says which lines to change. */
function start(project, folder, name = 'Dashboard', file = 'dashboard') {
  const from = (path) => { const way = relative(dirname(path), join(folder, file)).replaceAll('\\', '/'); return way.startsWith('.') ? way : `./${way}`; };
  const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '');
  const short_ = (path) => relative(project, path).replaceAll('\\', '/');
  if ('next' in readPackages(project)) {
    const path = ['src/app/page.tsx', 'app/page.tsx'].map((one) => join(project, one)).find(existsSync) ?? join(project, existsSync(join(project, 'src')) ? 'src/app/page.tsx' : 'app/page.tsx');
    const text = read(path), wanted = `import { ${name} } from '${from(path)}';\n\nexport default function Page() {\n  return <${name} />;\n}\n`;
    if (new RegExp(`<${name}\\b`).test(text)) return {};
    if (/next\/image/.test(text) && /(To get started|Get started by editing)/.test(text)) return writeFileSync(path, wanted), { done: short_(path) };
    return { path: short_(path), lines: wanted.trimEnd().split('\n').map((line) => `+ ${line}`) };
  }
  const path = ['src/main.tsx', 'src/index.tsx', 'main.tsx'].map((one) => join(project, one)).find(existsSync);
  if (!path) return { none: true };
  const text = read(path), line = `import { ${name} } from '${from(path)}';`;
  if (new RegExp(`<${name}\\b`).test(text)) return {};
  // The one page of before gets the menu round it
  const page = /^import \{ Dashboard \} from '\.\/dashboard(?:\.tsx)?';?$/m;
  if (name === 'Frame' && page.test(text) && text.split('<Dashboard />').length === 2) return writeFileSync(path, text.replace(page, line).replace('<Dashboard />', '<Frame />')), { done: short_(path) };
  const app = /^import App from '\.\/App(?:\.tsx)?';?$/m, app_ = read(join(dirname(path), 'App.tsx'));
  const fresh = app.test(text) && /<App \/>/.test(text) && (!app_ || (/useState\(0\)/.test(app_) && /(vite\.dev|viteLogo|vitejs)/.test(app_)));
  if (fresh) return writeFileSync(path, text.replace(app, line).replace('<App />', `<${name} />`).replace(/^import '\.\/index\.css';?\n/m, '')), { done: short_(path) };
  const old = text.match(app)?.[0];
  return { path: short_(path), lines: [...(old ? [`- ${old}`] : []), `+ ${line}`, ...(old ? ['- <App />'] : []), `+ <${name} />`] };
}

/* ---- What the command and the MCP server call ---- */

const place = ({ project = '.', to = existsSync(join(project, 'src')) ? 'src' : '.' }) => resolve(project, to);
const known = (state, title) => {
  const wanted = title.trim().toLowerCase();
  return PAGES.map(({ id }) => id).find((id) => id === wanted || titleOf(packs(), state.industry, id).toLowerCase() === wanted);
};

/** Builds from an address of the website, or from a mix and data. */
export async function build(mix, data, options = {}) {
  const read = readAddress(mix, options);
  if (!read || (data && Object.keys(data).length)) {
    if (!data) throw new Wrong(`A mix needs your data: the props of every part under its name, such as { "stat": { "items": [...] } }. "guide stat" shows them. Only the address of a dashboard from the website goes without: it brings example data.`);
    return single(mix, read, data, options);
  }
  const { project = '.', force } = options, { look } = read, folder = place(options);
  const designs = designsOf(read.mix), lost = Object.keys(FRAME).filter((part) => !designs[part]);
  if (lost.length) throw new Wrong(`This address has no design for ${and(lost.map((part) => FRAME[part]))}, so it is not a whole dashboard. It may be cut off: copy it again on the website. For a page of a few parts give the data as well.`);
  const state = { ...look, designs: settled(designs), next: 'next' in readPackages(project), pages: PAGES.map(({ id, rows }) => ({ page: id, title: titleOf(packs(), look.industry, id), parts: written(rows) })) };
  const there = existsSync(join(folder, FILE)) ? load(project, relative(resolve(project), folder) || '.') : undefined;
  // Another address for a dashboard that is there changes its look and its designs. Pages that the project added stay.
  if (there?.state.single) throw new Wrong(`${folder} holds a dashboard of one page that was made from a mix and data. Name another folder for this one with "to", such as ${posix.join(relative(resolve(project), folder).replaceAll('\\', '/') || '.', 'admin')}.`);
  if (there) {
    state.pages = there.state.pages.map((entry) => (entry.page && entry.title === titleOf(packs(), there.state.industry, entry.page) ? { ...entry, title: titleOf(packs(), look.industry, entry.page) } : entry));
  }
  const report = await move(project, folder, there?.state, state, { force });
  return tell({ ...report, first: !there, start: start(project, folder) });
}

/** One page from a mix and the data of the project. */
async function single(mix, read, data, { brand, theme, amount, industry, ...options }) {
  const look = read?.look ?? lookFor({ brand, theme, amount, industry });
  const list = readMix(read ? read.mix : mix), folder = place(options), designs = designsOf(list.filter(({ own }) => !own).map(({ part, design }) => `${part.id}/${design.name}`).join());
  const placed = list.filter(({ part, own }) => own || data[part.id]), title = data.header?.title;
  const state = { ...look, designs, single: designs['side-menu'] && data['side-menu'] ? 'menu' : true, pages: [{ file: 'dashboard', title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 60) : 'Overview', parts: placed.map(({ part, design, own }) => (own ? `own/${own}` : `${part.id}/${design.name}`)).join(', ') }] };
  // A second build of the same page keeps the pages that came later
  const there = existsSync(join(folder, FILE)) ? load(options.project ?? '.', relative(resolve(options.project ?? '.'), folder) || '.') : undefined;
  if (there?.state.single) state.pages.push(...there.state.pages.slice(1)), state.single = there.state.single;
  const report = await buildPage(list, data, { ...options, theme: look.theme, look: { colours: look.colours || undefined, amount: look.amount } });
  if (Object.keys(designs).length) writeAll(folder, [[FILE, saved(state)]]);
  return tellPage(report);
}

/** One more page, or more parts on a page that is there. */
export async function page(title, parts, data, options = {}) {
  const { project = '.', to, force, icons } = options, found = load(project, to);
  if (!found) throw new Wrong(`There is no ${FILE} in ${resolve(project, to ?? '.')}, so there is no dashboard to add a page to. Build one first: ${command} build "table/soft, stat/soft" --data data.json`);
  const { folder, state } = found, name = String(title).replace(/\s+/g, ' ').trim();
  if (!name || name.length > 60) throw new Wrong('A page needs a name of 1 to 60 letters, such as "Customers".');
  const id = known(state, name), at = state.pages.findIndex((entry) => entry.title.toLowerCase() === name.toLowerCase() || (id && entry.page === id));
  const next = { ...state, pages: [...state.pages] }, site = PAGES.find((one) => one.id === id);
  if (at >= 0) {
    if (!parts) throw new Wrong(`"${state.pages[at].title}" is there already. Name the parts to add to it, such as "progress".`);
    if (state.pages[at].file) throw new Wrong(`"${state.pages[at].title}" is dashboard.tsx, which is yours. Get the part with "add" and put it in there.`);
    next.pages[at] = { ...state.pages[at], parts: together(state.pages[at].parts, parts) };
  } else if (parts) readParts(parts), next.pages.push({ ...(site && written(site.rows) === parts && { page: id }), title: site ? titleOf(packs(), state.industry, id) : name, parts });
  else if (site) next.pages.push({ page: id, title: titleOf(packs(), state.industry, id), parts: written(site.rows) });
  else throw new Wrong(`"${name}" is not a page of the website, so say what is on it: parts, such as "table, bar-chart" or "table | list + pie". They take the designs of this dashboard.`);
  // A part that is new here keeps its design from now on
  next.designs = { ...state.designs };
  if (state.single === true) next.designs['side-menu'] ??= like('side-menu', widest('side-menu'), lookOf(next.designs)).design.name; // the second page brings the menu
  for (const { part, design, own, chart } of readParts(next.pages.at(at >= 0 ? at : -1).parts)) {
    const front = next.designs.chart?.split('/')[0];
    if (!own && !chart && !design && !next.designs[part.id] && part.id !== front) next.designs[part.id] = like(part.id, widest(part.id), lookOf(next.designs)).design.name;
  }
  const entry = named(next.pages)[at >= 0 ? at : next.pages.length - 1];
  // Data for a part has the name of the part, on every page
  const rows = data ? { [entry.id]: data } : undefined;
  if (data) {
    const names = Object.keys(data), there = readParts(entry.parts).filter(({ own }) => !own).map(({ chart, part }) => (chart ? 'chart' : part.id)), strange = names.filter((one) => !there.includes(one.replace(/-\d+$/, '')));
    if (strange.length) throw new Wrong(`The data has props for ${strange.join(', ')}, but the page has no such part. It has: ${there.join(', ')}.`);
  }
  const report = await move(project, folder, state, next, { force, icons, data: rows });
    if (state.single === 'menu') report.hand = [`In dashboard-data.tsx, in the menu: { label: '${entry.title.replace(/[\\']/g, '\\$&')}', href: '#${entry.id}' },`, "In dashboard.tsx: import { useAddress } from './pages/address';", `  import { ${entry.component} } from './pages/${entry.id}';`, '  const address = useAddress();', `  {address === '#${entry.id}' ? <${entry.component} /> : <>the parts that stand there now</>}`];
  return tell({ ...report, page: entry, more: at >= 0, start: state.single === 'menu' ? {} : state.single ? start(project, folder, 'Frame', 'frame') : start(project, folder) });
}

/** Adds parts to the parts of a page: small ones under the narrow column, large ones under the wide one, and what needs the whole width at the end. */
function together(old, more) {
  if (/[|,]/.test(more) && /[|+]/.test(more)) return `${old}, ${more}`;
  const rows = old.split(',').map((row) => row.split('|').map((column) => column.trim()));
  for (const name of more.split(/[\s,+]+/).filter(Boolean)) {
    const [item] = readParts(name), size = item.own ? 4 : item.chart ? 2 : item.part.place;
    const row = rows.findLast((one) => one.length === 2);
    if (typeof size !== 'number' || !row) { rows.push([name]); continue; }
    const big = row.map((column) => Math.max(...readParts(column).map(({ part, chart }) => (chart ? 2 : typeof part.place === 'number' ? part.place : 4))));
    const wide = big[0] >= big[1] ? 0 : 1, column = size >= 2 ? wide : 1 - wide;
    row[column] += ` + ${name}`;
  }
  return rows.map((row) => row.join(' | ')).join(', ');
}

/** Another design for a part, other colours, light or dark, another step. Everything else stays. */
export async function change(designs, options = {}) {
  const { project = '.', to, force } = options, found = load(project, to);
  if (!found) throw new Wrong(`There is no ${FILE} in ${resolve(project, to ?? '.')}, so there is no dashboard to change. Build one first: ${command} build "table/soft, stat/soft" --data data.json`);
  const { folder, state } = found, next = { ...state, designs: { ...state.designs } };
  for (const name of designs) {
    // The chart on the front page can be a line chart or a bar chart: chart=bar-chart/soft
    const front = /^chart=/i.test(name), { part, design } = findDesign(name.replace(/^chart=/i, '')), chart = state.designs.chart?.split('/')[0];
    if (part.place === 'loose') throw new Wrong(`"${part.id}" is not one of the parts that stand on a page. Get it with "add".`);
    if (front && (state.single || !/chart/.test(part.id))) throw new Wrong('chart= is for the chart on the front page of a whole dashboard. Name a line chart or a bar chart, such as chart=bar-chart/soft.');
    if (front && chart !== part.id) next.designs[chart] ??= state.designs.chart.split('/')[1]; // the other pages keep theirs
    if (front || chart === part.id) next.designs.chart = `${part.id}/${design.name}`;
    if (!front && (chart !== part.id || next.designs[part.id])) next.designs[part.id] = design.name;
  }
  for (const key of Object.keys(PLAIN)) if (options[key] !== undefined) next[key] = CHECK[key](options[key]);
  if (next.industry !== state.industry) next.pages = state.pages.map((entry) => (entry.page && entry.title === titleOf(packs(), state.industry, entry.page) ? { ...entry, title: titleOf(packs(), next.industry, entry.page) } : entry));
  const swaps = state.single ? Object.keys(next.designs).filter((part) => state.designs[part] && state.designs[part] !== next.designs[part]).map((part) => [get(full(part, state.designs[part])), get(full(part, next.designs[part]))]) : [];
  if (JSON.stringify(next) === JSON.stringify(state)) throw new Wrong('This changes nothing. Name a design such as table/soft, or colours, theme or amount.');
  const report = await move(project, folder, state, next, { force, more: swaps.map(([, now]) => now) });
  // The one page takes its designs by their own names, so they are changed there, and nothing else
  for (const [{ part: { id }, design: old }, { design: now }] of swaps) {
    for (const file of ['dashboard.tsx', 'dashboard-data.tsx']) {
      const path = join(folder, file), text = existsSync(path) ? readFileSync(path, 'utf8') : '';
      const wanted = text.replaceAll(`./parts/${id}/${old.main}'`, `./parts/${id}/${now.main}'`).replace(new RegExp(`\\b${old.component}\\b`, 'g'), now.component);
      if (wanted !== text) writeFileSync(path, wanted), report.written.push(file);
    }
  }
  // A design that was named for one page stays there. Say so, or it looks as if the change was forgotten
  const stay = designs.map((name) => findDesign(name.replace(/^chart=/i, ''))).flatMap(({ part, design }) => named(next.pages).filter(({ file }) => !file)
    .flatMap((entry) => readParts(entry.parts).filter((one) => !one.own && one.part === part && one.design && one.design !== design).map((one) => ({ id: entry.id, title: entry.title, name: short(part, one.design) }))));
  return tell({ ...report, changed: true, stay, start: {} });
}

/* ---- What was done and what comes next ---- */

function tell({ folder, written: files, kept, entries, own, uses, types, state, first, page: added, more, changed, hand, start: begin = {}, idle = [], tight = [], stay = [] }) {
  const parts = files.filter((path) => path.startsWith('parts/') && !/^parts\/((look|theme|font)\.css|glide\.ts)$/.test(path)), rest = files.filter((path) => !parts.includes(path));
  const free = uses.filter(({ design }) => design.free).length;
  const lines = [files.length ? `Written into ${folder}:` : `Nothing to write. The dashboard in ${folder} is as you asked for already.`, ...rest.map((path) => `  ${path}`)];
  if (parts.length) lines.push(`  parts/, ${parts.length} files`);
  const colours = state.colours ? (state.colours.startsWith('#') ? `the colour ${state.colours}` : `the colours "${pairs()[state.colours]}"`) : 'our blue';
  if (first) lines.push(`${entries.length} pages: ${entries.map(({ title }) => title).join(', ')}. ${uses.length} designs, ${free} of them free. In ${colours}, ${state.theme}, strength of colour: ${state.amount}.`);
  if (changed) lines.push(`Now in ${colours}, ${state.theme}, strength of colour: ${state.amount}.${state.single ? '' : ` On the website: ${addressOf(state)}`}`);
  for (const { id, title, name } of stay) lines.push(`The page "${title}" keeps ${name}, because that design was named for it. To change it there too, change pages/${id}.tsx.`);
  for (const { page, key, needs, gets } of tight) lines.push(`${key} on the page ${page} needs about ${needs} px and gets about ${gets} on a screen of 1440 px. Give it a row of its own with a comma, or take another design.`);
  for (const { path, lines: change, gone } of kept) {
    if (!change.length) lines.push(`Left as it is, because the project has its own version: ${path}`);
    else lines.push(`Left as it is, because the project has ${gone ? 'taken it away or renamed it' : 'changed it'}: ${path}. This belongs in it:`, ...change.map((line) => `  ${line}`));
  }
  if (idle.length) lines.push(`Not used any more, you can delete ${idle.length > 1 ? 'them' : 'it'}: ${idle.join(', ')}`);
  const next = [];
  if (begin.done) next.push(`${begin.done} shows it now.`);
  if (begin.lines) next.push(`Show it in ${begin.path}:\n${begin.lines.map((line) => `    ${line}`).join('\n')}`);
  if (begin.none) next.push(`Show <${state.single ? 'Frame' : 'Dashboard'} /> from ${state.single ? 'frame' : 'dashboard'}.tsx at the start of the app.`);
  if (first) next.push('The data is an example, all made up, and a comment says so. If the project has data of its own, put it in place of ours in pages/*-data.tsx, dashboard-data.tsx and the badges in pages/index.tsx. Keep the names of the props.', `A page more: ${command} page "Suppliers" "table, bar-chart". It takes the same designs. ${FILE} keeps what was picked.`);
  if (added) next.push(more ? `Look at pages/${added.id}.tsx.` : `The page is pages/${added.id}.tsx, its data pages/${added.id}-data.tsx, its address #${added.id}. Put the data of the project in place of the example.`);
  if (hand) next.push(`The menu is in your own file, so put the page in there by hand:\n${hand.map((line) => `    ${line}`).join('\n')}`);
  for (const name of own) if (files.includes(`${name}.tsx`)) next.push(`${name}.tsx is an empty card in its place on the page. Draw your part there, with the colours of parts/theme.css and the shapes of the others.`);
  if (files.length || kept.length) next.push(`${types} finds what does not fit.`);
  return [...lines, ...(next.length ? ['Next:', ...next.map((line) => `- ${line}`)] : [])].join('\n');
}
