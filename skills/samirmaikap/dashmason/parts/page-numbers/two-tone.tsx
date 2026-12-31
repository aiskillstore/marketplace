'use client';

import { EverydayPages } from './everyday';
import type { PageNumbersProps } from './shared';
import './two-tone.css';

/** One joined bar. The page you are on is a word and a number. */
export const PageNumbersTwoTone = (props: PageNumbersProps) => <EverydayPages look="page-numbers-two-tone" {...props} />;
