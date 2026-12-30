import { EverydayLabels, EverydayStatus } from './everyday';
import type { StatusLabelsProps, StatusProps } from './shared';
import './sheet.css';

/** Sheet: A label with an outline and a clear sign. Done has a deep round sign. */
export const StatusSheet = (props: StatusProps) => <EverydayStatus {...props} look="status-sheet" />;

export const StatusSheetLabels = (props: StatusLabelsProps) => <EverydayLabels {...props} look="status-sheet" />;
