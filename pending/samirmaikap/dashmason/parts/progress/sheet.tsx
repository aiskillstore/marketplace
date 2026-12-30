import type { ProgressProps } from './shared';
import { JobList } from './everyday';
import './sheet.css';

/** The first job comes forward. The others are lines on the same sheet. */
export const ProgressSheet = (props: ProgressProps) => <JobList {...props} look="sheet" />;
