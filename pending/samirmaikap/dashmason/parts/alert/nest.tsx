import { AlertPage } from './page';
import { box, buttonShape, edge, hook } from './shapes';
import type { AlertProps } from './shared';
import type { Shape, Space } from './shapes';
import './nest.css';

/** Nest: the row is a case with the message in it. The case draws in, column by column, until only the message is left. */
export const AlertNest = (props: AlertProps) => <AlertPage {...props} look="alert-nest" art={art} isWide />;

function art(space: Space): Shape[] {
  const { box: { x, y, w, h }, button, inMenu } = space;
  const right = x + w;
  if (inMenu) return [['quiet', hook(space, 16)], ['ground', box(x + 4, y + 4, w - 8, h - 8, 12)], ...buttonShape(space, 9)];
  const start = Math.min(edge(space)[0], x - 4);
  const shapes: Shape[] = [['quiet', box(start, y, right - start, h, 14)], ['ground', box(x, y + 3, w - 4, h - 6, 11)]];
  const top = Math.min(y + 8, button?.y ?? y);
  return button ? [...shapes, ['button', box(button.x, top, right - 9 - button.x, 2 * y + h - 2 * top, 7)]] : shapes;
}
