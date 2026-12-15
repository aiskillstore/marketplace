# Cinematic Brickfilm Storytelling, Shot-Reverse-Shot & Atmospheric Lighting Craft / 乐高电影感分镜、正反打与氛围布光法则

Great LEGO brickfilms do not keep one flat centered medium tripod shot for 15 seconds. They borrow live-action miniature cinema grammar—tight close-ups, eye-line reverse shots, smash-cuts to black, and motivated atmospheric lighting—so a 4-centimeter plastic toy carries real comedic or emotional weight.

## 1. Shot-Scale Alternation (`ECU ↔ Macro Insert ↔ Wide Master`)

Never lock all shots at the same camera distance (`z = 2.9`). Alternate **three distinct scales** across a 4-shot or 6-shot short:

| Scale | Camera Distance (`ro.z`) | Role in a 9:16 Brickfilm | Example (`《别推》 / Don't Push`) |
| --- | --- | --- | --- |
| **Extreme Close-Up (ECU)** | `1.45–1.65` | Fills 55%+ of the vertical frame with the yellow cylindrical head, asymmetrical brows, and shifting pupils | Shot 02 suspicious side-eye; Shot 05 shocked `O_O` (`"Not that one—"`) |
| **Tight Macro Prop Insert** | `1.50–1.75` | Isolates the exact physical trigger: paw touching mug, C-claw clipping flower, orange separator wedging stuck plates | Shot 01 cat & heart mug; Shot 03 smug eye-contact push |
| **Wide 3/4 Room Master** | `3.15–3.45` | Shows spatial geography (desk, rug, laptop, backlit window) for broad physical slapstick and aftermath reveals | Shot 04 flying desk dive-catch; Shot 06 crashed laptop on floor |

## 2. The 6-Shot Shot-Reverse-Shot Comedy Template (15 Seconds)

Use this rhythm whenever a story revolves around tension between two characters (or a minifigure and a mischievous pet):

1. **Shot 01 (`0.0–2.2s`) · Macro Trigger**: Show the object in peril + first subtle motion (cat paw lifting beside the heart mug).
2. **Shot 02 (`2.2–3.8s`) · Reverse ECU Reaction**: Cut across the eye-line to the protagonist's suspicious narrowed squint (`expression: "suspicious"`, `brows: "left-up-right-down"`, `gazeX: 0.72`).
3. **Shot 03 (`3.8–5.5s`) · Subversive Eye-Contact Escalation**: Cut back to the instigator switching to half-lidded smug eye contact while executing the forbidden action (`"Don't push."`).
4. **Shot 04 (`5.5–9.0s`) · Wide Physical Slapstick**: Pull out to the wide 3/4 room so the flying dive-catch reads in one silhouette.
5. **Shot 05 (`9.0–11.5s`) · Twist ECU**: Close-up of the protagonist celebrating—then freezing in `O_O` horror as they realize what's next (`"Not that one—"`).
6. **Shot 06 (`11.5–15.0s`) · Beat of Black + Wide Aftermath**: Insert a `0.5s–0.8s` **smash-cut to black (`cutToBlack: true`)** with a crash sound effect, then cut cleanly to the wide aftermath + minimal title card (`《别推》` / `DON'T PUSH`).

## 3. Four Motivated Atmospheric Lighting Presets

Avoid sterile uniform gray lighting. Match `skyMode` + `lightPreset` to the emotional beat:

- **`warm_room` + `warm_sun`** (Domestic Pet / Cozy Comedy): Warm golden afternoon light pouring from a backlit window, honey-wood desk bounce, pastel coral rug, warm amber rim highlights.
- **`rainy_bokeh` + `rainy_night`** (Warm Healing Vignettes): Deep midnight-blue city sky with layered circular warm-amber & cool-cyan bokeh lights, slanted falling rain streaks (`rainOverlay: true`), cool blue rim light contrasting against warm umbrella glow.
- **`moon_earth` + `lunar_hard`** (Poetic Sci-Fi / Fables): Pitch-black starry space, large soft-bokeh blue-and-green Earth globe rising upper-right, crisp high-contrast hard solar key light on dark gray lunar crater studs.
- **`studio` + `glossy-abs`** (AFOL Tech / Speed-Builds): Crisp overhead studio softbox reflections, vibrant primary colors, green 3D studded baseplate bounce GI.

## 4. Companion Scale Lock & Clean Cinema Typography

- **Pet/Prop Scale Lock on Turnaround**: Whenever a minifigure shares the screen with a molded LEGO pet (orange cat, brick dragon) or hero prop (heart mug, brick separator), include both side-by-side on the `3/4` turnaround panel so relative height never drifts across shots.
- **Minimal Lower-Third Subtitles vs. Comic Bubbles**: For cinematic short films (`cinemaMode: true`), prefer crisp lower-third subtitles (`<= 4` words) and dark-slate `3×2` storyboard sheets (`darkBoard: true`) instead of large overhead speech bubbles that crowd close-up faces.
- **Close-Up Anti-Drift Verification**: Audit faces and C-claws at close-up distance (`z ≈ 1.98`) so 3D human noses, realistic eyes, and five fingers are caught immediately before rendering a full sequence.
