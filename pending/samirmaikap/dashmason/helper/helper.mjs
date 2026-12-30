#!/usr/bin/env node
// The command. "helper.mjs help" says what it can do.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Wrong, filesOf, findDesign, guide, list, readMix, tell } from './core.mjs';
import { add, build, change, page } from './whole.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const { command } = JSON.parse(readFileSync(join(here, 'catalogue.json'), 'utf8'));
const help = `${command} rules                      how a good dashboard is put together, read this first
${command} list                       all parts, and what each is for
${command} list stat table            the designs of these parts
${command} guide stat table           an example and every prop of these parts
${command} show stat/soft             the code of a design, without writing anything
${command} add stat/soft table/soft   puts designs into your project
${command} build "<address>"           the dashboard behind an address of the website: every page of its
                                  menu, in the colours you picked there, with example data
${command} build "stat/soft, line-chart/soft, table/soft" --data data.json
                                  a page of your own: parts and your data.
                                  "table/soft | list/soft + pie/soft" puts the table on the left
                                  and the list above the pie on the right,
                                  own/plan keeps a place for a part of your own
${command} page "Suppliers" "table, bar-chart"
                                  one more page for the dashboard that is there, in the same designs.
                                  A page that is there already gets the parts added
${command} change table/soft --colours berry --theme dark --amount quiet
                                  another design, other colours, dark, less colour. The rest stays
${command} mcp                        starts the MCP server

--data -          reads the data from the command itself instead of a file (build, page)
--to src          the folder to write into. Without it: src if there is one, else this folder
--colours berry   a ready pair of the website, or your colour such as 0f7b4f (build, change)
--theme dark      dark instead of light (build, change)
--amount quiet    how strong the colour of the big areas is: white, quiet, soft, full (build, change)
--industry hospitality
                  the words of the example data (build, change)
--icons name      the package the icons come from, lucide-react without it (build, page)
--force           also replaces files that you have changed`;

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { data: { type: 'string' }, to: { type: 'string' }, brand: { type: 'string' }, colours: { type: 'string' }, amount: { type: 'string' }, industry: { type: 'string' }, theme: { type: 'string' }, icons: { type: 'string' }, force: { type: 'boolean' }, help: { type: 'boolean' } },
  });
  const [job = 'help', ...names] = values.help ? [] : positionals;
  const { data, help: _, ...options } = values;
  const need = () => {
    if (!names.length) throw new Wrong(`"${job}" needs a name behind it, such as: ${command} ${job} ${{ guide: 'stat', page: 'Suppliers' }[job] ?? 'stat/soft'}`);
  };

  if (job === 'help') console.log(help);
  else if (job === 'rules') console.log(readFileSync(join(here, '../SKILL.md'), 'utf8').replace(/^---[\s\S]*?---\s*/, ''));
  else if (job === 'list') console.log(list(names));
  else if (job === 'guide') need(), console.log(guide(names));
  else if (job === 'show') need(), console.log((await Promise.all(names.map(findDesign).map(filesOf))).flat().map(({ path, text }) => `/* ${path} */\n${text}`).join('\n'));
  else if (job === 'add') need(), console.log(tell(await add(readMix(names.join(' ')), options)));
  else if (job === 'build') need(), console.log(await build(names.join(' '), data && readData(data), { ...options, brand: options.colours ?? options.brand }));
  else if (job === 'page') need(), console.log(await page(names[0], names.slice(1).join(' '), data && readData(data), options));
  else if (job === 'change') console.log(await change(names, options));
  else if (job === 'mcp') await import('./mcp.mjs');
  else throw new Wrong(`There is no "${job}".\n\n${help}`);
} catch (error) {
  if (!(error instanceof Wrong) && !error.code?.startsWith?.('ERR_PARSE_ARGS')) throw error;
  console.error(error.message);
  process.exitCode = 1;
}

function readData(file) {
  try {
    return JSON.parse(readFileSync(file === '-' ? 0 : file, 'utf8'));
  } catch (error) {
    throw new Wrong(`${file} could not be read: ${error.message}`);
  }
}
