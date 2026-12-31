// The project frame rate is a delivery choice, not a measured reference fact.
//
// The validator and reference gate must read the same legal set; the scaffold must use that set and
// the authoring default below. Keeping the set here stops those readers from encoding different
// rules; check-plan-values compares the plan-values page with this module.

export const FRAME_RATES = Object.freeze([24, 25, 30, 50, 60]);

// The rate a new plan uses when the task does not ask for another cadence. The reference measure is
// evidence; it does not choose this value.
export const DEFAULT_FRAME_RATE = 30;

export function isFrameRate(value) {
  return Number.isInteger(value) && FRAME_RATES.includes(value);
}
