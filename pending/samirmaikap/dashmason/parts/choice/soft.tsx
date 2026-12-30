'use client';

import { EverydayChoice } from './everyday';
import type { ChoiceProps } from './shared';
import './soft.css';

/** What is ticked takes your colour, and two in a row grow into one block. */
export const ChoiceSoft = (props: ChoiceProps) => <EverydayChoice look="soft" {...props} />;
