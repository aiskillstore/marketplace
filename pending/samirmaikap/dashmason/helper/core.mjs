// What the helper can do. The command, the MCP server and the skill all use these functions.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lookCss } from './look.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const { address, command: called, parts } = JSON.parse(readFileSync(join(here, 'catalogue.json'), 'utf8'));
export const command = called, shop = address;
const ready = parts.map((part) => ({ ...part, designs: part.designs.filter(({ code }) => code) })).filter(({ designs }) => designs.length);

/** A mistake of the caller. Its message says what to do. */
export class Wrong extends Error {}

/** "stat/soft", as people write it. */
export const short = (part, design) => `${part.id}/${design.name === 'everyday-tone' ? 'two-tone' : design.name.replace('everyday-', '')}`;

/* ---- Looking ---- */

/** All parts in one line each, or the designs of the parts that are named. */
export function list(names = []) {
  if (names.length) return names.map((name) => designsOf(findPart(name))).join('\n\n');
  const line = (part) => {
    const names = (free) => part.designs.filter((design) => design.free === free).map((design) => short(part, design).split('/')[1]).join(', ');
    return `${part.id}: ${part.job}\n  free: ${names(true) || 'none'}${names(false) ? ` | paid: ${names(false)}` : ''}`;
  };
  return ready.map(line).join('\n');
}

/** The title, where nobody would guess it from the name. The guides use it. */
const named = ({ name, title }) => (name.startsWith('everyday-') || title.toLowerCase().replace(/ /g, '-') === name ? '' : ` "${title}"`);

function designsOf(part) {
  return [
    `${part.name} (${part.id}). ${part.job} To look at: ${shop.replace(/\/$/, '')}/${part.id}`,
    ...part.designs.map((design) => `- ${short(part, design)}${named(design)}, ${design.free ? 'free' : 'paid'}, from ${design.least} px${design.phone ? '' : ', not for a phone'}. ${[design.idea, design.good].filter(Boolean).join(' ')}`),
  ].join('\n');
}

/** How a part is used: an example and every prop. All designs of a part take the same props. */
export const guide = (names) => names.map((name) => readFileSync(join(here, '../parts', findPart(name).id, 'README.md'), 'utf8')).join('\n\n---\n\n');

export function findPart(name) {
  const part = ready.find(({ id }) => id === name.trim().toLowerCase());
  if (!part) throw new Wrong(`There is no part "${name}". There are: ${ready.map(({ id }) => id).join(', ')}.`);
  return part;
}

/** Takes stat/soft, stat/everyday-soft, stat-everyday-soft and Stat/Soft. */
export function findDesign(text) {
  const name = text.trim().toLowerCase().replace(/^#/, '');
  if (name.startsWith('own/')) throw new Wrong(`"${text}" is a part of your own. It has a place in the mix of "build" and nowhere else.`);
  const part = [...parts].sort((a, b) => b.id.length - a.id.length).find(({ id }) => name.startsWith(`${id}/`) || name.startsWith(`${id}-`));
  if (!part) throw new Wrong(`"${text}" is not a design. Write part/design, such as stat/soft. "list" shows all parts.`);
  const wanted = name.slice(part.id.length + 1);
  const design = part.designs.find((one) => [one.name, short(part, one).split('/')[1], one.title.toLowerCase()].includes(wanted));
  if (!design) throw new Wrong(`${part.name} has no design "${wanted}". It has: ${part.designs.filter(({ code }) => code).map((one) => short(part, one)).join(', ') || 'none yet'}.`);
  if (!design.code) throw new Wrong(`The code of ${short(part, design)} is not finished yet.`);
  return { part, design };
}

/** A place for a part that only this business has: own/plan is written to plan.tsx. */
function findOwn(text) {
  const [, name] = /^own\/([a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/.exec(text) ?? [];
  if (!name || /^(dashboard|dashboard-data|main|app|index)$/.test(name)) throw new Wrong(`"${text}" is not a name for a part of your own. Write it like own/plan.`);
  return { part: { id: text, place: 4 }, design: { least: 0 }, own: name };
}

/**
 * A mix is design names with commas between them, or the address of a dashboard that was put together on the website.
 * "table/soft | list/soft + pie/soft" says where things stand: the table on the left, the list above the pie on the right.
 * "own/plan" keeps a place for a part of your own.
 * Every design gets the `row` and `column` it stands in. Without | and + they are left to `arrange`.
 */
export function readMix(mix) {
  const address = /[#?&]mix=([^&#]*)/.exec(mix)?.[1];
  const text = address ? decodeURIComponent(address) : mix;
  const drawn = !address && /[|+]/.test(text);
  const find = (name) => (name.startsWith('own/') ? findOwn(name) : findDesign(name));
  const names = (part, sign) => part.split(sign).map((one) => one.trim()).filter(Boolean);
  const designs = drawn
    ? names(text, ',').flatMap((line, row) => names(line, '|').flatMap((stack, column) => names(stack, '+').map((name) => ({ ...find(name), row, column }))))
    : names(text, /[\s,]+/).map(find);
  if (!designs.length) throw new Wrong('The mix is empty. Write it like this: "stat/soft, line-chart/soft, table/soft".');
  return designs;
}

/* ---- Getting the files ---- */

/** The files of a design. */
export const filesOf = async ({ part, design }) => design.files.map((file) => ({ path: `${part.id}/${file}`, text: readFileSync(join(here, '../parts', part.id, file), 'utf8') }));

/* ---- Writing into a project ---- */

/** Writes a file unless the project has another version of it. Those are the project's own changes. */
function write(folder, { path, text }, force, report) {
  const file = join(folder, path);
  const there = existsSync(file);
  if (there && !force && !readFileSync(file).equals(Buffer.from(text))) return report.kept.push(file);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  report.written.push(file);
}

export const base = ['theme.css', 'glide.ts', 'font.css', 'figtree.woff2', 'figtree-ext.woff2'];

/** Puts designs into <folder>/parts. */
export async function add(designs, { project = '.', to = existsSync(join(project, 'src')) ? 'src' : '.', force = false } = {}) {
  const own = designs.find((one) => one.own);
  if (own) throw new Wrong(`"${own.part.id}" is a part of your own. It has a place in the mix of "build" and nowhere else.`);
  const fetched = await Promise.all(designs.map(filesOf));
  const folder = resolve(project, to);
  const report = { folder, written: [], kept: [], imports: [] };
  for (const path of base) write(join(folder, 'parts'), { path, text: readFileSync(join(here, '../parts', path)) }, force, report);
  const once = new Map(fetched.flat().map((file) => [file.path, file]));
  for (const file of once.values()) write(join(folder, 'parts'), file, force, report);

  report.imports = designs.map(({ part, row, column }, index) => {
    // The file of the design itself comes first. It is not always called like the design.
    const [{ path, text }] = fetched[index];
    const [, component, generic = ''] = /export (?:default )?(?:function|const) ([A-Z]\w*)(?:<([^>(]*)>)?/.exec(text);
    // A table takes rows of any shape, so its type wants to know which.
    const shapes = generic.split(',').filter(Boolean).map((one) => (/extends string/.test(one) ? 'string' : 'Record<string, unknown>'));
    return { part, row, column, component, type: component + (shapes.length ? `<${shapes.join(', ')}>` : ''), path: `./parts/${path.replace(/\.tsx$/, '')}` };
  });
  return report;
}

/**
 * Writes a whole dashboard from a mix: the parts, dashboard.tsx, dashboard.css, and dashboard-data.tsx with the data.
 * `data` holds the props of every part under its name: { "stat": { "items": [...] }, "line-chart": { ... } }.
 * A part without data gets its files, but no place on the page.
 */
export async function build(designs, data, { brand, theme = 'light', icons = 'lucide-react', look = {}, sheet, ...where } = {}) {
  if (brand && !/^#[0-9a-f]{6}$/i.test(brand)) throw new Wrong(`"${brand}" is not a colour. Write it like #0f7b4f.`);
  if (!['light', 'dark'].includes(theme)) throw new Wrong('The theme is light or dark.');

  // A second table is called table-2 in the data.
  const seen = {};
  const keys = designs.map(({ part }) => ((seen[part.id] = (seen[part.id] ?? 0) + 1) > 1 ? `${part.id}-${seen[part.id]}` : part.id));
  const unknown = Object.keys(data).filter((key) => !keys.includes(key));
  if (unknown.length) throw new Wrong(`The data has props for ${unknown.join(', ')}, but the mix has no such part. It has: ${keys.join(', ')}.`);
  // A mix from the website holds the parts of every page. What has data goes on this one.
  const placed = (index) => designs[index].own || (designs[index].part.place !== 'loose' && data[keys[index]]);
  if (!keys.some((_, index) => placed(index))) throw new Wrong(`The data is an object with the props of every part under its name: { "${keys[0]}": { ... } }. "guide ${designs[0].part.id}" shows them.`);

  const report = await add(designs.filter(({ own }) => !own), where);
  const imports = [...report.imports];
  report.own = designs.filter(({ own }) => own).map(({ own }) => own);
  // What a part needs: the narrowest place it is drawn for, and a table 150 px for each column.
  const items = designs.map(({ own, part, row, column }) => (own ? { part, row, column, own, component: Camel(own), path: `./${own}` } : imports.shift())).map((one, index) => ({ ...one, key: keys[index], name: camel(keys[index]), phone: designs[index].design?.phone ?? true, needs: Math.max(designs[index].design.least, 150 * (data[keys[index]]?.columns?.length ?? 0)) }));
  const onPage = items.filter((_, index) => placed(index));
  const next = 'next' in readPackages(where.project);
  const files = {
    'dashboard.tsx': page(onPage, next),
    'dashboard.css': readFileSync(join(here, 'dashboard.css'), 'utf8'),
    'parts/look.css': lookFile({ ...look, ...(brand && { colours: brand.toLowerCase() }) }, report.folder),
    'dashboard-data.tsx': dataFile(onPage.filter(({ own }) => !own), data, icons),
    ...Object.fromEntries(report.own.map((name) => [`${name}.tsx`, ownFile(name)])),
  };
  for (const [path, text] of Object.entries(files)) write(report.folder, { path, text }, where.force, report);
  report.theme = theme;
  report.types = typesIn(where.project);
  report.install = [...files['dashboard-data.tsx'].matchAll(/^import \{.*\} from '([^']+)'/gm)].map(([, name]) => name).filter((name) => !(name in readPackages(where.project)));
  report.loose = items.filter((_, index) => !placed(index));
  report.tight = tight(onPage);
  report.desk = onPage.filter(({ phone }) => !phone).map(({ key, part }) => ({ key, large: part.designs.every(({ phone }) => !phone) }));
  return report;
}

/** The file with the colours that were picked. It is read after theme.css. */
export function lookFile(look, folder, fetched = []) {
  const parts = join(folder, 'parts'), rules = new Map((existsSync(parts) ? readdirSync(parts, { recursive: true }).map((path) => path.replaceAll('\\', '/')) : []).filter(isLook).map((path) => [path, readFileSync(join(parts, path), 'utf8')]));
  for (const { path, text } of fetched) if (isLook(path)) rules.set(path, text);
  return sealed(lookCss(look, [...rules].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, text]) => text)) || '/* The colours are as they come in theme.css. The helper writes another look into this file. */\n');
}
const isLook = (path) => path.endsWith('-look.css');
/** The last line of look.css says that nobody has changed it since. It depends on the designs in the project, which may have gone by now. */
const sealed = (text) => `${text}/* Written by the helper, ${createHash('sha256').update(text).digest('hex').slice(0, 12)}. It leaves this file alone once you change it. */\n`;
export const untouched = (text) => { const at = text.lastIndexOf('/* Written by the helper, '); return at >= 0 && sealed(text.slice(0, at)) === text; };

/** The type check that works here. A Vite project keeps its files in projects of their own, and there "tsc --noEmit" looks at nothing. */
export function typesIn(project = '.') {
  const config = join(project, 'tsconfig.json');
  return existsSync(config) && readFileSync(config, 'utf8').includes('"references"') ? 'npx tsc -b' : 'npx tsc --noEmit';
}

export function readPackages(project = '.') {
  const file = join(project, 'package.json');
  if (!existsSync(file)) return {};
  const { dependencies, devDependencies } = JSON.parse(readFileSync(file, 'utf8'));
  return { ...dependencies, ...devDependencies };
}

export const camel = (key) => key.replace(/-(\w)/g, (_, letter) => letter.toUpperCase());
const Camel = (key) => camel(`-${key}`);

/** The beginning of a part of your own: the card and the heading of the other parts. */
export const ownFile = (name) => `export function ${Camel(name)}() {
  return (
    <section className="dashboard-card">
      <h3>${name[0].toUpperCase()}${name.slice(1).replace(/-/g, ' ')}</h3>
    </section>
  );
}
`;

/* The columns of dashboard.css: how a column shares what is left over, and its width before that. */
const COLUMNS = { widest: [3, 760], wide: [3, 560], narrow: [2, 340], even: [1, 340] };

/** Which columns the parts of a row stand in. The largest part gets the wide one, among equals the first. Small parts share evenly. */
export function columnsOf(row) {
  const sizes = row.map((column) => Math.max(...column.map(({ part }) => (typeof part.place === 'number' ? part.place : 4))));
  const most = Math.max(...sizes);
  // Two tables side by side would both be cut, so the first one is the larger.
  const wide = sizes.every((one) => one === most) && most < 3 ? -1 : sizes.indexOf(most);
  // On a page of 1024 px the wide place has 600 px. What needs more than that gets a row of its own there.
  const large = wide >= 0 && row[wide].some(({ needs }) => needs > 600);
  return sizes.map((_, index) => (wide < 0 ? 'even' : index !== wide ? 'narrow' : large ? 'widest' : 'wide'));
}

/** The widest place is as wide as what stands in it needs. With less room the other columns go below it. */
const widest = (column) => Math.max(COLUMNS.widest[1], ...column.map(({ needs }) => needs));

/** The page at 1440 px, with a menu at the side or without. */
const pageWidth = (menu) => (menu ? 1060 : 1392);

/** How wide the columns of a row are there. Nothing when they have no room beside each other and go below one another. */
function widthsOf(row, menu) {
  const room = pageWidth(menu) - 20 * (row.length - 1);
  if (row.length === 1) return [room];
  const shares = columnsOf(row).map((name, index) => [COLUMNS[name][0], name === 'widest' ? widest(row[index]) : COLUMNS[name][1]]);
  const left = room - shares.reduce((sum, [, width]) => sum + width, 0);
  if (left < 0) return undefined;
  const all = shares.reduce((sum, [share]) => sum + share, 0);
  return shares.map(([share, width]) => Math.round(width + (left * share) / all));
}

const hasMenu = (items) => items.some(({ part }) => part.place === 'frame');
const inPage = (items) => items.filter(({ part }) => !['frame', 'top'].includes(part.place));

/** The parts that get less room than they are drawn for. */
function tight(items) {
  const menu = hasMenu(items);
  return arrange(inPage(items), menu).flatMap((row) => {
    const widths = widthsOf(row, menu) ?? row.map(() => pageWidth(menu));
    return row.flatMap((column, index) => column.filter(({ needs }) => needs > widths[index]).map(({ key, needs }) => ({ key, needs, gets: widths[index] })));
  });
}

/** Puts the parts into rows of columns. Two share a row when both have room there, the larger one gets more. */
export function arrange(items, menu) {
  if (items.some(({ row }) => row !== undefined)) {
    const rows = Object.values(Object.groupBy(items, ({ row }) => row));
    return rows.map((row) => Object.values(Object.groupBy(row, ({ column }) => column)));
  }
  const rows = [];
  const alone = ({ part } = {}) => typeof part?.place !== 'number';
  const small = ({ part } = {}) => part?.place === 1;
  items.forEach((item, index) => {
    const last = rows.at(-1);
    const fits = () => widthsOf([...last, [item]], menu)?.every((width, at) => [...last, [item]][at].every(({ needs }) => needs <= width));
    // Three small parts share a row when the third would stand alone.
    const room = last && !alone(item) && !alone(last[0][0]) && (last.length === 1 || (last.length === 2 && [last[0][0], last[1][0], item].every(small) && alone(items[index + 1]))) && fits();
    if (room) last.push([item]);
    else rows.push([[item]]);
  });
  return rows;
}

/** The page: the menu round everything, the header on top, below it the rows. */
function page(items, next) {
  const tag = ({ component, name, own }) => (own ? `<${component} />` : `<${component} {...data.${name}} />`);
  const frame = items.find(({ part }) => part.place === 'frame');
  const top = items.filter(({ part }) => part.place === 'top');

  const lines = top.map(tag);
  for (const row of arrange(inPage(items), frame)) {
    if (row.length === 1) {
      lines.push(...row[0].map(tag));
      continue;
    }
    const names = columnsOf(row);
    lines.push('<div className="dashboard-row">');
    const basis = (column, name) => (name === 'widest' && widest(column) > COLUMNS.widest[1] ? ` style={{ flexBasis: ${widest(column)} }}` : '');
    row.forEach((column, index) => lines.push(`  <div className="dashboard-${names[index]}"${basis(column, names[index])}>`, ...column.map((item) => `    ${tag(item)}`), '  </div>'));
    lines.push('</div>');
  }

  const indent = (text, by) => text.map((line) => ' '.repeat(by) + line).join('\n');
  const main = [`<main ${frame ? '' : 'ref={page} '}className="dashboard">`, indent(lines, 2), '</main>'];
  const whole = frame ? ['<div ref={page} className="dashboard-frame">', `  <${frame.component} folded={folded} onFoldedChange={setFolded} {...data.${frame.name}}>`, indent(main.join('\n').split('\n'), 4), `  </${frame.component}>`, '</div>'] : main;
  const imports = [...new Set(items.map(({ component, path }) => `import { ${component} } from '${path}';`))];
  imports.unshift(`import { useEffect, useRef${frame ? ', useState' : ''} } from 'react';`, "import { glide } from './parts/glide';");
  const move = `  const page = useRef<HTML${frame ? 'Div' : ''}Element>(null);\n  // What opens, closes or moves on the page glides there.\n  useEffect(() => glide(page.current), []);\n`;
  const begin = move + (frame ? "  const [folded, setFolded] = useState(false);\n  // On a small screen the menu begins folded in.\n  useEffect(() => setFolded(matchMedia('(max-width: 720px)').matches), []);\n" : '');
  return `${next ? "'use client';\n\n" : ''}${imports.join('\n')}
import * as data from './dashboard-data';
import './parts/font.css';
import './parts/theme.css';
import './parts/look.css';
import './dashboard.css';

export function Dashboard() {
${begin}  return (
${indent(whole.join('\n').split('\n'), 4)}
  );
}
`;
}

/** A value as code. `code` prints what is code already, `icon` hears the name of every icon: "icon": "Bed" becomes the icon of that name. */
export function print(value, { code = () => undefined, icon } = {}) {
  const one = (value, by, key) => {
    const ready = code(value);
    if (ready !== undefined) return ready;
    if (typeof value === 'string') {
      if (!/^(icon|logo)$/.test(key) || !/^[A-Z]\w*$/.test(value)) return `'${value.replace(/[\\']/g, '\\$&').replace(/\r/g, '\\r').replace(/\n/g, '\\n')}'`;
      icon(value);
      return `<${value} />`;
    }
    if (value === null || typeof value !== 'object') return String(value);
    const list = Array.isArray(value);
    const inner = Object.entries(value).filter(([, inside]) => inside !== undefined).map(([name, inside]) => (list ? '' : `${/^[A-Za-z_$][\w$]*$/.test(name) ? name : `'${name.replace(/[\\']/g, '\\$&').replace(/[\r\n]/g, ' ')}'`}: `) + one(inside, by + 2, list ? key : name));
    if (!inner.length) return list ? '[]' : '{}';
    const line = list ? `[${inner.join(', ')}]` : `{ ${inner.join(', ')} }`;
    if (line.length < 130 && !line.includes('\n')) return line;
    const space = ' '.repeat(by);
    return `${list ? '[' : '{'}\n${inner.map((text) => `${space}  ${text},`).join('\n')}\n${space}${list ? ']' : '}'}`;
  };
  return one(value, 0, '');
}

/** The data as code, checked by TypeScript against the props of each part. */
function dataFile(items, data, icons) {
  const used = new Set();
  const values = items.map(({ key, name, type }) => `export const ${name}: ComponentProps<typeof ${type}> = ${print(data[key], { icon: (name) => used.add(name) })};`);
  const types = [...new Set(items.map(({ component, path }) => `import type { ${component} } from '${path}';`))];
  return `import type { ComponentProps } from 'react';\n${used.size ? `import { ${[...used].sort().join(', ')} } from '${icons}';\n` : ''}${types.join('\n')}\n\n${values.join('\n\n')}\n`;
}

/** What was done and what comes next, for the reader of the command or the AI. */
export function tell({ folder, written, kept, imports, own, install, loose, tight, desk, theme, types }) {
  const inside = (files) => files.map((file) => `  ${file.slice(folder.length + 1)}`).join('\n');
  const lines = [`Written into ${folder}:`, inside(written) || '  nothing new'];
  if (kept.length) lines.push('Left as they are, because the project has its own version of them (--force replaces them):', inside(kept));
  if (install) {
    lines.push('Next:');
    if (install.length) lines.push(`- npm install ${install.join(' ')}`);
    lines.push(
      `- Show <Dashboard /> from dashboard.tsx${theme === 'dark' ? ', and set data-theme="dark" on <html>' : ''}.`,
      `- ${types} finds every prop that is wrong or missing in dashboard-data.tsx.`,
      '- Look at the page in a browser at 1440, 1180, 1024 and 390 px, light and dark (data-theme="dark" on <html>). Is a table cut, or a name?',
    );
    for (const name of own) lines.push(`- ${name}.tsx is an empty card in its place on the page. Draw your part there.`);
    for (const { key, needs, gets } of tight) lines.push(`- ${key} needs about ${needs} px and gets about ${gets} on a screen of 1440 px. Give it a row of its own or the wide place, or take another design.`);
    const [fixed, sisters] = [true, false].map((large) => desk.filter((one) => one.large === large).map(({ key }) => key).join(', '));
    if (sisters) lines.push(`- ${sisters}: this design has no form for a phone. Below 720 px show Soft, Sheet or Two-tone of the same part, they take the same data.`);
    if (fixed) lines.push(`- ${fixed}: drawn for 720 px and more. On a phone let it be pushed sideways, or show a list there.`);
    if (loose.length) lines.push(`- In the project, but not on the page, because the data has nothing for them or they belong inside something else: ${loose.map(({ component, path }) => `${component} from '${path}'`).join(', ')}.`);
  } else {
    lines.push('Use them:', "  import './parts/font.css';", "  import './parts/theme.css';", ...imports.map(({ component, path }) => `  import { ${component} } from '${path}';`), 'What opens, closes or moves glides there with glide(element) from ./parts/glide, one call in an effect for the whole page.', `"${command} guide ${[...new Set(imports.map(({ part }) => part.id))].join(' ')}" shows the props.`);
  }
  return lines.join('\n');
}
