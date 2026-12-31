// The plan's closed value sets, as data.
//
//   import { CLOSED } from './plan-closed-sets.mjs';
//
// `validate-plan.mjs` enforces these because a consumer rejects the values before rendering; the page
// the agent reads (plan-values.md) states the same sets for lookup. Keep the two equal when either
// changes: a value that moves on one side is then rejected or offered by the other.
//
// The closed value sets plan fields take. Only sets are here, Bounds on numbers
// live in `validate-plan.mjs` where the reader can see which field they belong to, rather than here
// where a table of enumerations would have to hold a range.
export const CLOSED = {
  layout: ['point', 'area'],
  align: ['start', 'center', 'end'],
  overflow: ['visible', 'clip', 'ellipsis'],
  // `motion.anchor` names where inside the slot's window the change happens; the plan's own
  // vocabulary, like `layout`, not an upstream attribute.
  motionAnchor: ['window', 'start', 'end'],
};
