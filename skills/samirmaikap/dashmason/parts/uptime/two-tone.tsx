'use client';

import { Everyday } from './everyday';
import type { UptimeProps } from './shared';
import './two-tone.css';

/** Two-tone: the name of a service and its share in one tone, its days in the other. */
export const UptimeTwoTone = (props: UptimeProps) => <Everyday chart={props} className="uptime-two-tone" beside={[56, 229]} />;
