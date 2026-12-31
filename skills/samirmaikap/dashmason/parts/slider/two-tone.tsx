import type { Choice, SliderProps } from './data';
import { Everyday } from './everyday';
import './two-tone.css';

/** The bar is cut into blocks. The deep one is what you choose. */
export function SliderTwoTone<V extends Choice = [number, number]>(props: SliderProps<V>) {
  return <Everyday {...props} look="two-tone" />;
}
