#!/usr/bin/env node
// tells-check.mjs — counts the symptoms of the generated look (references/ai-tells.md) on a rendered page.
// It counts; a human judges. One flag may be a choice, a cluster is the fingerprint.
//
// See --help for modes, viewports and exit codes.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { resolveTarget, loadPlaywright, launch } from './lib.mjs';

const HELP = `usage: node tells-check.mjs <dir|file|url> [--mode site|app] [--width 1440] [--height 900]
                      [--mobile] [--viewports 1440x900,390x844] [--json out.json] [--allow a,b] [--strict]

Default: site mode, one 1440x900 viewport. --mobile adds 390x844. --viewports replaces the base size.
App mode accepts cohesive type, compact scales, shared radii and short working descriptions.
Strict exits 1 for 3+ distinct tells in one region of one viewport, or for a hard finding.
Exit 2 means the render or a prerequisite could not be verified.`;

function readOptions(argv) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    mode: { type: 'string', default: 'site' }, width: { type: 'string' }, height: { type: 'string' },
    viewports: { type: 'string' }, mobile: { type: 'boolean' }, strict: { type: 'boolean' },
    allow: { type: 'string' }, json: { type: 'string' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) return { help: true };
  if (positionals.length !== 1) throw new Error('Expected exactly one folder, HTML file or URL.');
  if (!['site', 'app'].includes(values.mode)) throw new Error('--mode must be site or app.');
  if (values.viewports !== undefined && (values.width !== undefined || values.height !== undefined)) {
    throw new Error('Use --viewports or --width/--height, not both.');
  }
  const sizes = (values.viewports ?? `${values.width ?? 1440}x${values.height ?? 900}`).split(',').map((s) => s.trim());
  if (values.mobile) sizes.push('390x844');
  const viewports = new Map();
  for (const size of sizes) {
    const [, w, h] = /^(\d+)x(\d+)$/i.exec(size) || [];
    const width = Number(w), height = Number(h);
    if (![width, height].every((n) => Number.isSafeInteger(n) && n > 0)) {
      throw new Error(`Invalid viewport "${size}"; expected positive dimensions such as 1440x900.`);
    }
    viewports.set(`${width}x${height}`, { width, height });
  }
  return { ...values, target: positionals[0], viewports: [...viewports.values()],
    allow: (values.allow || '').split(',').map((s) => s.trim()).filter(Boolean) };
}

const IDS = ['sandwich-above', 'sandwich-below', 'numbered', 'centred', 'fonts', 'scale', 'uniform-sections', 'equal-cards',
  'card-nesting', 'gradient-text', 'purple-gradient', 'glass', 'glow', 'radius', 'gpu', 'hover-scale', 'fade-up',
  'bento-sprawl', 'fake-metrics', 'dark-low-contrast', 'iconless-equal-cards'];
const CLUSTER_SIZE = 3;

// ---------------------------------------------------------------------------------------------------------------
// Everything below runs inside the page.
// ---------------------------------------------------------------------------------------------------------------
async function measure({ vw, vh, mode }) {
  const out = {};
  const regionIds = new Map();
  function regionOf(el) {
    const landmark = 'section,article,header,footer,nav,aside,[data-region],[role=region]';
    let region;
    for (let node = el; node && !node.matches('main,[role=main],body,html'); node = node.parentElement) {
      if (node.matches(landmark)) region = node;
    }
    if (!region) return 'page';
    if (!regionIds.has(region)) regionIds.set(region, `${sel(region)} [${regionIds.size + 1}]`);
    return regionIds.get(region);
  }
  const ex = (el, text, extra) => ({ text: String(text ?? el?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 70), selector: el ? sel(el) : '', ...(extra ? { note: extra } : {}) });
  const regionsOf = (elements) => [...new Set(elements.map(regionOf))];
  const sel = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    const cls = [...el.classList].slice(0, 2);
    if (cls.length) s += '.' + cls.join('.');
    return s;
  };
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.visibility !== 'collapse';
  };
  const cs = (el, pseudo) => getComputedStyle(el, pseudo);
  const px = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const rootFs = px(cs(document.documentElement).fontSize) || 16;
  const CJK = /[぀-ヿ㐀-鿿가-힯]/;
  const ownText = (el) => { let t = ''; for (const n of el.childNodes) if (n.nodeType === 3) t += n.nodeValue; return t.replace(/\s+/g, ' ').trim(); };
  const all = [...document.body.querySelectorAll('*')].filter((e) => !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HEAD|META|LINK)$/.test(e.tagName));
  const visAll = all.filter(vis);
  function finding(hits, summary, examples, flag = hits.length > 0) {
    return { flag, count: hits.length, summary, regions: regionsOf(hits), examples: examples.slice(0, 5) };
  }
  function isSurface(el, parent) {
    const c = cs(el);
    const differentFill = toRGBA(c.backgroundColor)[3] > 0.02 && c.backgroundColor !== cs(parent).backgroundColor;
    return differentFill || (px(c.borderTopWidth) > 0 && toRGBA(c.borderTopColor)[3] > 0.05) || c.boxShadow !== 'none';
  }
  function cardGroups() {
    const groups = [];
    for (const parent of visAll) {
      if (parent.childElementCount < 3 || parent.closest('nav,table,[role=grid],[role=listbox]')) continue;
      const cards = [...parent.children].map((el) => ({ el, rect: el.getBoundingClientRect() })).filter(({ el, rect }) => {
        return rect.width >= 80 && rect.height >= 55 && vis(el) && isSurface(el, parent) &&
          el.querySelector('h1,h2,h3,h4,h5,h6,[role=heading],dt,strong') && el.textContent.trim().length >= 12;
      });
      if (cards.length >= 3) groups.push({ parent, cards });
    }
    return groups;
  }
  function matchingCardSize({ rect: a }, { rect: b }) {
    return Math.abs(a.width - b.width) <= 0.06 * a.width && Math.abs(a.height - b.height) <= 0.12 * a.height;
  }
  function bentoSprawl(groups) {
    const hits = groups.filter(({ parent, cards }) => {
      if (cards.length < 5 || !cs(parent).display.includes('grid')) return false;
      const left = cards[0].rect.left;
      if (!cards.some(({ rect }) => Math.abs(rect.left - left) > 8)) return false;
      const areas = cards.map(({ rect }) => rect.width * rect.height);
      return Math.max(...areas) < 0.36 * areas.reduce((sum, area) => sum + area, 0);
    });
    return finding(hits.map((g) => g.parent), `${hits.length} multi-column grids of 5+ tiles with no dominant surface`,
      hits.map(({ parent, cards }) => ex(parent, null, `${cards.length} tiles`)));
  }
  function iconlessEqualCards(groups) {
    const hits = [];
    for (const { parent, cards } of groups) {
      const plain = cards.filter(({ el }) => ![...el.querySelectorAll('svg,img,canvas,video,[role=img],[data-icon],i')].some(vis));
      const same = plain.find((card) => plain.filter((other) => matchingCardSize(card, other)).length >= 3);
      if (same) hits.push({ parent, count: plain.filter((other) => matchingCardSize(same, other)).length });
    }
    return finding(hits.map((g) => g.parent), `${hits.length} groups of 3+ same-size cards without visual cues`,
      hits.map(({ parent, count }) => ex(parent, null, `${count} iconless cards`)));
  }
  function fakeMetrics() {
    const pattern = /(?:^|[^\d.,])(?:99[.,]9{1,3}\s*%|(?:10[,.\s]?000|10\s*k)\s*\+)(?![\d%])/i;
    const source = 'cite,[data-source]:not([data-source=""]),a[rel~="citation"]';
    const sourceText = /(?:\bsource\s*[:：]|\baccording to\b|資料來源\s*[:：])/i;
    function hasSource(el) {
      return Boolean(el?.matches(source) || el?.querySelector(source) || sourceText.test(el?.innerText || ''));
    }
    function hasNearbySource(el) {
      for (let scope = el, depth = 0; scope && depth < 4 && !scope.matches('main,body'); scope = scope.parentElement, depth++) {
        const notes = (scope.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
        const next = scope.nextElementSibling;
        if (hasSource(scope) || notes.some((id) => hasSource(document.getElementById(id))) ||
            (next?.matches('small,p,figcaption,footer,cite,[data-source]') && hasSource(next))) return true;
      }
      return false;
    }
    const hits = visAll.filter((el) => {
      const text = ownText(el);
      if (text.length > 100 || !pattern.test(text) || el.closest('code,pre,table,[role=grid],input,select')) return false;
      if (hasNearbySource(el)) return false;
      const context = el.parentElement.innerText || '';
      return !(mode === 'app' && context.length < 180 &&
        /(?:\b(?:last|past)\s+\d+\s*(?:h(?:ours?)?|d(?:ays?)?|w(?:eeks?)?)\b|\btoday\b|\bsince\b|\bas\s+of\b)/i.test(context));
    });
    return finding(hits, `${hits.length} stock-looking metric claims without a nearby source; verify provenance`, hits.map((el) => ex(el, ownText(el))));
  }
  function darkLowContrast() {
    const luminance = (rgb) => rgb.slice(0, 3).map((value) => {
      const c = value / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }).reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
    const over = (fg, bg) => bg.map((c, i) => fg[i] * fg[3] + c * (1 - fg[3]));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const paint = canvas.getContext('2d', { willReadFrequently: true });
    const colors = new Map();
    function rgba(value) {
      if (!colors.has(value)) {
        paint.clearRect(0, 0, 1, 1);
        paint.fillStyle = value;
        paint.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
        colors.set(value, [r, g, b, a / 255]);
      }
      return colors.get(value);
    }
    function solidGround(el) {
      const layers = [];
      for (let a = el; a; a = a.parentElement) {
        const style = cs(a);
        if (style.backgroundImage !== 'none' || style.mixBlendMode !== 'normal' || Number(style.opacity) !== 1) return null;
        const color = rgba(style.backgroundColor);
        if (color[3] === 1) return layers.reverse().reduce((bg, fg) => over(fg, bg), color.slice(0, 3));
        if (color[3] > 0) layers.push(color);
      }
      return null;
    }
    const hits = [];
    for (const el of [document.body, ...visAll]) {
      const text = ownText(el);
      if (!text || !/[\p{L}\p{N}]/u.test(text) || el.closest('[disabled],[aria-disabled=true],[inert],[aria-hidden=true],option,svg') ||
          !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const ground = solidGround(el);
      if (!ground) continue;
      const bg = luminance(ground);
      if (bg > 0.15) continue;
      const style = cs(el);
      const fg = luminance(over(rgba(style.color), ground));
      const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      const large = px(style.fontSize) >= 24 || (px(style.fontSize) >= 18.66 && Number(style.fontWeight) >= 700);
      const minimum = large ? 3 : 4.5;
      if (ratio < minimum) hits.push({ el, text, ratio, minimum });
    }
    return { ...finding(hits.map((h) => h.el), `${hits.length} text elements below AA contrast on a solid dark ground`,
      hits.map(({ el, text, ratio, minimum }) => ex(el, text, `${ratio.toFixed(2)}:1 < ${minimum}:1`))), hard: true };
  }

  // ---- colour parsing -------------------------------------------------------------------------------------
  const lin2s = (c) => { c = Math.max(0, Math.min(1, c)); return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; };
  const oklab2rgb = (L, a, b) => {
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b, m_ = L - 0.1055613458 * a - 0.0638541728 * b, s_ = L - 0.0894841775 * a - 1.2914855480 * b;
    const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
    return [lin2s(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) * 255, lin2s(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) * 255, lin2s(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s) * 255];
  };
  const nums = (s) => (s.match(/-?\d*\.?\d+(?:e-?\d+)?%?/gi) || []).map((x) => (x.endsWith('%') ? parseFloat(x) / 100 : parseFloat(x)));
  const hsl2rgb = (h, s, l) => { h = ((h % 360) + 360) % 360 / 360; const f = (n) => { const k = (n + h * 12) % 12; return (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255; }; return [f(0), f(8), f(4)]; };
  const toRGBA = (str) => {
    str = String(str || '').trim().toLowerCase();
    if (!str || str === 'transparent' || str === 'none' || str === 'currentcolor') return [0, 0, 0, 0];
    let m;
    if ((m = /^#([0-9a-f]{3,8})$/.exec(str))) {
      let h = m[1]; if (h.length <= 4) h = [...h].map((c) => c + c).join('');
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
    }
    const body = str.replace(/^[a-z-]+\(/, '').replace(/\)$/, '');
    const parts = body.split(/\s*\/\s*/); const alpha = parts[1] !== undefined ? nums(parts[1])[0] : undefined;
    if (str.startsWith('rgb')) { const n = body.replace(/\s*\/\s*/, ',').split(/[\s,]+/).filter(Boolean).map((x) => (x.endsWith('%') ? parseFloat(x) * 2.55 : parseFloat(x))); return [n[0], n[1], n[2], n[3] !== undefined ? (body.includes('%') && n[3] > 1 ? n[3] / 255 : n[3]) : 1]; }
    if (str.startsWith('hsl')) { const n = nums(parts[0].replace(/deg/, '')); const rgb = hsl2rgb(n[0], n[1] > 1 ? n[1] / 100 : n[1], n[2] > 1 ? n[2] / 100 : n[2]); return [...rgb, alpha ?? n[3] ?? 1]; }
    if (str.startsWith('oklch')) { const n = nums(parts[0].replace(/deg/, '')); const h = (n[2] * Math.PI) / 180; return [...oklab2rgb(n[0], n[1] * Math.cos(h), n[1] * Math.sin(h)), alpha ?? 1]; }
    if (str.startsWith('oklab')) { const n = nums(parts[0]); return [...oklab2rgb(n[0], n[1], n[2]), alpha ?? 1]; }
    if (str.startsWith('color(')) { const n = nums(parts[0]); return [n[0] * 255, n[1] * 255, n[2] * 255, alpha ?? 1]; }
    return [0, 0, 0, 0];
  };
  const hueOf = ([r, g, b]) => {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return { h: 0, chroma: 0, l: mx };
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    return { h, chroma: d, l: (mx + mn) / 2 };
  };
  const COLOR_RE = /(rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|color\([^)]*\)|#[0-9a-f]{8}\b|#[0-9a-f]{6}\b|#[0-9a-f]{3,4}\b)/gi;

  const groups = cardGroups();
  for (const [id, probe] of [
    ['bento-sprawl', () => bentoSprawl(groups)], ['fake-metrics', fakeMetrics],
    ['dark-low-contrast', darkLowContrast], ['iconless-equal-cards', () => iconlessEqualCards(groups)],
  ]) {
    try { out[id] = probe(); } catch (error) { out[id] = { error: String(error) }; }
  }

  // ---- headings -------------------------------------------------------------------------------------------
  const headings = [...document.querySelectorAll('h1,h2,h3,[role="heading"]')].filter((h) => vis(h) && (h.textContent || '').trim());
  out.headings = headings.length;
  const prevVisible = (el) => { let p = el.previousElementSibling; while (p && !vis(p)) p = p.previousElementSibling; return p; };
  const nextVisible = (el) => { let p = el.nextElementSibling; while (p && !vis(p)) p = p.nextElementSibling; return p; };
  const MONO = /mono|courier|consolas|menlo|sf mono|jetbrains|plex mono|fira code|space mono|dm mono|ui-monospace/i;

  // sandwich-above ------------------------------------------------------------------------------------------
  try {
    const hits = [];
    for (const h of headings) {
      let c = prevVisible(h);
      if (!c) {
        const par = h.parentElement;
        if (par && par !== document.body && par.children.length <= 4 && !/^(SECTION|MAIN|ARTICLE)$/.test(par.tagName)) c = prevVisible(par);
      }
      if (!c || c === h || c.contains(h) || h.contains(c) || /^H[1-6]$/.test(c.tagName) || c.closest('nav')) continue;
      if (c.querySelector('h1,h2,h3,h4,p,img,video,canvas,picture')) continue;
      const text = (c.innerText || c.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text || text.length > 40) continue;
      const hfs = px(cs(h).fontSize);
      const probes = [c, ...[...c.querySelectorAll('*')].slice(0, 3)];
      const base = cs(c);
      const fs = px(base.fontSize);
      if (fs > Math.max(14, rootFs * 0.9) || fs >= hfs) continue;
      const why = [];
      for (const p of probes) {
        const s = cs(p), f = px(s.fontSize) || fs;
        if (s.textTransform === 'uppercase' && !why.includes('uppercase')) why.push('uppercase');
        const ls = px(s.letterSpacing); if (ls > 0.04 * f && !why.includes('tracked')) why.push('tracked');
        if (MONO.test(s.fontFamily) && !why.includes('mono')) why.push('mono');
      }
      if (/[A-Z]{3,}/.test(text) && text === text.toUpperCase() && !why.includes('caps')) why.push('caps');
      const r = c.getBoundingClientRect(), bg = toRGBA(base.backgroundColor), bw = px(base.borderTopWidth);
      if ((bg[3] > 0.02 || bw > 0) && px(base.borderTopLeftRadius) >= Math.min(r.height / 2 * 0.8, 999) && !why.includes('pill')) why.push('pill');
      if (CJK.test(h.textContent) && !CJK.test(text) && /^[A-Za-z0-9 &·\/\-–—.,:'+]+$/.test(text) && /[A-Za-z]{2}/.test(text)) why.push('latin-over-cjk');
      if (why.length) hits.push({ el: c, h, why });
    }
    const share = headings.length ? hits.length / headings.length : 0;
    out['sandwich-above'] = { flag: hits.length >= 2 || share > 0.3, count: hits.length, total: headings.length, regions: regionsOf(hits.map((x) => x.h)), summary: `${hits.length} of ${headings.length} headings carry a label above them (${Math.round(share * 100)} %)`, examples: hits.slice(0, 5).map((x) => ex(x.el, null, x.why.join('+') + ' above ' + sel(x.h))) };
  } catch (e) { out['sandwich-above'] = { error: String(e) }; }

  // numbered -------------------------------------------------------------------------------------------------
  try {
    const NUM = /^\[?0\d\]?(?!\d)|^\[?\d{1,2}\]?\s*[\/·—–]/;
    const hits = [];
    for (const h of headings) {
      let c = prevVisible(h);
      if (!c) { const par = h.parentElement; if (par && par !== document.body && par.children.length <= 4 && !/^(SECTION|MAIN|ARTICLE)$/.test(par.tagName)) c = prevVisible(par); }
      if (!c || c.closest('nav') || /^H[1-6]$/.test(c.tagName)) continue;
      const text = (c.innerText || c.textContent || '').replace(/\s+/g, ' ').trim();
      if (text && text.length <= 40 && NUM.test(text) && px(cs(c).fontSize) <= 18) hits.push({ el: c, h });
    }
    out.numbered = { flag: hits.length >= 2, count: hits.length, total: headings.length, regions: regionsOf(hits.map((x) => x.h)), summary: `${hits.length} numbered labels before headings`, examples: hits.slice(0, 5).map((x) => ex(x.el, null, 'before ' + sel(x.h))) };
  } catch (e) { out.numbered = { error: String(e) }; }

  // sandwich-below -------------------------------------------------------------------------------------------
  try {
    const hs = headings.filter((h) => /^H[23]$/.test(h.tagName) || ['2', '3'].includes(h.getAttribute('aria-level')));
    const hits = [];
    for (const h of hs) {
      const n = nextVisible(h);
      if (!n || !/^(P|DIV|SPAN)$/.test(n.tagName) || n.children.length > 0 && n.tagName !== 'P') continue;
      const text = (n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length >= 8 && text.length <= 160 && !/^H[1-6]$/.test(n.tagName)) hits.push({ el: n, h, text });
    }
    const share = hs.length ? hits.length / hs.length : 0;
    out['sandwich-below'] = { flag: hits.length >= 3 && share >= 0.6, count: hits.length, total: hs.length, regions: regionsOf(hits.map((x) => x.h)), summary: `${hits.length} of ${hs.length} h2/h3 headings are followed by one short paragraph (${Math.round(share * 100)} %); judge by hand whether each restates its heading`, examples: hits.slice(0, 5).map((x) => ex(x.el, x.h.textContent.trim().slice(0, 28) + '  ->  ' + x.text.slice(0, 40))) };
  } catch (e) { out['sandwich-below'] = { error: String(e) }; }

  // centred --------------------------------------------------------------------------------------------------
  try {
    const els = [...document.querySelectorAll('h1,h2,h3,p,[role="heading"]')].filter((e) => vis(e) && (e.textContent || '').trim().length > 10);
    const c = els.filter((e) => cs(e).textAlign === 'center');
    const share = els.length ? c.length / els.length : 0;
    out.centred = { flag: els.length >= 6 && share > 0.6, count: c.length, total: els.length, regions: regionsOf(c), summary: `${c.length} of ${els.length} headings and paragraphs are centred (${Math.round(share * 100)} %)`, examples: c.slice(0, 5).map((e) => ex(e)) };
  } catch (e) { out.centred = { error: String(e) }; }

  // fonts ----------------------------------------------------------------------------------------------------
  try {
    const first = (s) => (s.split(',')[0] || '').replace(/["']/g, '').trim().toLowerCase();
    const chars = new Map(); let total = 0;
    const dispCount = new Map(); const bodyChars = new Map();
    for (const e of visAll) {
      const t = ownText(e); if (!t) continue;
      const fam = first(cs(e).fontFamily); if (!fam) continue;
      chars.set(fam, (chars.get(fam) || 0) + t.length); total += t.length;
      if (e.closest('h1,h2,h3,[role="heading"]')) dispCount.set(fam, (dispCount.get(fam) || 0) + 1);
      else bodyChars.set(fam, (bodyChars.get(fam) || 0) + t.length);
    }
    const ICON = /icon|awesome|symbols|glyph/;
    const distinct = [...chars].filter(([f, n]) => !ICON.test(f) && total && n / total >= 0.03).map(([f]) => f);
    const top = (m) => [...m].sort((a, b) => b[1] - a[1])[0]?.[0];
    const display = top(dispCount) || top(chars), body = top(bodyChars) || top(chars);
    const DEF = [[/^inter(\s|$)/, 'Inter'], [/^roboto(\s|$)/, 'Roboto'], [/^arial(\s|$)/, 'Arial'], [/^space grotesk/, 'Space Grotesk'], [/^geist/, 'Geist'], [/^instrument serif/, 'Instrument Serif'], [/^fraunces/, 'Fraunces'], [/^plus jakarta sans/, 'Plus Jakarta Sans'], [/^poppins/, 'Poppins']];
    const SYS = /^(system-ui|ui-sans-serif|-apple-system|blinkmacsystemfont|segoe ui|sans-serif|ui-serif|serif)$/;
    const named = (f) => DEF.find(([re]) => re.test(f))?.[1];
    const found = new Set();
    for (const f of new Set([...distinct, display, body].filter(Boolean))) { const n = named(f); if (n) found.add(n); }
    if (display && SYS.test(display)) found.add('system-ui stack as display');
    const one = distinct.length === 1;
    out.fonts = { flag: one || found.size > 0, count: distinct.length, summary: `${distinct.length} families in use (display: ${display || '?'}, body: ${body || '?'})${one ? '; one family serves everything' : ''}${found.size ? '; default list: ' + [...found].join(', ') : ''}`, examples: distinct.slice(0, 5).map((f) => ({ text: f, selector: `${Math.round(((chars.get(f) || 0) / total) * 100)} % of characters` })) };
  } catch (e) { out.fonts = { error: String(e) }; }

  // scale ----------------------------------------------------------------------------------------------------
  try {
    let maxFs = 0, maxEl = null; const bodySizes = [];
    for (const e of visAll) {
      const t = ownText(e); if (!t) continue;
      const f = px(cs(e).fontSize);
      if (f > maxFs) { maxFs = f; maxEl = e; }
      if (!e.closest('h1,h2,h3,h4,h5,h6,[role="heading"]') && t.length >= 20) bodySizes.push([f, t.length]);
    }
    let body = px(cs(document.body).fontSize) || 16;
    if (bodySizes.length) { const sorted = bodySizes.sort((a, b) => a[0] - b[0]); const half = sorted.reduce((a, b) => a + b[1], 0) / 2; let acc = 0; for (const [f, n] of sorted) { acc += n; if (acc >= half) { body = f; break; } } }
    const ratio = body ? maxFs / body : 0;
    out.scale = { flag: ratio < 4, count: Math.round(ratio * 10) / 10, summary: `largest type ${Math.round(maxFs)} px over body ${Math.round(body)} px = ${ratio.toFixed(1)} : 1 (no extreme below 4 : 1)`, examples: maxEl ? [ex(maxEl, null, Math.round(maxFs) + ' px')] : [] };
  } catch (e) { out.scale = { error: String(e) }; }

  // uniform-sections -----------------------------------------------------------------------------------------
  try {
    let secs = [...document.querySelectorAll('section')].filter((s) => vis(s) && !s.parentElement.closest('section'));
    if (secs.length < 4) { const main = document.querySelector('main') || document.body; secs = [...main.children].filter((s) => vis(s) && s.getBoundingClientRect().height > 80); }
    const rows = secs.map((s) => { const c = cs(s); return { el: s, pt: Math.round(px(c.paddingTop)), pb: Math.round(px(c.paddingBottom)), h: s.getBoundingClientRect().height }; });
    const groups = new Map(); for (const r of rows) { const k = r.pt + '/' + r.pb; (groups.get(k) || groups.set(k, []).get(k)).push(r); }
    let best = [];
    for (const g of groups.values()) {
      const hs = g.map((r) => r.h).sort((a, b) => a - b); const med = hs[Math.floor(hs.length / 2)];
      const near = g.filter((r) => Math.abs(r.h - med) <= 0.15 * Math.max(r.h, med));
      if (near.length > best.length) best = near;
    }
    out['uniform-sections'] = { flag: best.length >= 4, count: best.length, total: rows.length, summary: `${best.length} of ${rows.length} top-level sections share the same padding and a height within 15 %`, examples: best.slice(0, 5).map((r) => ex(r.el, null, `padding ${r.pt}/${r.pb}, height ${Math.round(r.h)}`)) };
  } catch (e) { out['uniform-sections'] = { error: String(e) }; }

  // equal-cards ----------------------------------------------------------------------------------------------
  try {
    const found = [];
    const iconFirst = (k) => {
      const ic = k.querySelector('svg,img'); if (!ic) return false;
      const r = ic.getBoundingClientRect(), kr = k.getBoundingClientRect();
      return r.width >= 8 && r.width <= 64 && r.height <= 64 && r.top - kr.top < Math.max(kr.height * 0.4, 80);
    };
    for (const p of visAll) {
      if (p.children.length < 3 || p.children.length > 12) continue;
      if (found.some((f) => f.el.contains(p) || p.contains(f.el))) continue;
      const kids = [...p.children].filter(vis).filter(iconFirst);
      if (kids.length < 3) continue;
      const r0 = kids[0].getBoundingClientRect();
      const same = kids.filter((k) => { const r = k.getBoundingClientRect(); return Math.abs(r.width - r0.width) <= 0.06 * r0.width && Math.abs(r.height - r0.height) <= 0.12 * r0.height; });
      if (same.length >= 3) found.push({ el: p, n: same.length });
    }
    out['equal-cards'] = { flag: found.length > 0, count: found.length, regions: regionsOf(found.map((f) => f.el)), summary: `${found.length} groups of 3 or more equal boxes, each opening on a small icon`, examples: found.slice(0, 5).map((f) => ex(f.el, null, f.n + ' cards')) };
  } catch (e) { out['equal-cards'] = { error: String(e) }; }

  // card-nesting ---------------------------------------------------------------------------------------------
  try {
    const boxed = new WeakMap();
    const isBox = (e) => {
      if (boxed.has(e)) return boxed.get(e);
      const c = cs(e); const r = e.getBoundingClientRect();
      const bw = px(c.borderTopWidth), bc = toRGBA(c.borderTopColor), bg = toRGBA(c.backgroundColor);
      const border = bw > 0 && bc[3] > 0.05 && c.borderTopStyle !== 'none';
      const v = px(c.borderTopLeftRadius) >= 6 && r.width > 60 && r.height > 40 && (border || (c.boxShadow && c.boxShadow !== 'none') || (bg[3] > 0.05 && border));
      boxed.set(e, !!v); return !!v;
    };
    const hits = [];
    for (const e of visAll) { if (!isBox(e)) continue; let a = e.parentElement; while (a && a !== document.body) { if (isBox(a)) { hits.push({ el: e, outer: a }); break; } a = a.parentElement; } }
    out['card-nesting'] = { flag: hits.length >= 2, count: hits.length, regions: regionsOf(hits.map((x) => x.el)), summary: `${hits.length} bordered or shadowed rounded boxes sit inside another`, examples: hits.slice(0, 5).map((x) => ex(x.el, null, 'inside ' + sel(x.outer))) };
  } catch (e) { out['card-nesting'] = { error: String(e) }; }

  // gradients ------------------------------------------------------------------------------------------------
  try {
    const gt = [], pg = [];
    for (const e of visAll) {
      const c = cs(e); const bi = c.backgroundImage;
      if (!bi || !/gradient\(/.test(bi)) continue;
      const clip = c.webkitBackgroundClip || c.backgroundClip;
      if (clip === 'text' && ownText(e)) gt.push(e);
      if (/(linear|radial)-gradient/.test(bi)) {
        const purple = (bi.match(COLOR_RE) || []).some((s) => { const rgba = toRGBA(s); if (rgba[3] < 0.05) return false; const { h, chroma, l } = hueOf(rgba); return h >= 240 && h <= 290 && chroma >= 0.2 && l > 0.12 && l < 0.9; });
        if (purple) pg.push(e);
      }
    }
    out['gradient-text'] = finding(gt, `${gt.length} elements with gradient-filled text`, gt.map((e) => ex(e)));
    out['purple-gradient'] = finding(pg, `${pg.length} elements with a gradient through hues 240-290 deg`, pg.map((e) => ex(e, null, cs(e).backgroundImage.slice(0, 60))));
  } catch (e) { out['gradient-text'] = { error: String(e) }; out['purple-gradient'] = { error: String(e) }; }

  // glass ----------------------------------------------------------------------------------------------------
  try {
    const g = visAll.filter((e) => { const c = cs(e); const b = c.backdropFilter || c.webkitBackdropFilter; return b && b !== 'none'; });
    out.glass = finding(g, `${g.length} elements use backdrop-filter (one is a choice, several is a style)`, g.map((e) => ex(e, null, (cs(e).backdropFilter || '').slice(0, 30))), g.length >= 2);
  } catch (e) { out.glass = { error: String(e) }; }

  // glow -----------------------------------------------------------------------------------------------------
  try {
    const hits = [];
    const splitTop = (s) => { const o = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { o.push(cur); cur = ''; } else cur += ch; } if (cur.trim()) o.push(cur); return o; };
    for (const e of visAll) {
      const sh = cs(e).boxShadow; if (!sh || sh === 'none') continue;
      for (const part of splitTop(sh)) {
        const col = (part.match(COLOR_RE) || [])[0]; if (!col) continue;
        const rgba = toRGBA(col); const rest = part.replace(col, '').replace('inset', '');
        const n = (rest.match(/-?\d*\.?\d+px/g) || []).map(px);
        const blur = n[2] ?? 0;
        if (blur >= 40 && rgba[3] > 0.05 && hueOf(rgba).chroma > 0.25) { hits.push({ e, blur }); break; }
      }
    }
    out.glow = finding(hits.map((x) => x.e), `${hits.length} elements with a coloured box-shadow of 40 px blur or more`, hits.map((x) => ex(x.e, null, `blur ${x.blur} px`)), hits.length >= 2);
  } catch (e) { out.glow = { error: String(e) }; }

  // radius ---------------------------------------------------------------------------------------------------
  try {
    const counts = new Map(); let total = 0;
    for (const e of visAll) {
      const c = cs(e); const rad = px(c.borderTopLeftRadius); if (rad <= 0) continue;
      const r = e.getBoundingClientRect(); if (r.width < 24 || r.height < 24) continue;
      const bg = toRGBA(c.backgroundColor); if (!(bg[3] > 0.02 || px(c.borderTopWidth) > 0 || (c.boxShadow && c.boxShadow !== 'none'))) continue;
      const key = rad >= Math.min(r.width, r.height) / 2 - 1 ? 'full' : Math.round(rad) + 'px';
      counts.set(key, (counts.get(key) || 0) + 1); total++;
    }
    const [k, n] = [...counts].sort((a, b) => b[1] - a[1])[0] || ['', 0];
    const share = total ? n / total : 0;
    out.radius = { flag: total >= 6 && share > 0.8, count: n, total, summary: total ? `${Math.round(share * 100)} % of ${total} rounded boxes use one radius (${k})` : 'no rounded boxes', examples: [...counts].slice(0, 5).map(([key, c]) => ({ text: key, selector: c + ' boxes' })) };
  } catch (e) { out.radius = { error: String(e) }; }

  // gpu ------------------------------------------------------------------------------------------------------
  try {
    const va = vw * vh; let sum = 0; const hits = [];
    for (const e of visAll) {
      const c = cs(e); const why = [];
      const b = c.backdropFilter || c.webkitBackdropFilter; if (b && b !== 'none') why.push('backdrop-filter');
      if (c.mixBlendMode && c.mixBlendMode !== 'normal') why.push('mix-blend-' + c.mixBlendMode);
      const bl = /blur\(\s*([\d.]+)px/.exec(c.filter || ''); if (bl && parseFloat(bl[1]) >= 20) why.push('blur ' + bl[1] + 'px');
      if (!why.length) continue;
      const r = e.getBoundingClientRect(); const area = r.width * r.height / va;
      sum += area; hits.push({ e, why, area });
    }
    const big = hits.filter((h) => h.area >= 0.4).length;
    hits.sort((a, b) => b.area - a.area);
    out.gpu = finding(hits.map((h) => h.e), `${hits.length} elements with backdrop-filter, blend modes or large blur, ${sum.toFixed(2)} viewports of painted area (${big} larger than 40 % of the viewport); costs frames on ordinary hardware`, hits.map((h) => ex(h.e, null, h.why.join('+') + ', ' + h.area.toFixed(2) + ' viewports')), sum > 1.5);
  } catch (e) { out.gpu = { error: String(e) }; }

  // stylesheet and script scans -----------------------------------------------------------------------------
  const rules = []; let unreadable = 0;
  function walk(list) {
    for (const rule of list) {
      if (rule.media?.mediaText && !matchMedia(rule.media.mediaText).matches) continue;
      if (rule instanceof CSSSupportsRule && !CSS.supports(rule.conditionText)) continue;
      if (rule.selectorText) rules.push(rule);
      if (rule.cssRules) walk(rule.cssRules);
    }
  }
  for (const sh of document.styleSheets) {
    if (sh.disabled || (sh.media.mediaText && !matchMedia(sh.media.mediaText).matches)) continue;
    try { walk(sh.cssRules); } catch { unreadable++; }
  }

  try {
    const hits = rules.filter((r) => /:hover/.test(r.selectorText) && /(?:transform|scale)\s*:[^;]*scale(?:3d|X|Y)?\(\s*1\.0\d*/i.test(r.cssText.replace(/\s+/g, ' ')) || (/:hover/.test(r.selectorText) && /(^|[;{\s])scale\s*:\s*1\.0\d*/i.test(r.cssText)));
    out['hover-scale'] = { flag: hits.length >= 2, count: hits.length, summary: `${hits.length} :hover rules scale an element by 1.0x${unreadable ? `; ${unreadable} cross-origin sheets not readable` : ''}`, examples: hits.slice(0, 5).map((r) => ({ text: r.selectorText.slice(0, 70), selector: (r.cssText.match(/scale\w*\([^)]*\)|scale:[^;]*/i) || [''])[0] })) };
  } catch (e) { out['hover-scale'] = { error: String(e) }; }

  try {
    const recipes = new Map(); // key -> elements revealed
    const yOf = (s) => { const m = /translate(?:Y|3d)?\(\s*(?:[^,)]*,\s*)?(-?[\d.]+)px/i.exec(s); return m ? Math.abs(parseFloat(m[1])) : null; };
    for (const r of rules) {
      const t = r.cssText.replace(/\s+/g, ' ');
      if (!/opacity\s*:\s*0\s*(;|})/.test(t)) continue;
      const y = yOf(t); if (y === null || y < 16 || y > 40) continue;
      if (/:hover|:focus|:active/.test(r.selectorText)) continue;
      let n = 0; try { n = document.querySelectorAll(r.selectorText).length; } catch {}
      if (n) { const key = `translateY ${y}px + opacity 0`; const o = recipes.get(key) || { n: 0, sels: [] }; o.n += n; o.sels.push(r.selectorText.slice(0, 40)); recipes.set(key, o); }
    }
    const aos = document.querySelectorAll('[data-aos]').length;
    if (aos) recipes.set('data-aos reveal', { n: aos, sels: ['[data-aos]'] });
    // scripts: same-origin sources and inline code, skipping libraries
    const texts = [...document.scripts].filter((s) => !s.src).map((s) => s.textContent || '');
    for (const s of [...document.scripts].filter((s) => s.src && s.src.startsWith(location.origin) && !/gsap|three|scrolltrigger|lenis|\.min\.|vendor|chunk/i.test(s.src))) { try { const t = await (await fetch(s.src)).text(); if (t.length < 1.5e6) texts.push(t); } catch {} }
    const js = texts.join('\n');
    const jsRecipes = new Map();
    for (const m of js.matchAll(/(?:opacity\s*:\s*0[^}]{0,80}?\by\s*:\s*(\d+)|\by\s*:\s*(\d+)[^}]{0,80}?opacity\s*:\s*0)/g)) { const y = Number(m[1] || m[2]); if (y >= 16 && y <= 40) jsRecipes.set(y, (jsRecipes.get(y) || 0) + 1); }
    const hasObs = /IntersectionObserver|ScrollTrigger|whileInView/.test(js);
    let scripted = 0, scriptedY = 0; for (const [y, n] of jsRecipes) if (n >= 3 && n > scripted) { scripted = n; scriptedY = y; }
    const top = [...recipes].sort((a, b) => b[1].n - a[1].n)[0];
    const fromCss = top && top[1].n > 8;
    const fromJs = scripted >= 3 && hasObs;
    out['fade-up'] = { flag: !!(fromCss || fromJs), count: top ? top[1].n : 0, summary: fromCss ? `likely: one reveal recipe (${top[0]}) reaches ${top[1].n} elements` : fromJs ? `likely: the same scripted reveal (y ${scriptedY}, opacity 0) appears ${scripted} times beside an observer; count of elements unknown` : 'no repeated reveal recipe found (best effort)', examples: top ? top[1].sels.slice(0, 5).map((s) => ({ text: top[0], selector: s })) : [] };
  } catch (e) { out['fade-up'] = { error: String(e) }; }

  return out;
}

function checkStylesAndFonts() {
  const active = (media) => !media || matchMedia(media).matches;
  const missing = [...document.querySelectorAll('link[rel~="stylesheet"]')].filter((link) =>
    !link.disabled && !link.relList.contains('alternate') && active(link.media) && !link.sheet);
  const issues = missing.map((link) => `Stylesheet not applied: ${link.href || '(missing href)'}`);
  for (const face of document.fonts) {
    if (face.status === 'error') issues.push(`Font face failed to load: ${face.family}`);
  }
  const authorStyles = [...document.styleSheets, ...document.adoptedStyleSheets].some((sheet) =>
    !sheet.disabled && active(sheet.media.mediaText)) || document.querySelector('[style]');
  const stacks = new Set();
  for (const el of [document.body, ...document.body.querySelectorAll('*')]) {
    if (el.matches('script,style,noscript,template,option,svg,svg *') ||
        ![...el.childNodes].some((n) => n.nodeType === 3 && /\p{L}/u.test(n.textContent)) ||
        !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    stacks.add(getComputedStyle(el).fontFamily);
    if (stacks.size >= 20) break;
  }
  const firstFamily = (stack) => stack.split(',')[0].replace(/["']/g, '').trim().toLowerCase();
  const times = 'times new roman';
  const canvas = document.createElement('canvas').getContext('2d');
  const sample = 'WimQZ 0178 mmri';
  const width = (stack) => { canvas.font = `40px ${stack}`; return canvas.measureText(sample).width; };
  const serifWidths = ['"Times New Roman"', 'serif'].map(width);
  function unexpectedSerif(stack) {
    const first = firstFamily(stack);
    const renderedWidth = width(stack);
    if (/^(times new roman|times|serif|ui-serif|math)$/.test(first) ||
        !serifWidths.some((serifWidth) => Math.abs(renderedWidth - serifWidth) <= 0.01)) return false;
    // An available first family will render the same with either sentinel fallback.
    const token = stack.split(',')[0];
    return Math.abs(width(`${token}, monospace`) - width(`${token}, sans-serif`)) > 0.01;
  }
  const fallback = [...stacks].filter(unexpectedSerif);
  if (!authorStyles && stacks.size && [...stacks].every((stack) => firstFamily(stack) === times)) {
    issues.push('Unstyled Times New Roman: no active author stylesheet or inline styling found.');
  } else if (fallback.length) issues.push(`Declared font fell back to the browser serif (e.g. Times New Roman): ${fallback.join(' / ')}`);
  return issues;

}
async function revealLazyContent(page) {
  await page.waitForTimeout(1200);
  await page.evaluate(async () => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const step = Math.max(innerHeight * 0.8, (document.documentElement.scrollHeight - innerHeight) / 80);
    for (let y = 0, i = 0; i < 120 && y < document.documentElement.scrollHeight; i++, y += step) {
      scrollTo(0, y);
      await wait(110);
    }
    await wait(400);
    scrollTo(0, 0);
    await wait(300);
  });
}

async function measureViewport(browser, url, viewport, mode) {
  const mobile = viewport.width < 700;
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile });
  const assets = new Set();
  const isStyleAsset = (request) => ['stylesheet', 'font'].includes(request.resourceType());
  try {
    const page = await context.newPage();
    page.on('requestfailed', (request) => {
      const error = request.failure()?.errorText;
      if (isStyleAsset(request) && error !== 'net::ERR_ABORTED') assets.add(`${error}: ${request.url()}`);
    });
    page.on('response', (response) => {
      if (isStyleAsset(response.request()) && response.status() >= 400) assets.add(`HTTP ${response.status()}: ${response.url()}`);
    });
    const response = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    if (response?.status() >= 400) throw new Error(`Page returned HTTP ${response.status()}`);
    await revealLazyContent(page);
    await page.waitForFunction(() => document.body && document.fonts.status === 'loaded', undefined, { timeout: 8000 });
    const issues = [...assets, ...await page.evaluate(checkStylesAndFonts)];
    if (issues.length) return { prerequisite: { error: issues.join('\n') } };
    const results = await page.evaluate(measure, { vw: viewport.width, vh: viewport.height, mode });
    return { prerequisite: { summary: 'active stylesheets and used fonts checked' }, results };
  } catch (error) {
    return { prerequisite: { error: String(error.message || error).split('\n')[0] } };
  } finally {
    await context.close();
  }
}

const APP_EXEMPTIONS = {
  'sandwich-below': 'short task descriptions can be useful',
  fonts: 'cohesive font stacks are normal',
  scale: 'compact working type is normal',
  radius: 'shared component radii are normal',
};

function scoreViewport({ prerequisite, results = {} }, options) {
  const byRegion = new Map(), hard = [], errors = [];
  let flagged = 0, checks = 0;
  for (const id of IDS) {
    const check = results[id] ?? (prerequisite.error ? { skipped: 'prerequisite failed' } : { error: 'not run' });
    results[id] = check;
    if (check.skipped) continue;
    if (options.mode === 'app' && Object.hasOwn(APP_EXEMPTIONS, id)) {
      results[id] = { ...check, error: undefined, flag: false, skipped: `app mode: ${APP_EXEMPTIONS[id]}` };
      continue;
    }
    if (check.error) { errors.push(id); continue; }
    if (!check.hard && options.allow.some((a) => id === a || id.startsWith(a + '-'))) { check.allowed = true; continue; }
    checks++;
    if (!check.flag) continue;
    flagged++;
    if (check.hard) { hard.push(id); continue; }
    for (const region of check.regions?.length ? check.regions : ['page']) {
      if (!byRegion.has(region)) byRegion.set(region, []);
      byRegion.get(region).push(id);
    }
  }
  const clusters = [...byRegion].filter(([, ids]) => ids.length >= CLUSTER_SIZE).map(([region, ids]) => ({ region, ids }));
  const clustered = new Set(clusters.flatMap(({ ids }) => ids));
  for (const id of IDS) {
    const check = results[id];
    check.severity = check.error ? 'error' : check.skipped ? 'skipped' : check.allowed ? 'allowed' :
      !check.flag ? 'ok' : check.hard ? 'hard' : clustered.has(id) ? 'cluster' : 'info';
  }
  return { prerequisite, results, checks, flagged, hard, errors, clusters };
}

function printReport(report, options) {
  const { viewport, prerequisite, results, flagged, checks, clusters } = report;
  console.log(`\ntells-check  ${options.target}  (${options.mode}, ${viewport.width}x${viewport.height}, ${results.headings ?? '?'} headings)\n`);
  console.log(`[${prerequisite.error ? 'error' : 'ok'}] stylesheet-font-load  ${prerequisite.error || prerequisite.summary}`);
  for (const id of IDS) {
    const check = results[id];
    console.log(`[${check.severity.padEnd(7)}] ${id.padEnd(20)} ${check.error || check.skipped || check.summary}`);
    if (!check.flag || check.allowed) continue;
    for (const example of check.examples || []) {
      console.log(`          - "${example.text}"  ${example.selector}${example.note ? '  (' + example.note + ')' : ''}`);
    }
  }
  for (const { region, ids } of clusters) console.log(`Cluster in ${region}: ${ids.join(', ')}`);
  console.log(`${flagged} of ${checks} scored checks flagged.`);
}

async function run(options) {
  const target = await resolveTarget(options.target);
  let browser;
  const reports = [];
  try {
    browser = await launch(await loadPlaywright());
    for (const viewport of options.viewports) {
      const measured = await measureViewport(browser, target.url, viewport, options.mode);
      const report = { viewport, ...scoreViewport(measured, options) };
      reports.push(report);
      printReport(report, options);
    }
  } finally {
    if (browser) await browser.close();
    target.close();
  }
  if (options.json) {
    const file = path.resolve(options.json);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const single = reports.length === 1 ? reports[0] : {};
    fs.writeFileSync(file, JSON.stringify({ target: options.target, mode: options.mode, ...single, viewports: reports }, null, 2));
    console.log(`Wrote ${options.json}`);
  }
  if (reports.some((r) => r.prerequisite.error || r.errors.length)) return 2;
  return options.strict && reports.some((r) => r.hard.length || r.clusters.length) ? 1 : 0;
}

try {
  const options = readOptions(process.argv.slice(2));
  if (options.help) console.log(HELP);
  else process.exitCode = await run(options);
} catch (error) {
  console.error(String(error.message || error).split('\n')[0]);
  console.error('Run tells-check.mjs --help for usage.');
  process.exitCode = 2;
}
