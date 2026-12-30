import { EverydayPopup } from './everyday';
import type { PopupProps } from './shared';
import './sheet.css';

/** Sheet: the items on one sheet. The main button comes forward over both edges. */
export function PopupSheet(props: PopupProps) {
  return <EverydayPopup look="sheet" {...props} />;
}
