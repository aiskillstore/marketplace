/* ease.js — curves by job.  Cinematic UI kit.
 *
 * Named eases as pure functions of t (0–1 → 0–1), a registration for GSAP strings, CSS strings for
 * transitions, and a deterministic damped spring. No dependencies, no CustomEase plugin, no clock.
 * The curve set is distilled from the MIT-licensed stageshow kit by Benji Taylor.
 *
 *   import { EASE, EASE_CSS, registerEases, spring, bezier } from './ease.js';
 *   registerEases(gsap);                                         // once, before any scene is authored
 *   tl.to(rig, { z: 4, duration: 1.8, ease: 'inShot' }, 0);      // a timed move
 *   enter.fromTo(frame, { xPercent: 8 }, { xPercent: 0, ease: 'outOfCut' }); // shaping a scrubbed clip
 *   el.style.transition = `transform 0.45s ${EASE_CSS.fold}`;    // plain CSS
 *
 * Scrubbed clips keep ease 'none': the visitor's hand is the ease. These curves are for beats that
 * PLAY on a clock (intro, entry-then-play, click-driven cuts, page transitions, hover, UI) and for
 * shaping where movement concentrates inside a scrubbed clip. Every frame stays a pure function of t.
 */

/* Cubic-bezier solver: Newton steps, bisection as the safety net. Returns t => y for a curve that
 * starts at (0,0), ends at (1,1) and has control points (x1,y1), (x2,y2). Same maths as CSS. */
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (s) => ((ax * s + bx) * s + cx) * s;
  const Y = (s) => ((ay * s + by) * s + cy) * s;
  const dX = (s) => (3 * ax * s + 2 * bx) * s + cx;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let s = t;
    for (let i = 0; i < 8; i++) {                       // Newton
      const err = X(s) - t;
      if (Math.abs(err) < 1e-6) return Y(s);
      const d = dX(s);
      if (Math.abs(d) < 1e-6) break;
      s -= err / d;
    }
    let lo = 0, hi = 1; s = t;                           // bisection
    for (let i = 0; i < 40; i++) {
      const err = X(s) - t;
      if (Math.abs(err) < 1e-6) break;
      if (err > 0) hi = s; else lo = s;
      s = (lo + hi) / 2;
    }
    return Y(s);
  };
}

/* The control points, one per job. Duration is the usual range for the curve. */
export const BEZIER = {
  inShot:   [0.65, 0, 0.1, 1],      // a move inside a shot (push-in, pan, a long drift): peaks near 40 %, long soft tail. 1.4–2.7 s
  intoCut:  [0.8, 0, 0.1, 1],       // the half of a move that ends in a cut: accelerates into it. 0.4–0.9 s
  outOfCut: [0.05, 0.85, 0.3, 1],   // the half after a cut: arrives at speed, settles. 0.6–0.8 s (up to 1.6 s for a big pull-back)
  travel:   [0.45, 0, 0.1, 1],      // one object crossing the frame, or a camera push. 1.0–1.4 s
  arrive:   [0.25, 0.8, 0.25, 1],   // arrival from nowhere: comes in already moving, no bounce. 0.8–1.1 s
  settle:   [0.22, 1, 0.36, 1],     // UI settle: toggles, highlights, widths, menus. 0.25–0.6 s
  roll:     [0.32, 0.72, 0, 1],     // rolling text and digits, in and out on the same curve. ~0.42 s
  fold:     [0.4, 0, 0.2, 1],       // height, fold, drawer: carries its neighbours. ~0.45 s
  leave:    [0.4, 0, 1, 1],         // exit: ease-in, shorter than the entrance. ~0.24 s
};

export const EASE = Object.fromEntries(Object.entries(BEZIER).map(([k, p]) => [k, bezier(...p)]));
export const EASE_CSS = Object.fromEntries(Object.entries(BEZIER).map(([k, p]) => [k, `cubic-bezier(${p.join(', ')})`]));

/* Damped spring, sampled deterministically: t (0–1 of `duration` seconds) → y. Rest at 1. zeta < 1
 * overshoots, 1 does not; omega is stiffness (rad/s). Scaled so y(1) is exactly 1. For local accents
 * only (an icon growing, a chip settling), never for the page's camera or type. */
export function spring({ zeta = 0.7, omega = 15, duration = 0.5 } = {}) {
  const raw = (s) => {
    if (zeta < 1) {
      const wd = omega * Math.sqrt(1 - zeta * zeta);
      return 1 - Math.exp(-zeta * omega * s) * (Math.cos(wd * s) + (zeta * omega / wd) * Math.sin(wd * s));
    }
    if (zeta === 1) return 1 - Math.exp(-omega * s) * (1 + omega * s);
    const r = omega * Math.sqrt(zeta * zeta - 1), a = -zeta * omega + r, b = -zeta * omega - r;
    return 1 - (a * Math.exp(b * s) - b * Math.exp(a * s)) / (a - b);
  };
  const end = raw(duration);
  return (t) => (t <= 0 ? 0 : t >= 1 ? 1 : raw(t * duration) / end);
}

/* The two accents worth keeping. */
export const SPRING = {
  grow:   { zeta: 0.7, omega: 15, duration: 0.5 },     // a small thing growing in: ~4 % overshoot, rests by 0.5 s
  settle: { zeta: 0.98, omega: 19, duration: 0.38 },   // shrinking or landing, no overshoot
};

/* Any t => y as a CSS linear() easing, for transitions that cannot call JS. */
export function linearCss(fn, samples = 48) {
  const pts = [];
  for (let i = 0; i <= samples; i++) pts.push(+fn(i / samples).toFixed(4));
  return `linear(${pts.join(', ')})`;
}

/* GSAP: ease: 'intoCut' etc. Also registers 'springGrow' and 'springSettle'. */
export function registerEases(gsap = globalThis.gsap) {
  if (!gsap || !gsap.registerEase) throw new Error('registerEases needs GSAP (pass it, or load it on window.gsap)');
  for (const [name, fn] of Object.entries(EASE)) gsap.registerEase(name, fn);
  gsap.registerEase('springGrow', spring(SPRING.grow));
  gsap.registerEase('springSettle', spring(SPRING.settle));
  return gsap;
}
