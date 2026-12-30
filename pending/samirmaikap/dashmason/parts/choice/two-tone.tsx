'use client';

import { EverydayChoice } from './everyday';
import type { ChoiceProps } from './shared';
import './two-tone.css';

/** Box and name in a block of colour, joined to the price. */
export const ChoiceTwoTone = (props: ChoiceProps) => <EverydayChoice look="two-tone" {...props} />;
