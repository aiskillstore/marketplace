'use client';

import { JoinedPopup } from './joined';
import { arms, box, tie } from './outline';
import type { Drawing, Frame } from './outline';
import type { PopupProps } from './shared';
import './nest.css';

/** Nest: the row opens up into a case, and what you do with it lies inside. */
export function PopupNest(props: PopupProps) {
  return <JoinedPopup {...props} look={look} />;
}

const look = { name: 'nest', place: 'around', draw } as const;

function draw(frame: Frame): Drawing {
  const { width, height, panel, head, choices, row } = frame;
  const corner = panel ? 0 : 26;
  const isLow = row !== undefined && row.bottom > height - corner;
  return [
    {
      part: 'head',
      paths: [
        box(0, 0, width, height, corner),
        ...(isLow ? tie(frame, { out: 0, across: 22, corner }) : []),
        ...arms(frame, { left: 0, right: width, top: corner, bottom: height - corner, across: 22 }),
      ],
    },
    { part: 'body', paths: [box(10, head.bottom, width - 20, height - head.bottom - 10, 18)] },
    choices && { part: 'choices', paths: [box(20, choices.y, width - 40, choices.height, 12)] },
  ];
}
