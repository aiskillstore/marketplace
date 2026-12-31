'use client';

import type { Step } from './data';
import { EverydayBuild, Icon, Way } from './everyday';
import type { Build, BuildProps } from './shared';
import './soft.css';

/** A column for every line, at its place, and the total as the last one. */
const chart = (build: Build, markOf: (step: Step) => { className: string; 'data-step': number }) => (
  <div className="build-columns" aria-hidden="true">
    {build.steps.map((step) => {
      const { className, ...rest } = markOf(step);
      return (
        <span key={step.label} className={`build-column ${className}`} {...rest}>
          <Way from={step.from} sum={step.sum} bill={build.bill} isUpright />
        </span>
      );
    })}
    <span className="build-column is-total">
      <Way from={0} sum={build.sum} bill={build.bill} isUpright />
    </span>
  </div>
);

const line = (step: Step, amount: string) => (
  <>
    <Icon step={step} />
    <span className="build-label">{step.label}</span>
    <b className="build-amount">{amount}</b>
  </>
);

const look = { className: 'build-soft', chart, line };

/** Soft: columns that step up and down to the total, over the list. */
export function BuildSoft(props: BuildProps) {
  return <EverydayBuild {...props} look={look} />;
}
