import { EverydayLabels, EverydayStatus } from './everyday';
import type { StatusLabelsProps, StatusProps } from './shared';
import './two-tone.css';

/** Two-tone: The icon in a block of colour, joined to its word. */
export const StatusTwoTone = (props: StatusProps) => <EverydayStatus {...props} look="status-two-tone" />;

export const StatusTwoToneLabels = (props: StatusLabelsProps) => <EverydayLabels {...props} look="status-two-tone" />;
