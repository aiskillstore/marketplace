'use client';

import type { UploadProps } from './data';
import { EverydayUpload } from './everyday';
import './sheet.css';

/** Everything on one sheet. The photo on its way comes forward. */
export function UploadSheet(props: UploadProps) {
  return <EverydayUpload props={props} look="upload-sheet" big={28} />;
}
