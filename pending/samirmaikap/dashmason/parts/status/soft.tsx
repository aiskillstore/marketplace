import { EverydayLabels, EverydayStatus } from './everyday';
import type { StatusLabelsProps, StatusProps } from './shared';
import './soft.css';

/** Soft: A soft label with a round icon. */
export const StatusSoft = (props: StatusProps) => <EverydayStatus {...props} look="status-soft" />;

export const StatusSoftLabels = (props: StatusLabelsProps) => <EverydayLabels {...props} look="status-soft" />;
