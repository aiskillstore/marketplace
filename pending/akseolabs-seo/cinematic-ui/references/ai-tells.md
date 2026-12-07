# The generated look — what a machine does by default

Read this before writing copy, again before the shot list, and once more at screening. It is a refusal
list. Every row is something a model produces when nobody decided otherwise.

Three facts frame it.

**Every default is a tell, because the cause is sampling.** A model picks the most probable choice, and
the most probable choice is whatever the web already repeats most: one typeface, one gradient, one
skeleton. The tell is not that a choice is ugly. It is that nobody made it.

**Banning one default breeds the next.** Ban Inter and the page arrives in Space Grotesk, Geist,
Instrument Serif or Fraunces. Ban the purple gradient and it comes back cream, serif and terracotta. Ban
dark-and-neon and it becomes broadsheet cosplay: hairline rules, zero radius, newspaper columns on
content that is not editorial. So this list names the replacements too. The cure is never a different
default. It is a choice with a reason, taken from the cast film and the product, that you can state in
the treatment.

**One tell is nothing; a cluster is the fingerprint.** A single eyebrow is a decision someone can defend.
Eyebrows on every section, over centred headings, above three equal cards, on a purple wash, is a
signature. And noise added to look distinctive (parallax, a custom cursor, more gradients) is itself on
the list.

## The heading sandwich

A marketing heading stands alone unless the adjoining copy has a job. Apply this test in every language.

- No small label above it: no eyebrow, kicker, pill chip, tracked caps, mono tag, "01 /" number, and no
  English tag set above a heading in another language.
- No line below it that explains what the heading or the section is about.

The test: delete the label and the sub-line. If nothing was lost, they were never copy. They were
padding that made a section look finished without a layout decision.

What stays:

- Body copy that carries new information. It is the scene's dialogue. A sentence that restates the
  heading goes; a sentence that tells the reader something the heading did not stays.
- A label that is information the reader uses: a date, a price, a step number in a real sequence, a
  breadcrumb, a unit, a dateline the film's world genuinely has.
- Never as a habit. If it appears on every section it is a template, whatever it says.

Follow an explicit user brief for the subheading or description and record it in the treatment.
In an app, keep a one-line task description if it explains scope, input, consequences, or the next
action. “Only owners can change billing” earns its space under “Billing”.

| The sandwich | How to spot it | A director instead |
|---|---|---|
| Caps or pill label over each heading | Short node before an h1–h3, uppercase or tracked, small, often mono or chipped | Delete it; if the idea matters, it is in the heading |
| English tag above a Chinese, Japanese or Korean heading | Latin-only sibling before a CJK heading | Delete it, or write it in the page's own language where it is real information |
| "01 /", "[02]", "03 ·" before headings | Digits in a small node before a heading, sections not a sequence | Number only a true sequence: steps, chapters |
| Heading plus one-line explainer, every section | A single short paragraph under nearly every heading that restates it | Cut it, or replace it with the first line of real content |

## Type and copy

| The tell | How to spot it | A director instead |
|---|---|---|
| One family for everything, usually Inter, Roboto, Arial or the system stack | Headings and body resolve to the same family | A display face that exists for the subject, a body face that disappears |
| The escape fonts: Space Grotesk, Geist, Instrument Serif, Fraunces, Plus Jakarta Sans, Poppins | Those names in `@font-face` or a font link | A face chosen from the cast film's world: a period specimen, a signwriter's lettering, a proper CJK face |
| Flat scale: sizes a step apart, two weights | Adjacent sizes under 1.25×, weights 400 and 500 only | A display extreme and a quiet label (7:1 to 17:1), weights far apart |
| One word of the headline in serif italic, colour or gradient | An inner span in another face or style | One voice for the whole line; emphasis by position and scale |
| A headline that fits any competitor | Paste it on a rival's site; nothing breaks | Name the customer, the problem, the result; say what only this firm can |
| Buzzwords and openers: empower, leverage, unlock, seamless, "in today's fast-paced world" | Word list over the copy | The verb the product actually performs |
| Aphorism cadence and triplets: "Not X, but Y", "Fast. Simple. Powerful." | Repeated contrast or three-beat lists | One plain sentence per idea; vary the length |
| Invented numbers: "10,000+ users", "99.9%" | Round-figure stat row, counters, no source | Real figures with a source and a date, or none |
| Em dashes everywhere, arrows on every link, emoji as icons | Count per hundred words; glyph scan | Commas and full stops; one real icon set or none |

## Layout and skeleton

| The tell | How to spot it | A director instead |
|---|---|---|
| The fixed run: centred hero, logo row, three cards, stats, testimonials, pricing, FAQ, CTA, four-column footer | List the top-level sections in order | The section list comes from the shot list; the first scene is the most characteristic thing in the product's world |
| Text left, picture right (or text over a picture) as the hero | First frame is a two-column split or a full-bleed photo with a caption | A first frame the film dictates: its own composition, framing and silence |
| Everything centred | Computed `text-align: center` on most headings and paragraphs | Anchored to one edge, asymmetry with a reason, centre only for a held, symmetrical frame |
| Three equal cards, each with an icon on top | Sibling boxes of the same size, each starting with a small icon | One large element and two small, a list, a single object, or nothing boxed |
| Cards inside cards; every block in a rounded shadowed container | A bordered or shadowed box with another inside it | Space and rules do the grouping; a box only where the object is a box |
| Same padding and height on every section | Section block padding and heights within a few percent | Lengths that follow the beat: a short cut, a long hold |
| Bento grid as the answer to everything | Tiles each with the same label, icon, sentence | One dominant block; a grid only for truly modular content |
| Coloured stripe on a card's edge | A 3–4 px accent border on one side of a rounded box | Drop it |
| Every button primary; "Get started" beside "Learn more" | Two equal buttons side by side everywhere | One action per scene, named in the product's verb |

## Colour and surface

| The tell | How to spot it | A director instead |
|---|---|---|
| Purple, indigo or violet gradient on the hero or the button | `linear-gradient` with hue 240°–290°; indigo and violet tokens | A palette measured from the cast film's frames (`references/grades.md`) |
| Gradient fill on headline text | `background-clip: text` with transparent fill | Solid ink; colour comes from light, not paint |
| Near-black ground, neon accent, coloured glow | Dark background plus a large, tinted `box-shadow` | Light that has a source and a cost; a dark scene earns its black |
| Glass panels with no layering reason | `backdrop-filter` on several elements | Opaque surfaces, or one translucent layer that sits over something |
| Aurora blobs and floating orbs behind the hero | Big blurred circles, radial washes, absolute-positioned | A real picture, a texture of the subject, or plain ground |
| One soft shadow and one large radius everywhere | Single radius value on nearly all rounded boxes | A shape language from the ART block, with sharp and round both used on purpose |
| The second wave: cream ground, serif display, terracotta accent; or broadsheet rules on non-editorial content | Warm off-white, serif headline, clay-orange accent, hairlines and columns | The same refusal as the first wave: the grade comes from the film |
| Pure `#000` and `#fff` with grey text on colour | Computed colours at the extremes; weak contrast | Tinted blacks and whites from the grade |

## Motion and rhythm

| The tell | How to spot it | A director instead |
|---|---|---|
| Everything rises about 24 px and fades in as it enters | One reveal recipe on many elements, via a class or an observer | A move only where the camera or an actor does something; the rest is cut or still |
| Hover scale of 1.05 on cards and images | `:hover` rules with `scale(1.0x)` | A hover that belongs to the world: light, ink, a shutter |
| Bounce or elastic easing, plain `ease`, slow button presses | Easing curves overshooting 1, 500 ms and up on controls | Eased moves with a character; fast on controls |
| Animation soup: looping dots, bouncing arrows, count-ups, parallax on every layer | Several unrelated continuous motions on screen | One orchestrated event per scene; the rest holds |
| An endless "trusted by" logo strip of unnamed marks | Infinite horizontal loop of placeholder logos | Real clients with permission, or omit |
| Blur-heavy layers that cost real frames | Large boxes with `backdrop-filter`, `mix-blend-mode` or `filter: blur()` | Pre-render the effect into an image |

## Second wave: Anti-Slop Slop

Removing familiar defaults can produce a new template. Judge what each choice does for this product.

| Overcorrection | What to do instead |
|---|---|
| Sterile brutalist wireframe: 0px corners and 1px grey rules on every surface | Reserve strong rules for structural boundaries. Use consistent component radii and distinguish the active, raised or floating surfaces through material and light. |
| Uncast olive green and mustard replacing the purple gradient | Derive role colours from the product and the cast light. Test the palette in both themes and reserve status colours for real status. |
| Deleting decision-critical sublines to keep headings “clean” | Preserve scope, price conditions, constraints and action consequences. Cut restatements, not information the reader needs to decide. |
| Rubber stamps, chapter numerals and other film costume props in a working tool | Translate film into focus, pacing or hierarchy. Use the tool's own status language and number only a real sequence. |

## 2025–2026 modern tells

These are screening hypotheses, not a claim that the layout or number was generated.

| Tell | Ask at screening |
|---|---|
| Bento sprawl | Do five or more tiles compete without a lead? Keep a grid for genuinely modular data, and let the most important task or signal lead. |
| Fake metric rows | Can anyone trace “99.9%” or “10,000+” to a source, time window and definition? Put that evidence next to the claim or remove it. |
| Fake static workflow or dashboard hero | Does the demo depict a real workflow, or are the charts and controls painted props? Use a real, appropriately labelled capture or show one working operation with a visible result. |
| Iconless homogeneous card grids | Are three or more interchangeable boxes masking unrelated jobs? Use a list, a hierarchy of surfaces, or visual cues that convey real distinctions. Do not add decorative icons just to pass a check. |
| Dark-ground, low-contrast grey text | Can people read labels, timestamps and help text at the rendered size and weight? Lift the foreground tone and check AA against the actual surface. |
| Void dashboard | With normal data, is 50% or more of the working viewport blank below undersized widgets? Give the primary work surface room or add useful detail such as history or a drilldown. Intentional empty states are a separate case. |

The fake workflow and void dashboard checks need human review. The script cannot establish whether a
demo is genuine or whether an empty working area is appropriate.

## Refuse → Craft Upgrade

| Refuse | Craft upgrade |
|---|---|
| Identical 1px grey outlines around everything | Use one restrained specular hairline where light would catch an edge, such as a 1px inset white highlight at 8% opacity on raised dark chrome. Keep boundaries needed for control recognition independently legible. |
| One large tinted shadow on every panel, or no separation at all | Define base, working surface and overlay elevations. Step the surface tone first and use a restrained shadow only where an object actually floats. |
| Backdrop blur on full pages, every card or scrolling data | Limit blur to floating chrome over moving content, such as a sticky command bar with `backdrop-filter: blur(12px)`. Give it a legible solid fallback and keep working surfaces opaque. |
| Fake chart beside generic headline copy | Show one product-specific action in progress, followed by the evidence that the action worked. Preserve that order and the useful result on mobile. |

## Pictures

| The tell | How to spot it | A director instead |
|---|---|---|
| Abstract mesh, plastic blob or floating-shape hero art | The hero picture has no product, no place, no person | The product in use, photographed or drawn for this film |
| Fake dashboard mockup with invented data, drawn browser or phone chrome | HTML window with traffic-light dots, unlabelled charts, "+23.5%" | A real screenshot, or no screen at all |
| Placeholder people: "Sarah J., CEO", initials avatars, stock teams at laptops | Generic names and faces | Real people with real quotes, or leave the scene out |
| One thin-line icon set in rounded squares | Same stroke, same tile, on every feature | Pictures of the thing, or type |
| Unthemed UI-kit defaults | Component class names and colours untouched | The kit restyled until no trace is left |

## Nerve

Timid is the quiet failure: nothing wrong, nothing chosen. Each of these is a check a director can run.

- **Thumbnail test.** Shrink the page to a postage stamp. Does one thing dominate each screen? If every
  block weighs the same, the page argues for nothing.
- **A display extreme.** The display-to-body size ratio sits at an extreme, not at a polite 3:1. The
  skill's rule already stands: 7:1 to 17:1 between display and label.
- **Unequal sections.** Section lengths differ by at least 2×. A page of eight equal slabs has no pace.
- **Empty and dense.** At least one frame is almost empty and one is dense. Contrast is how a page has
  rhythm.
- **A cut and a hold.** At least one hard cut and one long hold. Constant gentle motion is not a cut.
- **One dominant picture.** One picture leads; the others serve it. Equal emphasis is no emphasis.
- **The hero is composed.** Text on the left with a picture on the right, or text over a picture, is
  refused. The first frame is a composition the film dictates.

A pattern seen in briefs: a client says "restrained", "simple" or "keep to our taste". That is a limit
on the number of elements, not on the strength of the idea. A quiet page still needs one committed idea,
an extreme of scale and a finish. "Clean" delivered as plain is the commonest first-draft failure.

## Trade mark

With the logo covered, the page must still be recognisable as this trade. The lead, or the world object,
comes from the business's own work: a query box and a results page for a search firm, a ticker and a
ledger for finance, a cutting mat for a tailor.

Test: a stranger looks at the first frame for three seconds and names the industry. Generic cinematic
atmosphere (dark ground, glow, grain) on a page that could sell anything fails it.

If the user has given a concept for the hero or the lead, that concept is the brief. Develop it; never
replace it.

## Evidence

Measured: Adrian Krebs ran scripted checks over roughly 500 to 1,590 Show HN sites. About a fifth showed
four or five patterns, nearly half two to four, the rest at most one; manual review put false
positives near 5–10 %. He also found centred titles on about 23 %, shadcn defaults on about 23 %,
three-card icon rows on about 20 %, gradients on about 28 %, stat banners on about 12 %, and the
Space Grotesk / Geist / Fraunces group on about 16 %. Template sites before AI looked alike too.

Widely reported, by independent write-ups and detector rule sets: the cause being distributional
convergence, the purple gradient and its origin in 2020 template demos, the fixed section run, equal
cards, cards in cards, fade-up on everything, and the replacement defaults.

This skill's own judgment, not an attested consensus: the heading sandwich on non-English pages, the
pace, hold and cut checks, the thumbnail and ratio thresholds, the trade-mark test. The em-dash and
"not X but Y" signals are weak and date quickly; treat them as hints.

Sources:
- https://claude.com/resources/articles/improving-frontend-design-through-skills
- https://adriankrebs.ch/blog/design-slop/
- https://www.gigazine.net/gsc_news/en/20260423-design-slop
- https://www.925studios.co/blog/ai-slop-design-tells
- https://capitalandcompute.net/blog/fix-ai-slop-design/
- https://codemyspec.com/blog/vibe-coded-websites-look-the-same
- https://dev.to/alanwest/why-every-ai-built-website-looks-the-same-blame-tailwinds-indigo-500-3h2p
- https://aismells.pages.dev/bento-box-sprawl.html
- https://instagit.com/Nutlope/hallmark/common-tells-of-ai-slop-hallmark/
- https://924b8765.impeccable-2rv.pages.dev/slop
- https://github.com/Laith0003/ux-skill/wiki/Anti-AI-slop-ban-list
- https://storyofdream.com/ai-web-design-structure-first/

## Checking it

```bash
node <skill>/scripts/tells-check.mjs ./site            # a folder, an .html file or a URL
node <skill>/scripts/tells-check.mjs ./site --json tells.json --strict
node <skill>/scripts/tells-check.mjs ./site --allow numbered,fonts     # tells the brief asked for
node <skill>/scripts/tells-check.mjs ./app --mode app --mobile --strict
node <skill>/scripts/tells-check.mjs ./site --viewports 1440x900,1280x800,390x844
```

Each viewport is loaded and scrolled separately, with a stylesheet/font prerequisite before scoring.
The default is one 1440×900 viewport. `--mobile` adds 390×844. `--viewports` replaces the default
size with an explicit list. `--width` and `--height` set a single custom base size.

`--mode site` is the default. `--mode app` does not score `fonts`, `scale`, `radius` or
`sandwich-below`, so a cohesive Inter or Geist stack, compact working type, shared corner tokens
and short task descriptions do not count against an app. Other checks still run.

Each check reports its result, count and up to five examples: `sandwich-above`,
`sandwich-below`, `numbered`, `centred`, `fonts`, `scale`, `uniform-sections`, `equal-cards`,
`card-nesting`, `gradient-text`, `purple-gradient`, `glass`, `glow`, `radius`, `gpu`, `hover-scale`,
`fade-up`, `bento-sprawl`, `fake-metrics`, `dark-low-contrast` and `iconless-equal-cards`.

One or two ordinary tells in a region are informational. Three or more **distinct checks** in the
same region of one viewport form a cluster. Repeated examples of one check or repeats across
viewports do not add to the score. Local checks use the enclosing section or landmark; global
checks and unlandmarked content use the page scope. With `--strict`, a cluster or a hard finding
(measurable AA contrast failure on a solid dark surface) exits 1. Failed render or probe
prerequisites, including missing CSS, failed fonts and unexpected browser serif fallback (such as
Times New Roman), exit 2
even without `--strict`. Ordinary findings exit 0 without `--strict`. Use `--allow` for a
deliberately retained ordinary tell. Hard findings and prerequisite failures cannot be allowed away.
Read the examples before deciding which choices to keep or reshoot.
