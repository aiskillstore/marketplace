import type { Choice, SliderProps } from './data';
import { Everyday } from './everyday';
import './sheet.css';

/** The stretch you choose comes forward, with a handle at each end. */
export function SliderSheet<V extends Choice = [number, number]>(props: SliderProps<V>) {
  return <Everyday {...props} look="sheet" />;
}
