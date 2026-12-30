import { Everyday } from './everyday';
import type { CalendarProps } from './shared';
import './two-tone.css';

/** The date in a block of colour, joined to what is on that day. */
export const CalendarTwoTone = (props: CalendarProps) => <Everyday {...props} look="cal-two-tone" />;
