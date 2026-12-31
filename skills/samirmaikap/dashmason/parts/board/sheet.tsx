'use client';
import { BoardEveryday } from './everyday';
import type { BoardProps } from './shared';
import './sheet.css';

/** Sheet: a column for each stage. The card that you hold comes forward. */
export const BoardSheet = (props: BoardProps) => <BoardEveryday look="sheet" {...props} />;
