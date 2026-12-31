'use client';

import { Everyday } from './everyday';
import type { UptimeProps } from './shared';
import './soft.css';

/** Soft: pale blocks. A round sign says how a service runs today, and a day with a fault stands taller. */
export const UptimeSoft = (props: UptimeProps) => <Everyday chart={props} className="uptime-soft" hasSign beside={[56, 270]} />;
