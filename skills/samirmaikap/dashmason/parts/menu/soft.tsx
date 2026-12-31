'use client';

import { List } from './list';
import type { MenuProps } from './shared';
import './soft.css';

const look = { look: 'soft', gap: 2, rowGap: 2, rowWidth: 274 };

/** Button and menu share one outline. Every action has its round icon. */
export const MenuSoft = (props: MenuProps) => <List {...props} look={look} />;
