import { EverydayAlert } from './everyday';
import type { AlertProps } from './shared';
import './sheet.css';

/** Sheet: all messages on one sheet. The newest comes forward. */
export const AlertSheet = (props: AlertProps) => <EverydayAlert {...props} look="alert-sheet" />;
