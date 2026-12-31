// The colour that covers most of a slide, so a set that drifts away from the brand colours shows.

const STEP = 5; // px: every fifth pixel in both directions is plenty for a share of the area
const MIN_SHARE = 0.2;

const hex = (value) => value.toString(16).padStart(2, "0");

/** Such as "#1f4a2f 62%", or "mixed" when no single colour covers much (gradient, photo, pattern). */
export function mainColour({ width, height, channels, data }) {
  const counts = new Map();
  let total = 0;
  for (let y = 0; y < height; y += STEP) {
    for (let x = 0; x < width; x += STEP) {
      const at = (y * width + x) * channels;
      const colour = `#${hex(data[at])}${hex(data[at + 1])}${hex(data[at + 2])}`;
      counts.set(colour, (counts.get(colour) ?? 0) + 1);
      total += 1;
    }
  }
  const [colour, count] = [...counts].reduce((most, entry) => (entry[1] > most[1] ? entry : most));
  return count / total < MIN_SHARE ? "mixed" : `${colour} ${Math.round((count / total) * 100)}%`;
}
