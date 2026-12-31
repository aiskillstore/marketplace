import { EverydayPopup } from './everyday';
import type { PopupProps } from './shared';
import './soft.css';

/** Soft: soft blocks with a round tick for everything that is picked. */
export function PopupSoft(props: PopupProps) {
  return <EverydayPopup look="soft" {...props} />;
}
