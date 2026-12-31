// The dashboard of the website: what stands on each page of its menu, and which design a part gets that nobody picked.
// The website and the helper both read it here. shop/site/changes.mjs puts this file into the site's script.

/** The first five parts of a mix, in this order. "chart" is a line chart or a bar chart. */
export const FIRST = ['menu', 'head', 'stat', 'chart', 'table'];

/**
 * The pages, on a grid 1,220 px wide: rows of columns. A column is its width and its parts from top to bottom.
 * A table says how many rows it has, and whose.
 */
export const PAGES = [
  { id: 'home', rows: [[[1220, 'stat']], [[480, 'chart'], [720, 'table']]] },
  { id: 'orders', rows: [[[720, 'table:9', 'line-chart'], [480, 'list', 'steps']]] },
  { id: 'products', rows: [[[720, 'table:9:things'], [480, 'form-fields']], [[393, 'upload'], [393, 'tree'], [394, 'slider']]] },
  { id: 'customers', rows: [[[720, 'table:10:people', 'tags'], [480, 'pie', 'avatar']]] },
  { id: 'inventory', rows: [[[480, 'progress', 'list'], [720, 'table:12:inv', 'switch']]] },
  { id: 'discounts', rows: [[[720, 'table:9:deals', 'line-chart'], [480, 'date', 'slider']]] },
  { id: 'analytics', rows: [[[1220, 'stat']], [[720, 'line-chart'], [480, 'pie']], [[480, 'bar-chart'], [720, 'table:7:things']]] },
  { id: 'payouts', rows: [[[720, 'table:10:pays', 'bar-chart'], [480, 'accordion', 'pie']]] },
  { id: 'settings', rows: [[[720, 'switch', 'avatar'], [480, 'choice']]] },
];

/** The design of a part that has none with the idea of the others. */
export const REST = { 'line-chart': 'night', 'bar-chart': 'drums', list: 'mosaic', steps: 'shelf', 'form-fields': 'window', upload: 'arches', tree: 'house', slider: 'hills', tags: 'shelf', pie: 'bowls', avatar: 'hand', progress: 'arches', switch: 'tiles', date: 'shelf', accordion: 'arch', choice: 'niche' };

/**
 * The design a part gets in a place `width` px wide. What was picked for it comes first, when it fits. A part nobody picked keeps to what was picked:
 * the design with the same idea, or the everyday one beside an everyday table. Where the first five are free, it is a free one: nobody pays for a part they did not pick.
 * `chosen` holds the picked designs by FIRST and by part. `of(part)` lists the designs of a part, `about(design)` says { part, name, daily, free, least }.
 */
export function like(part, width, { chosen, of, about }) {
  const fits = (design) => about(design).least <= width;
  if (chosen[part] && about(chosen[part]).part === part && (FIRST.includes(part) || fits(chosen[part]))) return chosen[part];
  if (about(chosen.chart).part === part) return chosen.chart;
  const free = FIRST.every((key) => about(chosen[key]).free), designs = of(part).filter((design) => fits(design) && (!free || about(design).free));
  const names = (about(chosen.table).daily ? ['table', 'stat', 'head', 'chart'] : ['table', 'menu', 'stat', 'head', 'chart']).map((key) => about(chosen[key]).name);
  const named = (name) => designs.find((design) => about(design).name === name);
  return names.map(named).find(Boolean) ?? named(free ? 'everyday-soft' : REST[part]) ?? designs[0];
}

/** All designs of the dashboard, each once: the first five, then those of the other pages in their order. This is the mix in the address. */
export function mixOf(look) {
  const mix = FIRST.map((key) => look.chosen[key]);
  for (const [width, ...parts] of PAGES.slice(1).flatMap(({ rows }) => rows).flat()) {
    for (const part of parts) {
      const design = like(part.split(':')[0], width, look);
      if (design && !mix.includes(design)) mix.push(design);
    }
  }
  return mix;
}

/** What a mix says is chosen. The first chart is the one on the front page, a second one of its kind belongs to the other pages. */
export function chosenIn(mix, about) {
  const first = (...parts) => mix.find((design) => parts.includes(about(design).part));
  const chosen = { menu: first('side-menu'), head: first('header'), stat: first('stat'), chart: first('line-chart', 'bar-chart'), table: first('table') };
  for (const design of mix) {
    const { part } = about(design);
    if (!['side-menu', 'header', 'stat', 'table'].includes(part) && design !== chosen.chart) chosen[part] ??= design;
  }
  return chosen;
}
