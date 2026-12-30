import { DrawnTooltip } from './drawn';
import type { TooltipProps } from './shared';
import { box, outline, startOf } from './shapes';
import type { Way } from './shapes';

const WAY: Way = {
  opensAbove: true,
  draw: (space) => {
    const { a, b, w, h, isAbove, top } = space;
    const word = box(0, 0, a, b, [9, 9, 9, 9]);
    if (isAbove) return { x: 0, y: -h, note: box(-4, -h - 2, Math.max(w, a) + 8, h + b + 6, [13, 13, 13, 13]), word };
    const x = startOf(space, 2);
    const begin = Math.min(-4, top - 2);
    const end = Math.max(b + 4, top + h + 2);
    return {
      x,
      y: top,
      note: outline([
        [-4, -4, 13],
        [x, -4, 6],
        [x, begin, 13],
        [x + w, begin, 13],
        [x + w, end, 13],
        [x, end, 13],
        [x, b + 4, 6],
        [-4, b + 4, 13],
      ]),
      word,
    };
  },
};

export const TooltipNest = (props: TooltipProps) => <DrawnTooltip {...props} look="nest" way={WAY} />;
