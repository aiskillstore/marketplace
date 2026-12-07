# The generative creative engine

Put this decision inside the living brief between **Film fit** and the **observable invariant**. Start
with the visitor's job, a real product behavior or distinguishing detail, and one sourced film
mechanism. The six axes are independent design controls. Bind them to those inputs, not to an industry
style, random mix, or reference layout.

## The 6-Axis Combinatorial Aesthetic Engine

| Axis | Decision and usable range | What to prove |
| --- | --- | --- |
| **1. Physical Media Premise** | Name the medium and what leaves a mark in it. An editorial magazine has ink and trim, an engineering drafting sheet has projection and registration, a tactile macro studio has grazing light and contact, refractive optical 3D bends highlights, a cel animation frame has painted holdouts, a miniature diorama has seams and scale cues, a kinetic poster manifesto rearranges type, and minimal gesture paper records a single crease or stroke. | Name the physical property that still reads at the size shown. Carry it into both asset and layout. |
| **2. Type–Subject Z-Depth Grammar** | Choose a reading entry and a foreground/midground/background relationship. Let a subject occlude the display masthead, frame it diagonally with monumental type, cradle a quiet wordmark in an environment, make a typographic poster the hero, or ground an object on a gridded drafting plane. | Mark the subject anchor, type silhouette, and occlusion boundary on desktop and phone. Preserve selectable headings, instructions, and controls. |
| **3. Lighting as Layout** | Use a single spotlight cone for hierarchy, raking daylight and a cast shadow for direction, refractive caustics for a bounded accent, anodized rim light for silhouette, or matte paper grain for a quiet field. Match light, edge and contact across DOM, photo and render. | Replace decorative 1px boxes with the actual light boundary. Keep rules only where they register geometry or carry information. Test copy over the brightest or darkest relevant crop. |
| **4. 1-Second Poster Rule** | Pick one unmistakable contrast of scale, density, material, or light. It must exist before JS, motion, hover or a custom font finishes. | Show the resting frame for one second at roughly 320px wide as a social-card thumbnail. Ask what the subject was and what detail survived. If neither is clear, fix the poster before animating. |
| **5. 1-Beat Tactile Payoff** | Bind a real click, drag or selection to one meaningful before/after. Press to expose a part, draw an SVG path to trace a dependency, use a spring to seat a selection, or use `kit/type-fx.js` to roll a verified total. Pointer/ambient life can invite action, but never substitutes for its result. | Observe the response on real input. Test keyboard and touch alternatives to hover or drag. Reduced motion switches straight to the same useful state. In apps, keep the instrument feedback and skip theatrical type and movement. |
| **6. Cinematic Pacing & Kinetic Rhythm** | Use the VividSites principle: one-second static hook, immediate kinetic life, then scroll and interaction choreography. Cast opening type with `kit/type-fx.js`, use `kit/reel.js` or GSAP to move camera/depth or subject state, and score long holds against sharp `data-cut` edits. Let quiet pointer/ambient motion carry life between primary beats. | Compare the live opening, scrubbed poses, cut and interactive result on desktop and phone. Reduced motion preserves composition, reading order and outcomes without pinning, loops or camera travel. App pacing is focus and workflow, not a reel. |

## Motion Budget & Rhythm Pattern

For Standard and Flagship sites, start with **hook → opening → held development → sharp cut → payoff**.
Keep the action available from first paint and let the visitor interrupt the sequence. Standard uses
entry, scroll and action. Flagship adds an ambient or pointer driver. A cut is a scroll beat, not a
separate trigger. Give one layer priority at a time.

| Beat | Driver and budget | Job and restraint |
| --- | --- | --- |
| **Opening shot** | One entrance on load, ≤1.2 s, with `kit/type-fx.js` and `kit/ease.js`. | Land display type and settle the subject into depth. The real DOM headline and controls are readable from the start. |
| **Scroll camera / Z-depth** | Scrub a deliberate move during a longer hold with `kit/reel.js`, GSAP or `kit/sequence.js` for baked media. | Move from wide context to useful detail or develop subject state. Leave long reading in natural flow. |
| **Ambient / pointer physics** | One quiet, bounded layer such as subject light or tilt, live signal flow or a kinetic ticker. | Keep the world alive between beats. Let it yield to the cut or action. Never put it on the scroll-owned camera or depend on hover. |
| **Designed cuts** | A short `data-cut` after the hold. Choose a mask wipe, depth push or contrast hard cut. | Edit on a change in evidence or attention. Keep a shared edge or subject when it aids continuity. |
| **Interactive payoff** | Next-paint feedback on click, drag or select, then one visible path draw, spring settle or state change. | Expose the result of the visitor's action. Give it the foreground and preserve the result in the still cut. |

## Synthesis — 1 Dominant Rule + 1 Earned Contrast

1. Pick **one dominant rule** for the whole frame, such as “everything registers to the same drafting
   plane.” Let other choices support it.
2. Pick **one earned contrast** at the point the visitor needs different information. For example, a
   real switch lifts off the drafting plane to expose its actuation stack. The motion earns its place
   because it explains the stack, not because a reference did it.
3. Write the promise as **“When the visitor does X, Y changes from A to B so they can understand Z.”**
   A still can instead express X as the first read and B as a detail the eye discovers. Specify what
   the desktop, mobile, and reduced-motion versions must preserve, then test those views.

Example for a supply-chain risk tool with a verified focus handoff in the chosen film: **the editorial
index stays still** while **one supplier's verified dependency path gains focus**. Selecting a supplier
traces just its path to the affected sites, with evidence still in the reading column. Mobile shows the
same dependency levels in an expandable list. Reduced motion applies the emphasis in one state change.

## Anti-Template Lock

- **Competitor-swap test.** Replace the product name and logo with a competitor's. If the hero and
  reveal still make the same argument without changing an asset, behavior, or relationship, rewrite the
  product binding. A different palette or typeface does not repair it.
- **Anti-collision rule.** Compare **subject placement**, **type silhouette** (line breaks, mass,
  direction), and **reveal order** against each close reference. If all three coincide with any one
  reference, change geometry or interaction rules on at least two axes and repeat the check.

Use the existing rendered slice and review. Record the rule, contrast, what they reveal, and a
falsifier. No extra approval, quota, or separate artifact is needed. VividSites examples are evidence of
distinct mechanisms, not skins to copy: drafting and disassembly in [Thock](https://www.vividsites.app/t/thock),
subject/type depth in [Seraph](https://www.vividsites.app/t/seraph), and typographic mass in
[Spall](https://www.vividsites.app/t/shardfield). For implementation, see [Framer craft](framer-craft.md)
and [art direction](art-department.md).
