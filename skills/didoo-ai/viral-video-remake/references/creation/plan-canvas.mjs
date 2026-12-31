// The plan's aspect grammar, resolution tiers and derived output canvas. The validator reads the
// grammar and tiers; the local assembler resolves the same fields to a canvas here, so validation
// and delivery cannot disagree about the shape of the output.

export const RESOLUTION_SHORT_EDGE = Object.freeze({ '480p': 480, '720p': 720, '1080p': 1080, '4k': 2160 });
export const ASPECT_VALUE = /^(\d+(?:\.\d+)?)[:/](\d+(?:\.\d+)?)$/;

export function aspectRatio(text) {
  const match = typeof text === 'string' ? ASPECT_VALUE.exec(text.trim()) : null;
  if (!match) return undefined;
  const width = Number(match[1]);
  const height = Number(match[2]);
  return width > 0 && height > 0 ? width / height : undefined;
}

function nearestEven(value) {
  const lower = Math.floor(value / 2) * 2;
  const upper = lower + 2;
  return value - lower > upper - value ? upper : lower;
}

export function canvasOf(meta) {
  const tier = meta?.resolution ?? '720p';
  const shortEdge = Object.hasOwn(RESOLUTION_SHORT_EDGE, tier) ? RESOLUTION_SHORT_EDGE[tier] : undefined;
  if (shortEdge === undefined) return undefined;
  const aspect = aspectRatio(meta?.aspect);
  if (aspect === undefined) return undefined;
  if (aspect >= 1) return { width: nearestEven(shortEdge * aspect), height: shortEdge };
  return { width: shortEdge, height: nearestEven(shortEdge / aspect) };
}
