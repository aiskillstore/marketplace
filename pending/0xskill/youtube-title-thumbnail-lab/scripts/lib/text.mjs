// Glyph measurement with the renderer itself, word wrapping and fitting text blocks into zones.

import { CJK } from "./constants.mjs";
import { attr, esc } from "./xml.mjs";


/** Advance width and ink extent (in em) of each character, measured with the renderer itself. */
export function measureBatch(Resvg, fontOptions, family, weight, chars) {
  const size = 100;
  const rowH = 180;
  const width = 640;
  const baseY = 132;
  const soloX = 470;
  const rows = ["HH", "HH", ...chars.map((c) => `H${c}H`)];
  const text = (x, y, fam, content) => `<text x="${x}" y="${y}" font-family="${attr(fam)}" font-weight="${weight}" font-size="${size}">${esc(content)}</text>`;
  const body = rows.map((row, i) => {
    const y = i * rowH + baseY;
    const main = text(20, y, i === 0 ? "0xskill-missing-font" : family, row);
    return i < 2 ? main : main + text(soloX, y, family, chars[i - 2]);
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xml:space="preserve" width="${width}" height="${rows.length * rowH}">${body.join("")}</svg>`;
  const { pixels } = new Resvg(svg, { font: fontOptions, fitTo: { mode: "original" } }).render();
  const scan = (row, x0, x1) => {
    const columns = new Uint8Array(x1 - x0);
    let top = -1;
    let bottom = -1;
    for (let y = row * rowH; y < (row + 1) * rowH; y += 1) {
      const offset = y * width * 4;
      for (let x = x0; x < x1; x += 1) {
        if (pixels[offset + x * 4 + 3] > 0) {
          columns[x - x0] = 1;
          if (top < 0) top = y - row * rowH;
          bottom = y - row * rowH;
        }
      }
    }
    const first = columns.indexOf(1);
    let firstEnd = first;
    while (firstEnd >= 0 && firstEnd < columns.length && columns[firstEnd]) firstEnd += 1;
    return { first, firstWidth: firstEnd - first, right: columns.lastIndexOf(1), top, bottom };
  };
  const missing = scan(0, 0, soloX - 10);
  const base = scan(1, 0, soloX - 10);
  const found = Math.abs(missing.right - base.right) > 1 || Math.abs(missing.firstWidth - base.firstWidth) > 1;
  const glyphs = new Map();
  const unsupported = [];
  chars.forEach((char, index) => {
    const row = scan(index + 2, 0, soloX - 10);
    const solo = scan(index + 2, soloX - 10, width);
    if (Math.abs(row.firstWidth - base.firstWidth) > 1 || Math.abs(row.first - base.first) > 1) unsupported.push(char);
    const ink = solo.top < 0 ? { top: 0, bottom: 0 } : { top: (baseY - solo.top) / size, bottom: (solo.bottom - baseY) / size };
    glyphs.set(char, { advance: Math.max(0, (row.right - base.right) / size), ...ink });
  });
  return { found, glyphs, unsupported };
}

export class FontBook {
  constructor(Resvg, fontOptions) {
    this.Resvg = Resvg;
    this.fontOptions = fontOptions;
    this.cache = new Map();
  }

  /** Measures any characters not seen yet for this family and weight; returns the cache entry. */
  load(family, weight, text) {
    const key = `${weight}|${family}`;
    if (!this.cache.has(key)) this.cache.set(key, { family, weight, glyphs: new Map(), unsupported: new Set(), found: measureBatch(this.Resvg, this.fontOptions, family, weight, []).found });
    const entry = this.cache.get(key);
    const todo = [...new Set([...text, " ", "H"])].filter((c) => c !== "\n" && !entry.glyphs.has(c) && !entry.unsupported.has(c));
    for (let i = 0; i < todo.length; i += 60) {
      const result = measureBatch(this.Resvg, this.fontOptions, family, weight, todo.slice(i, i + 60));
      for (const [char, glyph] of result.glyphs) if (!result.unsupported.includes(char)) entry.glyphs.set(char, glyph);
      for (const char of result.unsupported) entry.unsupported.add(char);
    }
    return entry;
  }

  missing(family, weight, text) {
    const entry = this.load(family, weight, text);
    return [...new Set(text)].filter((c) => entry.unsupported.has(c));
  }

  /** The first family that has every character of the text, or null. */
  pick(families, weight, text) {
    return families.find((family) => this.load(family, weight, "").found && this.missing(family, weight, text).length === 0) ?? null;
  }
}


/** Splits rich text into word tokens; *x* marks highlighted words, CJK characters wrap one by one. */
export function tokenize(text) {
  const tokens = [];
  let current = null;
  let highlight = false;
  const flush = (spaceAfter) => {
    if (current) tokens.push({ ...current, spaceAfter });
    current = null;
  };
  for (const char of text) {
    if (char === "*") {
      flush(false);
      highlight = !highlight;
    } else if (char === "\n") {
      flush(false);
      tokens.push({ br: true });
    } else if (/\s/.test(char)) {
      flush(true);
      if (tokens.length > 0 && !tokens[tokens.length - 1].br) tokens[tokens.length - 1].spaceAfter = true;
    } else if (CJK.test(char)) {
      flush(false);
      tokens.push({ text: char, hl: highlight, spaceAfter: false });
    } else {
      current ??= { text: "", hl: highlight };
      current.text += char;
    }
  }
  flush(false);
  return tokens;
}

export function textWidth(text, size, glyphs) {
  let width = 0;
  for (const char of text) width += (glyphs.get(char)?.advance ?? 0.6) * size;
  return width;
}

export function wrapTokens(tokens, maxWidth, size, glyphs, padH) {
  const space = textWidth(" ", size, glyphs);
  const lines = [];
  let line = { tokens: [], width: 0 };
  let overflow = false;
  const extra = (tokenList) => (tokenList.some((t) => t.hl) ? 2 * padH : 0);
  for (const token of tokens) {
    if (token.br) {
      lines.push(line);
      line = { tokens: [], width: 0 };
      continue;
    }
    const width = textWidth(token.text, size, glyphs);
    if (width + (token.hl ? 2 * padH : 0) > maxWidth) overflow = true;
    const last = line.tokens[line.tokens.length - 1];
    const gap = last?.spaceAfter ? space : 0;
    if (last && line.width + gap + width + extra([...line.tokens, token]) > maxWidth) {
      lines.push(line);
      line = { tokens: [token], width };
    } else {
      line = { tokens: [...line.tokens, token], width: line.width + gap + width };
    }
  }
  if (line.tokens.length > 0 || lines.length === 0) lines.push(line);
  return { lines: lines.filter((l, i) => l.tokens.length > 0 || i === 0), overflow, space };
}

/** Lays out one text block at one size: lines, baselines from real ink extents, total height. */
export function layoutBlock(block, size, entry) {
  const { glyphs } = entry;
  if (block.kind === "badge") {
    const text = block.text;
    const ink = inkOf(text, glyphs);
    const padV = size * 0.36;
    const padH = size * 0.55;
    const width = textWidth(text, size, glyphs) + 2 * padH;
    const height = (ink.top + ink.bottom) * size + 2 * padV;
    return { size, width, height, overflow: false, lines: [{ tokens: [{ text, hl: false }], width: width - 2 * padH, baseline: padV + ink.top * size, asc: ink.top * size, desc: ink.bottom * size }], padH, padV };
  }
  const boxed = block.highlight === "box";
  const padH = boxed ? size * 0.14 : 0;
  const padV = boxed ? size * 0.11 : 0;
  const { lines, overflow, space } = wrapTokens(tokenize(block.text), block.width, size, glyphs, padH);
  const cap = (glyphs.get("H")?.top ?? 0.72) * size;
  let previous = null;
  const placed = lines.map((line) => {
    const ink = inkOf(line.tokens.map((t) => t.text).join(""), glyphs);
    const hasHl = line.tokens.some((t) => t.hl);
    const asc = Math.max(ink.top * size, cap * 0.5) + (hasHl ? padV : 0);
    const desc = ink.bottom * size + (hasHl ? padV : 0);
    const baseline = previous ? previous.baseline + Math.max(size * block.lineHeight, previous.desc + asc + size * 0.06) : asc;
    previous = { ...line, hasHl, asc, desc, baseline };
    return previous;
  });
  const height = previous.baseline + previous.desc;
  const width = Math.max(...placed.map((l) => l.width + (l.hasHl ? 2 * padH : 0)));
  return { size, width, height, overflow, lines: placed, padH, padV, space };
}

export function inkOf(text, glyphs) {
  let top = 0;
  let bottom = 0;
  for (const char of text) {
    const glyph = glyphs.get(char);
    if (glyph) {
      top = Math.max(top, glyph.top);
      bottom = Math.max(bottom, glyph.bottom);
    }
  }
  return { top, bottom };
}

/** The largest size (at most `max`) at which a block fits the width and its line limit, or null. */
export function fitBlock(block, width, max, entry) {
  let best = null;
  for (let size = max; ; size = Math.max(block.min, Math.floor(size * 0.96))) {
    const laid = layoutBlock({ ...block, width }, size, entry);
    const fits = !laid.overflow && laid.lines.length <= block.maxLines && laid.width <= width + 1;
    // Once something fits, a slightly smaller size is still preferred if it needs fewer lines.
    if (fits && (!best || laid.lines.length < best.lines.length)) best = { ...block, ...laid };
    if ((best && size < best.size * 0.82) || size <= block.min) return best;
  }
}

/** Sizes every block to fill the zone width, then shrinks them together until the stack fits the height. */
export function fitStack(stack, entryFor) {
  for (let scale = 1; ; scale *= 0.95) {
    const blocks = [];
    for (const block of stack.blocks) {
      const lead = block.under ? blocks.find((b) => b?.key === block.under) : null;
      const max = Math.min(block.max, lead ? Math.round(lead.size * block.ratio) : Infinity);
      blocks.push(fitBlock(block, stack.zone.w, Math.max(block.min, Math.round(max * scale)), entryFor(block)));
    }
    if (blocks.some((block) => block === null)) return null;
    const gap = Math.round(stack.gap * Math.max(scale, 0.6));
    const total = blocks.reduce((sum, b) => sum + b.height, 0) + gap * (blocks.length - 1);
    if (total <= stack.zone.h) return { ...stack, blocks, gap, total };
    if (stack.blocks.every((block) => block.max * scale <= block.min)) return null;
  }
}

/** Absolute positions of each block, and its ink box, after vertical alignment in the zone. */
export function placeStack(fitted) {
  const { zone } = fitted;
  const free = zone.h - fitted.total;
  let y = zone.y + (fitted.valign === "bottom" ? free : fitted.valign === "top" ? 0 : free / 2);
  return fitted.blocks.map((block) => {
    const lines = block.lines.map((line) => {
      const lead = line.hasHl && line.tokens[0].hl ? block.padH : 0;
      const full = block.kind === "badge" ? block.width : line.width + (line.hasHl ? 2 * block.padH : 0);
      const left = fitted.align === "center" ? zone.x + (zone.w - full) / 2 : zone.x;
      return { ...line, x: left + (block.kind === "badge" ? block.padH : lead), left, right: left + full };
    });
    const placed = { ...block, y, lines, box: { x: Math.min(...lines.map((l) => l.left)), y, w: Math.max(...lines.map((l) => l.right)) - Math.min(...lines.map((l) => l.left)), h: block.height } };
    y += block.height + fitted.gap;
    return placed;
  });
}
