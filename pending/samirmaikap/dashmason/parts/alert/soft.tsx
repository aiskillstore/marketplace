import { EverydayAlert } from './everyday';
import type { AlertProps } from './shared';
import './soft.css';

/** Soft: a soft block with a round sign. */
export const AlertSoft = (props: AlertProps) => <EverydayAlert {...props} look="alert-soft" />;
