'use client';

import { EverydayPages } from './everyday';
import type { PageNumbersProps } from './shared';
import './soft.css';

/** Every page is a soft block. The one you are on is outlined and says so. */
export const PageNumbersSoft = (props: PageNumbersProps) => <EverydayPages look="page-numbers-soft" {...props} />;
