// The five thumbnail layouts: where the text stacks and the subject slots go on the 1280x720 canvas.

import { W, H, STAMP_ZONE, CJK } from "./constants.mjs";
import { isText } from "./spec.mjs";


export const M = 64;

export function headlineBlock(text, brand, options) {
  return { key: "text", kind: "text", text, family: brand.font, weight: brand.weight, highlight: brand.highlight, color: "text", lineHeight: 0.98, maxLines: 4, ...options };
}

export function badgeBlocks(concept, brand) {
  return isText(concept.badge) ? [{ key: "badge", kind: "badge", text: brand.uppercase ? concept.badge.toUpperCase() : concept.badge, family: brand.font, weight: brand.weight, max: 46, min: 30, maxLines: 1 }] : [];
}

/** Geometry for one concept: text stacks (zones + blocks), subject slots and shape defaults. */
export function layoutConcept(concept, brand) {
  const up = (text) => (brand.uppercase ? text.toUpperCase() : text);
  const flip = concept.flip === true;
  const subject = { type: defaultSubject(concept.layout), ...concept.subject };
  const hasSubject = subject.type !== "none";
  const mirror = (rect) => (flip ? { ...rect, x: W - rect.x - rect.w } : rect);
  const textZone = (rect) => {
    const zone = mirror(rect);
    const intoStamp = zone.x + zone.w > STAMP_ZONE.x;
    return intoStamp ? { ...zone, h: Math.min(zone.h, STAMP_ZONE.y - 24 - zone.y) } : zone;
  };
  const badge = badgeBlocks(concept, brand);
  switch (concept.layout) {
    case "text-left":
      return {
        stacks: [{ key: "main", zone: textZone(hasSubject ? { x: M, y: M, w: 600, h: H - 2 * M } : { x: M, y: M, w: W - 2 * M, h: H - 2 * M }), align: "left", gap: 30, blocks: [...badge, headlineBlock(up(concept.text), brand, { max: 210, min: 48, readable: 104 })] }],
        slots: hasSubject ? [{ key: "s", rect: mirror({ x: 704, y: 0, w: W - 704, h: H }), subject, bleed: true, glow: true }] : [],
        shape: "none",
        target: [0.5, 0.4],
      };
    case "big-number":
      return {
        stacks: [{ key: "main", zone: textZone(hasSubject ? { x: M, y: 56, w: 744, h: H - 112 } : { x: M, y: 56, w: W - 2 * M, h: H - 112 }), align: "left", gap: 22, blocks: [...badge, { key: "number", kind: "text", text: up(concept.number), family: brand.font, weight: brand.weight, highlight: "none", color: "accent", lineHeight: 1, maxLines: 1, max: 360, min: 96, readable: 150 }, ...(isText(concept.text) ? [headlineBlock(up(concept.text), brand, { max: 132, min: 44, readable: 80, maxLines: 2, under: "number", ratio: 0.5 })] : [])] }],
        slots: hasSubject ? [{ key: "s", rect: mirror({ x: 840, y: 0, w: W - 840, h: H }), subject, bleed: true, glow: true }] : [],
        shape: "none",
        target: [0.5, 0.4],
      };
    case "face-words": {
      const stacked = CJK.test(concept.text) ? concept.text : concept.text.trim().split(/[ \t]+/).join("\n");
      return {
        stacks: [{ key: "main", zone: textZone(hasSubject ? { x: 660, y: 56, w: W - 660 - M, h: H - 112 } : { x: M, y: 56, w: W - 2 * M, h: H - 112 }), align: "left", gap: 26, blocks: [...badge, headlineBlock(up(stacked), brand, { max: 230, min: 56, readable: 110, lineHeight: 0.96 })] }],
        slots: hasSubject ? [{ key: "s", rect: mirror({ x: 0, y: 0, w: 620, h: H }), subject, bleed: true, glow: true }] : [],
        shape: "none",
        target: [0.5, 0.35],
      };
    }
    case "split":
      return {
        stacks: ["left", "right"].map((side) => ({ key: side, zone: side === "left" ? { x: 40, y: 36, w: 536, h: 150 } : { x: 704, y: 36, w: 536, h: 150 }, align: "center", gap: 0, blocks: [headlineBlock(up(side === "right" ? `*${concept.right.label.replace(/\*/g, "")}*` : concept.left.label.replace(/\*/g, "")), brand, { key: side, max: 124, min: 44, readable: 84, maxLines: 2, highlight: side === "right" ? "box" : "none" })] })),
        slots: ["left", "right"].filter((side) => (concept[side].subject?.type ?? "object") !== "none").map((side) => ({ key: side, rect: side === "left" ? { x: 44, y: 212, w: 504, h: 472 } : { x: 732, y: 212, w: 504, h: 472 }, subject: { type: "object", ...concept[side].subject }, bleed: false, glow: false })),
        shape: "none",
        target: [0.5, 0.5],
      };
    case "screenshot-callout":
      return {
        stacks: [{ key: "main", zone: textZone(hasSubject ? { x: M, y: M, w: 452, h: H - 2 * M } : { x: M, y: M, w: W - 2 * M, h: H - 2 * M }), align: "left", gap: 28, blocks: [...badge, headlineBlock(up(concept.text), brand, { max: 150, min: 48, readable: 92, maxLines: 5 })] }],
        slots: hasSubject ? [{ key: "s", rect: mirror({ x: 556, y: 104, w: 672, h: 460 }), subject, bleed: false, frame: true, rotate: flip ? 3 : -3, glow: false }] : [],
        shape: "both",
        target: [0.66, 0.5],
      };
    default:
      throw new Error(`unknown layout ${concept.layout}`);
  }
}

export function defaultSubject(layout) {
  if (layout === "face-words") return "face";
  if (layout === "screenshot-callout") return "screenshot";
  return "object";
}
