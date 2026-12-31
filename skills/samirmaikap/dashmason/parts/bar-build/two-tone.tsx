'use client';

import type { Step } from './data';
import { EverydayBuild, Icon, Way } from './everyday';
import { widthOf } from './measure';
import type { Build, BuildProps } from './shared';
import './two-tone.css';

/** The room beside the names on the narrowest card. */
const ROOM = 157;

/** Does the step begin under its own amount? Then it is painted pale, so the amount stays easy to read. */
function isUnder({ from, sum }: Step, amount: string, { steps }: Build) {
  const sums = steps.map((step) => step.sum);
  const [low, high] = [Math.min(0, ...sums), Math.max(0, ...sums)];
  return ((Math.min(from, sum) - low) / (high - low || 1)) * ROOM < 14 + widthOf(amount, 16);
}

const line = (step: Step, amount: string, build: Build) => (
  <>
    <span className="build-label">
      <Icon step={step} />
      <span>{step.label}</span>
    </span>
    <span className={`build-value${isUnder(step, amount, build) ? ' is-under' : ''}`}>
      <Way from={step.from} sum={step.sum} bill={build.bill} />
      <b className="build-amount">{amount}</b>
    </span>
  </>
);

const look = { className: 'build-two-tone', line };

/** Two-tone: every line in its own colour, joined to the step it makes on the way. */
export function BuildTwoTone(props: BuildProps) {
  return <EverydayBuild {...props} look={look} />;
}
