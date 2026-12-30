// Example data for the dashboard of the website: the same words and numbers in every industry, all made up.
// The words of the industries come from packs.json. What a word stands for ("one" is an order, "s1" its first state) is explained there.
import { readFileSync } from 'node:fs';

/** A piece of code in the middle of data. `from` says which names it needs, and the file under parts/ they stand in. */
export class Code {
  constructor(text, from = {}) { this.text = text; this.from = from; }
}
const code = (text, from) => new Code(text, from);
/** A sign or a picture that a file under parts/ exports: use('side-menu/icons', 'lineIcons', '.home'). `as` is its name in the data, where several parts of a page export the same one. */
const use = (file, name, rest = '', as = name) => code(as + rest, { [as === name ? name : `${name} as ${as}`]: file });
const text = (value) => `'${value.replace(/[\\']/g, '\\$&')}'`;
const sign = (path, area, size) => code(`sign(${text(path)}${area || size ? `, ${area ? text(area) : 'undefined'}` : ''}${size ? `, ${size}` : ''})`, { sign: 'signs' });

const PEOPLE = ['Lena Fischer', 'Tomás Reyes', 'Aiko Tanaka', 'Samuel Osei', 'Priya Raman', 'Jonah Klein', 'Carmen Duarte', 'Wei Zhang', 'Hannah Brooks', 'Ravi Menon', 'Olivia Grant', 'Mateo Silva'];
// number, amount, state, items, payment, place, age, what is to be done
const ROWS = [
  [4829, 86, 's1', 2, 'paid', 'Austin, TX', '4 min ago', 'do'], [4828, 249, 's1', 1, 'pending', 'Denver, CO', '19 min ago', 'check'], [4827, 312.4, 's2', 4, 'paid', 'Seattle, WA', '51 min ago', 'label'],
  [4826, 158.75, 's1', 3, 'paid', 'Chicago, IL', '1 h ago', 'do'], [4825, 42, 'hold', 1, 'failed', 'Boston, MA', '1 h ago', 'retry'], [4824, 118, 's3', 2, 'paid', 'Portland, OR', '2 h ago'],
  [4823, 604.9, 's2', 6, 'paid', 'Miami, FL', '2 h ago', 'label'], [4822, 64, 's5', 1, 'backed', 'San Jose, CA', '3 h ago'], [4821, 97.5, 's4', 2, 'paid', 'Nashville, TN', '4 h ago'],
  [4820, 221, 's3', 3, 'paid', 'Atlanta, GA', '4 h ago'], [4819, 35, 's1', 1, 'pending', 'Phoenix, AZ', '5 h ago', 'check'], [4818, 389.25, 's1', 5, 'paid', 'Newark, NJ', '18 Dec', 'do'],
];
const CHANNELS = [
  [5378.21, 5684.16, 6043.05, 5688.09, 6608.5, 6764.59, 7736.61], [2016.83, 4263.12, 4929.85, 2780.84, 4513.12, 4683.18, 4789.33], [1904.78, 2131.56, 2544.44, 2148.83, 2417.75, 2948.67, 2947.28],
  [1344.55, 1278.94, 1431.25, 1390.42, 1611.83, 1907.96, 1842.05], [560.23, 852.62, 954.16, 632.02, 967.1, 1040.7, 1105.23],
];
const MONEY = [11204.6, 14210.4, 15902.75, 12640.2, 16118.3, 17345.1, 18420.5], ORDERS = [92, 112, 124, 99, 126, 131, 142];
// The thirteen days before those. In "Days and their average" they only count for the averages
const EARLIER = [15400.51, 16132.79, 17110.38, 16085.85, 13476.37, 13194.85, 13152.35, 14416.65, 16852.72, 16378.86, 15390.27, 14009.58, 11903.01];
const DAYS = [13, 14, 15, 16, 17, 18, 19].map((day) => `2026-12-${day}`);
const TODAY = [0, 410, 640, 1250, 3060, 6720, 12480, 18420.5], YESTERDAY = [0, 320, 510, 980, 2140, 4380, 7260, 10150, 12480, 14630, 16210, 17020, 17345.1];
// The week before, in the same order
const LAST = [10890.3, 13620.75, 16480.1, 13075.4, 14920.6, 15610.85, 16842.2], LAST_DAYS = [6, 7, 8, 9, 10, 11, 12].map((day) => `2026-12-${String(day).padStart(2, '0')}`);
// The 90 days up to 19 December. The last fourteen are the two weeks above
const NINETY = [...Array.from({ length: 76 }, (_, index) => +(12400 + 26 * index + 2100 * Math.sin(index / 1.114) + 900 * Math.sin(index / 9 + 1) + 500 * Math.cos(index * 2.3)).toFixed(2)), ...LAST, ...MONEY].map((y, index) => ({ x: new Date(Date.UTC(2026, 8, 21 + index)).toISOString().slice(0, 10), y }));
// This year, last year, this year by channel, and what was left of it. December runs up to the 19th
const month = (at, year = 2026) => `${year}-${String(at + 1).padStart(2, '0')}`;
const YEAR = [268400, 251900, 284600, 296100, 312800, 301500, 288700, 279300, 318200, 341600, 398500, 301240], YEAR_BEFORE = [231800, 226400, 249100, 262500, 270300, 281900, 262400, 251700, 274600, 296800, 352100, 371900];
const YEAR_CHANNELS = [
  [107360, 101905, 116427, 122478, 130807, 127452, 123354, 120607, 138851, 150615, 177514, 135558], [75152, 69387, 77101, 78870, 81897, 77568, 72962, 69317, 77525, 81673, 93466, 69285],
  [40260, 38243, 43725, 46030, 49195, 47966, 46454, 45450, 52358, 56830, 67020, 51211], [26840, 25419, 28977, 30418, 32417, 31520, 30445, 29707, 34134, 36955, 43473, 33136],
  [18788, 16946, 18370, 18304, 18484, 16994, 15485, 14219, 15332, 15527, 17027, 12050],
];
const PROFIT = [-8400, -12100, 3900, 9800, 14200, 6100, -4700, -9300, 11800, 21400, 38900, 73100];
// How the shares of the channels went, from the first month to the last
const SHARES = [[0.4, 0.45], [0.28, 0.23], [0.15, 0.17], [0.1, 0.11], [0.07, 0.04]], SHARED = [212400, 224300, 241800, 236900, 252700, 261300, 248600, 257900, 272400, 298500, 356800, 301240];
// Seven products from July to December: the word of the trade, the shop's own name, and the six amounts
const RACE = [['x1', 'Linen bed set', 21800, 24300, 27900, 30200, 36800, 42860], ['p5', '', 26400, 25100, 29800, 33600, 39400, 38112], ['p2', '', 18200, 19900, 22400, 28100, 31700, 33390], ['x2', 'Wool throw', 6900, 8200, 15600, 24800, 34200, 27940], ['x4', 'Glass carafe', 24100, 23600, 20300, 17800, 18900, 19620], ['p1', '', 14300, 15100, 14900, 13200, 16100, 14824], ['x3', 'Cotton bath towel', 19700, 17400, 13100, 11200, 10400, 9760]];
// How many came in by day and hour, over four weeks
const WEEK = [
  [4, 2, 2, 1, 2, 3, 7, 14, 22, 27, 31, 33, 36, 32, 27, 24, 22, 23, 27, 27, 21, 14, 8, 4],
  [5, 3, 2, 1, 2, 4, 9, 16, 25, 31, 35, 38, 41, 37, 31, 28, 26, 27, 30, 31, 24, 16, 10, 4],
  [4, 2, 2, 1, 2, 3, 7, 13, 20, 26, 29, 31, 33, 30, 26, 23, 21, 22, 25, 26, 19, 13, 8, 3],
  [4, 2, 2, 2, 2, 3, 7, 13, 20, 27, 31, 35, 38, 35, 32, 28, 25, 25, 28, 29, 24, 18, 12, 6],
  [3, 2, 3, 2, 2, 3, 7, 12, 20, 27, 32, 36, 39, 37, 34, 30, 27, 27, 29, 30, 26, 21, 14, 8],
  [2, 1, 4, 3, 2, 3, 5, 10, 17, 25, 32, 38, 41, 42, 41, 37, 32, 30, 30, 31, 31, 28, 20, 13],
  [0, 0, 3, 2, 1, 1, 2, 4, 8, 13, 19, 24, 26, 28, 30, 27, 23, 20, 19, 20, 22, 22, 17, 11],
];
// How many came in on every day of the year, 1 January to 19 December
const EVERY_DAY = `74 79 81 59 72 82 65 75 77 76 53 62 70 56 67 71 73 54 66 76 62 74 77 76 54 63 70 54 63 65 66 49 60 71 58 71 76 78 57 68 77 61 71 72 71 51 60 69 56 69 74 77 57 70 82 66 79 82 82 59 69 78 61 72 76 77 57 70 82 67 82 87 88 63 75 84 65 76 77 76 54 65 75 61 74 79 81 59 72 82 70 82 84 83 58 67 76 60 71 75 77 57 70 82 67 81 85 86 61 72 81 63 74 76 76 55 67 79 65 80 88 91 67 81 92 73 86 88 87 62 73 83 67 80 86 89 66 81 94 76 91 95 95 67 78 87 68 80 82 83 60 73 85 70 85 90 91 66 78 88 69 80 81 80 56 66 76 61 74 80 83 61 75 87 70 83 85 84 59 70 78 57 68 71 73 54 67 79 65 79 84 86 62 73 83 65 76 78 77 56 67 78 64 78 84 86 63 77 88 70 83 85 81 57 66 75 59 70 74 76 56 69 80 65 78 82 81 58 67 75 58 68 69 69 50 60 70 58 70 76 78 57 68 91 72 84 86 84 60 70 80 65 78 84 88 65 80 94 76 92 96 96 68 80 89 70 83 87 88 64 79 93 76 97 103 105 76 91 102 80 93 95 94 66 79 91 73 89 95 98 72 87 101 80 95 97 95 67 78 87 68 80 84 86 76 93 109 89 109 115 116 83 98 110 85 99 102 101 73 88 103 84 104 112 116 86 104 120 95 113 236 114 81 197 129 103 124 132 137 101 125 146 119 143 150 151 92 112 124 99 126 131 142`.split(' ').map((y, i) => ({ x: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), y: Number(y) }));
const hour = (day, at) => (at < 24 ? `2026-12-${day}T${String(at).padStart(2, '0')}:00` : `2026-12-${day + 1}T00:00`);
const change = (list) => +(((list.at(-1) - list.at(-2)) / list.at(-2)) * 100).toFixed(1);

// The signs that are the same in every industry
const S = {
  bag: 'M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1', card: 'M3.5 6.5h17v11h-17zM3.5 10.5h17M7 14.5h3', box: 'M12 3l8 4.2v9.6L12 21l-8-4.2V7.2zM4 7.2l8 4.3 8-4.3M12 11.5V21', print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  truck: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4', back: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4', mail: 'M3.5 6h17v12h-17zM4 7l8 6 8-6', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2', dots: 'M5.4 12a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0M11.4 12a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0M17.4 12a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0', go: 'M9 6l6 6-6 6', pause: 'M9 6v12M15 6v12',
};

/** The words of an industry, and on a page of the menu those of its table: who stands in it, its amount, its states. */
export function wordsOf(packs, id, page) {
  const pack = packs.list[id], shop = id === 'ecommerce', W = Object.fromEntries(packs.keys.map((key, index) => [key, pack.w[index]]));
  PEOPLE.forEach((name, index) => { W[`n${index}`] = name; });
  W.total = 'Total';
  W.net = W.gain === W.money ? 'Profit' : W.gain;
  W.addr = /^Business/.test(pack.g) || /^(developer|cloud|observ|security|ai-|api-|media|community|data-|banking|payments|accounting|crypto|insurance)/.test(id) ? 'Asked for by Aiko Tanaka' : '2210 Alder St, Seattle, WA 98109';
  const rows = pack.p[page];
  if (rows) {
    const [who, total, state, ...states] = rows;
    Object.assign(W, { pay: 'Changed', paid: 'Today', pending: 'Yesterday', backed: 'Earlier', failed: 'Last week', one: 'no.', many: W[page === 'people' ? 'whos' : page], who, total, state });
    ['s1', 's2', 's3', 's4', 's5', 'hold'].forEach((key, index) => { W[key] = states[index]; });
    states.slice(6).forEach((name, index) => { W[`n${index}`] = name; });
  }
  const up = (word) => word[0].toUpperCase() + word.slice(1), low = (word) => (/^.[A-Z0-9]/.test(word) ? word : word[0].toLowerCase() + word.slice(1));
  const a = (word) => ((/^[aeiou]/i.test(word) && !/^(uni|us[ei]|one|eu)/i.test(word)) || /^(hour|honest)/i.test(word) || /^[FHLMNRSX](?![a-z])/.test(word) ? 'an ' : 'a ') + word;
  const word = (key) => {
    if (!(key in W)) throw Error(`no word for ${key}`);
    return W[key];
  };
  /** w`New ${'one'}` fills in the words. A capital letter, a small one (low:) or an article (a:) can be asked for. */
  const w = (texts, ...keys) => texts.map((part, index) => part + (index < keys.length ? fill(keys[index]) : '')).join('');
  const fill = (key) => (key.startsWith('low:') ? low(word(key.slice(4))) : key.startsWith('a:') ? a(word(key.slice(2))) : key in W ? W[key] : up(word(key[0].toLowerCase() + key.slice(1))));
  /** The sign that goes with a word, or in the shop the one that is drawn for it. */
  const icon = (key, own, size) => (shop ? own : pack.s[key] ? sign(packs.signs[pack.s[key]], undefined, size) : own);
  return { W, w, icon, shop };
}

const TITLES = { home: 'Home', orders: 'Many', products: 'Things', customers: 'Whos', inventory: 'Inv', discounts: 'Deals', analytics: 'Analytics', payouts: 'Pays', settings: 'Settings' };

/** The names of the pages in an industry, as the menu shows them. */
export const titleOf = (packs, industry, page) => {
  const { w } = wordsOf(packs, industry);
  return ['Home', 'Analytics', 'Settings'].includes(TITLES[page]) ? TITLES[page] : w`${TITLES[page]}`;
};

/**
 * The props of a part. `part` and `design` say which, `rows` and `whose` are what the page wants from a table.
 * Everyday designs take smaller signs, so they get their own.
 */
export function propsOf(part, { daily, name }, { packs, industry, rows = 7, whose, href = (page) => `#${page}` }) {
  const { w, W, icon, shop } = wordsOf(packs, industry, whose);
  const lined = daily ? 'lineIcons' : 'tintedIcons';
  // The five channels: the sign and the word it goes with
  const channels = () => [['bag', 'one'], ['truck', 's3'], ['people'], ['heart', 'ch4'], ['stall', 'ch5']].map(([key, word], index) => { const own = use('pie/icons', 'icons', `.${key}`); return { name: W[`ch${index + 1}`], icon: daily && word ? icon(word, own) : own }; });
  const byHand = part === 'form-fields' && ['knob', 'stretch', 'swell'].includes(name);
  const make = {
    'side-menu': () => {
      const own = (key) => use('side-menu/icons', daily ? 'boldIcons' : 'lineIcons', `.${key}`);
      const item = (page, sign_, more) => ({ label: titleOf(packs, industry, page), href: href(page), icon: sign_, ...more });
      return {
        brand: { name: W.co, short: W.init },
        user: { name: 'Mira Okafor', note: W.own },
        groups: [
          { items: [item('home', own('home'))] },
          { label: 'Selling', items: [
            item('orders', icon('one', own('orders')), { badge: 23, badgeLabel: w`${'low:todo'}` }), item('products', icon('thing', own('products'))), item('customers', own('people')),
            item('inventory', icon('inv', own('stock')), { badge: 4, badgeLabel: w`${'low:low'}` }), item('discounts', own('percent'))] },
          { label: 'Knowing', items: [item('analytics', own('chart')), item('payouts', own('card'))] },
          { items: [item('settings', own('settings'))] },
        ],
      };
    },
    header: () => ({
      note: 'Updated 2 min ago',
      search: {
        placeholder: w`Search ${'many'}`,
        results: ROWS.map(([no, amount], index) => ({ code: `#${no}`, label: W[`n${index}`], value: amount, href: href('orders') })),
      },
      notice: { count: 4, label: w`${'low:low'}`, emptyText: W.allin, items: ['p1', 'p2', 'p3', 'p4'].map((key, index) => ({ label: W[key], value: index + 2, href: href('inventory') })) },
      user: { name: 'Mira Okafor', ...(!daily && { picture: use('header/icons', 'person') }), note: W.own, items: [{ label: 'Profile', href: href('settings') }, { label: w`${'Place'} settings`, href: href('settings') }, { label: 'Sign out', href: href('home') }] },
      action: { label: w`New ${'one'}`, icon: use('header/icons', 'icons', '.plus'), href: href('orders') },
      labels: { found: `{count} ${W.many}`, noResult: w`No ${'one'} or ${'who'} matches`, noNotice: W.nolow },
    }),
    stat: () => {
      const own = (key) => use('stat/icons', lined, `.${key}`), average = MONEY.map((amount, day) => +(amount / ORDERS[day]).toFixed(2));
      return {
        label: 'Today',
        dates: DAYS,
        labels: { up: 'Up {change} on yesterday', down: 'Down {change} on yesterday' },
        items: [
          { label: w`${'Money'}`, value: MONEY[6], format: 'money', change: change(MONEY), layers: CHANNELS.map((history, index) => ({ label: W[`ch${index + 1}`], history })), icon: own('money'), href: href('analytics') },
          { label: w`${'Many'}`, value: 142, change: change(ORDERS), history: ORDERS, icon: daily ? icon('one', own('bag')) : own('bag'), href: href('orders') },
          { label: W.avg, value: average[6], format: 'money', change: change(average), history: average, chart: 'line', icon: own('average'), href: href('analytics') },
          { label: w`${'rate'}, 30 days`, value: 2.1, format: 'percent', target: 3, goodWhen: 'down', icon: own('back'), href: href('analytics') },
        ],
      };
    },
    'stat-one': () => ({
      label: w`${'Money'} today`,
      format: 'money',
      history: [210, 180, 370, 1720, 4430, 5930, 5580.5],
      dates: [2, 4, 6, 8, 10, 12, 14].map((at) => hour(19, at)),
      asOf: '2026-12-19T14:06',
      previous: MONEY[5],
      icon: use('stat/icons', lined, '.money'),
      labels: { by: w`${'Money'} by {time}`, asOf: '19 Dec 2026, {time}', empty: 'Nothing yet today' },
    }),
    'stat-versus': () => ({ label: w`${'Money'} this week`, format: 'money', history: MONEY, previous: LAST, dates: DAYS, labels: { entry: '{name} {day} {month}' } }),
    'stat-goal': () => ({ label: 'December', value: YEAR[11], goal: 380000, from: '2026-12-01', to: '2026-12-31', today: DAYS[6], format: 'money' }),
    'stat-live': () => ({
      title: w`${'Many'} in the last hour`,
      now: '2026-12-19T14:06:00Z',
      items: [57, 52, 46, 43, 35, 28, 19, 11, 4].map((ago, index, all) => ({ id: `now-${index + 1}`, at: new Date(Date.UTC(2026, 11, 19, 14, 6) - ago * 60000).toISOString(), ...(index === all.length - 1 && { label: W.n0, value: 86 }) })),
      people: 214,
      format: 'money',
      ...(daily && { icon: icon('one', use('stat-live/icons', 'icons', '.bag', 'liveIcons')) }),
      labels: { empty: w`No ${'many'} yet`, several: w`{n} ${'many'}` },
    }),
    'stat-made-of': () => ({
      title: w`${'Money'} today`,
      change: change(MONEY),
      format: 'money',
      labels: { up: 'Up {change} on yesterday', down: 'Down {change} on yesterday', same: 'Same as yesterday', all: w`All ${'channels'}` },
      items: channels().map(({ name: label, icon: own }, index) => ({ label, value: CHANNELS[index][6], change: change(CHANNELS[index]), ...(daily && { icon: own }) })),
    }),
    'stat-well': () => {
      const own = (key) => use('stat-well/icons', 'icons', `.${key}`, 'wellIcons');
      return { items: [
        { name: 'Payments', status: 'All going through', isFine: true, icon: own('card') }, { name: W.bring, status: 'On time', isFine: true, icon: own('box') }, { name: 'Website', status: 'Up for 41 days', isFine: true, icon: own('web') },
        shop ? { name: 'Stock', status: '4 products low', isFine: false, action: 'Order more', done: 'On its way', icon: own('bag') } : { name: w`${'Things'}`, status: w`4 ${'low:lows'}`, isFine: false, action: 'Look at them', done: 'Being looked at', icon: own('bag') },
      ] };
    },
    'stat-many': () => {
      const own = (key) => daily && { icon: use('stat-many/icons', 'icons', `.${key}`, 'manyIcons') }, average = MONEY.map((amount, day) => +(amount / ORDERS[day]).toFixed(2));
      return {
        label: 'Today',
        labels: { up: 'Up {change} on yesterday', down: 'Down {change} on yesterday', better: 'Better than yesterday', same: 'Same as yesterday', worse: 'Worse than yesterday' },
        items: [
          { label: w`${'Gain'}`, value: MONEY[6], format: 'money', change: change(MONEY), ...own('money') }, { label: w`${'Many'}`, value: 142, change: change(ORDERS), ...own('bag') }, { label: w`Average ${'one'}`, value: average[6], format: 'money', change: change(average), ...(W.gain !== W.money && { goodWhen: 'down' }), ...own('card') },
          { label: 'Visitors', value: 6840, trend: 'better', ...own('people') }, { label: shop ? 'Buy after a visit' : 'Visitors who act', value: 2.1, format: 'percent', trend: 'better', changeText: shop ? '142 of 6,840 bought' : '142 of 6,840 visitors', ...own('chart') },
          { label: W.todo, value: 23, trend: 'same', ...own('box') }, { label: W.low, value: 4, trend: 'worse', ...own('bell') }, { label: w`${'returns'}`, value: 2.1, format: 'percent', trend: 'better', ...own('back') }, { label: w`New ${'low:whos'}`, value: 38, trend: 'better', ...own('person') }, { label: 'Open questions', value: 7, trend: 'same', ...own('mail') },
        ],
      };
    },
    'line-chart': () => ({
      title: w`${'Money'} today`,
      format: 'money',
      currency: 'USD',
      locale: 'en-US-u-hc-h23',
      labels: { same: 'Same as yesterday' },
      series: { name: 'Today', points: TODAY.map((y, at) => ({ x: hour(19, at * 2), y })) },
      compareWith: { name: 'Yesterday', points: YESTERDAY.map((y, at) => ({ x: hour(18, at * 2), y })) },
      parts: [42, 26, 16, 10, 6].map((share, index) => ({ name: W[`ch${index + 1}`], share })),
    }),
    'bar-chart': () => ({
      title: w`${'Money'} per day`,
      format: 'money',
      now: DAYS[6],
      labels: { total: 'Week', other: w`Other ${'channels'}` },
      series: CHANNELS.map((points, index) => ({ name: W[`ch${index + 1}`], points: points.map((y, day) => ({ x: DAYS[day], y })) })),
    }),
    'bar-goal': () => ({ title: 'Days on goal', format: 'money', goal: 15000, now: DAYS[6], series: { name: w`${'Gain'}`, points: MONEY.map((y, day) => ({ x: DAYS[day], y })) } }),
    'bar-versus': () => ({
      title: w`${'Money'} this week`,
      format: 'money',
      now: DAYS[6],
      series: { name: 'This week', points: MONEY.map((y, day) => ({ x: DAYS[day], y })) },
      previous: { name: 'Last week', points: LAST.map((y, day) => ({ x: LAST_DAYS[day], y })) },
    }),
    'bar-many': () => ({ title: w`${'Money'} per day`, format: 'money', now: DAYS[6], series: { name: w`${'Money'}`, points: NINETY } }),
    'bar-up-down': () => ({ title: w`${'Net'} per month`, format: 'money', now: DAYS[6], series: { name: w`${'Net'}`, points: PROFIT.map((y, at) => ({ x: month(at), y })) } }),
    'bar-ranking': () => ({
      title: shop ? 'Best sellers this month' : w`Top ${'low:things'} this month`,
      format: 'money',
      series: { name: W.total, points: [['x1', 42860, 'Linen bed set'], ['p5', 38112], ['p2', 33390], ['x2', 27940, 'Wool throw'], ['x4', 19620], ['p1', 14824], ['x3', 9760, 'Cotton bath towel']].map(([key, y, own]) => ({ x: (shop && own) || W[key], y })) },
    }),
    'bar-build': () => {
      const own = (key) => use('bar-build/icons', 'icons', `.${key}`, 'buildIcons');
      return {
        title: w`${'One'} #4827`,
        format: 'money',
        lines: [['Subtotal', 275, 'bag', 'one'], [W.promo, -27.5, 'tag'], [W.carry, 12, 'truck', 's3'], ['Tax', 52.9, 'percent']].map(([label, value, key, word]) => ({ label, value, ...(daily && { icon: word ? icon(word, own(key)) : own(key) }) })),
      };
    },
    'bar-spread': () => ({ title: w`${'Many'} by size, today`, format: 'money', series: { name: W.many, points: [[25, 6], [50, 17], [75, 28], [100, 31], [150, 26], [200, 17], [300, 12], [null, 5]].map(([x, y]) => ({ x, y })) } }),
    'bar-average': () => ({
      title: w`${'Money'} per day`,
      format: 'money',
      now: DAYS[6],
      series: { name: W.money, points: [...EARLIER, ...LAST, ...MONEY].map((y, index) => ({ x: new Date(Date.UTC(2026, 10, 23 + index)).toISOString().slice(0, 10), y })) },
    }),
    'line-several': () => ({
      title: w`${'Money'} by ${'channel'}`,
      format: 'money',
      currency: 'USD',
      labels: { time: 'Month' },
      series: channels().map((one, index) => ({ ...one, points: YEAR_CHANNELS[index].slice(0, 11).map((y, at) => ({ x: `${month(at)}-01`, y })) })),
    }),
    'line-year': () => ({
      title: w`${'Money'} in 2026`,
      format: 'money',
      currency: 'USD',
      now: DAYS[6],
      series: { name: '2026', points: YEAR.map((y, at) => ({ x: month(at), y })) },
      compareWith: { name: '2025', points: YEAR_BEFORE.map((y, at) => ({ x: month(at, 2025), y })) },
    }),
    'line-next': () => ({
      title: 'What comes next',
      format: 'money',
      currency: 'USD',
      series: { name: w`${'Money'}`, points: YEAR.slice(6, 11).map((y, at) => ({ x: month(at + 6), y })) },
      expected: { points: [['2026-12', 452000, 421000, 483000], ['2027-01', 318000, 276000, 361000], ['2027-02', 299000, 243000, 357000], ['2027-03', 336000, 262000, 412000]].map(([x, y, low, high]) => ({ x, y, low, high })) },
    }),
    'area-one': () => ({
      title: w`${'Money'} today`,
      hint: 'Up 6.2% on yesterday',
      trend: 'up',
      format: 'money',
      currency: 'USD',
      locale: 'en-US-u-hc-h23',
      labels: { empty: 'Nothing yet' },
      series: { name: w`${'Money'}`, points: [0, 210, 390, 760, 2480, 6910, 12840, 18420.5].map((y, at) => ({ x: hour(19, at * 2), y })) },
    }),
    'area-layers': () => ({
      title: w`${'Money'} by ${'channel'}`,
      span: 'Jan to 19 Dec',
      format: 'money',
      currency: 'USD',
      labels: { empty: 'Nothing yet' },
      series: channels().map((one, index) => ({ ...one, points: YEAR_CHANNELS[index].map((y, at) => ({ x: month(at), y })) })),
    }),
    'area-share': () => ({
      title: w`Share of ${'low:money'}`,
      series: SHARES.map(([first, last], index) => ({ name: W[`ch${index + 1}`], points: SHARED.map((all, at) => ({ x: month(at), y: Math.round(all * (first + ((last - first) * at) / 11)) })) })),
    }),
    'area-goal': () => ({ title: w`${'Gain'} per day`, format: 'money', goal: 15000, weekStart: 1, series: { name: w`${'Gain'}`, points: NINETY } }),
    gauge: () => ({
      title: shop ? 'Time to pack an order' : w`Time to ${'pace'}`,
      value: 34,
      usual: 42,
      unit: 'min',
      ranges: [{ label: 'Good', to: 40, tone: 'good' }, { label: 'Slow', to: 60, tone: 'fair' }, { label: 'Too slow', to: 90, tone: 'bad' }],
      labels: { better: '{difference} faster than usual', worse: '{difference} slower than usual' },
    }),
    funnel: () => ({
      title: w`From ${'fin'} to ${'one'}, today`,
      unit: W.fins,
      items: [6840, 3215, 742, 318, 142].map((value, step) => ({ label: W[`f${step + 1}`], value })),
      labels: { end: `{share} ${w`of all ${'fins'} end in ${'a:one'}`}` },
    }),
    network: () => {
      const part = (id, label, sign, word, more) => {
        const own = use('network/icons', 'icons', `.${sign}`, 'networkIcons');
        return { id, label, ...more, ...(daily && { icon: word ? icon(word, own) : own }) };
      };
      return {
        title: shop ? 'Where orders run, today' : w`Where ${'many'} go, today`,
        parts: [
          ...[['bag', 'one'], ['people'], [shop ? 'stall' : 'globe'], ['star', 'ch4'], ['tag', 'ch5']].map(([sign, word], i) => part(`ch${i + 1}`, W[`ch${i + 1}`], sign, word)),
          part('all', w`${'Many'}`, 'list', undefined, { called: w`the ${'one'} list` }),
          part('pay', W.books, 'card', 'books', { called: W.booker }),
          part('stock', W.stocks, 'box', 'inv', { called: w`the ${'low:count'}` }),
          part('papers', w`${'Papers'}`, 'printer', 'paper', { called: W.maker, stoppedFor: 12 }),
          part('last', W.last, 'truck', 'last', { called: w`${'low:last'}` }),
        ],
        links: [
          ...[64, 31, 23, 17, 7].map((value, i) => ({ from: `ch${i + 1}`, to: 'all', value })),
          { from: 'all', to: 'pay', value: 142 },
          { from: 'all', to: 'stock', value: 142 },
          { from: 'all', to: 'papers', value: 119 },
          { from: 'papers', to: 'last', value: 119 },
        ],
      };
    },
    'busy-hours': () => ({
      title: w`${'Many'} by day and hour`,
      period: 'last 4 weeks',
      unit: { one: W.one, many: W.many },
      locale: 'en-US-u-hc-h23',
      series: { name: w`${'Many'}`, points: WEEK.flatMap((row, day) => row.map((y, at) => ({ x: `${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][day]} ${at}:00`, y }))) },
    }),
    // In a shop the day with the most orders is the best one. With incidents or claims it is only the busiest
    'year-days': () => ({ title: w`${'Many'} per day in 2026`, now: DAYS[6], series: { name: W.many, one: W.one, points: EVERY_DAY }, ...(!shop && { labels: { best: 'the busiest day', among: 'one of the busiest days', top: 'Busiest day' } }) }),
    'rank-race': () => ({
      title: shop ? 'Best sellers, July to December' : w`Top ${'low:things'}, July to December`,
      format: 'money',
      labels: { names: w`${'Thing'}`, times: 'Month', empty: shop ? 'Nothing sold yet' : 'Nothing yet', hint: shop ? 'The first sales bring the first places.' : w`The first ${'low:many'} bring the first places.` },
      series: RACE.map(([key, own, ...amounts]) => ({ name: (shop && own) || W[key], points: amounts.map((y, at) => ({ x: `2026-${String(7 + at).padStart(2, '0')}`, y })) })),
    }),
    'time-plan': () => ({
      title: shop ? 'Spring collection' : 'Spring launch',
      today: DAYS[6],
      tasks: [
        ['choose', w`Choose ${'things'}`, 'Mira Okafor', '2026-11-30', '2026-12-08', 100],
        ['order', shop ? 'Order goods' : 'Agree on prices', 'Samuel Osei', '2026-12-09', '2027-01-01', 45, 'choose'],
        ['photos', shop ? 'Take photos' : w`Collect ${'photos'}`, 'Lena Fischer', '2026-12-11', '2026-12-20', 80, 'choose'],
        ['texts', 'Write texts', 'Mira Okafor', '2026-12-14', '2026-12-24', 50, 'choose'],
        ['pages', 'Build the pages', 'Dev P.', '2026-12-25', '2027-01-03', 0, 'photos', 'texts'],
        ['open', shop ? 'Open the shop' : w`Open to ${'whos'}`, 'Mira Okafor', '2027-01-04', '2027-01-07', 0, 'order', 'pages'],
      ].map(([id, name, who, start, end, done, ...after]) => ({ id, name, who, start, end, ...(done && { done }), ...(after.length && { after }) })),
    }),
    uptime: () => ({
      title: 'Days without a fault',
      now: DAYS[6],
      days: 90,
      services: [
        { name: 'Website', faults: [{ start: '2026-10-03T09:12', minutes: 18 }, { start: '2026-11-08T20:40', minutes: 47 }] },
        { name: 'Payments', faults: [{ start: '2026-12-01T11:05', minutes: 22 }] },
        { name: w`${'Papers'}`, faults: [{ start: '2026-10-21T22:25', minutes: 335 }, { start: '2026-11-23T08:00', minutes: 35 }, { start: '2026-12-19T07:30', minutes: 12 }] },
        { name: W.system, faults: [{ start: '2026-09-26T03:00', minutes: 60 }] },
      ],
    }),
    'row-charts': () => ({
      title: shop ? 'Best sellers' : w`Top ${'low:things'}`,
      items: [
        ['x1', [21, 24, 22, 27, 29, 28, 34, 33, 38, 42, 45, 47], [58, 120], 23, [2, 3, 6], 'Linen bed set'], ['p5', [260, 248, 281, 290, 312, 305, 341, 372, 398, 410, 389, 391], [64, 600], 20, [2, 3, 5]], ['p2', [31, 34, 33, 38, 41, 39, 44, 48, 47, 52, 55, 56], [83, 160], 18, [2, 4, 7]],
        ['x2', [18, 26, 39, 47, 58, 66, 79, 88, 92, 84, 76, 69], [22, 200], 15, [3, 4, 9], 'Wool throw'], ['x4', [96, 92, 88, 85, 79, 81, 77, 80, 84, 82, 86, 85], [140, 220], 11, [2, 3, 6], 'Glass carafe'], ['p1', [49, 52, 47, 50, 53, 55, 51, 54, 58, 55, 52, 53], [91, 150], 8, [2, 3, 5]], ['x3', [148, 141, 133, 126, 118, 111, 106, 98, 92, 89, 84, 81], [310, 400], 5, [1, 2, 4], 'Cotton bath towel'],
      ].map(([key, weeks, [left, full], share, [fastest, usual, slowest], own]) => ({ label: (shop && own) || W[key], weeks, stock: { left, full }, share, days: { fastest, usual, slowest } })),
      labels: { item: w`${'Thing'}`, stock: shop ? 'Stock' : W.instock, share: shop ? 'Share of sales' : w`Share of ${'low:money'}`, days: shop ? 'Days to deliver' : 'Days it takes' },
    }),
    table: () => ({
      title: w`${'Many'}`,
      rowKey: 'no',
      // The drawn designs show a column less, and a sum. Joined says the rest beside the picked row
      columns: [
        { key: 'no', title: w`${'One'}` }, { key: 'name', title: w`${'Who'}` }, { key: 'total', title: W.total, type: 'money' }, ...(daily ? [{ key: 'pay', title: W.pay, wide: true }] : []),
        { key: 'state', title: W.state, type: 'status', states: [
          { name: W.s1, tone: 'open' }, { name: W.hold, tone: 'bad', icon: sign(S.pause) }, { name: W.s2, tone: 'now', icon: icon('s2', sign(S.box)) }, { name: W.s3, tone: 'done', icon: icon('s3', sign(S.truck)) }, { name: W.s4, tone: 'done' }, { name: W.s5, tone: 'open', icon: sign(S.back) }] },
      ],
      rows: ROWS.slice(0, rows).map(([no, total, state, bits, pay, to], index) => ({ no: `#${no}`, name: W[`n${index}`], total, pay: pay === 'failed' ? W.failed ?? 'Failed' : W[pay], state: W[state], bits, to })),
      details: [{ key: 'bits', title: w`${'Bits'}`, type: 'number' }, { key: 'pay', title: W.pay }, { key: 'to', title: w`${'To'}` }],
      labels: { count: code(`(n) => (n === 1 ? ${text(w`1 ${'one'}`)} : \`\${n} ${W.many}\`)`), all: w`All ${'many'}`, hint: w`Pick ${'a:one'} to see it here.` },
      defaultSort: { key: name === 'chapters' ? 'total' : 'no', dir: 'desc' },
      ...(daily ? { note: `${rows} of 142` } : { totals: ['total'] }),
      defaultSelected: ['#4827'],
    }),
    list: () => {
      const jobs = {
        do: (bits) => ({ action: `${w`${'Do'}`} ${bits} ${W.bits}`, result: W.s2 }), check: () => ({ action: w`Check ${'low:pay'}`, result: w`${'pay'} checked` }),
        label: () => ({ action: W.task2, result: W.made }), retry: () => ({ action: w`Retry ${'low:pay'}`, result: w`${'pay'} retried`, problem: w`${'pay'} failed` }),
      };
      return {
        title: w`New ${'many'}`,
        items: ROWS.slice(0, 6).map(([no, amount, state, bits, , to, time, job], index) => ({
          id: `#${no}`, name: W[`n${index}`], amount, time, facts: [bits === 1 ? w`1 ${'bit'}` : `${bits} ${W.bits}`, to],
          ...(job ? jobs[job](bits) : { result: W[state] }),
          ...(no === 4827 && { parts: [{ name: W.p5, count: 2, price: 24 }, { name: W.p1, price: 68 }, { name: W.p2, price: 159 }] }),
        })),
        defaultOpen: '#4827',
        labels: { empty: w`No ${'many'} yet`, choose: w`Press ${'a:one'} to see it here.`, about: code("({ id, facts = [] }) => `${id}, ${facts.join(' to ')}`"), arrived: code(`(name, amount) => \`New ${W.one}: \${name}, \${amount}.\``) },
      };
    },
    steps: () => ({
      title: w`${'One'} #4827`,
      defaultValue: 3,
      items: [
        { value: 'place', label: W.do0, doneLabel: W.placed, detail: '13:15', icon: icon('one', sign(S.bag)), message: w`${'ch1'}, 4 ${'bits'}`, content: 'Aiko Tanaka, 19 Dec 2026' },
        { value: 'pay', label: 'Pay', doneLabel: W.paid, detail: '$312.40', icon: sign(S.card), message: W.card, content: '19 Dec 2026, 13:15' },
        { value: 'pack', label: W.do, doneLabel: W.s2, detail: daily ? '13:58' : '13:58 by\u00a0Dev\u00a0P.', icon: daily ? icon('s2', sign(S.box)) : icon('do', sign(S.box)), message: w`4 ${'bits'}`, content: W.note1 },
        { value: 'label', label: w`${'Paper'}`, detail: 'Made', icon: icon('paper', sign(S.print)), message: W.way, content: W.addr, action: { label: W.task, icon: icon('paper', sign(S.print)) } },
        { value: 'ship', label: W.do2, doneLabel: W.s3, detail: 'to Seattle, WA', icon: icon(daily ? 's3' : 'do2', sign(S.truck)), message: w`4 ${'bits'} to Aiko Tanaka`, content: W.addr, action: { label: w`Mark as ${'low:s3'}`, icon: icon(daily ? 's3' : 'do2', sign(S.truck)) } },
      ],
    }),
    'form-fields': () => ({
      title: byHand ? w`Edit ${'thing'}` : w`Add ${'a:thing'}`,
      labels: { submit: w`Save ${'thing'}`, saved: w`${'Thing'} saved` },
      items: [
        { name: 'name', label: w`${'Thing'} name`, required: true },
        { name: 'price', label: W.price, type: 'money', required: true },
        { name: 'stock', label: W.instock, type: 'number', required: true },
        ...(daily ? [{ name: 'group', label: 'Category', options: [W.c1, W.c2, W.c3] }] : []),
        { name: 'code', label: W.codeword, type: 'code', required: true },
        ...(daily ? [{ name: 'note', label: 'Description', type: 'long' }] : []),
      ],
      defaultValue: { name: W.p5, price: '24.00', stock: '64', ...(daily && { group: W.c1 }) },
      defaultOpen: byHand ? null : 'stock',
    }),
    upload: () => {
      const file = (id, size, more) => ({ id, name: id, size: size * 1e6, ...more });
      return {
        title: w`${'Photos'}`,
        note: W.p5,
        name: 'photos',
        locale: 'en-GB',
        // In your product this is your own request. Here nothing leaves the page
        send: code('async (file) => file.name'),
        defaultValue: [
          file('front.jpg', 2.4), file('side.jpg', 1.9), file(shop ? 'handle.jpg' : 'close.jpg', 2.1),
          file(shop ? 'on-table.jpg' : 'wide.jpg', 3.2, { state: 'sending', sent: 1984000 }), file(shop ? 'shelf.tif' : 'scan.tif', 48, { state: 'failed' }),
        ],
        ...(W.photo !== 'photo' && { labels: {
          drop: w`Drop ${'photos'} here`, none: w`No ${'photos'} yet`, off: w`No ${'photos'} can be added now`, then: w`Then you can add ${'photos'}`, letGo: { one: w`Let go to add {count} ${'photo'}`, other: w`Let go to add {count} ${'photos'}` },
          wrongType: { one: w`{name} is not ${'a:photo'}. Use {types}.`, other: w`{count} files are not ${'photos'}. Use {types}.` } } }),
      };
    },
    tree: () => ({
      title: w`${'Things'}`,
      items: [
        { label: W.c1, items: [{ label: W.p5 }, { label: W.p2 }] },
        { label: W.c2, items: [{ label: W.p1 }] },
        { label: W.c3, items: [] },
      ],
      defaultOpen: [W.c1],
      defaultSelected: W.p5,
      labels: { count: code(`(items, written) => \`\${written} \${items === 1 ? ${text(W.thing)} : ${text(W.things)}}\``), add: w`Add ${'a:thing'}`, ask: code(`(group) => \`\${group} is empty. Press again to add ${w`${'a:thing'}`}.\``) },
    }),
    slider: () => ({
      title: w`${'One'} total`,
      name: 'total',
      items: ROWS.map(([no, value]) => ({ label: `#${no}`, value })),
      defaultValue: [60, 320],
      currency: 'USD',
      labels: { things: W.many },
      icon: icon('one', sign(S.bag)),
    }),
    tags: () => ({
      title: 'Tags',
      note: w`${'One'} #4827`,
      items: [W.t1, W.promocode, W.ch2, W.t2, W.t3].map((label) => ({ label })),
      defaultValue: [W.t1, W.promocode],
      labels: { on: w`On this ${'one'}` },
    }),
    pie: () => {
      const own = (key) => use('pie/icons', 'icons', `.${key}`);
      return {
        title: shop ? 'Sales by channel' : w`${'Money'} by ${'channel'}`,
        period: 'Today',
        format: 'money',
        labels: { all: daily ? w`All five ${'channels'}` : w`all five ${'channels'}` },
        items: [daily ? ['bag', 'one'] : ['bag'], daily ? ['truck', 's3'] : ['truck'], ['people'], ['heart', 'ch4'], ['stall', 'ch5']].map(([key, word], index) => ({ label: W[`ch${index + 1}`], value: CHANNELS[index][6], icon: word ? icon(word, own(key)) : own(key) })),
      };
    },
    avatar: () => ({
      title: w`${'One'} #4824`,
      items: [['mira', 'Mira Okafor', W.own, 'here', 2], ['dev', 'Dev P.', W.r2, 'here', 1], ['ines', 'Ines Costa', w`${'Photos'}`, 'here', 4], ['maya', 'Maya Ortiz', W.r2, 'away', 6], ['theo', 'Theo Lindqvist', W.r1, 'away', 3], ['juno', 'Juno Park', W.help, 'away', 5], ['noor', 'Noor Haddad', W.help, 'invited', 3]].map((one, at, all) => (daily ? all[[0, 1, 2, 3, 6, 4, 5][at]] : one)) // the everyday ones show who is only invited among the first five
        .map(([value, label, role, state, color]) => ({ value, label, role, state, color, face: use('avatar/faces', 'faces', `.${value}`) })),
      ...(daily && { defaultSelected: 'dev' }),
    }),
    progress: () => {
      const orders = { label: w`${'Many'} handled`, value: 119, total: 142, active: 4, expected: 'Done about 15:55', due: w`${'low:due'} at 17:00` };
      const goals = name === 'arches';
      return goals
        ? { hint: '14:00', labels: { active: w`{count} ${'doing'} now` }, items: [orders, { label: 'Time, 9:00 to 17:00', value: 5, total: 8, text: '14:00' }, { label: W.rate, value: 2.1, limit: 3, format: 'percent' }] }
        : { title: 'Today', hint: daily ? '19 Dec, 14:00' : '14:00', ...(daily && { onRetry: code('() => new Promise((done) => setTimeout(done, 900)) /* in your product this is your own request */') }), labels: { active: w`{count} ${'doing'} now` }, items: [orders, { label: W.slips, value: 71, total: 142, active: 5 }, { label: w`${'Papers'}`, value: 64, total: 142, error: 'Printer is offline' }, { label: w`${'Backs'}`, value: 142, total: 142 }] };
    },
    switch: () => {
      const two = (lines, area) => sign(lines, area);
      if (daily) return { title: 'Send me a message', name: 'messages', defaultValue: ['order', 'payment'], items: [
        { value: 'order', label: w`New ${'one'}`, icon: icon('one', sign(S.bag)) }, { value: 'payment', label: w`${'pay'} failed`, icon: sign(S.card) }, { value: 'stock', label: W.low, icon: icon('inv', sign(S.box)) }, { value: 'week', label: 'Weekly summary', icon: sign(S.mail) }] };
      return {
        title: 'Messages to Mira',
        name: 'messages',
        defaultValue: ['order', 'payment', 'week'],
        items: [
          { value: 'order', label: w`New ${'one'}`, icon: icon('one', two('M5.6 8.5h12.8l1 9.6a2 2 0 0 1-2 2.2H6.6a2 2 0 0 1-2-2.2zM8.6 11.2V7.4a3.4 3.4 0 0 1 6.8 0v3.8', 'M5.6 8.5h12.8l1 9.6a2 2 0 0 1-2 2.2H6.6a2 2 0 0 1-2-2.2z')) },
          { value: 'payment', label: w`${'pay'} failed`, icon: two('M11 18.5H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3.6M3 10.3h18M15.6 15.4l4.6 4.6M20.2 15.4l-4.6 4.6', 'M5 5.5h14a2 2 0 0 1 2 2v2.8H3V7.5a2 2 0 0 1 2-2z') },
          { value: 'stock', label: W.low, icon: icon('inv', two('M4.4 12.6h7.2v7.2H4.4zM12.4 12.6h7.2v7.2h-7.2zM12 3.8v5.4M9.6 7l2.4 2.4L14.4 7', 'M12.4 12.6h7.2v7.2h-7.2z')) },
          { value: 'week', label: 'Weekly summary', icon: two('M6 5.5h12a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2zM8.5 3.5v4M15.5 3.5v4M8.3 16.6v-2M12 16.6v-3.6M15.7 16.6v-1.2', 'M4 10.2h16v7.8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z') },
        ],
      };
    },
    date: () => {
      const both = { today: '2026-12-19', locale: 'en-GB', defaultValue: { from: '2026-12-13', to: '2026-12-19', time: '14:00' } };
      if (daily) return { title: w`${'Many'} ${'low:placed'}`, ...both, picks: [{ label: 'Last 7 days', from: '2026-12-13', to: '2026-12-19' }, { label: 'Last 30 days', from: '2026-11-20', to: '2026-12-19' }, { label: 'This month', from: '2026-12-01', to: '2026-12-31' }], icon: icon('one', sign(S.bag)), labels: { submit: w`Show ${'many'}`, saved: w`${'Many'} shown` } };
      const facts = [['Last used', '19 Dec, 13:15'], [w`${'One'}`, '#4827'], [w`${'Who'}`, 'Aiko Tanaka'], [w`${'Channel'}`, W.ch1], ['Subtotal', '$275.00'], ['Discount', '−$27.50']];
      return { title: W.promo, note: '10% off', ...both, defaultOpen: 'to', children: code(`facts({ ${facts.map(([key, value]) => `${text(key)}: ${text(value)}`).join(', ')} })`, { facts: 'signs' }) };
    },
    accordion: () => ({ // in the three that glide the open piece comes last, as in the pictures
      title: w`${'One'} #4827`,
      note: 'Aiko Tanaka',
      defaultOpen: 'payment',
      items: [
        { value: 'items', label: w`${'Bits'}`, detail: w`4 ${'bits'}`, state: 'done', rows: [{ label: `${W.p5} × 2`, value: '$48.00' }, { label: W.p1, value: '$68.00' }, { label: W.p2, value: '$159.00' }] },
        { value: 'payment', label: W.pay, detail: '$312.40', state: 'done', rows: [{ label: 'Subtotal', value: '$275.00' }, { label: W.promo, value: '−$27.50' }, { label: W.carry, value: '$12.00' }, { label: 'Tax', value: '$52.90' }, { label: 'Total', value: '$312.40', total: true }] },
        { value: 'note', label: 'Note', detail: W.t1, state: 'done', message: W.note1 },
        { value: 'delivery', label: W.bring, detail: W.need, state: 'todo', message: W.addr, content: W.way, action: { label: W.task } },
      ].sort((a, b) => (['ball', 'barrel', 'swirl'].includes(name) ? (a.value === 'payment') - (b.value === 'payment') : 0)),
    }),
    choice: () => ({
      title: w`${'Back'} #4827`,
      name: 'refund',
      multiple: true,
      required: true,
      action: w`${'Back'}`,
      actionIcon: sign(S.back),
      labels: { total: shop ? 'To refund' : w`${'Back'} total`, none: w`Pick at least one ${'bit'}` },
      defaultValue: ['p5', 'p2'],
      items: [['p5', 'qty 2', 48], ['p1', '', 68], ['p2', '', 159]].map(([key, hint, price]) => ({ value: key, label: W[key], ...(hint && { hint }), price })),
    }),
  };
  /* The parts that stand on no page of the website. They come with a page that somebody adds. */
  const orders = ROWS.map(([no, amount, state, bits, pay, place]) => ({ no: `#${no}`, name: W[`n${ROWS.findIndex(([one]) => one === no)}`], place, pay: W[pay] ?? w`${'pay'} failed`, state: W[state], bits, total: amount }));
  const count = (bits) => (bits === 1 ? w`1 ${'bit'}` : `${bits} ${W.bits}`), states = ['s1', 's2', 's3', 's4'], STATE = { s1: S.clock, s2: S.dots, s3: S.go, s5: S.back, hold: S.pause };
  Object.assign(make, {
    breadcrumbs: () => {
      const path = [{ label: 'Home', href: href('home') }, { label: w`${'Many'}`, href: href('orders'), count: 142 }], here = { label: '#4827', href: `${href('orders')}/4827` }, title = w`${'One'} #4827`;
      // These two carry the record as well, and the ones before and after it
      if (!['grip', 'narrow'].includes(name)) return { items: [...path, here], title, note: 'Aiko Tanaka, $312.40' };
      return {
        items: [...path, { label: w`${'todo'}`, href: `${href('orders')}?state=open`, count: 23 }, here], title, note: 'Aiko Tanaka', value: '$312.40',
        facts: [{ label: w`${'Bits'}`, value: '4' }, { label: W.paid, value: W.card }, { label: w`${'To'}`, value: 'Seattle, WA' }],
        before: { label: '#4826', href: `${href('orders')}/4826`, note: 'Samuel Osei', value: '$158.75' }, after: { label: '#4828', href: `${href('orders')}/4828`, note: 'Tomás Reyes', value: '$249.00' },
      };
    },
    search: () => ({
      title: w`${'Many'}`, label: w`Search ${'many'}`, placeholder: ['Name, number or city', 'Name or city', 'Name'], rowKey: 'no', rows: orders,
      columns: [{ key: 'no', title: w`${'One'}`, search: true }, { key: 'name', title: w`${'Who'}`, search: true }, { key: 'place', title: w`${'To'}`, search: true }, { key: 'pay', title: W.pay, choices: [W.paid, W.pending] }, { key: 'state', title: W.state, choices: states.map((key) => W[key]) }, { key: 'total', title: W.total, type: 'money' }],
    }),
    access: () => ({
      areas: [{ id: 'orders', name: w`${'Many'}` }, { id: 'things', name: w`${'Things'}` }, { id: 'people', name: w`${'Whos'}` }, { id: 'payouts', name: w`${'Pays'}`, isRisky: true }],
      people: [{ id: 'mira', name: 'Mira Okafor', role: 'owner' }, { id: 'dev', name: 'Dev Patel', role: 'boss' }, { id: 'juno', name: 'Juno Park', role: 'help' }],
      defaultValue: { roles: [{ id: 'owner', name: W.own, isOwner: true, rights: { orders: 3, things: 3, people: 3, payouts: 3 } }, { id: 'boss', name: W.boss, rights: { orders: 3, things: 2, people: 2, payouts: 1 } }, { id: 'help', name: W.help, rights: { orders: 2, things: 1, people: 1 } }], extras: [{ person: 'juno', area: 'orders', name: w`${'back'}`, limit: 'up to $50' }] },
    }),
    tabs: () => ({
      title: w`${'Many'}`, note: 'Updated 2 min ago',
      items: [{ value: 'all', label: 'All', count: 142, content: w`All ${'many'} of today` }, ...['s1', 's2', 's3'].map((key) => { const list = orders.filter(({ state }) => state === W[key]); return { value: key, label: W[key], count: list.length, content: list.map(({ no, name }) => `${no} ${name}`).join(', ') }; }), { value: 'archived', label: 'Archived', count: 0, emptyText: 'Nothing archived' }],
    }),
    'filter-bar': () => ({
      title: w`${'Many'}`, rows: orders, rowKey: 'no',
      item: code('(row) => ({ id: String(row.no), name: String(row.name), detail: String(row.state), amount: Number(row.total) })'),
      fields: [{ key: 'state', title: W.state }, { key: 'pay', title: W.pay }, { key: 'total', title: W.total, type: 'money' }], defaultValue: [{ key: 'state', value: W.s1 }],
    }),
    'page-numbers': () => ({ title: w`${'Many'}`, total: 142, pageSize: 12, defaultValue: 3 }),
    bill: () => ({
      title: w`${'One'} #4827`, note: 'Aiko Tanaka',
      defaultValue: { items: [{ id: 'p5', name: W.p5, quantity: 2, price: 24 }, { id: 'p1', name: W.p1, quantity: 1, price: 68 }, { id: 'p2', name: W.p2, quantity: 1, price: 159 }] },
      catalog: [{ id: 'x2', name: W.x2, quantity: 1, price: 18 }, { id: 'x3', name: W.x3, quantity: 1, price: 12 }], discount: { code: W.promocode, rate: 0.1 }, shipping: 12, taxRate: 0.2,
    }),
    status: () => {
      const items = orders.slice(0, 9).map(({ no, name, total, pay, state }, index) => ({ id: no, name, amount: total, payment: ROWS[index][4] === 'failed' ? 'Failed' : pay, progress: state }));
      if (shop && daily) return { payment: use('status/everyday-states', 'everydayOrderStates', '.payment'), progress: use('status/everyday-states', 'everydayOrderStates', '.progress'), title: 'Orders', items, selected: '#4827', action: 'Mark as shipped' };
      if (shop) return { payment: use('status/order-states', 'orderStates', '.payment'), progress: use('status/order-states', 'orderStates', '.progress'), title: 'Orders', items, selected: '#4827', action: 'Mark as shipped' };
      return {
        payment: { title: W.pay, states: [{ name: W.pending, tone: 'now' }, { name: W.paid, tone: 'done' }, { name: 'Failed', tone: 'bad', stopped: true }, { name: W.backed, tone: 'done', back: true }] },
        progress: { title: W.state, states: ['s1', 'hold', 's2', 's3', 's4', 's5'].map((key) => ({ name: W[key], tone: { s1: 'open', hold: daily ? 'bad' : 'open', s2: 'now', s3: daily ? 'done' : 'now', s5: daily ? 'open' : 'done' }[key] ?? 'done', ...(key === 'hold' && { stopped: true }), ...(key === 's5' && { back: true }), ...(daily && STATE[key] && { icon: sign(STATE[key]) }) })) },
        title: w`${'Many'}`, items, selected: '#4827', action: w`Mark as ${'low:s3'}`,
      };
    },
    viewer: () => ({
      title: W.doc, label: '#4823', me: 'Mira Okafor', other: { name: 'Carmen Duarte' },
      pages: [{ title: 'What it is about', blocks: [{ label: 'About', text: W.about }, { label: 'Price', text: W.fee }] }, { title: 'Prices', blocks: [{ items: [{ label: W.p5, value: 18 }, { label: W.p1, value: 51 }, { label: W.p2, value: 119.25 }] }], place: 'initials' }, { title: 'Signatures', blocks: [{ label: 'What you sign', text: 'You have read all pages and you agree with them.' }], place: 'name' }],
    }),
    board: () => ({
      title: w`${'Many'}`, stages: states.map((key) => ({ value: key, label: W[key] })),
      items: ROWS.flatMap(([no, amount, state, bits, pay, , age], index) => { const stage = state === 'hold' ? 's1' : state; return states.includes(stage) ? [{ value: String(no), label: W[`n${index}`], stage, amount, note: count(bits), wait: age.replace(' ago', ''), ...(pay === 'failed' && { blocked: w`${'pay'} failed` }) }] : []; }),
    }),
    calendar: () => ({
      kinds: [{ id: 'visit', label: W.evk }, { id: 'team', label: 'Team' }, { id: 'pay', label: W.evp }],
      defaultItems: [['ev1', 'visit', '15T10:00', '15T11:30'], ['ev2', 'visit', '17T09:00', '17T10:00'], ['ev5', 'team', '18T13:00', '18T15:00'], ['ev3', 'team', '19T09:00', '19T17:00'], ['ev4', 'visit', '22T11:00', '22T12:00'], ['evp', 'pay', '23T08:00', '23T08:30']].map(([key, kind, start, end]) => ({ id: key, label: W[key], kind, start: `2026-12-${start}`, end: `2026-12-${end}` })),
    }),
    map: () => ({
      title: w`${'Many'} by place`, note: 'Sat 19 Dec', labels: { count: code(`(n) => (n === 1 ? ${text(w`1 ${'one'}`)} : \`\${n} ${W.many}\`)`) },
      items: [[0, 30.27, -97.74], [2, 47.61, -122.33], [3, 41.88, -87.63], [4, 42.36, -71.06], [5, 45.52, -122.68], [6, 25.76, -80.19], [7, 37.34, -121.89], [9, 33.75, -84.39]].map(([index, lat, long]) => { const [no, amount, state, bits, pay, place] = ROWS[index]; return { id: `#${no}`, label: W[`n${index}`], value: amount, place, position: [lat, long], note: count(bits), state: pay === 'failed' ? { name: w`${'low:pay'} failed`, tone: 'bad' } : { name: w`${`low:${state}`}`, tone: { s1: 'open', s2: 'now', s3: 'now' }[state] ?? 'done' } }; }),
    }),
    chat: () => ({
      title: w`${'One'} #4827`, people: [{ id: 'mira', name: 'Mira Okafor' }, { id: 'dev', name: 'Dev Patel' }, { id: 'aiko', name: 'Aiko Tanaka' }], me: 'mira', client: 'aiko', now: '2026-12-19T14:06',
      defaultValue: [{ id: '1', by: 'aiko', to: 'client', at: '2026-12-19T13:40', text: W.ask2 }, { id: '2', by: 'mira', to: 'client', at: '2026-12-19T13:52', text: W.ans2 }, { id: '3', by: 'dev', to: 'team', at: '2026-12-19T14:04', text: W.ask1, asks: 'mira' }],
    }),
  });
  // The page of the settings asks twice: what to give back, and which way to go
  make['choice-2'] = () => ({
    title: w`${'Carry'}`,
    name: 'way',
    defaultValue: ['w1'],
    items: [['w3', '', 0], ['w1', '3–5 days', 12], ['w2', '1–2 days', 24]].map(([key, hint, price]) => ({ value: key, label: W[key], ...(hint && { hint }), price })),
  });
  return make[part]?.();
}

/** The industries by their short name, as the address of a dashboard has them. The first is the shop. */
export const readPacks = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** The sign of a page that nobody has drawn one for. */
export const signOf = () => sign(S.file);
