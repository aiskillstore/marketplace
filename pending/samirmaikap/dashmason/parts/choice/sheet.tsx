'use client';

import { EverydayChoice } from './everyday';
import type { ChoiceProps } from './shared';
import './sheet.css';

/** One sheet with ticks. With radios the picked line comes forward. */
export const ChoiceSheet = (props: ChoiceProps) => <EverydayChoice look="sheet" {...props} />;
