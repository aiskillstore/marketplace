'use client';

import type { ChatProps } from './data';
import { EverydayChat } from './everyday';
import './two-tone.css';

/** Two-tone: who can read it stands in a block of colour, joined to the messages. */
export const ChatTwoTone = (props: ChatProps) => <EverydayChat look="chat-two-tone" {...props} />;
