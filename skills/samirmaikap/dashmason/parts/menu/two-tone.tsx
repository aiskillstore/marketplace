'use client';

import { List } from './list';
import type { MenuProps } from './shared';
import './two-tone.css';

const look = { look: 'two-tone', gap: 3, rowGap: 3, rowWidth: 320, isUnderSecond: true };

/** The icons run on below the button, joined to the names. */
export const MenuTwoTone = (props: MenuProps) => <List {...props} look={look} />;
