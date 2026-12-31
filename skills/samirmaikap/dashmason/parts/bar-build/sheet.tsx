'use client';

import type { Step } from './data';
import { EverydayBuild, Icon, Way } from './everyday';
import type { Build, BuildProps } from './shared';
import './sheet.css';

const line = (step: Step, amount: string, build: Build) => (
  <>
    <Icon step={step} />
    <span className="build-label">{step.label}</span>
    <b className="build-amount">{amount}</b>
    <span className="build-way">
      <Way from={step.from} sum={step.sum} bill={build.bill} />
    </span>
  </>
);

const look = { className: 'build-sheet', line };

/** Sheet: a bill with a thin bar in every line, from where the sum was to where it is. */
export function BuildSheet(props: BuildProps) {
  return <EverydayBuild {...props} look={look} />;
}
