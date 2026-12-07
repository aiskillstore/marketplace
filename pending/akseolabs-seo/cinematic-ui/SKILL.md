---
name: cinematic-ui
description: >-
  Build cinematic, Awwwards- and Framer-grade creative landing pages, brand sites, portfolios
  and SaaS dashboard, admin, 後台 or 儀表板 interfaces. Use for director style, 電影感, 導演風格,
  Blender, Image Gen, scrollytelling, WebGL and premium non-template web design.
metadata:
  version: "2.11.0"
  edition: "Cinematic UI 2.0 — Director's Cut"
---

# Cinematic UI 2.0 — Director's Cut

> A site is not a static poster — it is a living, choreographed piece whose playhead is scroll, pointer, and interaction. Static screenshots are never enough.

## Instant Command Router

- **Marketing / Brand Site:** Start with the product and a Physical Media Premise.
- **SaaS App / Admin:** Read `references/app-mode.md` + `references/saas-archetypes.md` before layout.
  Run Phase 0, then use the five SaaS axes to critique the invention. Film casting is opt-in only.
- **Hybrid:** Two separate productions. Share brand and truth, not pacing or QA.

**Mandatory step 0.** Check `blender --version`, native or host Image Gen, and `RUNWARE_API_KEY`
presence (fallback only, never print it). Launch a Playwright or Playwright Core browser.
With Image Gen or Blender available, use flat SVG for heroes, tactile products or plates only when
the premise calls for drafting or blueprint vectors.

| Scope | Work and proof |
|---|---|
| **Quick** | Brief ≤15 lines, one rule and contrast, desktop/phone frames. Site motion may be scoped down. |
| **Standard** | Site's six axes or App's five, optical craft, assets and desktop/phone QA. Sites ship ≥3 triggers and two cuts. |
| **Flagship** | Full storyboard/states, sequences as needed, blind screening. Sites ship ≥4 triggers and two cuts. |

## Progressive disclosure

Load only what the decision needs.

| Decision | Read |
|---|---|
| Site concept | `references/creative-engine.md`, then `references/framer-craft.md` for execution. |
| App workflow | `references/app-mode.md` + `references/saas-archetypes.md` for first-principles invention, then five-axis critique. |
| Copy and visual review | `references/ai-tells.md` for Anti-AI 2.0. `references/production-design.md` for CJK type. |
| Assets and medium | `references/art-department.md` for inventory and asset production. `references/looks.md` for media choices. |
| Sourced film mechanism | `references/film-research.md` and `references/film-grammar.md`. On sites, `references/directors.md` if casting helps. |
| Film world or grade | `references/art-direction.md` or `references/grades.md` only if needed. |
| Site sequencing | `references/storyboard.md` for multi-beat work. `references/editing-and-motion.md` for choreography. |
| Award or type study | Site only. `references/award-reel.md` for Flagship benchmarks, `references/type-motion.md` for kinetic type. |
| Live depth | `references/vfx-threejs.md` for live geometry, light or camera only. |
| Site QA | `references/screening.md` for capture, accessibility, SEO and performance. |

**App Mode must not load** `references/award-reel.md`, `references/directors.md`, `kit/reel.js`,
`kit/type-fx.js` or `references/type-motion.md`, even on film opt-in.

**Pure DOM/editorial sites do not load** `references/vfx-threejs.md`. A Blender plate is not live 3D.

## 1. Brief and creative decision

In one brief, record tools, route, audience, task, product truth, content and actions. Preserve
supplied copy, brand and hero direction.

Choose **one dominant rule and one earned contrast**. Write the promise as an observable change:

> When the visitor does X, Y changes from A to B so they can understand or do Z.

For a still, name what the eye discovers. Say what survives on mobile.

### Six-axis creative engine (Site Mode)

Use all six in Standard and Flagship. In Quick, choose what serves the idea.

1. **Physical Media Premise.** What is the world made of and what leaves a mark?
2. **Type–Subject Z-Depth Grammar.** What sits in front or behind, and where does reading start?
3. **Lighting as Layout.** What light, shadow or elevation boundary directs attention?
4. **1-Second Poster Rule.** What contrast survives a thumbnail before JS?
5. **1-Beat Tactile Payoff.** What useful result does the first action make visible and felt?
6. **Cinematic Pacing & Kinetic Rhythm.** Where do the opening, hold and sharp cut change what we know?

On film-led sites, borrow a sourced mechanism, not the costume. In apps, use the five SaaS axes.

### Four-question design critique loop

Answer before implementation and after the first rendered slice. Fix what fails.

1. **Visual Anchor.** Logo hidden, can a viewer name the product in three seconds?
   Does the anchor have material depth or domain detail?
2. **Rhythm & Tension.** Where do density, scale or stillness change what the eye follows?
3. **Anti-AI & Anti-Slop Slop.** Are there fake metrics, bento sprawl or purple glow?
   Did avoiding them leave sterile wireframes, muddy olive or unclear copy?
4. **Real Task Payoff.** Can the intended person find and perform the core action in five seconds?
   What useful change can they see or verify?

### Anti-Template Lock

- **Competitor swap.** If changing name and logo leaves the argument intact,
  tie the anchor or reveal to a real, distinguishing product detail.
- **Reference collision.** If subject placement, type silhouette and reveal order match one reference,
  change geometry or interaction rules on at least two axes. Retest.

## 2. Make the slice

Prove the first viewport, core action and a lower section or app state before extending the slice.

### Framer optical craft

Show L0–L3 elevation with lightness and specular hairlines. Compose type and subject together.
Reframe crop, overlap and CJK line breaks on phone. Give next-paint input feedback.
Default to DOM/CSS. Keep text and controls native. Use SVG for meaningful paths, WebGL for live depth.

### Motion choreography & rhythm (Site Mode mandatory for Standard & Flagship)

Score the slice before building: a one-second static hook, immediate kinetic life, then a long hold,
a sharp cut and a tactile payoff. Give each beat a job. No generic `fade-up 24px` or unrelated blocks.

1. **Opening shot.** On entry, cast a `kit/type-fx.js` performance (slit-scan, blur-resolve,
   read-fill, split-flap or odometer) and settle the subject into Z-depth with `kit/ease.js`.
   Keep the real DOM headline and controls readable and usable from first paint. Land within 1.2 s.
2. **Scroll as playhead.** Use `kit/reel.js` or a GSAP scrubbed timeline to move camera/Z-depth
   and advance a subject state. Give it a long pinned hold, then a sharp `data-cut`: mask wipe,
   depth push or contrast hard cut. Keep long copy in natural flow. The reader owns scroll.
3. **Multi-trigger energy.** Standard needs ≥3 distinct drivers: entry, scroll (reel or
   `kit/sequence.js`) and a real click/drag/select payoff (path draw, spring settle, odometer,
   or state transformation). Flagship adds a fourth: subtle ambient or pointer physics such as
   hero light/tilt, signal flow or a kinetic ticker. Add it in Standard only if the world earns it.
   One focal move at a time. Pointer effects never gate touch or keyboard use.
4. **Two cuts ship.** Full theatrical motion and a composed `prefers-reduced-motion` still cut.
   Remove pinning, travel and loops in the still cut. Keep reading order, visible controls,
   and the same useful state change on action. Reframe both cuts for phone.

### Asset pipeline

Inventory supplied work first. Real people, products and evidence need real sources.
Generated plates, cutouts and objects must never invent UI, product proof or copy.

1. **Plan.** Use the shot brief schema for ratio, desktop/phone safe crops, background HEX,
   subject anchor, type-safe space and light.
2. **Choose.** Native Codex or host Image Gen for plates, Blender for controlled geometry, light or camera.
   Use Runware only as the keyed fallback.
3. **Review one test.** Inspect the seam, contact shadow, safe space and artifacts in the actual frame.
   Fix before making more shots.
4. **Integrate.** Pack to a byte budget and use responsive posters. Keep a still if frames fail or motion
   is reduced. Grade the media, not type or controls.

If a tool is missing, use real assets or simplify and report the substitution. Detection is not spend approval.

### Precision app craft

- **Invent from first principles.** Derive layout from the operator's physical desk artifact,
  object geometry, and worst-minute bottleneck. In six lines, reject the obvious template, compare
  two distinct spatial hypotheses, and pick one with an observable operator proof.
- Invent one domain-native instrument on the primary screen. Never auto-map industry to style.
  Use the axes for critique, not as a menu. Group with type, whitespace and rules before cards.
- **App Anti-Template Lock.** If relabeling changes the trade, rederive the shell and opening
  information. Refuse sidebar + chart + table clones. Real-time ops must justify each element.
- Keep instrument settles to 120–240 ms, faster for frequent actions. No theatrical entrances,
  scroll choreography or holds.
- Put actionable exceptions first. Use quiet OKLCH surfaces and separate status from accent.
- When charts earn their place, pair them with actionable detail and drill-down. Put AI inside
  the relevant workflow, not in a floating chatbot.
- Keep focus, filters and list position across inspector transitions. Preserve the phone's key jobs.
- Design applicable states: default, loading, empty, filtered, done, error, denied and huge.
- Test actual operations, including keyboard, search, filter persistence and recovery where present.

## 3. Screen and hand off

### Proof by tier

- **Quick:** Inspect key desktop and phone frames. Operate the primary control if present.
- **Standard:** Inspect full-size frames and run tells-check in the matching mode on both sizes.
  For apps, also run app-screening across applicable routes, states and themes.
- **Flagship:** Screen the full storyboard and states. A fresh viewer should identify product, task
  and payoff. Report if independent screening is unavailable.

### Mandatory Motion Proof (Site Mode)

On the exact served URL, resting screenshots never suffice. For Standard, Flagship and animated
Quick builds, use the live browser on desktop and phone:

- Reload to watch the opening land, then scroll normally. At `p = 0, 0.25, 0.5, 0.75, 1.0` or
  equivalent scroll checkpoints, record a non-zero delta in rendered camera, geometry or state
  and show a cut. Deliberate holds may repeat a pose. A changing playhead alone is not proof.
- Operate the real control. Observe the animated response and useful final state. Test any ambient
  or pointer layer the brief calls for. Keep a short capture or before/during/after evidence.
- Use `--reduced` or emulate `prefers-reduced-motion: reduce`. Check composed stills, natural
  scroll, visible focus and the same task outcome without travel. Fix failures and re-screen.

If Quick is intentionally still, verify live scroll and any control, and label the cut still.

### What to look at

- **Site:** Crop, legibility, rhythm, contrast, the resting proposition and a real operation.
- **App:** 1280×800 working viewport, phone task, dense list and worst-minute state.
- **Automation:** Fix strict failures. Readiness timeouts are unverified.

If no browser runs, report unverified visual results.

### Delivery

Recheck changed frames and operations on the delivery URL.
Report how to run it, what was screened and what remains unverified.

Review requests stay read-only. Do not publish, deploy or buy assets without authority.

## Kit & scripts

| File | Use |
|---|---|
| `kit/site-dom.html`, `kit/site.html` | DOM/stage starters with poster and grade wiring. |
| `kit/reel.js`, `kit/reel.css` | Site playhead, pinned scenes, `data-cut` transitions and still poses. |
| `kit/type-fx.js`, `kit/type-fx.html` | 44 kinetic text performances and their gallery. |
| `kit/ease.js`, `kit/sequence.js`, `kit/grade.js`, `kit/grade.html` | Curves, frame playback, media grade and gallery. |
| `kit/plane.js`, `kit/stage.js` | DOM perspective camera and optional live Three.js stage. |
| `kit/looks.js`, `kit/props.js` | Media looks, 2.5D plates, geometry and material recipes. |
| `references/saas-archetypes.md` | Phase 0, five critique axes, worked derivations and the App Anti-Template Lock. |
| `kit/app-shell.html`, `kit/app.js`, `kit/fixtures.js` | Ops example, reusable app behavior and demo data. |
| `scripts/tells-check.mjs` | `--mode site\|app`, `--mobile` or custom viewports, CSS readiness and cluster-based `--strict`. |
| `scripts/app-screening.mjs` | Route × state × viewport × theme, incl. 1280×800. `--strict` checks AA contrast (4.5:1 ordinary, 3:1 large) and critical flags. Readiness failures exit nonzero. |
| `scripts/screening.mjs`, `scripts/lib.mjs` | Site dailies, `--reduced` and shared browser helpers. |
| `scripts/copy-check.mjs`, `scripts/grade-from-stills.mjs` | Supplied-copy checks and reference-grade measurement. |
| `scripts/find-footage.mjs`, `scripts/render-film.mjs` | Licensed media search and film export. |
| `scripts/generate-image.mjs` | Runware fallback with `--ref-image` and `--mask` for targeted repaint. |
| `scripts/blender-shoot.py` | Stills and sequences, orbit/dolly keyframes. |
| `scripts/blender-rigs/cel_blueprint.py`, `scripts/blender-rigs/editorial_daylight.py`, `scripts/blender-rigs/obsidian_rim.py`, `scripts/blender-rigs/studio_cyclorama.py` | Four studio rigs. |
| `scripts/pack-frames.mjs` | Web frame sets, poster and manifest. Requires ffmpeg. |
| `kit/README.md` | Kit APIs and deterministic wiring. |
