import type { Choice, SliderProps } from './data';
import { Everyday } from './everyday';
import './soft.css';

/** Round handles on a round bar. Every dot is an item, filled when it is in. */
export function SliderSoft<V extends Choice = [number, number]>(props: SliderProps<V>) {
  return <Everyday {...props} look="soft" />;
}
