/* The seven drawn tooltips: word and note are one piece, drawn from the measured words. */
import { frameOf, moveTo, useTooltip, windowFrame } from './shared';
import type { Frame, TooltipProps } from './shared';
import type { Way } from './shapes';
import './drawn.css';

/** Room between the drawing and the edge of the window. */
const EDGE = 4;
const LINE = 20;

/** The figure under the word, marked with `data-tooltip-keep`. */
function keptBy(tip: HTMLElement) {
  const word = tip.getBoundingClientRect();
  for (let around = tip.parentElement; around; around = around.parentElement) {
    const marked = [...around.querySelectorAll('[data-tooltip-keep]')].map((kept) => kept.getBoundingClientRect());
    if (marked.length) return marked.find(({ left, right, bottom }) => left < word.right && right > word.left && bottom > word.top);
  }
}

/** The widths of the lines in the note. */
function linesOf(note: HTMLElement) {
  const lines: { top: number; left: number; right: number }[] = [];
  const range = document.createRange();
  range.selectNodeContents(note);
  for (const { top, left, right } of range.getClientRects()) {
    const line = lines.find((other) => Math.abs(other.top - top) < 4);
    if (!line) lines.push({ top, left, right });
    else Object.assign(line, { left: Math.min(line.left, left), right: Math.max(line.right, right) });
  }
  return lines.map(({ left, right }) => Math.ceil(right - left) + 22);
}

function place(tip: HTMLElement, { draw, opensAbove, widths, first = 0, line = LINE, hasLines }: Way) {
  const word = tip.querySelector('button')!;
  const note = tip.querySelector<HTMLElement>('.tooltip-note')!;
  const art = tip.querySelector<SVGSVGElement>('.tooltip-art')!;
  const shape = art.querySelector('g')!;
  const [notePath, secondPath, wordPath] = shape.querySelectorAll('path');
  tip.dataset.place ??= '';
  note.style.translate = '';

  const [a, b] = [word.offsetWidth, word.offsetHeight];
  const home = word.getBoundingClientRect();
  const kept = keptBy(tip);
  const all = widths ?? [...(note.textContent!.length > 70 ? [290] : []), 240, 210, 170, 130, 104];
  const spots = (opensAbove ? [true, false] : [false]).flatMap((isAbove) => [{ isAbove, isLeft: false }, { isAbove, isLeft: true }]);
  // The widest that fits comes first, so a note is never a tower of short lines while there is room on the other side.
  const tries = [
    ...spots.flatMap((spot) => all.slice(0, first).map((width) => ({ ...spot, width }))),
    ...all.slice(first).flatMap((width) => spots.map((spot) => ({ ...spot, width }))),
  ];

  const find = (frame: Frame) => {
    let best;
    for (const { isAbove, isLeft, width } of tries) {
      const padding = isAbove ? (line === LINE ? 6 : 0) : (b - line) / 2;
      const css = `line-height: ${line}px; padding-block: ${padding}px;`;
      note.style.cssText = `width: max-content; max-width: ${width}px; ${css}`;
      const lines = linesOf(note);
      const [w, h] = [Math.max(...lines), note.offsetHeight];
      // Beside the word the note ends on the line of the word, if the window lets it begin that high.
      const room = frame.top - home.top + EDGE;
      const top = b - h >= room ? b - h : room > -6 ? 0 : room;
      const reach = kept ? (isLeft ? home.right - kept.left : kept.right - home.left) + 8 : a;
      const drawing = draw({ a, b, w, h, lines, isAbove, top, reach });
      const x = isLeft ? a - drawing.x - w : drawing.x;

      notePath!.setAttribute('d', drawing.note);
      wordPath!.setAttribute('d', drawing.word);
      secondPath!.setAttribute('d', drawing.second ?? '');
      const drawn = shape.getBBox();
      const left = home.left + (isLeft ? a - drawn.x - drawn.width : drawn.x);
      const above = home.top + drawn.y;
      const cut = [frame.left + EDGE - left, left + drawn.width - frame.right + EDGE, frame.top + EDGE - above, above + drawn.height - frame.bottom + 2];
      const words = { left: home.left + x, top: home.top + drawing.y };
      const isOnFigure = kept && words.left < kept.right && words.left + w > kept.left && words.top < kept.bottom && words.top + h > kept.top + 4;
      const fault = cut.reduce((sum, much) => sum + Math.max(0, much), 0) + (isOnFigure ? 1e4 : 0);
      if (!best || fault < best.fault) best = { fault, drawing, isAbove, isLeft, words, css: `width: ${w}px; ${css}` };
      if (!fault) break;
    }
    return best!;
  };

  // In a small scrolling box there may be no room. Then the note goes over the edge of the box and is not cut off by it.
  let best = find(frameOf(tip));
  const free = best.fault ? find(windowFrame()) : best;
  const isOut = free.fault < best.fault;
  if (isOut) best = free;

  const { drawing, isAbove, isLeft, words, css } = best;
  tip.dataset.place = isAbove ? 'above' : 'beside';
  tip.toggleAttribute('data-out', isOut);
  notePath!.setAttribute('d', drawing.note);
  wordPath!.setAttribute('d', drawing.word);
  secondPath!.setAttribute('d', drawing.second ?? '');
  shape.setAttribute('transform', isLeft ? `translate(${a}) scale(-1 1)` : '');
  note.style.cssText = `${css} text-align: ${isLeft && hasLines ? 'right' : 'left'};`;
  moveTo(note, words.left, words.top);
  moveTo(art, home.left, home.top);
}

export function DrawnTooltip({ look, way, ...props }: TooltipProps & { look: string; way: Way }) {
  const { host, button, note } = useTooltip(props, (tip) => place(tip, way));
  return (
    <span {...host} className={`tooltip tooltip-${look}`}>
      <svg className="tooltip-art" aria-hidden="true">
        <g>
          <path className="tooltip-art-note" />
          <path className="tooltip-art-second" />
          <path className="tooltip-art-word" />
        </g>
      </svg>
      <button {...button} className="tooltip-word">
        {props.children}
      </button>
      <span {...note} className="tooltip-note">
        {props.note}
      </span>
    </span>
  );
}
