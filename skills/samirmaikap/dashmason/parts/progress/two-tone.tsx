import type { ProgressProps } from './shared';
import { JobList } from './everyday';
import './two-tone.css';

/** Done, at work and left are joined blocks, each as wide as its amount. */
export const ProgressTwoTone = (props: ProgressProps) => <JobList {...props} look="two-tone" />;
