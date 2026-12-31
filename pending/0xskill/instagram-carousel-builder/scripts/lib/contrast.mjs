// Contrast measured on the drawn slide, not on the stylesheet: the same slide is photographed with
// and without its letters, and wherever the two differ there is ink with its true background.
// Works over gradients, photos, transparency and overlays.

const SEGMENT = 120; // px: judge long lines piece by piece, so one bad stretch over a photo counts
const MIN_INK = 30; // px: fewer changed pixels than this in a segment is a word gap

function luminance(data, at) {
  const channel = (value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(data[at]) + 0.7152 * channel(data[at + 1]) + 0.0722 * channel(data[at + 2]);
}

function inkContrast(withText, without, area) {
  const ratios = [];
  for (let y = area.top; y < area.bottom; y += 1) {
    for (let x = area.left; x < area.right; x += 1) {
      const a = (y * withText.width + x) * withText.channels;
      const b = (y * without.width + x) * without.channels;
      const changed = Math.max(
        Math.abs(withText.data[a] - without.data[b]),
        Math.abs(withText.data[a + 1] - without.data[b + 1]),
        Math.abs(withText.data[a + 2] - without.data[b + 2]),
      );
      if (changed < 10) continue;
      const [light, dark] = [luminance(withText.data, a), luminance(without.data, b)].sort((p, q) => q - p);
      ratios.push((light + 0.05) / (dark + 0.05));
    }
  }
  if (ratios.length < MIN_INK) return null;
  // Letter edges are blended with the background; the strongest tenth is the inside of the strokes.
  return ratios.sort((p, q) => p - q)[Math.floor(ratios.length * 0.9)];
}

/** Lowest contrast ratio found along the lines of one text, or null when no letter is visible. */
export function textContrast(withText, without, lines) {
  const found = lines.flatMap((line) => {
    const top = Math.max(0, Math.floor(line.top));
    const bottom = Math.min(withText.height, Math.ceil(line.bottom));
    const left = Math.max(0, Math.floor(line.left));
    const right = Math.min(withText.width, Math.ceil(line.right));
    const pieces = Math.max(1, Math.round((right - left) / SEGMENT));
    const step = (right - left) / pieces;
    return Array.from({ length: pieces }, (_, i) =>
      inkContrast(withText, without, { top, bottom, left: Math.round(left + i * step), right: Math.round(left + (i + 1) * step) }),
    ).filter((ratio) => ratio !== null);
  });
  return found.length === 0 ? null : Math.min(...found);
}
