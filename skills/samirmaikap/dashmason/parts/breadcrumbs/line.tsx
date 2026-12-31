import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon, Opener, Sign, follow, keepFocus, listOf, useRedraw, wordsOf } from './shared';
import type { BreadcrumbsProps, Page } from './shared';
import './shared.css';
import './line.css';

type LineProps = BreadcrumbsProps & {
  look: string;
  /** Icons in the pieces, and an arrow between them. */
  hasIcons?: boolean;
  /** The pages before and after this one look in from the sides. */
  hasSides?: boolean;
  /** A button on each piece that opens the pages beside it. */
  hasBeside?: boolean;
  /** The first page may be folded away too. */
  foldsHome?: boolean;
  /** How often the pieces may get smaller, see `data-step` in the styles. */
  steps?: number;
};

type Fold = { folded: number[]; step: number };

/** Measures every piece at its full width and finds out which pages have to go behind the button. */
function foldOf(list: HTMLElement, order: number[], steps: number, sides: boolean): Fold {
  const before = list.dataset.step;
  const room = list.parentElement!.clientWidth - parseFloat(getComputedStyle(list.parentElement!).paddingRight);
  list.dataset.measuring = '';
  const found = (() => {
    for (let step = 0; step <= steps; step++) {
      list.dataset.step = `${step}`;
      const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
      const more = list.querySelector('.breadcrumbs-more')!.getBoundingClientRect().width + gap;
      const wide = [...list.children].filter((piece) => !piece.matches('.breadcrumbs-more')).map((piece) => piece.getBoundingClientRect().width + gap);
      const whole = wide.reduce((sum, width) => sum + width, -gap);
      for (let count = 0; count <= order.length; count++) {
        // The names of the pages before and after go sooner than a page of the path
        if (count && !step && sides) break;
        // Never one alone, unless there is only one
        if (count === 1 && order.length > 1) continue;
        const folded = order.slice(0, count);
        const width = folded.reduce((rest, at) => rest - wide[at]!, whole + (count ? more : 0));
        if (width <= room + 0.5 || (step === steps && count === order.length)) return { folded, step };
      }
    }
    return { folded: [], step: 0 };
  })();
  delete list.dataset.measuring;
  list.dataset.step = before;
  return found;
}

/** The path on one line, with the title below it if there is one. */
export function Line({ look, hasIcons, hasSides, hasBeside, foldsHome, steps = 0, items, title, note, value, children, before, after, onNavigate, labels }: LineProps) {
  const words = wordsOf(labels);
  const frame = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [{ folded, step }, setFold] = useState<Fold>({ folded: [], step: 0 });
  useRedraw(frame);

  const [previous] = listOf(before);
  const [next] = listOf(after);
  const sides = !!hasSides && !!(previous ?? next);
  // The page one step up and the open page always stay. What lies between goes first
  const last = items.length - 1;
  const order = items.map((_, at) => at).slice(1, -2);
  if (foldsHome && last > 1) order.push(0);
  useLayoutEffect(() => {
    // Not on the screen yet
    if (!frame.current?.clientWidth || !list.current?.children.length) return;
    keepFocus(frame.current);
    const found = foldOf(list.current, order, steps, sides);
    if (found.step !== step || found.folded.join() !== folded.join()) setFold(found);
  });

  const isFolded = (at: number) => folded.includes(at);
  const icon = (page: Page) => hasIcons && page.icon && <Icon>{page.icon}</Icon>;
  const name = (label: string) => (
    <span className="breadcrumbs-name" title={label}>
      {label}
    </span>
  );
  const arrow = (at: number) => hasIcons && at > 0 && <Sign name="right" />;
  const plain = (page: Page): Page => (hasIcons ? page : { label: page.label, href: page.href });
  const count = `${folded.length}`;
  const first = Math.min(...folded);
  // Every second piece has another shade, and the first one has round corners
  const position = (at: number) => (at <= first ? at : at - folded.length + 1);
  const marks = (at: number) => ({ 'data-alt': position(at) % 2 || undefined, 'data-start': !position(at) || undefined });
  const more = (
    <li key="more" className="breadcrumbs-more" hidden={!folded.length} {...(folded.length ? marks(first) : {})}>
      {hasIcons && <Sign name="right" />}
      <Opener label={words.morePages.replace('{count}', count)} pages={items.filter((_, at) => isFolded(at)).map(plain)} onNavigate={onNavigate}>
        <Sign name="dots" />
        <span>{words.more.replace('{count}', count)}</span>
      </Opener>
    </li>
  );

  return (
    <div ref={frame} className={`breadcrumbs breadcrumbs-line ${look}`}>
      {!!items.length && (
        <nav aria-label={words.path}>
          <ol ref={list} role="list" data-step={step}>
            {items.map((crumb, at) => (
              <Fragment key={crumb.href}>
                {at === (folded.length ? first : 0) && more}
                {at === last ? (
                  <li className="breadcrumbs-now" data-sides={sides || undefined} {...marks(at)}>
                    {arrow(at)}
                    {sides && <Side page={previous} label={words.before} like={crumb.label} sign="left" onNavigate={onNavigate} />}
                    <span className="breadcrumbs-here" aria-current="page">
                      {icon(crumb)}
                      {name(crumb.label)}
                    </span>
                    {sides && <Side page={next} label={words.after} like={crumb.label} sign="right" onNavigate={onNavigate} />}
                  </li>
                ) : (
                  <li hidden={isFolded(at)} data-first={!at || undefined} {...(isFolded(at) ? {} : marks(at))}>
                    {arrow(at)}
                    <a href={crumb.href} onClick={follow(crumb.href, onNavigate)}>
                      {icon(crumb)}
                      {name(crumb.label)}
                    </a>
                    {hasBeside && !!crumb.beside?.length && (
                      <Opener label={words.beside.replace('{page}', crumb.label)} pages={crumb.beside.map(plain)} current={crumb.href} onNavigate={onNavigate}>
                        <Sign name="down" />
                      </Opener>
                    )}
                  </li>
                )}
              </Fragment>
            ))}
          </ol>
        </nav>
      )}
      {(title || note || value || children) && (
        <div className="breadcrumbs-below">
          <div>
            {title && <h1>{title}</h1>}
            {(note || value) && <p>{[note, value].filter(Boolean).join(', ')}</p>}
          </div>
          {children}
        </div>
      )}
    </div>
  );
}

type SideProps = { page?: Page; label: string; like: string; sign: 'left' | 'right'; onNavigate: BreadcrumbsProps['onNavigate'] };

/** The page before or after this one. At the end of the list its place stays empty, so that nothing moves. */
function Side({ page, label, like, sign, onNavigate }: SideProps): ReactNode {
  const inside = (
    <>
      <Sign name={sign} />
      <span>{page?.label ?? like}</span>
    </>
  );
  if (!page) {
    return (
      <span className="breadcrumbs-side" aria-hidden="true" data-sign={sign} data-none>
        {inside}
      </span>
    );
  }
  return (
    <a className="breadcrumbs-side" data-sign={sign} href={page.href} aria-label={label.replace('{page}', page.label)} onClick={follow(page.href, onNavigate)}>
      {inside}
    </a>
  );
}
