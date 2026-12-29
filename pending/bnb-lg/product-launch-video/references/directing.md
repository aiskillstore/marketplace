# From product to cut

## Intake

Start with a sentence a customer would understand. “A designer picks five colors from a photo and pastes the CSS into a page.” Decide what the viewer must see to believe it. Gather a logo or wordmark, one product reference, the action and its outcome. Skip empty brand questionnaires.

| If the product is… | Show | Prefer |
| --- | --- | --- |
| A physical object | Detail, use, result, full silhouette | A real product take. Use a generated insert only when design continuity can be reviewed. |
| Software or a platform | One visible control and the state it changes | Supplied capture or two aligned screenshots and `focus` |
| A service | Request, handoff and deliverable | Redacted example with the user's permission |
| A tool, skill or MCP server | Input, named tool, output and its use | Verified recording, or clearly labeled simulated `prompt` and `terminal` shots |

If the user supplies a product link, read only the authorized public page when browsing is available and requested. Record the URL, version, observation date and supported facts in `direction.references`. A URL alone is not a grant of media rights. If you cannot verify the page, ask for an export or use concept status. Local scripts never fetch a product link. Keep links, media licenses and sign-off notes in the private project.

For a small revision, copy the last approved brief, change the affected shot, check adjacent beats and preserve unrelated scenes. Never rerun generation to fix timing.

## Reproducible edit

From the installed skill folder, supply a new path for each run. For example, on macOS or Linux:

```sh
P="$(mktemp -d)/launch"
python3 scripts/new_project.py --template assistant --out "$P"
python3 scripts/launch.py --brief "$P/brief.json" --out "$P/proof" --width 960 --proof
python3 scripts/launch.py --brief "$P/brief.json" --out "$P/draft" --width 960
python3 scripts/launch.py --brief "$P/brief.json" --out "$P/master" --width 1920
```

Replace `assistant` with `poster` (review the C++ source and add `--allow-native-glass` to each launch command for `art=orbit`), `projector` or `software.zh` for the other templates. Add `--portrait` for a 9:16 editorial layout with a full-width landscape inset, new headline and caption. Keep small UI labels in the inset secondary. Put the key takeaway in `portrait_caption`. Use `--jobs 1` on low-memory devices. First set up the dependencies described in [setup](setup.md).

## Brief contract

A UTF-8 JSON object drives the board, film, edit points and sound. Start with a complete example. No remote assets, personal records or credentials.

- Required `brand`, `feature`, `cta`, `status` (`concept`, `beta`, `live`). For beta or live, supply a non-empty `evidence` string naming the approved source and date. The script checks its presence. The editor still verifies the substance. Never turn an invented feature into a live demonstration.
- `category` accepts `physical`, `software`, `platform`, `tool`, `service`, `skill`, `mcp` or `other`. Optional `direction` holds audience, purpose, source references, factual claims, asset permissions and planning budget. It does not authorize spending.
- `ink`, `paper`, `accent` use six hex digits without #. `locale` is `en` or `zh`. `theme` is `dark` or `light`. Choose `signal`, `sunset`, `clock` or optional `orbit` for `art`. Use a relative PNG/JPEG/WebP `logo` with a white-safe background, otherwise the brand is typeset. Supplied wordmarks should be used intact.
- `bpm` from 90 to 145, `offset_ms` from −200 to 200. Use 4–14 shots of 4–20 whole beats each, totaling 12–60 seconds. The first starts at frame zero. Other boundaries use round((cumulative beats × 60 / bpm + offset_ms / 1000) × 30). At 120 BPM, 8 beats hold 4 seconds. Keep setup and result easy to read. Use `--music` with a local mono or stereo WAV at least as long as the edit. An off-grid or weak pulse fails preflight. Choose a better track or adjust the brief. The optional `--fx-db` adjusts effects relative to the music.
- Each shot has `type` and `beats`. Start with `hook` and finish with `end`. Include a demonstration and an outcome. Use nine shots for a 3×3 board. For other counts the board wraps every three. A shot's `media` or `after` is a file below the brief directory. For video use a silent or audio-stripped MP4, MOV or WebM that covers the entire shot. Audio is discarded. Use properly oriented PNG, JPEG or WebP for stills. Do not place small text near the edges. The default image treatment crops to fill, with `fit: "contain"` available on standard hook, canvas and result.

| Shot | Additional required fields | Direction |
| --- | --- | --- |
| hook | title, subtitle | Set one problem. Use a standard hook for custom media. |
| canvas | title, subtitle, button, done | Move to one control and change its state. |
| prompt | title, input, button, done | Keep the typed request short. |
| choices | title, options, selected | Two to four label/value pairs, zero-based selected index. |
| terminal | title, command, lines | Use 7+ beats. Text is drawn, never executed. |
| code | title, lines, button, done | At most seven short lines. Allow time to inspect before copying. |
| focus | title, subtitle, media, target | Supply a still and normalized [left, top, width, height]. Optional zoom 1–2.3 and aligned after still. |
| compare | title, media, after, left, right | Same-aspect stills with an animated divider. |
| sample | title, colors, points | Three to six colors and matching normalized [x,y] points in a still. Check them manually. |
| result | title, subtitle, rows | One to four short label/value pairs. |
| reveal | title, subtitle | Any open slot accepts `--visual`. Use `layout: "film"` for a clean, full-bleed insert. |
| end | none | Wordmark, CTA and launch status. |

The projector example adds a custom `optic` hook, a `gallery` with `title` and three `films`, a `player` canvas, and `card` shots with `title`, `subtitle` and layout `iris`, `horizon`, `screen` or `stripes`. These are dark-theme movie motifs. The player, screen and horizon draw a fictional sunset. They are unsuitable as evidence of a real interface. Use the standard layouts for other subjects.

## Acceptance

- `--proof` writes `plan.json`, `beats.csv`, `cues.csv`, `proof/`, `storyboard.png`, `master.wav` and `score.json`. A full pass replaces the board with actual decoded frames and adds `qa/` and `final.mp4` at long edge 1920 or `draft.mp4` otherwise. A leftover `candidate.mp4` is an unapproved partial result.
- Check the MP4 in a player with and without sound. Verify claims, consent, spelling, safe areas, cursor target and visible feedback. Watch the hero shot frame by frame for changing geometry. Verify the closing status. Preview portrait on a small display. Confirm that generated inserts and simulations are identified wherever they could mislead.
- Review reported decode count, timestamps, audio levels, quiet intervals, held frames and cue motion. An intentional logo hold and a pause in an effects-only track can be appropriate. Investigate dropouts and frozen video separately. Keep an audit note for each warning.
- Package a clean rerender recipe and only approved source files. Keep private job records, identity data and all rights-restricted files separate. Reconfirm rights before public distribution.

## A product film without an interface

For a real lamp, copy the projector brief. Replace the brand, feature, CTA, direction and shots. With a product photo and two rights-cleared four-second clips beside the brief, use the following 12-second shot list at 120 BPM. Keep concept status unless you can document the product. The two clean shots draw no labels.

```json
[
  {"type":"hook","title":"One hinge.","subtitle":"Two moods.","beats":4,"media":"lamp.jpg","fit":"contain"},
  {"type":"reveal","layout":"film","title":"Open the lamp","subtitle":"One hand","media":"open.mov","beats":8},
  {"type":"reveal","layout":"film","title":"Light the page","subtitle":"Time to read","media":"read.mp4","beats":8},
  {"type":"end","beats":4}
]
```

If accuracy matters, set the hook image to a real product photo. Keep the two supplied videos framed for the 16:9 center crop. Omit the hook's media and fit fields to use an abstract background instead. Choose signal art for a lightweight generic illustration.
