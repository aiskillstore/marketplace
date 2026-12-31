'use client';

import type { CSSProperties } from 'react';
import { isNumeric } from './data';
import { EverydayCard, Line, Row, useEveryday } from './everyday';
import { useWidth } from './letters';
import type { FormProps, Question } from './shared';
import './soft.css';

/** Soft: a soft block for each question. Once it is answered it turns deep blue and joins the ones beside it. */
export function FormSoft(props: FormProps) {
  const form = useEveryday(props);
  const half = (useWidth(form.element, 392) - 10) / 11;
  const wide = ({ label, length }: Question) => Math.max(13 * form.letters(label, 500), 15 * length + 10);
  /** Two numbers stand next to each other when their names and amounts have the room, with a warning sign too. */
  const isPair = ([first, second]: Question[]) => first && second && 76 + wide(first) <= 5 * half && 146 + wide(second) <= 6 * half;
  const rows = pairs(form.questions).flatMap((group) => (isPair(group) ? [group] : group.map((question) => [question])));

  return (
    <EverydayCard form={form} look="form-soft">
      {rows.flatMap((row, index) =>
        row.map((question, column) => {
          const { corners, joints } = joinsOf(rows, index, column);
          const style = { gridColumn: row.length > 1 ? column + 1 : '1 / -1', borderRadius: corners.map((isSquare) => (isSquare ? 0 : 'var(--corner)')).join(' ') };
          return (
            <Row key={question.name} form={form} question={question} style={style}>
              {joints.map(({ side, ...joint }) => (
                <span key={side} className="form-joint" data-side={side} data-bend={joint.bend} data-joined={joint.isJoined} style={joint.style} />
              ))}
              {question.state === 'bad' && (
                <span className="form-warning" aria-hidden="true">
                  <Line path="M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0" />
                </span>
              )}
            </Row>
          );
        }),
      )}
    </EverydayCard>
  );
}

/** Puts two numbers that follow each other into one group. */
function pairs(questions: Question[]) {
  const groups: Question[][] = [];
  for (const question of questions) {
    const [before, full] = groups.at(-1) ?? [];
    if (before && !full && isNumeric(before) && isNumeric(question)) groups.at(-1)?.push(question);
    else groups.push([question]);
  }
  return groups;
}

/** What fills a gap of 10 px. Where the shape turns there, it runs on for 10 px and ends in a small round corner: `low` or `high` is where the loose neighbour lies. */
type Joint = { side: 'left' | 'right' | 'beside'; isJoined: boolean; bend?: 'low' | 'high'; style?: CSSProperties };

/** Which corners of a question are square, clockwise from the upper left one, and the joints to the answered ones above it and at its right. */
function joinsOf(rows: Question[][], row: number, column: number) {
  const isWide = (row: number) => rows[row]?.length === 1;
  /** A question alone in its row lies in both columns. */
  const isDone = (row: number, column: number) => rows[row]?.[isWide(row) ? 0 : column]?.state === 'done';
  const isUpright = (other: number, column: number) => isDone(row, column) && isDone(other, column);
  const isBeside = !isWide(row) && isDone(row, 0) && isDone(row, 1);
  const [first, last] = isWide(row) ? [0, 1] : [column, column];

  const above = (at: number): Joint => {
    const [isHigh, isLow] = [isDone(row - 1, 1 - at), isDone(row, 1 - at)];
    const bend = isHigh === isLow ? undefined : isHigh ? 'low' : 'high';
    const part = isWide(row) ? (isWide(row - 1) ? '100%' : `(100% - 10px) * ${at ? 6 : 5} / 11`) : '100%';
    return { side: at ? 'right' : 'left', isJoined: isUpright(row - 1, at), bend, style: { width: `calc(${part}${bend ? ' + 10px' : ''})` } };
  };
  const joints = isWide(row) && !isWide(row - 1) ? [above(0), above(1)] : [above(first)];
  // The one beside also closes the middle, where four questions meet
  const reach = (other: number) => (isDone(other, 0) && isDone(other, 1) ? -10 : 0);
  if (!isWide(row) && !column) joints.push({ side: 'beside', isJoined: isBeside, style: { top: reach(row - 1), bottom: reach(row + 1) } });

  return {
    corners: [
      isUpright(row - 1, first) || (isBeside && column === 1),
      isUpright(row - 1, last) || (isBeside && column === 0),
      isUpright(row + 1, last) || (isBeside && column === 0),
      isUpright(row + 1, first) || (isBeside && column === 1),
    ],
    joints,
  };
}
