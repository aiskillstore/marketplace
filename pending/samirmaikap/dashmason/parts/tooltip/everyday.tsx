/* The three everyday tooltips: the note is a block above the word, or below it when there is no room. */
import { frameOf, moveTo, useTooltip, windowFrame } from './shared';
import type { Frame, TooltipProps } from './shared';

const EDGE = 8;
/** Free room above and below, so the note does not touch the edge of the window. */
const AIR = 14;

function place(tip: HTMLElement, look: string) {
  const button = tip.querySelector('button')!;
  const note = tip.querySelector<HTMLElement>(`.${look}-note`)!;
  const words = note.querySelector<HTMLElement>(`.${look}-text`)!;
  const sign = button.querySelector(`.${look}-sign`) ?? button;
  tip.dataset.place ??= '';
  const word = button.getBoundingClientRect();

  const find = (frame: Frame) => {
    const [left, right] = [frame.left + EDGE, frame.right - EDGE];
    note.style.setProperty('--tooltip-room', `${right - word.left > 210 ? right - word.left : right - left}px`);
    // As wide as its longest line, not wider
    words.style.width = '';
    const range = document.createRange();
    range.selectNodeContents(words);
    words.style.width = `${Math.ceil(range.getBoundingClientRect().width) + 1}px`;
    const { width, height } = note.getBoundingClientRect();
    const isRight = word.left + width > right && word.right - width >= left;
    const x = isRight ? word.right - width : Math.max(left, Math.min(word.left, right - width));
    const [above, below] = [word.top - frame.top - AIR - height, frame.bottom - word.bottom - AIR - height];
    return { x, width, height, isLow: above < 0 && below > above, room: Math.max(above, below) };
  };

  // In a small scrolling box there may be no room. Then the note goes over the edge of the box and is not cut off by it.
  tip.removeAttribute('data-out');
  let best = find(frameOf(tip));
  if (best.room < 0) {
    const free = find(windowFrame());
    tip.toggleAttribute('data-out', free.room > best.room);
    if (free.room > best.room) best = free;
    else best = find(frameOf(tip));
  }

  const { x, width, height, isLow } = best;
  const gap = parseFloat(getComputedStyle(note).getPropertyValue('--tooltip-gap'));
  const mark = sign.getBoundingClientRect();
  tip.dataset.place = isLow ? 'below' : 'above';
  // How far the note goes beyond the word
  tip.style.setProperty('--tooltip-left', `${word.left - x}px`);
  tip.style.setProperty('--tooltip-right', `${x + width - word.right}px`);
  note.style.setProperty('--tooltip-stem', `${mark.left + mark.width / 2 - x}px`);
  moveTo(note, x, isLow ? word.bottom + gap : word.top - gap - height);
}

export function EverydayTooltip({ look, ...props }: TooltipProps & { look: string }) {
  const { host, button, note } = useTooltip(props, (tip) => place(tip, look));
  const { kind = 'word', icon, children } = props;
  return (
    <span {...host} className={look}>
      <button {...button} className={`${look}-word`}>
        {kind === 'button' ? children : <span>{children}</span>}
        {kind === 'word' && (
          <svg className={`${look}-sign`} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9.3 9.3a2.7 2.7 0 1 1 3.9 2.4c-.9.4-1.2 1-1.2 1.9M12 17.2v.01" />
          </svg>
        )}
      </button>
      <span {...note} className={`${look}-note`}>
        {icon && look === 'tooltip-soft' && <span className={`${look}-icon`} aria-hidden="true">{icon}</span>}
        <span className={`${look}-text`}>{props.note}</span>
      </span>
    </span>
  );
}
