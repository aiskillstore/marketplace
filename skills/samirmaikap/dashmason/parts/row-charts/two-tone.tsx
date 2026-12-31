/* Two-tone: the name in a block of colour, joined to its charts. The open one is deep. */
import type { RowChartsProps } from './data';
import { RowChartsEveryday } from './everyday';
import './two-tone.css';

export function RowChartsTwoTone(props: RowChartsProps) {
  return <RowChartsEveryday {...props} look="two-tone" />;
}
