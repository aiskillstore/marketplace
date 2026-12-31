'use client';

import type { UploadProps } from './data';
import { EverydayUpload } from './everyday';
import './two-tone.css';

/** The name in a block of colour, joined to its size in one line. */
export function UploadTwoTone(props: UploadProps) {
  return <EverydayUpload props={props} look="upload-two-tone" tooBig="isAbove" big={24} room={(width) => width - (width > 342 ? 230 : 178)} />;
}
