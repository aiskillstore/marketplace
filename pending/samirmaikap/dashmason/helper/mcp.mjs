// The same functions for AI tools that speak MCP. Started with "helper.mjs mcp".
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { Wrong, filesOf, findDesign, guide, list, tell } from './core.mjs';
import { AMOUNTS } from './look.mjs';
import { add, build, change, page } from './whole.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const { name, version } = JSON.parse(readFileSync(join(here, '../package.json'), 'utf8'));
const rules = readFileSync(join(here, '../SKILL.md'), 'utf8').replace(/^---[\s\S]*?---\s*/, '');
const server = new McpServer({ name, version }, { instructions: 'Finished React designs for dashboards. Call dashboard_rules first: it says which part is for which job and how a good dashboard is put together.' });

const tool = (name, description, inputSchema, run, readOnlyHint = true) =>
  server.registerTool(name, { description, inputSchema, annotations: { readOnlyHint } }, async (input) => {
    try {
      return { content: [{ type: 'text', text: await run(input) }] };
    } catch (error) {
      if (!(error instanceof Wrong)) throw error;
      return { isError: true, content: [{ type: 'text', text: error.message }] };
    }
  });

const project = z.string().describe('The folder of the project, as a full path');
const to = z.string().optional().describe('The folder inside the project to write into. Without it: src if there is one, else the project itself');
const force = z.boolean().optional().describe('Also replace files that the project has changed');

tool('dashboard_rules', 'Read this before you build a dashboard: which part for which job, what belongs on a dashboard, colours, common mistakes. Where it names a command, use the tool of the same name.', {}, () => rules);
tool('list_parts', 'All parts and what each is for. With names: the designs of these parts.', { parts: z.array(z.string()).optional() }, ({ parts }) => list(parts));
tool('guide', 'An example and every prop of these parts. All designs of a part take the same props.', { parts: z.array(z.string()).min(1) }, ({ parts }) => guide(parts));
tool('show_design', 'The code of one design, without writing anything.', { design: z.string().describe('part/design, such as stat/soft') }, async ({ design }) => (await filesOf(findDesign(design))).map(({ path, text }) => `/* ${path} */\n${text}`).join('\n'));
tool('add_designs', 'Puts designs into a React project.', { project, designs: z.array(z.string()).min(1), to, force }, async ({ designs, ...where }) => tell(await add(designs.map(findDesign), where)), false);
const colours = z.string().optional().describe('A ready pair of the website such as berry, or one colour such as #0f7b4f. All others follow from it');
const theme = z.enum(['light', 'dark']).optional();
const amount = z.enum(AMOUNTS).optional().describe('How strong the colour of the big areas is');
const industry = z.string().optional().describe('The words of the example data, such as hospitality');
const icons = z.string().optional().describe('The package the icons come from. Without it: lucide-react');
const props = z.record(z.string(), z.any());

tool('build_dashboard', 'Writes a dashboard into a React project. With the address of a dashboard from the website as mix: every page of its menu, in the designs and colours picked there, with example data. Colours, theme, amount or industry given here win over the address. With a mix of designs and data: one page with your data as typed props.', {
  project,
  mix: z.string().describe('The address from the website, whole and unchanged. Or designs with commas between them, in the order of the page: "table/soft | list/soft + pie/soft" puts the table on the left and the list above the pie on the right, own/plan keeps a place for a part of your own'),
  data: z.record(z.string(), props).optional().describe('Not needed with an address. The props of every part under its name: { "stat": { "items": [...] } }. "guide" shows them'),
  colours,
  brand: z.string().optional().describe('The same as colours'),
  theme,
  amount,
  industry,
  icons,
  to,
  force,
}, ({ mix, data, colours, brand, ...options }) => build(mix, data, { ...options, brand: colours ?? brand }), false);
tool('add_page', 'One more page for a dashboard that build_dashboard wrote, in the same designs and colours, with its line in the menu. A page that is there already gets the parts added.', {
  project,
  page: z.string().describe('The name in the menu, such as "Suppliers"'),
  parts: z.string().optional().describe('What is on the page, such as "table, bar-chart" or "table | list + pie". A part without a design takes the one of this dashboard. own/plan keeps a place for a part of your own. Not needed for a page that the website shows, such as "Customers"'),
  data: z.record(z.string(), props).optional().describe('The props of the parts under their names. Without it the page gets example data'),
  icons,
  to,
  force,
}, ({ page: name, parts, data, ...options }) => page(name, parts, data, options), false);
tool('change_dashboard', 'Another design for a part, other colours, light or dark, or another strength of colour, for a dashboard that build_dashboard wrote. Everything else stays, also what the project has changed.', {
  project,
  designs: z.array(z.string()).optional().describe('Such as ["table/soft"]. Every page takes it. ["chart=bar-chart/soft"] is the chart of the front page alone'),
  colours,
  theme,
  amount,
  industry,
  to,
  force,
}, ({ designs = [], ...options }) => change(designs, options), false);

await server.connect(new StdioServerTransport());
