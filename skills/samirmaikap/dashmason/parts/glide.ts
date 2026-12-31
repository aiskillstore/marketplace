/* Lets every change inside a box move instead of jump: what opens unrolls, what closes rolls up, what moves on slides to its new place, what is new fades in.
   One call for a whole page:  const page = useRef<HTMLElement>(null); useEffect(() => glide(page.current), []);  <main ref={page}>
   It only watches. Nothing in a component has to know about it, and with "reduce motion" switched on it does nothing at all.
   The page has its final layout at once. Only the picture moves, so a component that measures itself always reads the right numbers. */

type Seen = { x: number; y: number; w: number; h: number; full: number; left: number; top: number; look: Record<string, string>; text: string; up: Element | null; nth: number; display: string; sight: string; skin: string[]; edge: number; box: boolean; free: boolean };
const LOOK = ['backgroundColor', 'color', 'boxShadow', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor'] as const;
const SKINS = ['::before', '::after'];
const QUIET = /^(aria-(label|value|desc|controls|owns|active)|title|id|name|for|href|src|alt|value|tabindex)/; // marks that change nothing one could see
const EASE = 'cubic-bezier(.22, .06, .08, 1)';
const cut = (bottom: string) => `inset(-30px -30px ${bottom} -30px)`, OPEN = cut('-30px'), SHUT = cut('100%'); // only the lower edge moves, the shadow stays
const roots = new Set<Element>(); // inside another box that is watched already, a box rests: one hand is enough

export function glide(root: Element | null, ms = 440): () => void {
  if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  let was = new Map<Element, Seen>(), copy = new Map<Element, Element>(), until = 0, rest = 0, held = false, goal = false; // goal: `was` says where things are going, not where they are
  let news: MutationRecord[] = [], soon: ResizeObserver | null = null, live: Map<Element, Seen> | null = null;
  const led = new Set<Element>(), half = new Set<Element>(), whole = new Set<Element>(), known = new WeakSet<Element>(); // led by somebody else, stopped half open, and boxes on a ground that is drawn anew
  const mine = new Set<Animation>(), ghosts = new Set<Element>(), often = new WeakMap<Element, { time: number; n: number }>(), rolls = new Map<Element, { a: Animation; from: number; to: number }>();

  const on = (a: Animation) => (a.effect as KeyframeEffect).target!, free = (e: Element) => ![...led].some((l) => l.contains(e)) && ![...whole].some((w) => w !== e && w.contains(e)), inDrawing = (e: Element) => !!(e as SVGElement).ownerSVGElement;
  const part = (e: Element, h: number) => { const r = rolls.get(e), far = r?.a.effect?.getComputedTiming().progress; return r && far != null ? r.from + (r.to - r.from) * far : h; }; // how much of it is open at this moment
  const place = (e: Element, o = root.getBoundingClientRect()) => { const r = e.getBoundingClientRect(); return { x: r.x - o.x, y: r.y - o.y, w: r.width, h: r.height }; };
  const see = () => {
    const all = new Map<Element, Seen>(), o = root.getBoundingClientRect(), shut = new Set<Element>(); // folded to nothing, with all that is in it: not there
    for (const e of root.querySelectorAll('*')) {
      const up = e.parentElement as Element; if (shut.has(up)) { shut.add(e); continue; }
      if (up.closest('svg') || /^(STYLE|SCRIPT|OPTION|BR)$/.test(e.tagName) || !e.getClientRects().length || [...ghosts].some((g) => g.contains(e))) continue;
      const css = getComputedStyle(e), at = place(e, o), line = css.borderTopStyle === 'none' ? 0 : parseFloat(css.borderTopWidth);
      if (at.h < 1 && at.w > 1 && css.overflowY !== 'visible') { shut.add(e); continue; }
      all.set(e, { ...at, h: part(e, at.h), full: at.h, left: e.scrollLeft, top: e.scrollTop, look: Object.fromEntries(LOOK.map((k) => [k, k.startsWith('border') && !line ? '' : css[k]])), display: css.display, sight: css.visibility, text: (e.textContent ?? '').trim(), up, nth: [...up.children].indexOf(e),
        skin: SKINS.map((p) => { const c = getComputedStyle(e, p); return c.content === 'none' || c.display === 'none' || / 0\)$|transparent/.test(c.backgroundColor) ? '' : c.backgroundColor; }),
        edge: line, box: css.clipPath === 'none' && (!!line || css.boxShadow !== 'none' || css.backgroundImage !== 'none' || css.overflowY !== 'visible' || !/ 0\)$|transparent/.test(css.backgroundColor)), free: css.overflowY === 'visible' || e.scrollHeight <= e.clientHeight + 1 });
    }
    return all;
  };
  // How everything looked when it stood still. What goes away is shown the way it was, not with the words it got on leaving
  const keep = () => { if (soon) return settle(); was = see(); goal = false; const all = [...root.querySelectorAll('*')], then = [...(root.cloneNode(true) as Element).querySelectorAll('*')]; copy = new Map(all.map((e, i) => [e, then[i]!])); };
  const settle = () => { clearTimeout(rest); rest = window.setTimeout(keep, Math.max(60, until - performance.now())); };
  const play = (e: Element, from: Keyframe, to: Keyframe, long = ms, pseudoElement?: string) => { const a = e.animate([from, to], { pseudoElement, duration: held ? long * 0.4 : long, easing: held ? 'linear' : EASE }); mine.add(a); const end = () => { mine.delete(a); if (rolls.get(e)?.a === a) rolls.delete(e); if (e.hasAttribute('data-ghost')) e.remove(); }; a.onfinish = a.oncancel = end; return a; };
  const inFlow = (e: Element) => { const css = getComputedStyle(e); return css.display !== 'inline' && css.position !== 'absolute' && css.position !== 'fixed'; };
  const broad = (s: Seen, all: Map<Element, Seen>) => { const up = s.up && all.get(s.up); return !up || s.w > up.w * 0.55; };

  // Everything that is on its way stops for a moment, so whoever measures now reads the final places. Before the next picture it goes on from where it was
  const halt = () => {
    rolls.forEach((_, e) => half.add(e));
    [...mine].forEach((a) => { if (!ghosts.has(on(a))) a.cancel(); });
  };
  // A component may measure itself right after a change. An observer made this moment is asked last, after all of them and before anything is painted
  const begin = () => { if (!soon) (soon = new ResizeObserver(run)).observe(root); };

  const hear = (all: MutationRecord[]) => {
    // Where the ground of a box is a drawing, made from what the box measured, it changes as one piece. Half of it on its way would no longer fit the other half
    new Set(all.flatMap((m) => (m.target as Element).closest?.('svg') ?? [...m.addedNodes].filter((n) => n.nodeName === 'svg'))).forEach((s) => {
      const svg = s as Element, up = svg.parentElement; if (known.has(svg) || !up || !root.contains(up) || up === root) return; known.add(svg);
      const a = svg.getBoundingClientRect(), b = up.getBoundingClientRect(); if (getComputedStyle(svg).position !== 'absolute' || a.width < b.width * 0.8 || a.height < b.height * 0.8) return;
      whole.add(up); [...mine].forEach((one) => { if (!ghosts.has(on(one)) && !free(on(one))) one.cancel(); });
    });
    // What was set and set back is no news, and neither is what this file did itself
    const first = new Map<Node, Map<string, string | null>>();
    all.forEach((m) => { if (m.type !== 'attributes') return; const marks = first.get(m.target) ?? new Map<string, string | null>(); if (!marks.has(m.attributeName!)) marks.set(m.attributeName!, m.oldValue); first.set(m.target, marks); });
    const list = all.filter((m) => {
      if (m.type === 'childList') return [...m.addedNodes, ...m.removedNodes].some((n) => !(n as Element).hasAttribute?.('data-ghost'));
      if (m.type !== 'attributes') return true;
      const e = m.target as Element, name = m.attributeName!; return !QUIET.test(name) && first.get(e)!.get(name) !== e.getAttribute(name) && !inDrawing(e);
    });
    if (!list.length) return;
    if ([...roots].some((r) => r !== root && r.contains(root))) return settle();
    // What hangs on the hand follows the hand, and what gets a new style or new words in every frame is being moved by somebody else already
    const time = performance.now(), hot = (m: MutationRecord) => (m.type === 'characterData' ? m.target.parentElement : m.attributeName === 'style' ? (m.target as Element) : null);
    const now = [...new Set(list.flatMap((m) => hot(m) ?? []))].filter((e) => { const l = often.get(e), n = !l || time - l.time > 50 ? 0 : time - l.time < 5 ? l.n : l.n + 1; often.set(e, { time, n }); return held || n > 1; });
    now.forEach((e) => led.add(e));
    if (now.length) { if (!held) [...mine].forEach((a) => { if (!free(on(a))) a.cancel(); }); settle(); }
    if (!list.some((m) => !now.includes(hot(m)!))) return soon ? undefined : led.clear();
    // A second change in the middle of the first one, without a hand. The page has changed already, so where things are is worked out later: where they are now, minus how far their goal has moved
    if (!soon) { live = goal && mine.size ? see() : null; if (live) was.forEach((s, e) => { if (!live!.has(e)) s.h = part(e, s.h); }); halt(); }
    news.push(...list); begin();
  };

  const run = () => {
    soon?.disconnect(); soon = null; hear(watch.takeRecords()); (soon as ResizeObserver | null)?.disconnect(); soon = null;
    const list = news, then = live, now = see(); news = []; live = null;
    then?.forEach((l, e) => { const s = was.get(e), n = now.get(e); if (s && n) was.set(e, { ...s, x: s.x + l.x - n.x, y: s.y + l.y - n.y, w: s.w + l.w - n.w, h: s.h + l.h - n.h, look: l.look }); });

    // Which thing is which? A part may write its content anew, or give an old button new words. So a thing is known by its words: under the same parent, then anywhere. What has no words, or words nobody had before, is what stands in its place
    const same = (e: Element) => was.has(e) && was.get(e)!.text === now.get(e)!.text, pool = [...was].filter(([e]) => !now.has(e) || !same(e));
    const twin = new Map<Element, Element>(), used = new Set<Element>(), words = new Set([...now].filter(([e]) => !same(e)).map(([, n]) => n.text));
    now.forEach((n, e) => {
      if (same(e)) return void twin.set(e, e);
      const up = n.up === root ? root : n.up && twin.get(n.up); if (!up) return;
      const main = (x: Element) => x.getAttribute('class')?.split(' ')[0], like = pool.filter(([l]) => !used.has(l) && (l.tagName === e.tagName || (main(e) && main(l) === main(e)))), name = (t: string) => t.length > 1 && /\p{L}/u.test(t), said = name(n.text) && n.text.length < 80, spare = (s: Seen) => !(name(s.text) && words.has(s.text)); // a bare number is no name: the 13th of this month is not the 13th of the next
      const hit = (said ? like.find(([, s]) => s.up === up && s.text === n.text) ?? like.find(([, s]) => s.text === n.text) : undefined) ?? like.find(([l, s]) => l === e && spare(s)) ?? like.find(([l, s]) => s.up === up && s.nth === n.nth && main(l) === main(e) && spare(s));
      if (hit) { twin.set(e, hit[0]); used.add(hit[0]); }
    });
    const old = (e: Element) => { const t = twin.get(e); return t && was.get(t); };
    const fresh = [...now.keys()].filter((e) => !twin.has(e) && free(e) && (now.get(e)!.up === root || twin.has(now.get(e)!.up as Element)));
    const left = pool.filter(([e, s]) => !now.has(e) && !used.has(e) && s.up && (now.has(s.up) ? free(s.up) && !whole.has(s.up) : s.up === root));

    // 1. What is new unrolls, if it takes the whole width or hangs far down, or else fades in
    fresh.forEach((e) => { const n = now.get(e)!; if (n.up !== root && e.tagName !== 'svg' && (inFlow(e) ? broad(n, now) : n.h > 90)) rolls.set(e, { a: play(e, { clipPath: SHUT, opacity: inFlow(e) ? 0 : 1 }, { clipPath: OPEN, opacity: 1 }), from: 0, to: n.h }); else play(e, { opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1 }); });
    // 2. A box that is higher now shows the rest of itself bit by bit. One that is lower keeps its old ground for a while: shadows of its own colour, which push nothing around
    now.forEach((n, e) => {
      const o = old(e), more = o ? n.h - o.h : 0; if (!o || !free(e) || !(n.box || half.has(e)) || Math.abs(more) < 1 || n.display === 'inline') return;
      const run = (from: Keyframe, to: Keyframe) => void rolls.set(e, { a: play(e, from, to), from: o.h, to: n.h });
      if (more > 0) return run({ clipPath: cut(`${more}px`) }, { clipPath: OPEN });
      const ground = n.look.backgroundColor!, step = Math.max(8, n.h - 2 * parseFloat(getComputedStyle(e).borderBottomLeftRadius)), rows = Array.from({ length: Math.min(12, Math.ceil(-more / step)) }, (_, i) => -more - i * step);
      const shade = (k: number) => [...rows.map((y) => `0 ${y * k}px 0 -${n.edge}px ${ground}`), ...(n.edge ? rows.map((y) => `0 ${y * k}px 0 0 ${n.look.borderBottomColor}`) : []), ...(n.look.boxShadow === 'none' ? [] : [n.look.boxShadow])].join(', ');
      const clear = / 0\)$|transparent/.test(ground), air = clear && n.look.boxShadow === 'none' ? 0 : 30, css = getComputedStyle(e), loose = n.free && css.overflowY !== 'visible' ? { overflow: 'visible', ...(css.display === 'block' && { display: 'flow-root' }), ...(css.minWidth === 'auto' && { minWidth: '0px' }), ...(css.minHeight === 'auto' && { minHeight: '0px' }) } : {}; // what still slides up in it is not cut off, and the box stays as large as it is
      run({ ...loose, clipPath: cut(`${more - air}px`), ...(clear ? {} : { boxShadow: shade(1) }) }, { ...loose, clipPath: cut(`${-air}px`), ...(clear ? {} : { boxShadow: shade(0) }) });
    });
    // 3. What is not where it was slides from there. From the outside in: what a parent already does for its children is measured with them
    const o = root.getBoundingClientRect();
    now.forEach((n, e) => {
      const before = old(e); if (!before || !free(e) || n.display === 'inline') return;
      const at = place(e, o), more = before.w - at.w, dy = before.y - at.y, dx = [0, 0.5, 1].map((k) => before.x - at.x + more * k).reduce((a, b) => (Math.abs(b) < Math.abs(a) - 0.5 ? b : a)); // words on the right side keep their right edge
      if (Math.hypot(dx, dy) > 1) play(e, { translate: `${dx}px ${dy}px` }, { translate: '0px 0px' });
    });
    // 4. What goes away rolls up, or fades if it was only a small thing. A copy does that over everything else, the thing itself is gone at once
    left.forEach(([e, s]) => {
      const m = e.isConnected ? null : list.find((r) => r.type === 'childList' && [...r.removedNodes].includes(e)), home = e.isConnected ? e.parentNode : m?.target; if (!home?.isConnected || s.w < 2 || s.h < 1) return;
      const g = (copy.get(e) ?? e).cloneNode(true) as HTMLElement;
      [g, ...g.querySelectorAll('*')].forEach((c) => c.removeAttribute('id')); g.removeAttribute('hidden'); g.style.setProperty('display', s.display, 'important'); g.style.visibility = s.sight;
      g.setAttribute('data-ghost', ''); g.setAttribute('aria-hidden', 'true'); g.inert = true; ghosts.add(g);
      Object.assign(g.style, { position: 'absolute', left: '0', top: '0', right: 'auto', bottom: 'auto', margin: '0', boxSizing: 'border-box', width: `${s.w}px`, height: `${s.full}px` });
      const next = e.isConnected ? e : m!.nextSibling; home.insertBefore(g, next?.parentNode === home ? next : null);
      const at = place(g, o), translate = `${s.x - at.x}px ${s.y - at.y}px`, row = broad(s, was) && e.tagName !== 'svg' && s.up !== root;
      if (row || s.h > 90) play(g, { clipPath: cut(`${s.full - s.h}px`), opacity: 1, translate }, { clipPath: SHUT, opacity: row ? 0 : 1, translate }, row ? ms : ms * 0.8); else play(g, { opacity: 1, translate }, { opacity: 0, translate }, ms * 0.55);
    });
    // 5. Colours and words
    now.forEach((n, e) => {
      const b = old(e); if (!b || !free(e)) return;
      // A ground that is painted beside the content (::before, ::after) comes and goes as well. The one that goes needs a copy without content, below everything
      SKINS.forEach((p, i) => { if (n.skin[i] && b.skin[i] !== n.skin[i]) play(e, b.skin[i] ? { backgroundColor: b.skin[i] } : { opacity: 0 }, {}, ms, p); });
      if (b.skin.some((c, i) => c && !n.skin[i]) && copy.has(twin.get(e)!)) {
        const g = copy.get(twin.get(e)!)!.cloneNode(false) as HTMLElement; g.removeAttribute('id'); g.setAttribute('data-ghost', ''); g.setAttribute('aria-hidden', 'true');
        Object.assign(g.style, { position: 'absolute', inset: '0', margin: '0', width: 'auto', height: 'auto', zIndex: '-1' }); if (getComputedStyle(e).position === 'static') return;
        ghosts.add(g); e.prepend(g); play(g, { opacity: 1 }, { opacity: 0 }); play(e, { rotate: '0deg' }, { rotate: '0deg' }); // a rotation of nothing keeps the copy inside
      }
      const keys = LOOK.filter((k) => b.look[k] !== n.look[k] && !(k === 'boxShadow' && rolls.has(e)));
      if (keys.length) play(e, Object.fromEntries(keys.map((k) => [k, b.look[k]])), {}); // no end is given: it runs towards the colour the thing has by then, also if the pointer has left it meanwhile
      if (b.text !== n.text && !e.childElementCount && !held && !/\d/.test(n.text)) play(e, { opacity: 0.3 }, { opacity: 1 }, ms * 0.6);
    });
    was = now; goal = true; until = performance.now() + ms + 260; led.clear(); half.clear(); whole.forEach((w) => { if (!w.isConnected) whole.delete(w); }); watch.takeRecords(); settle();
  };

  const watch = new MutationObserver(hear), size = new ResizeObserver(settle);
  // One look right before a press can change something: where everything is at this moment, also in the middle of a movement, and which colour it has under the pointer
  const hand = (e: Event) => {
    if (e.type !== 'click') held = !!(e as PointerEvent).buttons;
    const way = [...mine].some((a) => !ghosts.has(on(a)));
    if (soon || (e.type === 'pointermove' ? !held || !way : e.type === 'click' && !way)) return;
    was = see(); goal = false; if (way && e.type !== 'pointermove') { halt(); begin(); }
  };
  // What lies in a list that is scrolled has moved along with it
  const roll = ({ target }: Event) => { const box = target as Element, s = was.get(box); if (s) { const dx = box.scrollLeft - s.left, dy = box.scrollTop - s.top; s.left += dx; s.top += dy; was.forEach((c, e) => { if (e !== box && box.contains(e)) { c.x -= dx; c.y -= dy; } }); } settle(); };
  const hands = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'click', 'keydown'];
  roots.add(root); keep(); size.observe(root); watch.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true });
  hands.forEach((n) => addEventListener(n, hand, { capture: true, passive: true })); addEventListener('scroll', roll, { capture: true, passive: true });
  return () => { roots.delete(root); watch.disconnect(); size.disconnect(); soon?.disconnect(); clearTimeout(rest); [...mine].forEach((a) => a.cancel()); hands.forEach((n) => removeEventListener(n, hand, true)); removeEventListener('scroll', roll, true); };
}
