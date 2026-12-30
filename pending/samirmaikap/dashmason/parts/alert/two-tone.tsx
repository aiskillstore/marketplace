import { EverydayAlert } from './everyday';
import type { AlertProps } from './shared';
import './two-tone.css';

/** Two-tone: the sign in a block of colour, joined to the words. */
export const AlertTwoTone = (props: AlertProps) => <EverydayAlert {...props} look="alert-two-tone" />;
