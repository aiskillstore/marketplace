'use client';

import { EverydaySwitch } from './everyday';
import type { SwitchProps } from './shared';
import './two-tone.css';

/** Off and On side by side. The coloured half is the one that counts. */
export const SwitchTwoTone = (props: SwitchProps) => <EverydaySwitch look="two-tone" {...props} />;
