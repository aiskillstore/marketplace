import { Everyday } from './everyday';
import type { CalendarProps } from './shared';
import './soft.css';

/** Every day is a soft block. Each event has a round icon for its kind. */
export const CalendarSoft = (props: CalendarProps) => <Everyday {...props} look="cal-soft" />;
