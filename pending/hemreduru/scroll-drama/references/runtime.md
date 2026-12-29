# Wire the scene to the existing stack

Inspect the project's scope, deployment target, supported browsers, content security policy, component lifecycle and dependencies first. Use one clock per effect. Keep the final page usable without a successful enhancement.

## Choose a driver

| Situation | First choice | Detail |
| --- | --- | --- |
| Simple progress, text clip or image drift | CSS scroll/view timelines with feature detection | Place the timeline on a stable subject, move the child |
| In-view entrance that runs once | IntersectionObserver with a CSS transition | Leave content visible if observer initialization fails |
| Several layers moving together across a pin | One normalized progress function or an existing timeline | Read geometry once, derive all layers from the same p |
| Interactive cards and buttons | CSS hover, focus-visible and active | A coarse pointer must be able to activate on the first tap |
| Frequent procedural drawing | Canvas 2D with a bounded backing store | Keep text, links and controls in HTML |
| Real model, changing light or occlusion | Existing WebGL renderer, glTF or a rendered image sequence | A poster survives missing assets and context loss |

## CSS only

An entrance tied to the subject crossing the viewport. The default is the settled frame. Put animation-timeline and animation-range after the shorthand, which resets timeline settings.

```css
@supports (animation-timeline: view()) and (animation-range: entry 0% cover 35%) {
  @media (prefers-reduced-motion: no-preference) {
    .plate { view-timeline-name: --plate; overflow: clip; }
    .plate > img {
      animation: approach auto linear both;
      animation-timeline: --plate;
      animation-range: entry 0% cover 35%;
    }
    @keyframes approach {
      from { transform: translateY(3%) scale(1.09); }
      to { transform: none; }
    }
  }
}
```

Keep the image's intrinsic dimensions and object position. Verify the crop at both endpoints. For an anchor link, account for the sticky header with scroll-margin.

## Portable browser module

For server templates in PHP, Python, Ruby, C#, Go, Java, Rust or other stacks, use the existing template language and static-file mechanism. Render normal markup on the server. Copy the optional [scene.mjs](../assets/scene.mjs) alongside the project's client entry or adapt its math in the project's chosen language. An ordinary document needs no framework.

```html
<section class="story" aria-labelledby="product-name">
  <div class="stage">
    <h2 id="product-name">A closer look at the hinge</h2>
    <img class="actor" src="hinge.webp" alt="Folded hinge from above" width="800" height="600">
  </div>
</section>
```

```css
.actor { display:block; width:min(64vw, 46rem); height:auto; margin:auto; }
@media (min-height: 36rem) and (prefers-reduced-motion: no-preference) {
  .story.enhanced { height: 205svh; }
  .enhanced > .stage { position: sticky; top: 0; height: 100svh; display:grid; align-content:center; }
  .enhanced .actor { transform: translateY(var(--lift, 0%)) rotate(var(--angle, 0deg)); }
}
```

```js
import { mountScene, beat } from './scene.mjs'

export function enhance(track) {
  const stage = track.querySelector('.stage')
  const actor = stage.querySelector('.actor')
  track.classList.add('enhanced')
  let scene
  try {
    scene = mountScene(track, stage, (p, { reduced }) => {
      const t = reduced ? 1 : beat(p, 0.1, 0.85)
      actor.style.setProperty('--lift', (1 - t) * 5 + '%')
      actor.style.setProperty('--angle', (t - 1) * 14 + 'deg')
    })
  } catch (error) {
    track.classList.remove('enhanced')
    throw error
  }
  return () => {
    scene.dispose()
    track.classList.remove('enhanced')
    actor.style.removeProperty('--lift')
    actor.style.removeProperty('--angle')
  }
}
```

Call `enhance(track)` once for each section after mount. Test fit with actual localized content before enabling sticky. If height is constrained, let the section remain in normal flow. For an offset header subtract its height from the measured top and size the stage to the remaining space. For a nested scroll area use its bounds, observation root and scroll listener instead of window. A transformed or scrolling ancestor may change the sticky containing block. Avoid animating the measured track or the stage itself. If the layout above the scene changes later, call scene.refresh() on the controller inside enhance, or expose it alongside the cleanup function.

## Reuse the active framework

- **React / Next.** Keep data and semantics server-side where possible. Use a ref in a client component. Inside an effect call enhance on the current element and return the cleanup function. Handle development remounts. Mutate element variables or motion values for continuous progress to avoid re-rendering the tree on scroll.
- **Vue / Nuxt, Svelte, Angular.** Attach to the real element after mount or hydration. Dispose with onBeforeUnmount, an onMount cleanup, or DestroyRef. In Angular schedule frame work outside change detection where appropriate. Clear listeners on route and transition swaps.
- **Astro, Turbo, HTMX and other partial navigation.** Respect the project's navigation events. Attach only to new roots and destroy the previous controller before replacement. Recheck back and forward cache behavior.
- **Flutter web, Blazor or a compiled web UI.** Keep the layout, semantics and controls in the host toolkit. Map local scroll offset minus section start over measured travel to [0,1]. Use the toolkit's paint or transform primitives. For a remote server UI, sample motion locally to avoid a network round trip per frame.
- **Existing Motion for React.** Use useScroll with target set to the track and offsets ['start start', 'end end'] for a viewport-high stage. Map progress through useTransform. A spring adds lag, so keep exact handoffs unsmoothed. Use useReducedMotion and remove the sticky height together.
- **Existing GSAP.** Scope a timeline with gsap.context or the project's lifecycle adapter. Use ScrollTrigger start 'top top', end 'bottom bottom' for a viewport-high sticky child, scrub true and ease 'none' for linear tracking. Let CSS own pinning here. If ScrollTrigger pins instead, account for pin spacing only once. Use matchMedia for quiet and small layouts, refresh after layout settles and revert only the scene's context.
- **WebGL / image sequence.** Interpolate position and rotation from cached rest transforms. Use quaternion slerp for a shortest turn, an explicit angle for full revolutions. Limit pixel count and draw calls. For N images choose round(p × (N − 1)), keep the nearest decoded frame on screen, preload a short window in both directions and ignore stale loads. Dispose GPU resources, bitmaps and observers. Handle context loss with a still. Avoid shipping an entire high-resolution sequence to every device.

## Primary references

[CSS timelines](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Scroll-driven_animations) · [ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/) · [Motion useScroll](https://motion.dev/docs/react-use-scroll) · [Rendering performance](https://web.dev/articles/animations-guide) · [Reduced motion](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)
