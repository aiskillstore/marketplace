# Shot recipes

Start from one verb and an edge you can keep in view. The following numbers are starting points for normalized scroll progress p in [0,1]. Adapt the pacing to actual reading and touch distance. Use one or combine compatible details.

## Match a contour across sections

**Good for** an instrument, shoe sole, packaging, architecture plan or logo with a recognizable outline.

1. Place an opening silhouette and the destination at their final, responsive positions. Put the traveling object in a common overlay. Give only one representation an accessible name.
2. Hold the silhouette through 0.12. Move its center along a short arc from 0.12 to 0.72. Let the title lose contrast only after its meaning has appeared elsewhere. Preserve at least one strong visual edge.
3. Align outline and destination at 0.72. Reveal texture or the second object inside the common contour by 0.88. At rest merge the overlay into the destination with no double shadow.
4. For a circle becoming a dial, keep the center and radius continuous, then reveal ticks. For dissimilar silhouettes use a shared occluder, such as a package sliding behind a shelf. A hard cut behind an opaque edge costs less than warping unrelated paths.

**Geometry.** Measure untransformed source A and destination B in one coordinate system. With the actor centered on B and transform origin at its center, let q rise smoothly from 0 to 1. Translate by (centerA − centerB) × (1 − q). Scale uniformly by mix(widthA / widthB, 1, q) for equal aspect ratios. Keep the final crop at B for mismatched ratios and animate a clipping wrapper. For an arc add −4 × lift × q × (1 − q) to y. Keep deltas in CSS pixels. Apply translation outside scale. Recompute on reflow, resize and font changes. Measure proxies outside the animated actor to avoid feedback.

**Small or quiet.** Collapse to two adjacent stills with the same edge aligned. Keep captions beside their subjects. When reversing, derive both visibilities from q to prevent a duplicate at the seam.

## A poster with real depth

**Good for** a founder portrait, a ceramic vessel, fashion or a scientific specimen.

Use a background plate, oversized live headline, cutout subject and one foreground detail. Choose an occlusion that preserves the most distinctive letters. A ribbon passing behind a person can be rendered as one back path, the cutout, then a short front segment. Match tangents where the segments meet. Light should agree across layers. A photo without a usable cutout can take a purposeful rectangular crop or a moving editorial mask.

Try holding an eye, handle or other landmark fixed for the first 15%. Send the headline behind the subject at a different speed. At 65% let the subject shrink into an annotated specimen while the next paragraph enters. Avoid a dead interval between frames. Set the mobile word break separately and move labels outside the overlap. In reduced motion keep a composed poster and a normal caption below.

## Open up a product

**Good for** a mechanical assembly, lens or modular product.

Separate along the actual assembly axis. Give each part a signed offset relative to its fitted pose. A small rotation should expose relevant detail. Preserve joint order, thickness, contact shadows and perspective. For part i, use basePosition[i] + axis × offset[i] × beat(p, .16, .68). Keep the camera target stable during the split, then shift to a detail. Set labels in the DOM and connect them after the geometry settles. When a real model is unavailable, use an honest schematic with distinct layers. Never invent internals or pass a concept off as a measured specification.

For narrow screens turn the axis upright, reduce separation and stack labels. Use an exploded still in quiet mode. A single hero image alone cannot supply hidden surfaces.

## Make the type carry the cut

**Good for** reports, festivals and editorial sites with limited image rights.

Choose a meaningful word or figure. Align its baseline with a photo boundary or chart axis. Hold real text in the document. Animate a clipping parent and counter-translate its child so the letters appear printed on a moving surface. Reset timing at natural line breaks. If splitting text, keep the heading's accessible name once, mark decorative duplicates hidden and preserve complex scripts and graphemes. Recalculate wrapping after fonts settle. Keep links outside hidden copies.

With reduced motion, show the full headline and static artwork. Use a standard readable width for supporting text. A giant heading is not a paragraph style.

## A gallery that lends space

**Good for** films, travel or portfolio work.

Rest on one featured thumbnail. On focus or deliberate hover, widen the selected image by borrowing space from its neighbors. Reserve a stable hit region to prevent the pointer from repeatedly switching items as the layout moves. Animate a wrapper with FLIP or clip a full-size image. Keep the keyboard order stable. Use real links, stills on touch, and a separate explicit preview control for media. Pause previous clips and release unused decoders. Preserve selection on return. A compact phone layout may be a native scroll-snap row with visible next cues.

## Choose a different treatment on the next brief

| Brief | Subject and landing | Rhythm | Avoid |
| --- | --- | --- | --- |
| Conservation archive | Paper edge becomes a map key | Long still, short reveal, reading | Rotating globe on every page |
| Type foundry | A counter opens into a specimen | Snap, settle, adjustable axes | Replacing live text with images |
| Furniture | Side elevation pivots into the footprint | Slow turn, stable measurements | Fictional dimensions |
| Developer tool | Selection moves from diff to live preview | Small discrete steps linked to input | Blocking the install command |
| Boutique hotel | A window lines up with a room photograph | Soft light change, then rest | Pinning the booking form |

## Further study

- [24/7 Artists by Waaark](https://tympanus.net/codrops/2025/04/16/case-study-24-7-artists/) shows how to storyboard a scroll sequence and connect type to pointer feedback.
- [Aether 1 by OFF+BRAND](https://www.commarts.com/webpicks/aether-1-earbuds) discusses product focus, asset budgets and reverse scrolling.
- [Ciel Rose](https://tympanus.net/codrops/2025/04/07/case-study-ciel-rose/) studies deformation and continuity between a gallery and detail view.
- [Clay Boan](https://tympanus.net/codrops/2025/10/14/the-underdogs-crown-clay-boans-3d-playground-of-design-motion-and-gsap-magic/) connects pointer, typography and 3D direction.

These are links for learning. No artwork, site source or branding from them is part of the skill.
