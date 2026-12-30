import { memo, useState } from 'react';
import type { CSSProperties, FocusEvent, PointerEvent, ReactNode } from 'react';
import type { Bill, Step } from './data';
import { Card, colourOf, useBuild } from './shared';
import type { Build, BuildProps } from './shared';
import './everyday.css';

type Look = {
  className: string;
  /** What stands between the figure and the list. With it the figure stands at the top, without it under the list. */
  chart?: (build: Build, markOf: (step: Step) => { className: string; 'data-step': number }) => ReactNode;
  /** One line of the list. `amount`: how much it is, written short where the long one has no room. */
  line: (step: Step, amount: string, build: Build) => ReactNode;
};

/** The card that Soft, Sheet and Two-tone share: the figure, and a list of all lines in the order of the bill. */
export function EverydayBuild(props: BuildProps & { look: Look }) {
  const { look } = props;
  const build = useBuild(props);
  const { steps, kept, total, stepAt, events } = build;
  const [pointed, setPointed] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const find = (name?: string) => steps.find(({ label }) => label === name);
  const shown = find(pointed) ?? find(focused) ?? kept;

  const pointing = {
    onPointerOver: ({ target }: PointerEvent) => setPointed(stepAt(target)?.label),
    onPointerLeave: () => setPointed(undefined),
    onFocus: ({ target }: FocusEvent) => setFocused(target.matches(':focus-visible') ? stepAt(target)?.label : undefined),
    onBlur: () => setFocused(undefined),
  };
  const markOf = (step: Step) => ({
    className: `${colourOf(step, 2)}${step === shown ? ' is-on' : ''}${shown && step.index > shown.index ? ' is-later' : ''}`,
    'data-step': step.index,
  });
  // The figure always has the long amount, and one size for all of them
  const longest = Math.max(...[total, ...steps.map(({ sumAmount }) => sumAmount)].map(({ long }) => long.length));
  const kind = steps.some(({ amount }) => amount.long.length > 13) ? 'brief' : 'long';
  const figure = (
    <p className="build-sum" aria-live="polite" style={{ '--length': longest } as CSSProperties}>
      <span>{shown?.name ?? build.totalName}</span>
      <b>{(shown?.sumAmount ?? total).long}</b>
    </p>
  );
  return (
    <Card build={{ ...build, events: { ...events, ...pointing } }} className={`build-everyday ${look.className}${shown ? ' has-shown' : ''}${longest > 11 ? ' is-long' : ''}`}>
      <h3 className="build-title">{build.title}</h3>
      {look.chart && figure}
      {look.chart?.(build, markOf)}
      <ul className="build-list" role="list">
        {steps.map((step) => {
          const { className, ...rest } = markOf(step);
          return (
            <li key={step.label}>
              <button type="button" className={`build-item ${className}`} aria-pressed={step === kept} aria-label={step.spoken} {...rest}>
                {look.line(step, step.amount[kind], build)}
              </button>
            </li>
          );
        })}
      </ul>
      {!look.chart && figure}
    </Card>
  );
}

export const Icon = ({ step: { icon } }: { step: Step }) =>
  icon && (
    <span className="build-icon" aria-hidden="true">
      {icon}
    </span>
  );

/** A step at its place: from where the sum was to where it is, on one scale for the whole bill. Under it the ground up to there. */
export const Way = memo(function Way({ from, sum, bill: { steps, isEmpty }, isUpright = false }: { from: number; sum: number; bill: Bill; isUpright?: boolean }) {
  const sums = steps.map((step) => step.sum);
  const [low, high] = [Math.min(0, ...sums), Math.max(0, ...sums)];
  const place = (at: number) => ((at - low) / (high - low || 1)) * 100;
  /** `least`: so many pixels long it stays, and inside its track, so it can be seen. */
  const stretch = (one: number, other: number, least = 0) => {
    const [start, end] = [place(Math.min(one, other)), place(Math.max(one, other))];
    const [at, long] = [`min(${start.toFixed(2)}%, 100% - ${least}px)`, `max(${(end - start).toFixed(2)}%, ${least}px)`];
    return isUpright ? { bottom: at, height: long } : { left: at, width: long };
  };
  // Where the sum crosses zero there is no ground
  const near = from * sum < 0 ? 0 : Math.abs(from) < Math.abs(sum) ? from : sum;
  return (
    <>
      <span className="build-ground" style={isEmpty ? { inset: 0 } : stretch(0, near)} />
      {sum !== from && <span className="build-step" style={stretch(from, sum, isUpright ? 6 : 4)} />}
    </>
  );
});
