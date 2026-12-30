// What someone picks on the website besides the designs: the colours, light or dark, and how much colour the big areas carry.
// It ends in one file, look.css, that is read after parts/theme.css. The parts themselves stay as they are.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const folder = fileURLToPath(new URL('./look/', import.meta.url));

/** How strong the colour of the big areas is, as on the website's slider. "full" is how the parts come. */
export const AMOUNTS = ['white', 'quiet', 'soft', 'full'];

/** The ready pairs by their short name. Each is a file of its own, made by make-look.mjs. */
export const pairs = () => Object.fromEntries(readdirSync(folder).filter((name) => name.startsWith('colours-') && !['colours-steps.css', 'colours-pictures.css'].includes(name)).map((name) => [name.slice(8, -4), readFileSync(folder + name, 'utf8').match(/"(.+?)"/)[1]]));

const fileOf = (name) => readFileSync(`${folder}${name}.css`, 'utf8');

const curve = (one) => (one <= 0.04045 ? one / 12.92 : ((one + 0.055) / 1.055) ** 2.4), back = (one) => Math.round(255 * Math.min(1, Math.max(0, one <= 0.0031308 ? one * 12.92 : 1.055 * one ** (1 / 2.4) - 0.055)));
/** Lightness, strength and hue of a colour, as oklch counts them. */
export const toLch = (hex) => {
  const [r, g, b] = [1, 3, 5].map((at) => curve(parseInt(hex.slice(at, at + 2), 16) / 255));
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(x, y), Math.atan2(y, x)];
};
/** The same three as a hex. A strength that a screen cannot show is taken back, so the lightness stays. */
const toHex = (light, strength, hue) => {
  for (let c = strength; ; c -= 0.004) { // a strength that a screen cannot show is taken back
    const x = Math.max(0, c) * Math.cos(hue), y = Math.max(0, c) * Math.sin(hue), l = (light + 0.3963377774 * x + 0.2158037573 * y) ** 3, m = (light - 0.1055613458 * x - 0.0638541728 * y) ** 3, s = (light - 0.0894841775 * x - 1.291485548 * y) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (c <= 0 || rgb.every((one) => one >= -0.002 && one <= 1.002)) return `#${rgb.map((one) => back(one).toString(16).padStart(2, '0')).join('')}`;
  }
};
/** A yellow lies between 1.3 and 2 on the circle of hues. Its pale steps are lighter, or they look like mud, and only so strong as a screen can show. */
const strongest = (light, hue) => +toLch(toHex(light, 0.14, hue))[1].toFixed(3);
/** How strong a dark tone of this hue can be on a screen, as a share of its lightness. Without this limit the browser cuts it off, and petrol turns blue, ochre turns red. */
export const dim = (name, hex) => { const [, c, hue] = toLch(hex), share = toLch(toHex(0.42, 0.4, hue))[1] / 0.42; return share * 0.5 < c ? { [`${name}-dim`]: `${+share.toFixed(3)}` } : {}; };
export const yellow = (name, hex) => { const hue = toLch(hex)[2]; return hue > 1.3 && hue < 2 ? { [`${name}-yellow`]: '1', ...(name === 'c1' ? { 'c1-most': `${strongest(0.95, hue)}` } : { 'c2-most-white': `${strongest(0.95, hue)}`, 'c2-most-quiet': `${strongest(0.94, hue)}`, 'c2-most-soft': `${strongest(0.88, hue)}` }) } : {}; };

/* One colour of your own. The same steps the website takes from it: hue stays, lightness is fixed, strength has a limit. */
const step = (light, most) => `oklch(from var(--ui-brand) ${light} min(c, ${most}) h)`;
// What the everyday designs take
const steps = (...n) => `  --ui-accent: var(--ui-c1);\n  --ui-up: 0 10px 26px color-mix(in srgb, var(--ui-c1) 20%, transparent);\n  --ui-on-accent: var(--ui-on-c1);\n${['ice', 'mist', 'edge', 'hair'].map((name, at) => `  --ui-${name}: ${step(n[at * 2], n[at * 2 + 1])};\n`).join('')}`;
const own = (brand) => { const [light, most, hue] = toLch(brand), shown = (l) => +toLch(toHex(l, most, hue))[1].toFixed(4); // the strength a screen can show at this lightness
  return `/* Your own colour. All others follow from it, so change it here and everything follows. */
:root,
[data-theme='light'] {
  --ui-brand: ${brand};
  --ui-c1: oklch(from var(--ui-brand) min(l, 0.5) min(c, ${shown(Math.min(light, 0.5))}) h);
  --ui-c2: ${step(0.7, Math.min(0.16, shown(0.7)))};
  --ui-c3: ${step(0.87, 0.07)};
  --ui-c5: ${step(0.21, Math.min(0.09, shown(0.21)))};
  --ui-page: ${step(0.952, 0.008)};
  --ui-card-2: ${step(0.957, 0.01)};
${steps(0.87, 0.07, 0.965, 0.018, 0.62, 0.1, 0.85, 0.035)}${Object.entries({ ...yellow('c1', brand), ...yellow('c2', brand), ...dim('brand', brand), ...dim('c1', brand), ...dim('c2', brand) }).map(([name, value]) => `  --ui-${name}: ${value};\n`).join('')}}
[data-theme='dark'] {
  --ui-brand: ${brand};
  --ui-c1: oklch(from var(--ui-brand) clamp(0.5, l, 0.56) min(c, ${Math.min(0.24, shown(Math.min(0.56, Math.max(0.5, light))))}) h);
  --ui-c2: ${step(0.77, Math.min(0.12, shown(0.77)))};
  --ui-c5: ${step(0.5, Math.min(0.08, shown(0.5)))};
  --ui-button: ${step(0.946, 0.013)};
  --ui-page: ${step(0.175, 0.02)};
  --ui-card: ${step(0.22, 0.035)};
  --ui-card-2: ${step(0.285, 0.055)};
${steps(0.38, 0.09, 0.28, 0.055, 0.6, 0.09, 0.38, 0.06)}}
`; };

/* The pictures of the example hold fixed blues: a mug, a hill, the coat of a person. Each keeps its lightness and takes the hue of the colours, as on the website. */
export const isBlue = (hex) => { const [l, c, h] = toLch(hex), turn = h * 180 / Math.PI; return (c > 0.04 || (l > 0.9 && c > 0.012)) && turn > -112 && turn < -78; };
/** The one colour that leads: your own, or the one a pair is named after. */
export const brandOf = (colours) => (!colours ? '' : colours.startsWith('#') ? colours : fileOf(`colours-${colours}`).match(/--ui-brand: (#\w{6})/)[1]);
export const recoloured = (text, colours) => {
  if (!colours) return text;
  const [, most, hue] = toLch(brandOf(colours));
  return text.replace(/(#|%23)([0-9a-f]{6})\b/gi, (whole, sign, code) => { if (!isBlue(`#${code}`)) return whole; const [l, c] = toLch(`#${code}`); return sign + toHex(l, Math.min(c, most), hue).slice(1); }); // %23 is a # inside a picture written as an address
};

/** The rules of a text, one by one, each with the notes above it. */
export function rulesOf(text) {
  const out = [];
  let from = 0, depth = 0;
  for (const { 0: sign, index } of text.matchAll(/\/\*[^]*?\*\/|[{}]/g)) {
    if (sign === '{') depth++;
    if (sign === '}' && --depth === 0) out.push(`${text.slice(from, index + 1).trimStart()}\n`), from = index + 1;
  }
  return out;
}

/** The text of look.css. Nothing when all of it is as the parts come. `more` holds what some designs bring along: each rule with the file it belongs in and how many rules stand before it. */
export function lookCss({ colours, amount = 'full' }, more = []) {
  const added = {};
  for (const text of more) for (const [, name, at, rule] of text.matchAll(/\/\* ([\w-]+) (\d+) \*\/\n([^]*?)(?=\/\* [\w-]+ \d+ \*\/\n|$(?![^]))/g)) (((added[name] ??= {})[at] ??= new Set()).add(rule));
  const file = (name) => {
    if (!added[name]) return fileOf(name);
    const rules = rulesOf(fileOf(name));
    return Array.from({ length: rules.length + 1 }, (_, at) => [...(added[name][at] ?? [])].filter((one) => !rules.includes(one)).join('') + (rules[at] ?? '')).join('');
  };
  const blocks = [];
  if (colours) blocks.push(colours.startsWith('#') ? `${own(colours)}\n${file('own')}` : `${file(`colours-${colours}`)}\n${file('colours-steps')}`, file('everyday'), file('colours-pictures'));
  else blocks.push(file('plain'));
  blocks.push(file('all'));
  if (amount !== 'full') blocks.push(file(`amount-${amount}`));
  return blocks.join('\n');
}
