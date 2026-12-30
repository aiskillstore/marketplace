'use client';

import { Everyday } from './everyday';
import type { UptimeProps } from './shared';
import './sheet.css';

/** Sheet: all services on one sheet with thin lines between. The one with the longest fault comes forward. */
export const UptimeSheet = (props: UptimeProps) => <Everyday chart={props} className="uptime-sheet" beside={[63, 221]} />;
