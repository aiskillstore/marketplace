import { useRef } from 'react';
import type { CSSProperties } from 'react';
import { initialsOf, sum, useBoard, useBrowserEffect } from './shared';
import type { BoardItem, BoardProps } from './shared';
import './everyday.css';

/** The board of Soft, Sheet and Two-tone: a column for each stage. */
export function BoardEveryday({ look, ...props }: BoardProps & { look: string }) {
  const { stages } = props;
  const board = useBoard(props);
  const { labels, money, lists, held, landed, selected } = board;
  const inHand = board.find(held?.value);
  const shown = lists.map((list, stage) => {
    const rest = list.filter((item) => item !== inHand);
    if (inHand && held?.to === stage) rest.splice(held.at, 0, inHand);
    return rest;
  });
  const all = lists.flat();
  const totals = lists.map((list) => money(sum(list, ({ amount }) => amount)));
  const tabStop = board.current && board.find(board.current) ? board.current : all[0]?.value;

  const area = useRef<HTMLDivElement>(null);
  /* The neighbours glide to their new places. */
  const before = useRef({ width: 0, places: new Map<string, [number, number]>() });
  useBrowserEffect(() => {
    const box = area.current!.getBoundingClientRect();
    const places = new Map<string, [number, number]>();
    const isSame = before.current.width === box.width && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const card of area.current!.querySelectorAll('li')) {
      const list = card.parentElement!.getBoundingClientRect();
      const value = card.querySelector<HTMLElement>('[data-value]')!.dataset.value!;
      const x = list.x - box.x + area.current!.scrollLeft + card.offsetLeft;
      const y = list.y - box.y + card.offsetTop;
      const [oldX, oldY] = before.current.places.get(value) ?? [x, y];
      if (isSame && (oldX !== x || oldY !== y)) card.animate([{ transform: `translate(${oldX - x}px, ${oldY - y}px)` }, {}], { duration: 160, easing: 'ease-out' });
      places.set(value, [x, y]);
    }
    before.current = { width: box.width, places };
  });

  /** The card goes between the cards under the pointer. Near an edge the board or the stage scrolls. */
  const over = (x: number, y: number) => {
    const hand = board.now.current.held!;
    const box = area.current!;
    const columns = [...box.children];
    const under = columns.findIndex((column) => x < column.getBoundingClientRect().right + 5);
    const stage = under < 0 ? columns.length - 1 : under;
    const list = columns[stage]!.querySelector('ul')!;
    const [edges, listEdges] = [box.getBoundingClientRect(), list.getBoundingClientRect()];
    if (y > listEdges.bottom - 40) list.scrollTop += 9;
    if (y < listEdges.top + 40) list.scrollTop -= 9;
    if (x > edges.right - 40) box.scrollLeft += 9;
    if (x < edges.left + 40) box.scrollLeft -= 9;

    const at = y - listEdges.top + list.scrollTop;
    const cards = [...list.children] as HTMLElement[];
    const mine = cards.find((card) => 'held' in card.dataset);
    if (mine && hand.refused === undefined && at >= mine.offsetTop && at < mine.offsetTop + mine.offsetHeight) return;
    board.aim(stage, cards.filter((card) => card !== mine && card.offsetTop + card.offsetHeight / 2 < at).length);
  };

  const isRefused = held?.refused !== undefined;
  const say =
    held && inHand
      ? {
          kind: isRefused ? 'bad' : 'on',
          icon: isRefused ? ICONS.bad : ICONS.right,
          text: isRefused ? labels.cannot(inHand.label, stages[held.refused!]!.label) : labels.goes(inHand.label, stages[held.to]!.label),
          more: isRefused ? inHand.blocked : labels[held.by === 'keys' ? 'keys' : 'drop'],
        }
      : landed && { kind: 'done', icon: ICONS.tick, text: landed.text, more: undefined };

  return (
    <section
      ref={board.root}
      className={`board-everyday board-${look}`}
      aria-labelledby={board.id}
      data-moving={!!held || undefined}
      onKeyDown={board.onKeyDown}
      onKeyUp={board.onKeyUp}
    >
      <header className="board-everyday-top" data-busy={!!say || undefined}>
        <div className="board-everyday-head">
          <h3 id={board.id}>{props.title}</h3>
          <p>
            {labels.count(all.length)}, {money(sum(all, ({ amount }) => amount))}
          </p>
        </div>
        {say && (
          <div className="board-everyday-say" data-say={say.kind}>
            <Icon path={say.icon} />
            <div className="board-everyday-news">
              <span>
                <b>{say.text}</b>
                {say.more && <span>{say.more}</span>}
              </span>
              {!held && landed?.undo && (
                <button type="button" className="board-everyday-undo" data-undo onClick={board.undo}>
                  {labels.undo}
                </button>
              )}
            </div>
          </div>
        )}
      </header>
      <div ref={area} className="board-everyday-stages" data-tight={stages.length > 5 || undefined} style={{ '--stages': stages.length, '--letters': Math.max(...totals.map((total) => total.length)) } as CSSProperties} {...board.pullOf(over)}>
        {stages.map(({ value, label, icon }, stage) => {
          const count = labels.count(lists[stage]!.length);
          const total = totals[stage]!;
          return (
            <section
              key={value}
              className="board-everyday-stage"
              aria-label={`${label}, ${count}, ${total}`}
              data-to={(held?.to === stage && !isRefused) || undefined}
              data-refused={held?.refused === stage || undefined}
              data-many={shown[stage]!.length > 8 || undefined}
            >
              <h4 className="board-everyday-heading">
                {icon && (
                  <span className="board-everyday-icon" aria-hidden="true">
                    {icon}
                  </span>
                )}
                <span className="board-everyday-name">{label}</span>
                <span className="board-everyday-total">
                  {held?.refused === stage ? (
                    <>
                      <Icon path={ICONS.lock} />
                      {labels.notYet}
                    </>
                  ) : (
                    <>
                      <b>{total}</b>
                      <span>{count}</span>
                    </>
                  )}
                </span>
              </h4>
              <div className="board-everyday-tray">
                <ul>
                  {shown[stage]!.map((item) => (
                    <li
                      key={item.value}
                      className="board-everyday-card"
                      data-held={item === inHand || undefined}
                      data-on={item === selected || (!held && landed?.value === item.value) || undefined}
                      data-blocked={!!item.blocked || undefined}
                    >
                      <Card {...{ item, board, tabStop }} />
                      {item === inHand && !isRefused && <p className="board-everyday-lands">{labels.lands}</p>}
                      {item === selected && <Open {...{ item, stage, stages, board }} />}
                    </li>
                  ))}
                </ul>
                {!shown[stage]!.length && <p className="board-everyday-none">{labels.none}</p>}
              </div>
            </section>
          );
        })}
      </div>
      <p className="board-everyday-hidden" role="status">
        {board.news}
      </p>
    </section>
  );
}

type Inside = { item: BoardItem; board: ReturnType<typeof useBoard> };

function Card({ item, board, tabStop }: Inside & { tabStop?: string }) {
  const button = board.buttonOf(item);
  return (
    <button
      className="board-everyday-button"
      {...button}
      tabIndex={item.value === tabStop ? 0 : -1}
      // With a finger a pull scrolls the page. There a card moves with the buttons inside it.
      onPointerDown={(event) => event.pointerType !== 'touch' && button.onPointerDown(event)}
    >
      <span className="board-everyday-face" aria-hidden="true">
        <span>{item.picture ?? initialsOf(item)}</span>
      </span>
      <span className="board-everyday-words">
        <b>{item.label}</b>
        <span>{board.money(item.amount)}</span>
        <span className="board-everyday-wait" data-late={(!item.blocked && item === board.late) || undefined}>
          {!item.blocked && item === board.late && <Icon path={ICONS.clock} />}
          {item.blocked ?? item.wait}
        </span>
      </span>
    </button>
  );
}

/** What an open card shows, and where it can go. */
function Open({ item, stage, stages, board }: Inside & { stage: number; stages: BoardProps['stages'] }) {
  const { labels } = board;
  return (
    <div className="board-everyday-open">
      <p>{[item.note, item.wait && labels.waiting(item.wait.replace(' ', '\u00a0'))].filter(Boolean).join(', ')}</p>
      {item === board.late && <p>{labels.longest}</p>}
      {item.blocked && board.solve && (
        <button type="button" data-action data-solve onClick={() => board.solve!(item)}>
          {labels.solve}
        </button>
      )}
      {(!item.blocked || (!board.solve && stage > 0)) && (
        <>
          <p className="board-everyday-move">{labels.move}</p>
          {stages.map(
            ({ value, label }, to) =>
              to !== stage &&
              board.mayGo(item, to) && (
                <button key={value} type="button" data-action onClick={() => board.moveTo(item, to)}>
                  <Icon path={to < stage ? ICONS.left : ICONS.right} />
                  {label}
                </button>
              ),
          )}
        </>
      )}
    </div>
  );
}

const ICONS = {
  bad: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0',
  right: 'M9 6l6 6-6 6',
  left: 'M15 6l-6 6 6 6',
  tick: 'M5 12.5l4.5 4.5L19 7.5',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
};

const Icon = ({ path }: { path: string }) => (
  <span className="board-everyday-icon" aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <path d={path} />
    </svg>
  </span>
);
