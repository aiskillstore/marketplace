/* Sheet: one sheet. The open row comes forward in light blue. */
import type { RowChartsProps } from './data';
import { RowChartsEveryday } from './everyday';
import './sheet.css';

export function RowChartsSheet(props: RowChartsProps) {
  return <RowChartsEveryday {...props} look="sheet" />;
}
