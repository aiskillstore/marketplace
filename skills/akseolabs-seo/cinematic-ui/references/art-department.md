# The art department — adaptation, one picture, plates and the workshop

`looks.md` decides what the film is made of and lists what it needs. This file is how the department
fills that list: what comes from the client, how every source ends up in one picture, how plates are
generated without waste, and how Blender is used as a workshop rather than a toy. Four jobs, one rule:
**the audience sees one picture, whoever made the pieces.**

## Adaptation — when the client already has a site or a brand

A redesign is an adaptation, not a remake. The client's photographs, portraits, logos and the look their
customers already know are the source material. Starting from a blank look and leaving them out is the most
expensive mistake in this skill: the owner has to demand their own pictures back.

**Before the treatment**, take inventory of what exists. Fetch the live site, the brand kit and anything the
user points at, and save it all under `assets/source/`:

- logo files (SVG first, then the largest raster), favicon, lockups, any mark used as a pattern
- every real photograph: premises, product, team, process, events. Portraits of the owner or practitioners
  above all
- product shots and packaging; documents, certificates, awards only if they are on the site already
- the palette (sample it from the pages, not from memory), the typefaces (read the CSS, check the font files),
  recurring shapes (rounded corners, rules, badges, a repeated crop)
- the tone of the copy: person, tense, sentence length, words they use that you would not

Write `assets/source/INVENTORY.md`, one row per asset: **what · where it came from (URL) · pixel size · where
it will be cast (scene) · what is wrong with it** (low resolution, watermark, third-party people, text baked in).
End with **what is missing**. That last list becomes the first rows of the asset call.

```
| file                    | from                         | size       | cast in      | notes                         |
| source/owner.jpg        | /about, hero                 | 1200x1600  | scene 5      | the person IS the business    |
| source/shop-front.jpg   | /contact                     | 1600x900   | scene 1, 7   | good light, power lines       |
| source/logo.svg         | header                       | vector     | scene 1, 8   | one colour only               |
Missing: second angle of the workshop; any photo of the product in use (ask, or cut shot 4).
```

**Then the film is an adaptation, with three duties:**

1. **Every real asset is cast, or its omission is stated.** Walk the inventory in the treatment: scene and
   shot, or "not used, because". A real photograph that is simply absent is a defect the user will find.
2. **The client's look is the starting grade and world.** Measure their photographs and pages (the same
   `grade-from-stills.mjs` run on their own images) and begin there. Push it to a committed version: a
   stronger black point, a chosen accent, one grain: rather than replace it. What the customers recognise
   must still be recognisable; what the client dislikes about it is in the brief, not your taste.
3. **Where the business is a person, the person is on the page.** A consultant, a clinician, a founder, a
   guide: their real portrait is the lead's face, not a stock model and not a generated stand-in. Put it
   large, graded with the rest, with a shot of its own.

Missing assets are asked for early and once (the asset call), never papered over with a stand-in from a
different source. A stand-in is labelled as one on the page and in the delivery report.

## One picture, many sources

The complaint "it doesn't match" has one cause: two sources stacked. A saturated real photograph beside a
generated plate graded to a dark wall, a render lit from the left over a photograph lit from the right. Each
was fine alone. The fix is structural, not a tuning pass at the end: **everything in a frame goes through the
same lab.**

- **One grade for all of it.** Real photographs, generated plates, Blender renders and footage take the
  film's GRADE: `kit/grade.js` on a DOM site, `stage.look` on the stage (same parameters). Same black point,
  same highlight roll-off, same grain, same banned hues. An ungraded generated image beside a real
  photograph is the one combination this skill refuses. Grade the *pictures*, not the type.
- **One light direction.** Read it off the hero photograph (where the shadows fall, how hard, what colour) and
  write it into the style sentence, the Blender key light and the CSS shadows. A picture lit from elsewhere is
  a different film.
- **Prefer the medium to photoreal.** Generate *in* the medium: painted, printed, drawn, a lit set. A
  generated photoreal object next to a real photograph is the hardest match there is, because the eye
  compares skin, glass and grain it knows. Two honest options:
  1. make it **clearly a different layer**: an illustration, a render with its own material logic (clay,
     cel, glass in a void), with the grade over both so they share a black and a grain, or
  2. **composite it into the photograph's own light**: cut out, match black point and colour temperature,
     add the contact shadow and the same grain on top. Do this only for the lead and only if you can screen it.
- **Screen test before approval.** Make a contact sheet: every candidate beside the real assets it will sit
  with, and the GRADE swatch (ground, ink, accent, the two blacks). Look at it at the size the site will
  show it. Questions: do the blacks match? Does the saturation sit in one range? Does anything look pasted?
  Do the edges agree (sharp vs soft)? Whatever fails is regraded, regenerated or demoted to a smaller shot.
  Nothing is "approved" before this sheet has been looked at.

```bash
# a quick sheet with ffmpeg: real photo | candidate A | candidate B, same height, on the page ground
ffmpeg -i assets/source/shop-front.jpg -i cand-a.webp -i cand-b.webp \
  -filter_complex "[0]scale=-2:500[a];[1]scale=-2:500[b];[2]scale=-2:500[c];[a][b][c]hstack=3" sheet.png
```

## Unified `asset-shot.json` schema

Use one record per visible asset slot. The same record feeds a Codex/Runware prompt, a Blender shot
or an existing-image crop. The fields describe the resulting image area, not where to place DOM copy
in a page. Coordinates use normalized `[0,1]` units from the top-left. Crop rectangles are
`[x, y, width, height]` in the source master and include the aspect ratio to deliver. Name a
separate source master when a viable phone crop cannot be cut from the original. Anchors and copy
safe zones are relative to their **delivered** crops.

```json
{
  "slot": "opening.hero",
  "aspectRatio": "3:2",
  "desktopCrop": { "rect": [0, 0, 1, 1], "aspectRatio": "3:2" },
  "mobileCrop": { "rect": [0.58, 0, 0.375, 1], "aspectRatio": "9:16" },
  "subjectAnchor": { "desktop": [0.77, 0.58], "mobile": [0.51, 0.58] },
  "copySafeZone": { "desktop": [0.04, 0.13, 0.36, 0.68], "mobile": [0.08, 0.08, 0.84, 0.24] },
  "groundHex": "#0E110E",
  "lightDirection": "Warm raking key from upper left, long shadow down-right",
  "medium": "Macro studio photograph of an abstract ceramic calibration block",
  "route": "codex-imagegen"
}
```

- **`slot`** is a stable scene/role ID. **`aspectRatio`** is the master width:height. Both crop
  rectangles must stay in bounds and match their delivered ratio when applied to their source.
- **`subjectAnchor`** is a point on the recognizable detail. **`copySafeZone`** is a rectangle the
  rendered type can actually use. Include both desktop and mobile, or use `null` for a crop with no
  overlaid copy.
- **`groundHex`** is the six-digit sRGB CSS seam target, even for alpha art composited over that color.
  **`lightDirection`** describes key angle, softness and shadow direction. **`medium`** names the
  physical process and material. **`route`** is one of `existing`, `codex-imagegen`, `runware`, or
  `blender`. An array of these records is sufficient for a batch.

## Generated plates

Generation is one route for the asset call, and it needs the user's yes. **Order of routes:** Codex image
generation first when `codex` is available (ask Codex to generate the image with its image tool and save it
to `assets/…`; non-interactively, `codex exec "<prompt>"`); `scripts/generate-image.mjs` (Runware) when it is
not; any other image tool the environment provides is valid. Codex is slow, a couple of minutes per image:
plan the batch and run it in the background.

**Make a set, not a pile.**

- One **style sentence**, reused verbatim in every prompt: medium, palette, paper or surface, line quality,
  light direction ("gouache on cold-pressed paper, warm raking light from upper left, muted greens, no
  outlines").
- **Hero first.** Generate the strongest plate, then describe the rest relative to it ("the same room, a
  wider view"). One model for the whole set. Record the seed with each image.
- **Keep the list in the treatment:** file, model, seed, prompt, cost. It is the only way to regenerate one
  plate later without disturbing the others.

**Defaults, each with a reason.**

- **No people** unless the user asked for them. Generated people read as "AI", and they came out wrong in
  use: wrong age, wrong type, wrong wardrobe. If people are wanted: describe age, type and wardrobe exactly,
  generate **one**, show the user, and only then run the batch. A real person on the page is photographed,
  not generated.
- **No text, logos, UI or signage in the image.** Generated lettering is unusable. Words are DOM. Ask for
  blank surfaces and leave room; overlay the text in HTML.
- **No real product likeness.** A generated version of the client's product is a counterfeit of it. Use their
  photograph, or a clearly abstract object.
- **Abstract bases beat faces** where compliance or taste is at stake: textures, shapes, light, with the real
  type laid over.

**Cost discipline.** On the fallback script the default model is the cheapest generally adequate one (FLUX.1
[schnell] on Runware: about $0.002 for a 1024 × 1024 image); on Codex the cost is quota, not credit. An
expensive model burned a whole balance in one session.

1. State **route, model, count and per-image price (or quota)** in the asset call. Estimate the total before
   spending.
2. **One test image first.** Read the cost line the script prints (or check the quota on Codex). Look at it
   against the screen test.
3. **Sequential requests only.** Parallel calls each reserve credit up front and can exhaust a balance before
   a single image returns. One request, wait, look, next.
4. Change the model only for a stated reason ("this set needs legible faces; this one costs five times more;
   test one"). Never switch to a costly default silently.

**Sizes by shot.** A background plate seen at 100 vw needs 1536–2048 px on the long edge and tolerates
softness (it will be graded, grained and often blurred). A close-up object needs 1024–1536 px and a clean
silhouette. A texture or abstract base can be 768 px and tiled or scaled. Do not generate 4K "to be safe":
you pay for it twice, in credit and in bytes.

**Cut-outs and layers.** Cut out (`--remove-bg`, PNG with alpha) only what will move independently: a
foreground element for 2.5D, a lead object, a sticker. Generate multiplane layers separately on plain grounds
rather than cutting one image apart, so each has real edges and a matching grade. A cut-out that sits on a
photograph needs its contact shadow drawn or rendered (see the render notes below), or it floats.

```bash
# fallback route (no Codex): the Runware script
node scripts/generate-image.mjs --prompt "<style sentence> + hero subject" --out assets/plate-hero.webp --size 1536x1024 --seed 7
# read the cost line, look at the file, only then the rest — one at a time
```

### Prompt Engineering & Art Direction Guide for Codex Image Gen & Runware

Put the constraints in plain language in Codex. With Runware put the positive instructions in
`--prompt`, and use `--negative` only when the model honors it. Real product geometry, finish and
proportions come from approved photos or CAD; the examples below depict a fictional study object.

**A · Hero Key Visual / copy-safe bleed**

Formula: `[physical medium + subject and visible detail] + [pose/camera/lens] + [subject anchor,
in delivered crop] + [copy-safe side and percentage] + [surface and seamless ground #HEX at named
edges] + [light source and contact shadow] + [crop/aspect and exclusions]`.

> Macro editorial product photograph of an unbranded matte ceramic calibration block with one
> brushed alloy insert. Three-quarter 85mm view; the insert is centered 77% from the left, 58% from
> the top. Keep the upper-left 40% dark, empty and flat for live type. Seamless matte #0E110E set,
> matching #0E110E at left and bottom edges without a horizon, vignette or frame. Soft warm raking
> light from upper left, grounded shadow to lower right, fine pores visible only on the ceramic.
> 3:2 master. In the separate 9:16 crop keep the insert centered and leave the upper quarter
> uninterrupted. No lettering, logos or visible UI.

**B · Background / Ambient Plate**

Formula: `[one authentic substrate] + [broad light shape and direction] + [bounded low-frequency
luminance field] + [quiet location behind live copy] + [seam/crop] + [no subjects or sharp detail]`.

> Wide plate of dark architectural slate; one very broad raking upper-left bounce, no direct lamp
> in frame. Keep the dark copy field around 5–18% OKLCH L as a grading target, most even in the left
> two thirds. Subtle fine slate texture outside the reading field, no sparkles, logos, objects,
> gradients made of colored spheres, or visible horizon. Left and bottom bleed to #0E110E.

For a light plate start around 88–97% L. These ranges are **art direction**, not a contrast result.
Measure relative luminance on the final composited sRGB output through the changed viewport crops
and grade. Target **7:1** between DOM text and the worst relevant background pixels. If necessary,
use a quiet solid/corrected plate or a local scrim and retest.

**C · Feature Cutouts / Multi-angle consistency**

Formula: `[verbatim Style Bible: medium, palette/color temperature, key direction, lens, grain] +
[approved hero reference] + [invariant silhouette/material/part details] + [one angle/state change] +
[clean extraction ground + contact-shadow direction/handling] + [scale/crop and exclusions]`.

> Matte ceramic and brushed alloy, warm 4200K soft key from upper left, 85mm editorial lens,
> restrained micro-grain. Use the approved hero as the reference. Keep the same rectangular
> proportions, inset depth and seam; turn the fictional block 35° to show the rear chamfer only.
> Place it on uninterrupted #0E110E, centered with breathing room below. Preserve the soft contact
> shadow down-right as a separately compositable layer if exporting alpha. No added vents, markings,
> perspective warp or glossy coating.

For Runware, pass `--ref-image hero.webp` for image-to-image conditioning (`inputs.seedImage`).
For a model that takes style/subject reference images use `--ref-mode reference`
(`inputs.referenceImages`), for example `--model openai:4@1` for a higher-quality reference pass.
For a local repaint use a mask with matching dimensions (`--ref-image hero.webp --mask mask.png`):
white marks the edit, black protects the base. Model capabilities govern the available parameters
and sizes. The cheap default remains FLUX.1 [schnell]. Confirm capability and estimated cost before
promoting a test to a batch. [Runware input schema](https://runware.ai/docs/models-api/model-schemas) ·
[Inpainting](https://runware.ai/docs/learn/image-inpainting).

**Anti-plastic negative prompt checklist.** Select only the relevant exclusions: wax or toy-like
clearcoat; uniform mirror gloss; inflated bevels; chrome on matte parts; smeared material grain;
bloom halos or neon fringe; hovering parts or conflicting shadow directions; merged/repeated
geometry; stray glyphs, watermark, logo and fake UI. Reinforce them with positive material cues
such as “dry pores, restrained grazing highlight, crisp seam, grounded shadow.”

**Critique and regenerate.** Write the shot record, generate the hero alone, and inspect it in the
real desktop/mobile crops with live copy. Check crop anchor, 7:1 where targeted, terminal pixels
against the CSS HEX after grading, and the silhouette/edges for warps, stray text and contact shadow.
For a failing image, name the failed region and revise that single constraint before regenerating,
or mask the local defect. Check the new result side by side at delivery scale. Lock the passing
hero and Style Bible before generating the rest; use the same comparison for each angle. If the
repair still fails, re-crop, choose truthful existing art, or leave the slot unfilled instead of
shipping a defective plate.

## Blender — the workshop

Blender has been used again and again for the lead: a glass flask, a cel mascot, coins and a loupe, a set of
doors with several opening states, an intro film. Each time the pipeline was reinvented, the output was
fitted to the layout by hand, and a render looked slow and cheap or sat on the page "with no animation,
meaning nothing". This is the pipeline once, with the failure points fixed.

### When it is the right tool

- the lead is a **solid object that must show several states** (the use cycle: closed → open, empty → full)
- a **cel or stylised character** (toon shading, outlines, on twos)
- anything needing **real light**: glass, liquid, metal, contact shadows
- **many animations on one page without runtime cost.** Pre-rendered frames cost bytes, not GPU

It is the wrong tool for: a flat graphic film (drawn shapes are cheaper), a lead that never moves (then it is
a photograph; use one), or a real product you can photograph.

### Choosing the output

| Route | Costs | Gives | Choose it when |
|---|---|---|---|
| **Pre-rendered still, with alpha** | 20–150 KB each (WebP) | One state, perfect light, no runtime | The object appears, never changes (a hero, a topic image). Ten of them are still cheap |
| **Frame sequence, scrubbed by scroll** | 12–60 frames: 0.2–2 MB per sequence; one canvas | The playhead *is* the animation: reversible, frame-exact, screenable | The scroll should open, turn or assemble the object. **The default for a lead.** `kit/sequence.js` |
| **Video loop or played-once clip** | 0.3–3 MB, a decoder per video | Smooth time-based motion | A background loop, an intro that plays once, anything not tied to scroll. A scrubbed video needs every frame a keyframe, several times larger |
| **glTF on the live stage** | 0.3–5 MB model + GPU every frame | The visitor can move it; light responds; any angle | The visitor must turn or drag the object. Not for decoration |

**Default to pre-rendered** when the page has many moving things: the page keeps its frame rate and the
animation count is limited by bytes, not by a laggy canvas. Use the live stage only when the visitor must
*move* the object; then build with `props.js` materials and say why in the treatment (see `vfx-threejs.md`).
Two canvases do not mix with a heavy page: a live WebGL lead beside a scrubbed sequence is rarely worth it.

### Rules

1. **One rig for the whole production.** One light rig (a key, a fill or environment, a rim; positions
   written down), one camera lens logic, one ground. Every object and state is shot under it, so they match
   each other and the photographs. The key follows the film's light direction (see "One picture").
2. **The shot list is the camera.** Each shot's lens and angle in the treatment become the Blender camera:
   focal length, position, target. `blender-shoot.py` takes them from `shots.json`, so a revised shot list is
   one edit and a re-run. When the render and a live canvas must line up (a sequence hands over to the
   stage, or the stage hands over to the sequence), use the **same pose** for `stage.rig`. Blender is Z-up and
   three.js is Y-up: three `(x, y, z)` = Blender `(x, z, -y)`; the vertical fov = `2·atan(36·(H/W) / (2·lens))`
   for the script's 36 mm horizontal sensor.
3. **The lead has states and an action, never a lone object that sits or spins.** A bottle that only
   rotates "means nothing". Write the action as a verb in the shot list: *opens, fills, tips, lands, is
   revealed*. A first animation that is judged ugly usually has no intention: it is a turntable. Keep
   timing out of the 3D if the scroll supplies it: render the *states* and let the playhead choose the
   pace (easing and holds are GSAP's job, `power2.inOut` on `p`).
4. **Render at the size the closest shot needs, and no bigger.** Hero at 1200–1600 px on the long edge, an
   inline object 600–900, a thumbnail 300–400. Frames scale down well and up never. Do not render 4K stills for
   a 480 px slot.
5. **Transparent film plus a contact shadow.** Render with `film_transparent` so the object sits on the page
   ground, and give it a **shadow catcher** ground so it does not float: the shadow arrives as partial alpha
   and takes the page colour. Leave margin in the frame for the shadow, because a cropped shadow reads as a
   mistake (tested: a shadow cut by the frame edge is visible at once). In Blender 5.2, shadow-catcher alpha
   came out right in **Cycles** and came out an opaque white ground in **EEVEE**, so use Cycles for any shot
   that needs the contact shadow; EEVEE is fine for objects without a ground (or with a baked shadow) and for
   cel work.
6. **Colour management is chosen, not inherited.** The film's grade is applied in the page afterwards, so the
   render must leave it room. Blender 5.2 offers, for `view_transform`: Standard, ACES 1.3, ACES 2.0, Khronos
   PBR Neutral, AgX (the default), Filmic, Filmic Log, False Color, Raw. Tested on a saturated glossy green
   object: **AgX** desaturates and pales it (a grey-green that the photographs' grade will not recover),
   **Standard** keeps saturation and clips highlights, **Khronos PBR Neutral** keeps hue and saturation with
   gentler highlights. Use **Standard** for graphic or cel work, **Khronos PBR Neutral** for product colour,
   and AgX only when you want its soft filmic roll-off and will lift saturation back in the grade. Set it in
   `shots.json` (`view_transform`) and say which in the treatment. Compare one frame beside a real photograph
   (the screen test) before the batch.
7. **Draft first.** Render with `--draft` (half size, a quarter of the samples), look at the stills and the
   sequence in the page, fix the animation and the light, and only then render final. Renders are slow
   (about 6 s a frame on a CPU for a small Cycles frame; final-quality frames take minutes): the draft is
   where mistakes are cheap.
8. **Budgets.** Sequence: 12–48 frames (a door opening needs 12–16, a 360-degree turn 36–48); render width 900–1200; WebP
   at quality 80; **under 1.5 MB for the widest set, under 0.5 MB for the phone set**. Video: 3 s at 24 fps, 1280 wide,
   under 3 MB, with a poster. The pack script prints the numbers and warns when a set is over budget.
9. **Reduced motion shows the money frame**, not frame 1: the poster in the manifest is the frame the scene
   was designed around (`--poster n`). `sequence.js` draws it when `prefers-reduced-motion` is set.
10. **Mobile gets fewer and smaller frames.** Pack two widths (e.g. 480 and 960): `sequence.js` picks the
    smallest that covers the element at its device pixel ratio, and `maxWidth: 640` on touch screens caps it.
    For long sequences also render every second frame for phones.

### The commands

```bash
# 1. Build or open the scene. Either pass a .blend, or a builder script named in shots.json ("build").
# 2. Draft the shots (Blender must be on PATH or given by full path):
blender -b scene.blend -P scripts/blender-shoot.py -- --shots shots.json --out assets/render --draft
# 3. Look at assets/render/<shot>/0001.png … and the manifest, fix, then render final:
blender -b scene.blend -P scripts/blender-shoot.py -- --shots shots.json --out assets/render
# one shot only:  --only door-3,hero
# 4. Pack for the web: WebP frame sets at two widths, a poster, an optional scrub video, byte totals:
node scripts/pack-frames.mjs assets/render/door-3 --out assets/frames --widths 480,960 --poster 8 --budget 1.5
node scripts/pack-frames.mjs assets/render/door-3 --out assets/frames --widths 960 --scrub   # + scrub.webm (alpha) or .mp4
```

`shots.json`: global `engine` (`EEVEE` | `CYCLES`), `samples`, `size`, `transparent`, `view_transform`,
optional `look`, optional `build`; then `shots: [{ name, camera: { position, target, lens | fov }, frame |
frames: [start, end], size? }]`. The script writes `<out>/<name>/0001.png …` and `<out>/manifest.json`
(per shot: frame count, size, camera, files). It has no machine paths in it; use Blender 5.x.
AVIF is offered by `pack-frames.mjs` for opaque frames only; WebP keeps alpha.

### Blender Studio Rigs

Set the optional top-level `rig` to a preset name (without `.py`). Open a subject `.blend` or use
`build` to make the subject first; place its base at Z=0 near the origin and start the camera on
the negative Y side. Remove old set lighting if it conflicts with the preset. The rig adds its own
world, ground and lights. Explicit render settings in `shots.json` override rig defaults.

| Preset | Set and suggested use |
| --- | --- |
| [`studio_cyclorama`](../scripts/blender-rigs/studio_cyclorama.py) | Neutral seamless sweep, three large softboxes and Khronos PBR Neutral. Cycles supports a flat shadow catcher when `transparent: true`. Includes satin alloy and matte ceramic material recipes with subtle bevel and roughness. |
| [`obsidian_rim`](../scripts/blender-rigs/obsidian_rim.py) | Low-key charcoal sweep and opposed narrow cool/warm rim strips with a quiet fill. Anodized aluminum, frosted glass, and brushed metal recipes for visible edge separation. |
| [`editorial_daylight`](../scripts/blender-rigs/editorial_daylight.py) | Raking soft sun, cool bounce, warm limestone and uncoated paper grain. Use for long contact shadows and an editorial reading field. |
| [`cel_blueprint`](../scripts/blender-rigs/cel_blueprint.py) | Eevee only. Graphic light bands and Freestyle contours on a blueprint ground. Recolors subject meshes for the render without saving changes to the source file. |

The first three use Cycles by default. Their extra named materials are optional recipes, not
automatic substitutions on product meshes. Use the presets with opaque ground by default; for an
alpha shot the sweep is omitted and the Cycles catcher sits at ground level. Eevee alpha omits
the ground instead, so composite a separate contact shadow if needed.

For an orbit or dolly, replace a shot's `camera` with both pose endpoints and an inclusive frame
range. Each pose uses `position`, `target`, and `lens` (mm) or `fov` (horizontal degrees).
`camera_from` is exact at the opening frame and `camera_to` at the closing frame. In between, the
runner eases in and out (smoothstep), interpolating azimuth on the shortest arc, elevation, radius,
target and lens. Keep angle fixed and change radius for a straight dolly. Use `camera` for a locked
camera even when the subject animates over a frame range.

```json
{
  "rig": "studio_cyclorama",
  "transparent": true,
  "size": [960, 720],
  "shots": [
    {
      "name": "orbit",
      "camera_from": { "position": [-1.8, -6, 2.1], "target": [0, 0, 0.7], "lens": 65 },
      "camera_to": { "position": [2.4, -5, 2.8], "target": [0, 0, 0.8], "lens": 65 },
      "frames": [1, 24]
    }
  ]
}
```

### Wiring it into a scene

```html
<canvas id="door" aria-label="The door opening"></canvas>
```
```js
import { createSequence } from './sequence.js';
const door = createSequence(document.querySelector('#door'), {
  poster: 'assets/frames/door-3/poster.webp',
  manifest: 'assets/frames/door-3/manifest.json',
  fit: 'contain',
  onError: (error, detail) => console.warn(detail.kind, error.message),
});
reel.scene('doors', ({ main }) => {
  main.fromTo(door, { p: 0 }, { p: 1, ease: 'power2.inOut' }, 0.15);   // the scroll opens the door
});
reel.start(); // visitors see the poster immediately; don't block the page on the frame pack
// In screening, await door.ready explicitly. It rejects on incomplete frame loads.
```

The sequence is a pure function of `p`, so `reel.seek()` shows exactly the frame the visitor would see, and the
screening pass can compare it. Grade it like everything else: `kit/grade.js` covers `canvas` and `img` by
default. The element's CSS size sets the drawn size; put it in a frame that leaves room for the shadow, and
fit the aperture (the door's opening, the flask's neck) to the layout by editing `shots.json` and re-running,
not by nudging the canvas.

## The lazy version

Refuse these. Each is a failure met in production.

- **Adaptation:** a fresh look that ignores the live site; the client's portraits, logos and photographs
  missing from the film; the owner's portrait replaced by a stock or generated person.
- **One picture:** an ungraded generated image beside a real photograph; a photoreal generated object
  dropped into a photograph "because it fits the theme"; approval without a contact sheet.
- **Plates:** an expensive model chosen by default; ten images requested at once; text, logos or a product
  likeness inside the image; generated people with the age and type left to chance; 4K plates for 600 px
  slots; no seeds, no prompts recorded.
- **Blender:** a lone object that spins; a render at four times the size it is shown at; an opaque background
  baked into the frames; no contact shadow or a shadow cropped by the frame; AgX left on by default and the
  colours blamed on the model; a final render started before a draft was looked at; a live WebGL canvas for an
  object the visitor never touches; a different light rig for each object; output nudged into the layout by hand
  instead of re-shot; a reduced-motion page that shows frame 1.
