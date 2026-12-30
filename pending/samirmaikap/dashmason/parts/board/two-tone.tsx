'use client';
import { BoardEveryday } from './everyday';
import type { BoardProps } from './shared';
import './two-tone.css';

/** Two-tone: the stage in a block of colour, joined to the cards under it. */
export const BoardTwoTone = (props: BoardProps) => <BoardEveryday look="two-tone" {...props} />;
