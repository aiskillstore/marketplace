# Framer craft — optical surfaces, composition and response

Use these as implementation controls for the chosen invariant, not as a starter skin. First decide
what the visitor must notice and where light comes from. [Production design](production-design.md)
sets the world, and the [creative engine](creative-engine.md) sets the composition.

## L0–L3 optical surface elevation

| Level | Role | Dark OKLCH | Light OKLCH |
| --- | --- | --- | --- |
| L0 | Canvas / uninterrupted ground | `oklch(17% .01 260)` | `oklch(96% .005 260)` |
| L1 | Subtle surface / quiet frame | `oklch(21% .01 260)` | `oklch(98% .004 260)` |
| L2 | Elevated panel / active object | `oklch(25% .01 260)` | `oklch(99% .002 260)` |
| L3 | Floating chrome / primary control | `oklch(30% .012 260)` | `oklch(100% 0 0)` |

Dark levels step by 3–5 lightness percentage points. On a light palette use smaller steps and subtle
ambient shadows. Match hue to the shot while keeping chroma quiet; maintain a separate ink/focus
contrast check. Elevation is a task hierarchy, not four nested wrappers. Keep L0 unframed and use
highlights only where the chosen light could strike.

```css
.surface-elevated {
  background: var(--surface-l2);
  border: 1px solid rgba(255,255,255,0.07);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.08);
}
.surface-floating {
  background: var(--surface-l3);
  border: 1px solid rgba(255,255,255,0.07);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.08), 0 12px 32px rgb(0 0 0 / .2);
}
[data-theme="light"] .surface-elevated {
  border-color: rgb(0 0 0 / .07);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / .75), 0 1px 3px rgb(0 0 0 / .06);
}
```

## Five hero composition archetypes

| Archetype | Build it | Phone cut |
| --- | --- | --- |
| **Full-Bleed Editorial Anchor** | Stretch a responsive `<picture>` across the frame. Match its terminal pixels to the page ground, and use a local scrim only where copy needs it. Set the crop and object position from the asset brief. | Art-direct a portrait crop and move copy to its safe field. Test the bottom seam after grading, not just in the source. |
| **Architectural Asymmetric Split** | Start with `grid-template-columns: minmax(0,7fr) minmax(0,5fr)` or 8:4. Let one uninterrupted field carry air. Register title, subject edge and next section to one grid line; skip a hard divider if light already divides it. | Change width and alignment together. Keep an offset and a quiet field instead of flattening both halves into centered tiles. |
| **Interactive Product Stage** | Put the real product primitive in a bounded stage with one explicit operation and a visible result. Place labels, focus and controls in the DOM above any rendering layer. Reserve L3 for the active controls. | Keep the same operation reachable by touch and keyboard. Ship a useful labeled still before JS and an immediate state switch for reduced motion. |
| **Typographic Monument + Macro Insert** | Treat display type as the visual mass. For Latin, start at `clamp(3rem, 11vw, 13rem)`, `line-height: .88`, and `letter-spacing: -.04em`, then tune to the actual face. Interrupt the rhythm with one close-up of a real detail. | Recompose line groups and move the macro insert to the new reading seam. Fit CJK to its own glyph metrics and language line breaks. |
| **Z-Depth Occlusion Hero** | Use `isolation: isolate` and intentional z-layers: plate, live masthead, then an alpha cutout. Let the cutout occlude only dispensable display strokes. Keep the legible proposition, focus and controls clear. | Change the overlap rather than scaling it down. Lift the heading forward or remove the cutout where its mask would eat words. |

## Framer / Awwwards-grade motion choreography (Site Mode)

Build the static hook first, then give it a live opening and an editable rhythm. For Standard and
Flagship, score a long hold and a sharp cut in the slice. The motion changes what the visitor sees,
knows or can do. Keep one focal move at a time.

- **Kinetic display type.** Cast one [type performance](../kit/type-fx.js) for the opening, such as
  slit-scan for an optical shutter or read-fill for a line of proof. Settle subject depth with
  [named curves](../kit/ease.js) in the same ≤1.2 s beat. Keep the actual DOM heading legible from
  first paint. Treat any separate performance layer as decorative.
- **Scroll-linked Z-depth and scale.** Scrub one GSAP timeline or use the [reel](../kit/reel.js) to
  move from a wide shot to a detail. Map near and far layers to different travel to make depth legible.
  Start with CSS transforms or the [DOM plane camera](../kit/plane.js), use a frame sequence for
  baked depth, and use live Three.js only when the shot needs it.
- **Pinned narrative beats.** Hold the frame while a detail develops, the evidence becomes visible,
  or the reader needs time before the cut. Release the pin for long copy. Test forward and reverse
  scroll, phone height and keyboard access. Don't capture the reader's wheel or touch gestures.
- **Designed section cuts.** With `data-cut`, author `enter` and `exit` on overlapping scenes. Use a
  mask wipe for an occluding edge, a depth push for a closer view, or a hard cut for a deliberate
  change of scale or contrast. Carry a shared edge, subject or ground when it helps orientation.
  Compare before, through and after the edit. See [the cut catalogue](editing-and-motion.md).
- **Spring-physics pointer light or tilt.** Use one bounded, damped response on the hero's local
  highlight or tilt, separate from the scroll-owned camera. Rest on pointer exit and skip it on coarse
  pointers. Use a quiet ambient signal instead when that better fits the product.
- **SVG / signal path animation.** Draw a real route, trace or dependency on click, drag or selection.
  Animate the stroke along the path and settle the destination state. Keep its label and state in the
  DOM so touch, keyboard and the reduced-motion cut reach the same result.

Screen the served page in motion: watch the opening, scroll normal input through the hold and cut,
and operate the real control. Verify the composed still cut with `prefers-reduced-motion` on desktop
and phone. The [DOM](../kit/site-dom.html) and [stage](../kit/site.html) starters show the wiring, not
the finished choreography. Keep type and controls out of the media grade.

## Tactile micro-motion (Site & App Mode)

- Make input state visible on the next paint. Use **120–240ms** to settle a pressed button, selection
  marker, or product detent. For example, compress a button to `scale(.98)` in 120ms and release over
  180ms with `cubic-bezier(.2,.8,.2,1)`. Preserve the focus ring independently.
- For a rebound, use a critically or slightly underdamped spring, starting around mass 1, stiffness
  480, damping 40. Verify the actual settle time and interrupt it from the current pose on repeat
  input. Do not delay state or hit testing until a spring stops. For CSS approximations, use a
  piecewise `linear()` curve only if the material warrants a visible overshoot.
- Animate only the properties that explain the action. Avoid sluggish generic fade-ups, frictionless
  hover drift and ornamental cursor chases. In `prefers-reduced-motion` show the same active/pressed
  result without traveling, zooming or spring motion.

In App Mode this is instrument feedback, not choreography. Keep frequent responses faster where
useful, and skip kinetic type, pinned scenes and camera moves. Focus and useful state win over motion.
