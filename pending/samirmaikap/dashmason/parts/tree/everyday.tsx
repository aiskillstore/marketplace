import { Card, Count, Name, useTree } from './shared';
import type { TreeProps } from './shared';
import './everyday.css';

/** The markup of Soft, Sheet and Two-tone. They differ only in their styles. */
export function EverydayTree({ look, ...props }: TreeProps & { look: string }) {
  const tree = useTree(props);
  return (
    <Card tree={tree} design={`everyday tree-${look}`} note={tree.say(tree.total)}>
      {(row) => {
        // The last row of a main group
        const last = !tree.rows[tree.rows.indexOf(row) + 1]?.depth || undefined;
        return (
          <>
            <span className="tree-block" data-last={last}>
              <Name row={row} />
            </span>
            {row.group && (
              <Count
                tree={tree}
                row={row}
                mark={
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                }
              />
            )}
          </>
        );
      }}
    </Card>
  );
}
