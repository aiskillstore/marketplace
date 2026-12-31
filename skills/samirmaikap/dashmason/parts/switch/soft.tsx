'use client';

import { EverydaySwitch } from './everyday';
import type { SwitchProps } from './shared';
import './soft.css';

/** The round icon and the switch both turn deep. */
export const SwitchSoft = (props: SwitchProps) => <EverydaySwitch look="soft" {...props} />;
