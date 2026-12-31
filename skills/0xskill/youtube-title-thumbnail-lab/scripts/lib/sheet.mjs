// Contact sheet: every concept at ~320 px and ~160 px wide next to its paired title.

import { W, H } from "./constants.mjs";
import { n1, textEl, conceptMarkup, wrapSvg } from "./svg.mjs";
import { tokenize, textWidth, wrapTokens } from "./text.mjs";


export function sheetLines(title, width, size, maxLines, entry) {
  const { lines } = wrapTokens(tokenize(title.replace(/\*/g, "")), width, size, entry.glyphs, 0);
  if (lines.length <= maxLines) return lines.map((l) => joinTokens(l.tokens));
  const kept = lines.slice(0, maxLines).map((l) => joinTokens(l.tokens));
  let last = kept[maxLines - 1];
  while (last.length > 1 && textWidth(`${last}…`, size, entry.glyphs) > width) last = last.slice(0, -1).trimEnd();
  kept[maxLines - 1] = `${last}…`;
  return kept;
}

export function joinTokens(tokens) {
  return tokens.map((t, i) => t.text + (t.spaceAfter && i < tokens.length - 1 ? " " : "")).join("");
}

export function contactSheet(prepared, spec, ctx) {
  const pad = 48;
  const col = 320;
  const gap = 32;
  const width = pad * 2 + prepared.length * col + (prepared.length - 1) * gap;
  const duration = spec.duration; // no length given: no stamp, rather than a made-up one
  // Wrapped text in the first installed font that has its characters; returns markup and line count.
  const write = (x, y, text, { size, weight = 700, fill, maxWidth = col, maxLines = 1, lineHeight = 1.3 }) => {
    const entry = ctx.uiFor(text, weight);
    const lines = sheetLines(text, maxWidth, size, maxLines, entry);
    return { markup: lines.map((line, i) => textEl(x, y + i * size * lineHeight, line, size, entry.family, weight, fill)).join(""), count: lines.length };
  };
  const stamp = (x, y, w, h, size) => {
    if (!duration) return "";
    const sw = textWidth(duration, size, ctx.uiFor(duration, 700).glyphs) + size * 0.9;
    const sh = size * 1.55;
    return `<rect x="${n1(x + w - sw - 6)}" y="${n1(y + h - sh - 6)}" width="${n1(sw)}" height="${n1(sh)}" rx="4" fill="#000000" fill-opacity="0.8"/>${write(x + w - sw - 6 + size * 0.45, y + h - 6 - size * 0.42, duration, { size, fill: "#FFFFFF" }).markup}`;
  };
  const thumb = (item, x, y, w, radius, id) => {
    const h = (w * 9) / 16;
    return `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${n1(h)}" rx="${radius}"/></clipPath><g clip-path="url(#${id})"><svg x="${x}" y="${y}" width="${w}" height="${n1(h)}" viewBox="0 0 ${W} ${H}">${conceptMarkup(item, ctx, id)}</svg></g>${stamp(x, y, w, h, w > 200 ? 13 : 10)}`;
  };
  const titleOf = (item) => item.concept.title ?? item.concept.name ?? "";
  const rowA = 104;
  const darkTop = rowA + 180 + 104;
  const rowB = darkTop + 60;
  const height = rowB + 90 + 44;
  const parts = [`<rect width="${width}" height="${height}" fill="#F7F7F7"/>`, write(pad, 46, "320 px", { size: 16, fill: "#606060" }).markup];
  prepared.forEach((item, i) => {
    const x = pad + i * (col + gap);
    parts.push(write(x, 88, `${i + 1} · ${item.concept.layout}${item.concept.name ? ` · ${item.concept.name}` : ""}`, { size: 15, weight: 400, fill: "#606060" }).markup);
    parts.push(thumb(item, x, rowA, col, 12, `sa${i}`), `<circle cx="${x + 18}" cy="${rowA + 210}" r="18" fill="#C9C9C9"/>`);
    const title = write(x + 48, rowA + 210, titleOf(item), { size: 16, fill: "#0F0F0F", maxWidth: col - 48, maxLines: 2 });
    parts.push(title.markup);
    if (spec.channel) parts.push(write(x + 48, rowA + 212 + title.count * 21, spec.channel, { size: 14, weight: 400, fill: "#606060", maxWidth: col - 48 }).markup);
  });
  parts.push(`<rect x="0" y="${darkTop}" width="${width}" height="${height - darkTop}" fill="#0F0F0F"/>`, write(pad, darkTop + 38, "160 px", { size: 16, fill: "#AAAAAA" }).markup);
  prepared.forEach((item, i) => {
    const x = pad + i * (col + gap);
    parts.push(thumb(item, x, rowB, 160, 8, `sb${i}`));
    const title = write(x + 172, rowB + 14, titleOf(item), { size: 13, fill: "#F1F1F1", maxWidth: col - 172, maxLines: 3 });
    parts.push(title.markup);
    if (spec.channel) parts.push(write(x + 172, rowB + 18 + title.count * 17, spec.channel, { size: 12, weight: 400, fill: "#AAAAAA", maxWidth: col - 172 }).markup);
  });
  return wrapSvg(parts.join("\n"), width, height);
}
