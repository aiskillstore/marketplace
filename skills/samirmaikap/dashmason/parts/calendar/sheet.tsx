import { Everyday } from './everyday';
import type { CalendarProps } from './shared';
import './sheet.css';

/** One sheet with all days. The day you choose comes forward. */
export const CalendarSheet = (props: CalendarProps) => <Everyday {...props} look="cal-sheet" />;
