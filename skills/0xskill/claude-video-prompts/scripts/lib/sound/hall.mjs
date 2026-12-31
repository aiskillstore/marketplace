// The hall a bed rings in: the one the short films play the book of tunes in, with the same share of each part.
import { SR } from "./audio.mjs";

/** How much of each part of a piece rings in the hall. */
export const ECHO = { lead: 0.3, harmony: 0.35, bass: 0.05, drums: 0.1 };

/** A small hall: eight ringing delays per side, so that notes made in code do not sound dry. */
export const hall = (input, offset) => {
  const wet = new Float32Array(input.length);
  for (const ms of [29.7, 37.1, 41.1, 43.7, 50.3, 56.9, 61.7, 68.3]) {
    const line = new Float32Array(Math.round(((ms + offset) / 1000) * SR));
    let soft = 0;
    for (let i = 0, k = 0; i < input.length; i += 1, k = (k + 1) % line.length) {
      const out = line[k];
      soft += 0.35 * (out - soft);
      line[k] = input[i] + soft * 0.8;
      wet[i] += out / 8;
    }
  }
  return wet;
};
