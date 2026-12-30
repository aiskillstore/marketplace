/* Soft: soft blocks. The open row is a white one with a deep edge. */
import type { RowChartsProps } from './data';
import { RowChartsEveryday } from './everyday';
import './soft.css';

export function RowChartsSoft(props: RowChartsProps) {
  return <RowChartsEveryday {...props} look="soft" />;
}
