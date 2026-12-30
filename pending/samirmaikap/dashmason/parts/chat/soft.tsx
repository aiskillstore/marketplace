'use client';

import type { ChatProps } from './data';
import { EverydayChat } from './everyday';
import './soft.css';

/** Soft: what stays in the team lies in a soft tray. What goes out has the deep colour. */
export const ChatSoft = (props: ChatProps) => <EverydayChat look="chat-soft" {...props} />;
