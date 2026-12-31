import type { ProgressProps } from './shared';
import { JobList } from './everyday';
import './soft.css';

/** A thick round bar for the first job, and a small one for every other. */
export const ProgressSoft = (props: ProgressProps) => <JobList {...props} look="soft" />;
