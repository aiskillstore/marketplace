// SVG markup for one thumbnail: background, subject slots or placeholders, shapes and text.

import { mix } from "./color.mjs";
import { W, H } from "./constants.mjs";
import { textWidth } from "./text.mjs";
import { attr, esc } from "./xml.mjs";


export const n1 = (value) => (Math.round(value * 10) / 10).toString();

export function textEl(x, y, text, size, family, weight, fill, extra = "") {
  return `<text x="${n1(x)}" y="${n1(y)}" font-family="${attr(family)}" font-weight="${weight}" font-size="${n1(size)}" fill="${fill}"${extra}>${esc(text)}</text>`;
}

/** Draws a placed block: highlight boxes, a soft drop shadow, then the text in segments. */
export function blockMarkup(block, colors, brand) {
  const parts = [];
  const shadow = brand.shadow ? Math.max(3, block.size * 0.035) : 0;
  const shadowColor = mix(colors.background, "#000000", 0.6);
  for (const line of block.lines) {
    const baseline = block.y + line.baseline;
    if (block.kind === "badge") {
      const rect = `x="${n1(line.left)}" y="${n1(block.y)}" width="${n1(block.width)}" height="${n1(block.height)}" rx="${n1(block.height * 0.22)}"`;
      if (shadow) parts.push(`<rect ${rect} transform="translate(0 ${n1(shadow)})" fill="${shadowColor}" fill-opacity="0.5"/>`);
      parts.push(`<rect ${rect} fill="${colors.accent}"/>`, textEl(line.x, baseline, line.tokens[0].text, block.size, block.family, block.weight, colors.accentText));
      continue;
    }
    // Consecutive tokens with the same highlight state form one segment; a highlight box needs
    // padH of room on each side, which the wrap already reserved for the line.
    const segments = [];
    let x = line.x;
    line.tokens.forEach((token, index) => {
      const width = textWidth(token.text, block.size, block.glyphs);
      const last = segments[segments.length - 1];
      if (last && last.hl === token.hl) {
        last.text += (line.tokens[index - 1].spaceAfter ? " " : "") + token.text;
        last.end = x + width;
      } else segments.push({ hl: token.hl, text: token.text, start: x, end: x + width });
      const next = line.tokens[index + 1];
      if (next) x += width + (token.spaceAfter ? block.space : 0) + (next.hl !== token.hl ? block.padH : 0);
    });
    for (const seg of segments.filter((s) => s.hl && block.highlight === "box")) {
      const rect = `x="${n1(seg.start - block.padH)}" y="${n1(baseline - line.asc)}" width="${n1(seg.end - seg.start + 2 * block.padH)}" height="${n1(line.asc + line.desc)}" rx="${n1(block.size * 0.06)}"`;
      if (shadow) parts.push(`<rect ${rect} transform="translate(0 ${n1(shadow)})" fill="${shadowColor}" fill-opacity="0.5"/>`);
      parts.push(`<rect ${rect} fill="${colors.accent}"/>`);
    }
    for (const seg of segments) {
      const fill = seg.hl ? (block.highlight === "box" ? colors.accentText : colors.accent) : colors[block.color];
      const onBox = seg.hl && block.highlight === "box";
      if (shadow && !onBox) parts.push(textEl(seg.start, baseline + shadow, seg.text, block.size, block.family, block.weight, shadowColor, ' fill-opacity="0.55"'));
      parts.push(textEl(seg.start, baseline, seg.text, block.size, block.family, block.weight, fill));
    }
  }
  return parts.join("\n");
}

export function silhouette(type, rect, color) {
  const { x, y, w, h } = rect;
  const cx = x + w / 2;
  if (type === "face") {
    const r = Math.min(w * 0.22, h * 0.19);
    const cy = y + h * 0.4;
    const top = cy + r * 1.28;
    return `<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r)}" fill="${color}"/><path d="M ${n1(cx - r * 2.3)} ${n1(y + h)} C ${n1(cx - r * 2.3)} ${n1(top + r * 0.35)} ${n1(cx - r * 1.3)} ${n1(top)} ${n1(cx)} ${n1(top)} C ${n1(cx + r * 1.3)} ${n1(top)} ${n1(cx + r * 2.3)} ${n1(top + r * 0.35)} ${n1(cx + r * 2.3)} ${n1(y + h)} Z" fill="${color}"/>`;
  }
  if (type === "product") {
    const bw = Math.min(w * 0.42, h * 0.5);
    const bh = bw * 1.1;
    const bx = cx - bw / 2;
    const by = y + h * 0.5 - bh / 2;
    return `<rect x="${n1(bx)}" y="${n1(by + bh * 0.16)}" width="${n1(bw)}" height="${n1(bh * 0.84)}" rx="${n1(bw * 0.06)}" fill="${color}"/><rect x="${n1(bx - bw * 0.05)}" y="${n1(by)}" width="${n1(bw * 1.1)}" height="${n1(bh * 0.13)}" rx="${n1(bw * 0.04)}" fill="${color}"/>`;
  }
  if (type === "screenshot") {
    const bar = Math.max(28, h * 0.08);
    const dots = [0, 1, 2].map((i) => `<circle cx="${n1(x + bar * 0.6 + i * bar * 0.55)}" cy="${n1(y + bar / 2)}" r="${n1(bar * 0.16)}" fill="${color}"/>`).join("");
    const inner = { x: x + w * 0.07, y: y + bar + h * 0.07, w: w * 0.86 };
    const bars = [0.35, 0.55, 0.45, 0.75, 0.95].map((v, i) => {
      const bw = inner.w / 9;
      const bh = h * 0.42 * v;
      return `<rect x="${n1(inner.x + i * bw * 1.8)}" y="${n1(y + h * 0.9 - bh)}" width="${n1(bw)}" height="${n1(bh)}" rx="4" fill="${color}"/>`;
    });
    return `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(bar)}" fill="${color}" fill-opacity="0.6"/>${dots}<rect x="${n1(inner.x)}" y="${n1(inner.y)}" width="${n1(inner.w * 0.45)}" height="${n1(h * 0.05)}" rx="6" fill="${color}"/>${bars.join("")}`;
  }
  const r = Math.min(w, h) * 0.17;
  return `<circle cx="${n1(cx - r * 0.45)}" cy="${n1(y + h * 0.46)}" r="${n1(r)}" fill="${color}"/><rect x="${n1(cx - r * 0.1)}" y="${n1(y + h * 0.46 - r * 0.2)}" width="${n1(r * 1.5)}" height="${n1(r * 1.5)}" rx="${n1(r * 0.2)}" fill="${color}" fill-opacity="0.75"/>`;
}

export function slotMarkup(slot, colors, ctx, prefix) {
  const { x, y, w, h } = slot.rect;
  const subject = slot.subject;
  const clipId = `${prefix}-clip-${slot.key}`;
  const radius = slot.bleed ? 0 : 18;
  const parts = [`<clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}"/></clipPath>`];
  if (slot.glow && subject.type !== "screenshot") parts.push(`<circle cx="${n1(x + w / 2)}" cy="${n1(y + h * 0.45)}" r="${n1(Math.min(w, h) * 0.55)}" fill="url(#${prefix}-glow)"/>`);
  const group = [];
  if (slot.frame) {
    const shadowColor = mix(colors.background, "#000000", 0.6);
    group.push(`<rect x="${x - 12}" y="${y - 12}" width="${w + 24}" height="${h + 24}" rx="26" transform="translate(10 14)" fill="${shadowColor}" fill-opacity="0.55"/>`, `<rect x="${x - 12}" y="${y - 12}" width="${w + 24}" height="${h + 24}" rx="26" fill="#FFFFFF"/>`);
  }
  if (subject.image) {
    const image = ctx.images.get(subject.image);
    const fit = subject.fit === "contain" ? "xMidYMax meet" : "xMidYMid slice";
    if (slot.frame) group.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="#FFFFFF"/>`);
    group.push(`<image href="${image}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="${fit}" clip-path="url(#${clipId})"/>`);
  } else {
    const ink = mix(colors.background, colors.text, 0.24);
    const panel = slot.frame ? mix(colors.background, colors.text, 0.9) : colors.text;
    const iconColor = slot.frame ? mix(colors.background, colors.text, 0.62) : ink;
    group.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${panel}" fill-opacity="${slot.frame ? 1 : 0.07}"/>`);
    const iconRect = subject.type === "face" || slot.frame ? slot.rect : inset(slot.rect, slot.bleed ? 44 : 26);
    group.push(`<g clip-path="url(#${clipId})">${silhouette(subject.type, iconRect, iconColor)}</g>`);
    const edge = slot.bleed ? 16 : 0;
    group.push(`<rect x="${x + edge}" y="${y + edge}" width="${w - 2 * edge}" height="${h - 2 * edge}" rx="${radius || 14}" fill="none" stroke="${mix(colors.background, colors.text, 0.5)}" stroke-width="4" stroke-dasharray="18 12"/>`);
    group.push(...placeholderLabels(slot, colors, ctx));
  }
  const transform = slot.rotate ? ` transform="rotate(${slot.rotate} ${n1(x + w / 2)} ${n1(y + h / 2)})"` : "";
  parts.push(`<g${transform}>${group.join("")}</g>`);
  return parts.join("\n");
}

export function placeholderLabels(slot, colors, ctx) {
  const { x, y, w } = slot.rect;
  const parts = [];
  const tag = ctx.placeholder;
  const tagSize = 22;
  const tagWidth = textWidth(tag.text, tagSize, tag.glyphs) + 28;
  const top = y + (slot.bleed ? 32 : 18) + (slot.frame ? Math.max(28, slot.rect.h * 0.08) : 0);
  const left = slot.frame || slot.subject.type === "screenshot" ? x + w - tagWidth - (slot.bleed ? 32 : 18) : x + (slot.bleed ? 32 : 18);
  parts.push(`<rect x="${n1(left)}" y="${n1(top)}" width="${n1(tagWidth)}" height="38" rx="8" fill="${colors.text}" fill-opacity="0.85"/>`, textEl(left + 14, top + 27, tag.text, tagSize, tag.family, 700, colors.background));
  const note = ctx.notes.get(slot);
  if (note) {
    const band = { x: note.box.x - 18, y: note.box.y - 12, w: note.box.w + 36, h: note.box.h + 24 };
    parts.push(`<rect x="${n1(band.x)}" y="${n1(band.y)}" width="${n1(band.w)}" height="${n1(band.h)}" rx="12" fill="${colors.background}" fill-opacity="0.82"/>`);
    parts.push(blockMarkup(note, { ...colors, text: colors.text }, { shadow: false }));
  }
  return parts;
}

/** A thick curved arrow from the text toward the target, outlined so it reads on any image. */
export function arrowMarkup(from, to, colors) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  let nx = -dy / length;
  let ny = dx / length;
  if (ny > 0) [nx, ny] = [-nx, -ny];
  const control = { x: (from.x + to.x) / 2 + nx * length * 0.22, y: (from.y + to.y) / 2 + ny * length * 0.22 };
  const hx = to.x - control.x;
  const hy = to.y - control.y;
  const hl = Math.hypot(hx, hy);
  const [ux, uy] = [hx / hl, hy / hl];
  const head = 50;
  const base = { x: to.x - ux * head, y: to.y - uy * head };
  const p1 = { x: base.x - uy * 32, y: base.y + ux * 32 };
  const p2 = { x: base.x + uy * 32, y: base.y - ux * 32 };
  const outline = mix(colors.background, "#000000", 0.55);
  const shaft = `M ${n1(from.x)} ${n1(from.y)} Q ${n1(control.x)} ${n1(control.y)} ${n1(base.x)} ${n1(base.y)}`;
  const tip = `M ${n1(to.x)} ${n1(to.y)} L ${n1(p1.x)} ${n1(p1.y)} L ${n1(p2.x)} ${n1(p2.y)} Z`;
  return [`<path d="${shaft}" fill="none" stroke="${outline}" stroke-width="30" stroke-linecap="round"/>`, `<path d="${tip}" fill="${outline}" stroke="${outline}" stroke-width="14" stroke-linejoin="round"/>`, `<path d="${shaft}" fill="none" stroke="${colors.accent}" stroke-width="17" stroke-linecap="round"/>`, `<path d="${tip}" fill="${colors.accent}" stroke="${colors.accent}" stroke-width="4" stroke-linejoin="round"/>`].join("\n");
}

export function shapeMarkup(concept, layout, placedStacks, colors) {
  const kind = concept.shapeKind;
  const slot = layout.slots[0];
  if (kind === "none" || !slot) return { markup: "", problems: [] };
  const [tx, ty] = concept.target ?? (concept.flip ? [1 - layout.target[0], layout.target[1]] : layout.target);
  let target = { x: slot.rect.x + slot.rect.w * tx, y: slot.rect.y + slot.rect.h * ty };
  if (slot.rotate) target = rotatePoint(target, { x: slot.rect.x + slot.rect.w / 2, y: slot.rect.y + slot.rect.h / 2 }, slot.rotate);
  const ring = Math.max(48, Math.min(90, Math.min(slot.rect.w, slot.rect.h) * 0.14));
  const parts = [];
  const problems = [];
  if (kind === "circle" || kind === "both") {
    const outline = mix(colors.background, "#000000", 0.55);
    parts.push(`<circle cx="${n1(target.x)}" cy="${n1(target.y)}" r="${n1(ring)}" fill="none" stroke="${outline}" stroke-width="22"/>`, `<circle cx="${n1(target.x)}" cy="${n1(target.y)}" r="${n1(ring)}" fill="none" stroke="${colors.accent}" stroke-width="12"/>`);
  }
  if (kind === "arrow" || kind === "both") {
    const main = placedStacks[0].find((b) => b.key === "number") ?? placedStacks[0].find((b) => b.key === "text");
    const box = main.box;
    const toRight = target.x > box.x + box.w / 2;
    const from = { x: toRight ? box.x + box.w + 30 : box.x - 30, y: box.y + box.h * 0.6 };
    const stop = kind === "both" ? ring + 22 : 16;
    const d = Math.hypot(target.x - from.x, target.y - from.y);
    if (d - stop < 90) problems.push("the arrow would be too short to read; it was left out (move the target or use shape \"circle\")");
    else parts.push(arrowMarkup(from, { x: target.x - ((target.x - from.x) / d) * stop, y: target.y - ((target.y - from.y) / d) * stop }, colors));
  }
  return { markup: parts.join("\n"), problems };
}

export function inset(rect, by) {
  return { x: rect.x + by, y: rect.y + by, w: rect.w - 2 * by, h: rect.h - 2 * by };
}

export function rotatePoint(point, center, degrees) {
  const a = (degrees * Math.PI) / 180;
  const [dx, dy] = [point.x - center.x, point.y - center.y];
  return { x: center.x + dx * Math.cos(a) - dy * Math.sin(a), y: center.y + dx * Math.sin(a) + dy * Math.cos(a) };
}

export function splitBackground(colors) {
  const top = 688;
  const bottom = 592;
  const midY = 400;
  const midX = top + ((bottom - top) * midY) / H;
  const arrow = `M ${n1(midX - 26)} ${midY} H ${n1(midX + 18)} M ${n1(midX + 2)} ${midY - 20} L ${n1(midX + 24)} ${midY} L ${n1(midX + 2)} ${midY + 20}`;
  return [
    `<path d="M 0 0 H ${top} L ${bottom} ${H} H 0 Z" fill="${colors.beforeBackground}"/>`,
    `<path d="M ${top} 0 L ${bottom} ${H}" stroke="${colors.accent}" stroke-width="16"/>`,
    `<circle cx="${n1(midX)}" cy="${midY}" r="58" fill="${colors.accent}" stroke="${mix(colors.background, "#000000", 0.5)}" stroke-width="8"/>`,
    `<path d="${arrow}" fill="none" stroke="${colors.accentText}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`,
  ].join("\n");
}

export function conceptMarkup(prepared, ctx, prefix) {
  const { concept, colors, brand, layout, placedStacks } = prepared;
  const defs = [`<radialGradient id="${prefix}-glow"><stop offset="0" stop-color="${colors.accent}" stop-opacity="0.38"/><stop offset="1" stop-color="${colors.accent}" stop-opacity="0"/></radialGradient>`];
  let fill = colors.background;
  if (colors.background2) {
    defs.push(`<linearGradient id="${prefix}-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colors.background}"/><stop offset="1" stop-color="${colors.background2}"/></linearGradient>`);
    fill = `url(#${prefix}-bg)`;
  }
  const parts = [`<defs>${defs.join("")}</defs>`, `<rect width="${W}" height="${H}" fill="${fill}"/>`];
  if (concept.layout === "split") parts.push(splitBackground(colors));
  for (const slot of layout.slots) parts.push(slotMarkup(slot, colors, ctx, prefix));
  parts.push(prepared.shapes.markup);
  for (const stack of placedStacks) for (const block of stack) parts.push(blockMarkup(block, colors, brand));
  return parts.join("\n");
}

export function wrapSvg(inner, width, height) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xml:space="preserve" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n${inner}\n</svg>\n`;
}
