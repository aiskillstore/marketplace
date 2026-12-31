import { Pair, StatusTable } from './table';
import type { LabelProps } from './table';
import { isFinished } from './shared';
import type { StatusLabelsProps, StatusProps } from './shared';
import './nest.css';

/** Nest: one item, one shape. The open part lies inside and grows until it fills it. */
export const StatusNest = (props: StatusProps) => <StatusTable {...props} {...LOOK} />;

export const StatusNestLabels = (props: StatusLabelsProps) => <Pair {...props} {...LOOK} />;

const LOOK = {
  look: 'status-nest status-words',
  Payment: ({ state }: LabelProps) => <span className="status-nest-case" data-tone={state.tone}>{state.name}</span>,
  Progress: Inside,
};

function Inside({ state, mate, steps }: LabelProps) {
  const isWhole = isFinished(state) && isFinished(mate);
  const share = isFinished(state) ? 1 : Math.min(1, state.at / Math.max(1, steps.length - 2));
  const gap = 7 - 4 * share;
  return (
    <span className="status-nest-case" data-tone={mate.tone}>
      <span className="status-nest-inside" data-tone={state.tone} data-whole={isWhole || undefined} style={{ margin: `${gap}px ${gap}px ${gap}px 0`, borderRadius: 6.5 + 2 * share }}>
        {state.name}
      </span>
    </span>
  );
}
