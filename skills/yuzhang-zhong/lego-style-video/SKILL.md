---
name: lego-style-video
description: |
  LEGO-style brickfilm and minifigure video generation: create 9:16 stop-motion shorts, storyboards, offline MP4/GIF animatics, I2V/T2V prompts, and anti-drift checks.
  Use when the user wants LEGO AI videos, brickfilm stop-motion animation, minifigure character shorts, Master Builder skits, Classic Space or Castle brick scenes, Douyin/Xiaohongshu/TikTok or YouTube Shorts, minifigure turnaround sheets, or prompts for Kling (可灵), Seedance/Jimeng (即梦), Hailuo MiniMax (海螺), Wan (通义万相), Sora, or Runway. Also use for fixing AI video defects such as human fingers, Roblox R6 flat box bodies or studless floors, Minecraft voxels, 3D realistic faces, embossed brand wordmarks, or rubbery limbs.
  中文触发词包括 乐高视频生成、乐高定格动画、乐高人仔短视频、积木电影（Brickfilm）、竖屏剧情分镜、角色一致性、C型夹爪手、凸粒底板、防长五根人类手指、防串味成Roblox方块人或MC像素体素。
license: MIT
metadata:
  version: "1.4.0"
---

# LEGO Style Video Skill

## Core Objective / 核心目标

An Agent Skill (`SKILL.md` + references + zero-dependency Node.js 3D brickfilm engine & CLI scripts) that **directly generates complete 9:16 LEGO-style stop-motion minifigure short videos (`.mp4` + `.gif` + 3-view turnaround `.png` + Cast Acting Sheet `.png` + multi-shot storyboard `.png`) offline on the local machine**—with zero external platforms, no Blender/Mecabricks setup, and no API keys required—while also compiling optional I2V/T2V prompt packs for Kling, Seedance/Jimeng, Hailuo, Wan, Sora, or Runway.

Respond in the user's language (`en`, `zh`, `zh-tw`, `ja`, `ko`, `es`, `fr`, `de`, `pt`, `ru`). When the user writes in Chinese or targets domestic video models (Kling 可灵, Seedance/Jimeng 即梦, Hailuo 海螺, Wan 通义万相), pair localized explanations with English and Chinese generation prompts.

Generic "LEGO video" prompts drift easily into **Roblox R6 rectangular box bodies**, **human five-finger hands**, or **Minecraft pixel voxels**. This skill locks **eight authentic interlocking-brick minifigure invariants** before generating a single shot:

1. **Cylindrical ABS Head + Open Hollow Top Stud (or Clip-On Headgear)**:
   - Crisp glossy yellow (or sand-green/custom) cylindrical head with flat top/bottom chamfers, a narrow cylindrical neck post, and an **unbranded open hollow top stud** when bare-headed (or a snug molded ABS hairpiece/helmet/hard hat/toque snapped over it). Never a studless Roblox barrel head or sharp Minecraft cube.
2. **Tapered Trapezoidal Torso (NOT a Roblox `2×2×1` Box)**:
   - Narrower at the shoulders (`~80%` of waist width) flaring cleanly outward down to the waist, with crisp molded ABS bevels and flat pad-printed torso emblems (hi-vis stripes, original planet-orbit crest, double-breasted chef buttons, police star, striped sweater).
3. **Angled Curved Arms + Glossy C-Shaped Claw Hands (Required!)**:
   - Arms flare out cleanly from the slanted trapezoid torso sides with a subtle molded elbow cant, cylindrical wrist pegs, and **iconic glossy ABS C-shaped claw hands** designed to clip onto `3.18mm` cylindrical prop bars (mug handles, wrenches, megaphones, broadswords, crystals, croissants). Both **human five-finger hands** and **Roblox solid flat fingerless block hands** are blocked as drift.
4. **T-Shaped Hip / Pelvis Divider + Hinged Dual Legs with Front Toe Step**:
   - Distinct horizontal hip belt bar + central crotch divider tab separating left and right rectangular legs, pivoting strictly at the horizontal hip axle (`0°`–`90°`) with iconic molded **front foot toe ledges**.
5. **Flat 2D Pad-Printed Minifigure Face + 1st-Class Pupil Gaze**:
   - Glossy black dot/oval eyes with crisp white catchlights, directional pupil tracking (`gazeTarget`), asymmetrical eyebrows, and clean pad-printed mouths—zero 3D sculpted noses, realistic eyeballs, or skin pores.
6. **Raised Circular Studded Baseplates & Brick-Built Architecture**:
   - Floors feature **3D raised circular studs** (`studded_baseplate`, `space_crater_plate`, `lava_studs`) or smooth glossy brick tiles paired with studded sidewalks and curbs (`city_road_plate`, `subway_tile_plate`, `checker_tile_bricks`). Walls show staggered horizontal brick seams, and props/creatures/FX are strictly brick-built (translucent `Trans-Orange` / `Trans-Blue` 1×1 studs and cones for fire, lasers, and splashes).
7. **High-Gloss ABS Plastic, 50mm Macro Tilt-Shift & 12 fps Stop-Motion Cadence**:
   - Crisp specular highlights on rounded bevels and studs, miniature tabletop `50mm f/2.8` shallow depth of field, and **12 fps stepped stop-motion ("animated on twos")** with at most **one primary minifigure action and one camera move** per 3.5–4s clip.
8. **Zero Official Brand Wordmarks**:
   - Keep every circular stud top smoothly unbranded (no embossed `LEGO` wordmarks) and use original geometric chest prints. Never put official LEGO Group logos or red-square badges in positive prompts, textures, or icons.

## Six Production Modes / 六种工作模式

1. **Minifig · 捏人仔设定**: lock two-layer Character DNA (`Visual DNA` + `Performance DNA`), `--cast` multi-minifigure Cast Lock sheets, brick-built companions, and 3-view turnaround prompts (`scripts/minifig_spec.mjs`).
2. **Storyboard · 黄金分镜**: turn a 15s (4-shot) or 30s (8-shot) 9:16 story into a 0–3.5s hook, escalation beats, concise comic bubbles (`<= 4` words), and a payoff or seamless loop (`references/short-video-beats-and-audio.md`).
3. **Prompt-Compile · 提示词编译**: compile acting-first positive/negative prompts (`Beat Intent -> Gaze -> C-Claw Clip -> Minifig DNA -> Single Action -> Brickfilm Guard`) for `local3d`, Kling, Seedance/Jimeng, Hailuo, Wan, Sora, or Runway (`scripts/shot_compiler.mjs`).
4. **Rescue · 翻车救场**: audit prompts, episode specs, and rendered avatar crops with the **10-gate linter** (`scripts/drift_check.mjs`) to catch human fingers, Roblox box-body fusion, Minecraft voxel drift, rubbery limbs, embossed brand leaks, and lifeless stares.
5. **Remix · 爆款积木模板二创**: adapt one of six cinematic & AFOL brickfilm templates (`dont-push-cat` 6-shot shot-reverse-shot, `rainy-night-umbrella` rainy bokeh vignette, `moon-flower-astronaut` Earth-rise lunar fable, `stepping-on-a-brick`, `brick-separator-rescue`, `brick-ramen-cooking`).
6. **Render & Package · 本地3D定格直出**: render 3D turnaround sheets, Cast Acting Sheets, `256×256` avatar crops, 9:16 storyboards, and playable `.gif` / `.mp4` brickfilm animatics with synthesized ABS brick-click audio (`scripts/render_preview.mjs`).
7. **Direct · 导演成片 (1.3.0)**: write a plain-text screenplay and let `scripts/director.mjs` cover, block and pace it into an `episode.json` plus a shot list and a story-arc chart; the renderer then shoots it with film-grammar cameras, an acting layer, stop motion on twos and a tabletop film finish.

## End-to-End Direct Brickfilm Workflow / 本地直出成片工作流

- **Primary path (`local3d`)**: Whenever the user asks to generate or test a LEGO-style video, render the playable `.mp4` + `.gif` + PNG storyboard package directly with `node scripts/render_preview.mjs --spec <episode.json> --out-dir <dir> --force`—no external video-model account or API key needed.
- **UTF-8 file safety**: Pass `--out <file>` to `minifig_spec.mjs`, `shot_compiler.mjs`, and `drift_check.mjs` instead of PowerShell `>` redirection.

### Step 0 (recommended): Direct a Screenplay (`director.mjs`)

```bash
node scripts/director.mjs --script ./my-episode/script.txt --out ./my-episode/episode.json
node scripts/drift_check.mjs --pack ./my-episode/episode.json --lang zh --out ./my-episode/drift_report.md
node scripts/render_preview.mjs --spec ./my-episode/episode.json --out-dir ./my-episode/out --quality draft
```

- **Screenplay**: `TITLE`, `TONE`, `TARGET`, `HOOK`, `HOOKTEXT`, `CAST: bob=builder:Bob:smirk`, `## SCENE build_table | 周六 10:00 / Sat 10:00 | bob:left sam:right`, dialogue lines `bob: 中文 / English (emotion)` and beats `[establish]` `[insert last_brick]` `[reaction sam deadpan]` `[action bob reach -> last_brick sfx=brick_click]` `[gag bob faceplant]` `[reveal sam snap smirk]` `[time_skip 三小时后 / 3 hours later]` `[button sam smirk]` `[cta 你会让出最后一块吗？/ Would you give it up?]` (full syntax at the top of `scripts/director.mjs`).
- **Looks / 角色造型**: do not dress a whole cast in presets. `CAST: ava=auto:Ava` (or `"theme3d": "auto"`) generates a minifig outfit that changes per episode, `look=red hoodie+black ponytail` or a line `LOOK sam: 黄色毛线帽、戴眼镜、格子衬衫` describes anyone in words, and `builder~2` is a recoloured twin. `LOOKSEED:` re-rolls the generated looks; the shot list's *Cast looks* line says what each minifig wears. See [`references/character-looks.md`](references/character-looks.md).
- **What it decides**: establishing wide per set (framed through a soft foreground brick), two-shot then singles with the 180° rule, reaction cutaways, macro inserts, no jump cuts, reading-time dialogue shots, a cold open, a time / place slate chip from the scene heading, the film's title over the last picture (`endTitle`), stop motion at 12 pictures a second.
- **Cameras** (`shot.camera`): `size` (`ews` … `ecu`, `insert`), `subject` (cast id, stage target, `bob:hand_r`), `angle` (`eye` `low` `high` `overhead` `dutch`), `lens` (mm), `move` (`push_in` `pull_out` `truck_right` `crane_down` `handheld` `zoom_punch` …), `foreground` (`true` | `left` | `right`), `focus` / `focusTo` rack focus. Old presets (`push_in`, `close_up`, `wide_two_shot`) still work.
- **Finish**: `--style cinematic` (default) = tabletop window light, macro depth of field on every shot, film look, bloom and light grain; `--style in_game` keeps it clean. `--stop-motion 12|8|off`, `--motion smooth|bounce`, `--quality draft|standard|high`.
- **Free-form props**: `spec.assets` / inline `parts` with `brick`, `plate` and `tile` parts (`studs: [2, 4]`) plus spheres, cylinders, cones and more (`scripts/scene_kit.mjs`); `spec.dressing[]` dresses every shot of a set.
- **Audits**: `drift_check.mjs --pack` adds Gate 11 (cinematic grammar), Gate 12 (shareability, advisory) and Gate 13 (story rise and fall, advisory).

### Step 1: Lock Two-Layer Minifigure DNA (`minifig_spec.mjs`)

```bash
node scripts/minifig_spec.mjs --cast "city-commuter:Mo:classic-minifig:sleepy,classic-smiley:Smiley:classic-minifig:deadpan" --lang zh-en --out ./my-episode/character_card.md
```

### Step 2: Author an Acting-Driven Brickfilm Spec (`episode.json`)

Copy or adapt `templates/custom_story_spec.json`:
- **`backdrop`**: `build_table` | `bedroom` | `space_crater` | `kitchen` | `castle_bridge` | `studio`.
- **`cast[]`**: `visualDNA` (`archetype`, `rig`: `classic-minifig` | `short-legs` | `brick-built-mech`, `face`, `theme3d`: `smiley` | `builder` | `spaceman` | `pajama` | `commuter` | `chef` | `officer` | `robber` | `knight` | `firefighter` | `zombie`) + `performanceDNA`.
- **`stageTargets[]` & `shots[]`**: declare `beatIntent`, `audienceRead`, `actingAnchor`, `performance.gazeTarget`, `performance.eyebrows`, and camera-facing C-claw `interaction` (`clip` | `hold` | `present` | `point` | `snap` | `slam` | `tap` | `drop` | `receive`).
- **`handPropL` / `handPropR`**: `mug` | `wrench` | `separator` | `cleaver` | `sword` | `shield` | `brick_2x2` | `brick_1x2_cyan` | `brick_duck` | `crystal` | `flag` | `flashlight` | `megaphone` | `croissant`.
- **`sfxCue`**: `snap` | `click` | `clatter` | `boing` | `chime` | `siren` | `drop` | `win`.

### Step 3: Compile Prompts & Run All 10 Gates (`shot_compiler.mjs` + `drift_check.mjs`)

```bash
node scripts/shot_compiler.mjs --spec ./my-episode/episode.json --engine local3d --lang zh-en --out ./my-episode/storyboard.md
node scripts/shot_compiler.mjs --spec ./my-episode/episode.json --engine local3d --json --out ./my-episode/prompts.json
node scripts/drift_check.mjs --pack ./my-episode/episode.json --engine local3d --out ./my-episode/drift_report.md
```

### Step 4: Render 3D Sheets, Avatar Crops & 9:16 Brickfilm MP4/GIF (`render_preview.mjs`)

```bash
node scripts/render_preview.mjs --spec ./my-episode/episode.json --out-dir ./my-episode/assets --force
node scripts/drift_check.mjs --pack ./my-episode/episode.json --assets-dir ./my-episode/assets --engine local3d --out ./my-episode/drift_report.md
```

## Boundaries & Trademark Notice / 边界与声明

- **Zero external npm dependencies.** All CLI scripts run on Node.js 18+ built-in modules; full MP4/GIF packaging uses Windows PowerShell `System.Drawing` and `ffmpeg` (PNG frames render on Linux/macOS/Windows without `ffmpeg`).
- **Independent open-source project.** "LEGO-style" describes the interlocking plastic brick & minifigure stop-motion aesthetic (`brickfilm`). This Skill is unaffiliated with and not endorsed by the LEGO Group, and keeps all stud tops and chest badges strictly unbranded.

## Cinematic Brickfilm Construction Rules / 电影感乐高短片构建法则

Apply these five filmmaking patterns (detailed in [`references/cinematic-brickfilm-craft.md`](references/cinematic-brickfilm-craft.md)) so every generated 9:16 brickfilm reads like a real miniature movie rather than flat tripod clips:

1. **Shot-Scale Alternation (`ECU ↔ Macro Insert ↔ Wide Master`)**: Alternate tight eye-line reaction close-ups (`ro.z ≈ 1.48–1.60`, face filling 55%+ of frame), macro prop inserts, and wide 3/4 spatial master shots (`ro.z ≈ 3.25`).
2. **6-Shot Shot-Reverse-Shot & Beat-of-Black Smash Cuts**: For two-character or pet-vs-owner comedy, use a 6-shot cadence (`1.5s–3.5s` beats) with `"cutToBlack": true` (`0.5s–0.8s` black-frame crash beat) before revealing the wide aftermath.
3. **Motivated Atmospheric Lighting (`skyMode` + `lightPreset`)**: Pair scenes with `warm_room` + `warm_sun` (sunlit backlit window), `rainy_bokeh` + `rainy_night` (city bokeh discs + `rainOverlay: true`), or `moon_earth` + `lunar_hard` (Earth-rise starry sky + crisp hard solar contrast).
4. **Companion Scale Lock on Turnaround**: Lock minifigure + molded pet/hero prop side-by-side on the `3/4` turnaround sheet before shot generation.
5. **Clean Cinema Subtitles & Close-Up Drift Audit**: Use minimal lower-third subtitles (`cinemaMode: true`, `subtitleEn`/`subtitleZh`, `<= 4` words) and `3×2` dark-slate storyboards (`darkBoard: true`) on cinematic shorts; audit faces and C-claws at close-up distance so 3D noses and five fingers never slip through.

## Reference Navigation / 参考文档索引

- [`references/cinematic-brickfilm-craft.md`](references/cinematic-brickfilm-craft.md): shot-reverse-shot grammar, ECU/macro/wide alternation, smash-cut to black, rainy bokeh & Earth-rise lighting presets.
- [`references/director-episode-engine.md`](references/director-episode-engine.md): the 1.3.0 director, film-grammar cameras, acting layer, stop-motion holds, tabletop light and macro finish, and Gates 11–13.

- [`references/minifigure-geometry-and-materials.md`](references/minifigure-geometry-and-materials.md): canonical trapezoid torso, hollow head stud, C-claws, T-hip legs, ABS shaders, and studded baseplate rules.
- [`references/classic-brick-catalog.md`](references/classic-brick-catalog.md): 10 minifigure archetypes, 8 pad-printed expressions, 3.18mm C-claw gear, and brick-built companions.
- [`references/model-prompt-playbook.md`](references/model-prompt-playbook.md): Kling, Seedance/Jimeng, Hailuo, Wan, Sora, and Runway stop-motion brickfilm settings.
- [`references/rescue-and-anti-drift.md`](references/rescue-and-anti-drift.md): diagnostic matrix for Roblox fusion, human fingers, Minecraft voxels, rubbery limbs, and brand leaks.
- [`references/short-video-beats-and-audio.md`](references/short-video-beats-and-audio.md): 9:16 brickfilm pacing, 12fps stop-motion holds, comic bubbles, and tactile ABS sound cues.
- [`references/brickfilm-archetypes-catalog.md`](references/brickfilm-archetypes-catalog.md): 6 reusable 4-shot brickfilm story formats.
- [`references/character-looks.md`](references/character-looks.md): generated and described minifig looks (`auto`, `look`, `~N`, `LOOK` / `LOOKSEED`), the words they understand and how they print.
