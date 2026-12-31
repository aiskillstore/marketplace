// Hex color math and WCAG contrast checks.

import { TEXT_CONTRAST, GRAPHIC_CONTRAST } from "./constants.mjs";
import { isText } from "./spec.mjs";


export function rgb(hex) {
  const full = hex.length === 4 ? `#${Array.from(hex.slice(1), (c) => c + c).join("")}` : hex;
  return [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16));
}

export function mix(a, b, t) {
  const [x, y] = [rgb(a), rgb(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

export function luminance(hex) {
  const [r, g, b] = rgb(hex).map((v) => v / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

export function contrastWarnings(where, concept, colors, brand) {
  const backgrounds = [colors.background, colors.background2].filter(Boolean);
  const checks = [];
  const onBackground = (name, color, min) => backgrounds.forEach((bg) => checks.push([name, color, bg, min]));
  if (concept.layout === "split") {
    checks.push(["left label", colors.text, colors.beforeBackground, TEXT_CONTRAST], ["right label", colors.accentText, colors.accent, TEXT_CONTRAST]);
    onBackground("divider and arrow", colors.accent, GRAPHIC_CONTRAST);
  } else {
    if (isText(concept.text)) onBackground("headline text", colors.text, TEXT_CONTRAST);
    if (concept.layout === "big-number") onBackground("number", colors.accent, TEXT_CONTRAST);
    const highlighted = isText(concept.text) && concept.text.includes("*");
    if (highlighted && brand.highlight === "box") checks.push(["highlighted words", colors.accentText, colors.accent, TEXT_CONTRAST]);
    if (highlighted && brand.highlight === "color") onBackground("highlighted words", colors.accent, TEXT_CONTRAST);
    if (isText(concept.badge)) checks.push(["badge", colors.accentText, colors.accent, TEXT_CONTRAST]);
    if (concept.shapeKind !== "none") onBackground("arrow / circle", colors.accent, GRAPHIC_CONTRAST);
  }
  return checks
    .filter(([, fg, bg, min]) => contrast(fg, bg) < min)
    .map(([name, fg, bg, min]) => `${where}: low contrast - ${name} ${fg} on ${bg} is ${contrast(fg, bg).toFixed(1)}:1 (aim for ${min}:1 or more; thumbnails are seen small)`);
}
