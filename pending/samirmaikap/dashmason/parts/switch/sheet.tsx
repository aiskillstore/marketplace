'use client';

import { EverydaySwitch } from './everyday';
import type { SwitchProps } from './shared';
import './sheet.css';

/** One sheet. The knob carries a tick while it is on. */
export const SwitchSheet = (props: SwitchProps) => <EverydaySwitch look="sheet" {...props} />;
