'use client';

import type { UploadProps } from './data';
import { EverydayUpload } from './everyday';
import './soft.css';

/** Every photo is a soft tile. The round sign says: in, on its way, or too big. */
export function UploadSoft(props: UploadProps) {
  return <EverydayUpload props={props} look="upload-soft" big={22} />;
}
