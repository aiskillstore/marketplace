import { EverydayEmpty } from './everyday';
import type { EmptyProps } from './shared';
import './sheet.css';

/** Sheet: the sheet is empty, line after line. The way on lies across it. */
export function EmptySheet(props: EmptyProps) {
  return <EverydayEmpty look="sheet" {...props} />;
}
