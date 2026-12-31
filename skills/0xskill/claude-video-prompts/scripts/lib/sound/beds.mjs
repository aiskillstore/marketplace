// Music beds: the pieces of the book of tunes as a plan names them, how loud each section level lets them play, and the
// tempo a film may ask for.
import { TUNES } from "../tunes.mjs";

/** What each bed is for. bpm and beatsPerBar set the grid that cues can snap to. */
export const BEDS = Object.fromEntries(Object.entries(TUNES).map(([name, { bpm, beatsPerBar = 4, mood }]) => [name, { bpm, beatsPerBar, mood }]));

/** Music section levels, from least to most. */
export const LEVELS = ["off", "intro", "soft", "full"];

const NEAR = 0.15; // how far a film's tempo may be from the one a piece is written in: beyond that it is another piece

/** What is wrong with the bed a plan names or with its tempo, in words; undefined when both are fine. */
export const bedProblem = ({ bed, bpm }) => {
  if (!(bed in BEDS)) return `"bed" must be one of ${Object.keys(BEDS).join(", ")}`;
  const own = BEDS[bed].bpm;
  const [low, high] = [1 - NEAR, 1 + NEAR].map((share) => Number((own * share).toFixed(1)));
  if (bpm === undefined || (typeof bpm === "number" && bpm >= low && bpm <= high)) return undefined;
  return `"bpm" ${JSON.stringify(bpm)} is too far from the ${own} that "${bed}" is written in: give ${low} to ${high}, or take another bed`;
};
