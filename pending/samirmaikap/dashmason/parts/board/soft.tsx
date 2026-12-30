'use client';
import { BoardEveryday } from './everyday';
import type { BoardProps } from './shared';
import './soft.css';

/** Soft: every stage is a soft tray, every card a block with a picture on it. */
export const BoardSoft = (props: BoardProps) => <BoardEveryday look="soft" {...props} />;
