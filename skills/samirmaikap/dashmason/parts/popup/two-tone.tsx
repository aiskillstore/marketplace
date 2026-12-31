import { EverydayPopup } from './everyday';
import type { PopupProps } from './shared';
import './two-tone.css';

/** Two-tone: the title in a deep block, joined to what you fill in. */
export function PopupTwoTone(props: PopupProps) {
  return <EverydayPopup look="two-tone" {...props} />;
}
