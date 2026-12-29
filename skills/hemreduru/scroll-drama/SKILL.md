---
name: scroll-drama
description: Design and implement cinematic websites, immersive landing pages, scrollytelling, kinetic typography, interactive portfolios, 3D product reveals and art-directed scroll animations in the existing stack. Use for motion-led builds, redesigns or critiques, including requests for fancy websites, animasyonlu web sitesi, kaydırma animasyonu or sinematik tasarım. Skip routine UI fixes and non-web video editing.
license: MIT
metadata:
  author: hemreduru
  version: "1.0.0"
---

# Scroll Drama

Give the visitor something worth following across the cut. A fade-in has already auditioned.

## Direct the page

- Read the brief, project conventions, real content, fonts and usable assets. Preserve the existing language, working flows, routes, analytics boundaries, design tokens and build system. If asked to build, implement and run the experience. If asked for critique, diagnose the actual interaction and propose a precise change.
- Take a reference apart into relationships. What stays still? What crosses the headline? Which contour survives the transition? How does the next section receive it? Inspect the live interaction when available. Describe uncertainty when you only have a still. Create original art or use licensed or supplied material. Carry over the mechanism without cloning the brand or composition.
- Pick a visual subject from this brief, a verb it can physically perform, and a useful destination. For a watch, a knurled crown can roll into the size selector. For logistics, a route can straighten into the delivery timeline. For a reading site, a printed margin can become the chapter index. See [shot recipes](references/shots.md) when choosing or varying a transition.
- Compose a striking still at rest, an intentional overlap halfway through, and a legible landing. Decide framing, depth order, material, light, title width, palette and one main action at both wide and narrow sizes. If the still is generic, fix art direction before motion. Use actual copy lengths. Keep the primary action reachable without playing a sequence.
- Map each important beat to a driver, a progress interval, the property that changes, a resting pose and a reduced-motion equivalent. An internal note is enough. Use contrast in pace. Let a dense sequence land in a quiet reading area. Give each scene a reason to exist. Avoid distributing identical scroll reveals across every heading or adding an unrelated canvas because a library is installed.

## Build with the host

Start with content in document order and a complete static composition. Enhance one transition end to end before spreading a visual motif. Match the user's requested programming language and project architecture. A server-rendered page can keep its templates and use CSS, SVG or a small client-side island. A no-script brief can use progressive CSS with a static fallback. See [runtime choices and wiring](references/runtime.md) for native CSS, JS, component frameworks, GSAP, Motion and 3D.

- Scroll controls reversible position. Time controls brief feedback. Pointer input adds small depth cues with focus and touch alternatives. Keep native scrolling, selection, zoom, links, history and keyboard navigation. Provide a bypass for long pinned sequences. Never require dragging alone to get content.
- Give each animated property a single owner. Put layout, scroll transform and pointer tilt on separate nodes when their coordinate systems differ. Sample from absolute progress. Verify a deep link or restored scroll position works before the first input.
- For a native sticky scene, adapt [scene.mjs](assets/scene.mjs) if useful. It is an optional browser module. Copy it into the target's asset pipeline, test it there, and dispose it on teardown. No library or external download is required by this skill.
- Make the quiet path intentional. Honor the system's reduced motion preference at load and on change. Remove long pins, forced travel, continuous spin and nonessential pointer effects. Present key poses and meaningful content in flow. Supply controls for persistent movement and keep sound opt-in.
- Use small, sharp assets, reserve space and check the actual frame cost. Stop drawing when offscreen or idle. Replace expensive effects on weak devices with a strong still or a cheaper composition.

## Watch the cut

Run the project's checks. When browser access is available, inspect the output at desktop and phone sizes, including midpoint, fast reverse, keyboard, touch and reduced motion. Verify the primary action, short viewports, late loading, resizing and navigation away and back. Use [the review pass](references/review.md) to diagnose failures. Fix clipping, jump cuts, unreadable frames and broken interactions before adding polish.

Report the implementation, how to trigger the defining effect, what was tested and what remains unverified. Keep the site's copy in the client's voice. The sarcasm belongs to this project unless the brief asks for it.
