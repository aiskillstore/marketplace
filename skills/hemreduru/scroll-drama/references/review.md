# Watch the cut

Use existing project tooling and a real browser when available. Scope the test to the motion and its affected flow. A passing build alone does not establish visual quality.

| Pass | Action | Evidence to look for |
| --- | --- | --- |
| Poster | Pause at the opening on a wide viewport and a 360–390 px phone | The offer, subject and next action survive cropping. No illegible overlap, missing image or horizontal overflow |
| Contact sheet | Compare 0%, 25%, 50%, 75% and 100% of local travel at the same size | One focal point, continuous shared edge, legible text, a designed last frame |
| Discontinuity | Jump from 90% to 10%, reverse slowly across the handoff, reload midway | No duplicate actor, delayed snap or empty pin. Returning to the same position restores the same pose |
| Input | Tab through, activate with keys, try touch, zoom and a short landscape view | Visible focus, bypass and links work. Scrolling remains native. No hidden control depends on hover |
| Quiet | Enable reduced motion before load and while halfway through | No long travel, inert spacer, pin, hidden heading or surprise replay. Same information and main action |
| Resilience | Delay assets, disable enhancement, resize, leave the route and return twice | Reserved dimensions, useful fallback, no cumulative listeners, no repeated animation loop |
| Load | Record a scroll in the target browser if possible | Look for long tasks, missed frames, repeated layouts and growing memory. Measure before reporting numbers |

## Fix by symptom

- First rendered pose jumps after load. Read geometry after hydration, account for font and image dimensions, and sample immediately on pageshow.
- No sticky travel. Inspect ancestor overflow and the actual scroll root. Check that the parent is taller than the stage and a grid item is not stretched. Prefer overflow clip where a non-scrolling crop is sufficient.
- A gap appears halfway. Freeze progress. Compare the last visible source pixels with the first destination pixels. Adjust pivot, clip path and easing together. Do not paper over a missed joint with blur.
- Text crosses a moving highlight. Move it into a protected region, add a local scrim or change the light path. Check contrast across the entire beat.
- Mobile browser chrome pushes the action away. Use stable viewport units for travel, safe-area padding for controls, and a compact layout on short screens.
- Stuttering pointer. Keep one animation frame pending. Cache static geometry and batch reads before writes. Avoid huge filters, perpetual will-change, unbounded DPR and wheel interception.
- Quiet mode still moves. Check JavaScript, video, smooth-scroll helpers and animation libraries in addition to CSS. A tiny animation duration can leave the visitor stuck in the same long track.
- Similar results across unrelated briefs. Change the hero's material, action, crop and destination. If swapping the nouns leaves the whole concept intact, choose a more specific interaction.
