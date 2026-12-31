'use client';

import type { ChatProps } from './data';
import { EverydayChat } from './everyday';
import './sheet.css';

/** Sheet: the talk on one sheet. What goes to the client reaches over its edge. */
export const ChatSheet = (props: ChatProps) => <EverydayChat look="chat-sheet" {...props} />;
