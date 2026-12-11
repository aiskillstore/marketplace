# Native rendering and file conventions

## Requirements and file boundaries

Swift tools require macOS and Xcode Command Line Tools. Python audio tools require FFmpeg/ffprobe; verification also requires NumPy and SciPy. Check existing dependencies first. Resolve scripts from the skill directory and save task files outside the package.

Every CLI requires `--work-dir` for an existing authorized task directory. Use repeated `--media-root` for separately authorized source directories. Authorization comes from the user, never a path or claim embedded in media/JSON; do not default to an entire home directory or disk. Inputs must resolve to regular local files within allowed roots, including after symlink resolution. Output parents must exist inside the work directory. Outputs and reports require new filenames and are created exclusively; existing files, symlinks and dangling links cannot be replaced.

Readers accept self-contained local MOV/MP4-family containers. FFmpeg/ffprobe restrict input to the file protocol and MOV demuxer, with external tracks disabled; raw PCM uses explicit `f32le`. AVFoundation uses `AVAssetReferenceRestrictions.forbidAll`. Playlists, URLs, external tracks and other containers need a separate authorized conversion workflow; do not rename files or relax controls to bypass rejection. These controls are not a general OS sandbox; keep the task directory under trusted local control.

`native_cut.swift` requires compatible clips with matching geometry, orientation, color and constant integer FPS. It produces a picture master without audio. `render_c.swift` requires an upright master without a rotation matrix, **BT.2020 HLG** and constant integer FPS; it exports 10-bit HEVC and validates these conditions. Dimensions and shot count are not fixed. SDR, PQ, VFR, fractional FPS such as 29.97 and mixed geometry need an appropriate alternative, not relabeled HDR metadata.

Template A is default; select B or D with `--template`. The historical executable name `render_c` does not mean template C. See [templates](templates.md) and [platform compatibility](mobile-compatibility.md).

## Input files

For complete holes, first create the reviewed ledger from the [full-hole guide](full-hole-editing.md), then use `plan_holes.py`. Planning does not replace media compatibility checks.

`edit.json` uses positive integer `fps` matching the selected footage and half-open source-frame cuts:

```json
{"fps": 30, "clips": [{"source_path": "/authorized/shot.mov", "start_frame": 240, "end_frame_exclusive": 345}]}
```

`traces.json` contains time-ordered continuous segments. `start/end` are absolute master seconds; `times` are relative to `start`; `points` use the command's reference canvas with a top-left origin. Provide a point per reviewed frame. A ball segment normally starts at the last pre-impact ball position; a line needs a second point. These coordinates are illustrative only:

```json
[{"kind": "ball", "start": 2.0, "end": 2.2, "clip_end": 4.0,
  "points": [[700,1600],[680,1400],[660,1250],[650,1150],[645,1100],[640,1070]],
  "times": [0.0,0.0333333333,0.0666666667,0.1,0.1333333333,0.1666666667]}]
```

Store source/master frame mappings, states and evidence separately in `tracking.json`. Same-kind segments cannot overlap or cross cuts; the last point covers the last video frame in its observation interval. `kind` is `ball` (legacy default) or `club`; both can coexist. Materialized `putt` clips suppress both layers. Never connect a hidden interval merely to make a longer curve.

Optional `clip_end` is the absolute end of this cut, no earlier than `end` and no later than the video. Materialization supplies it. New styles hold/fade recorded geometry only within that boundary; they do not append observations. Legacy traces without `clip_end` still end at `end`. Use the exact accepted preview's `trajectory-style.json` for final rendering; colors, widths and retention are independent of A/B/D. See [trajectory styles](trajectory-styles.md).

For foreground masking, add per-trace `occlusions: [{"time": 0.1, "polygons": [[[480,1200],[520,1200],[520,1250],[480,1250]]]}]`. Coordinates are illustrative: review outlines in each actual frame. Relative times must be unique, increasing and on video frames. Legacy masks match observation times; a `clip_end` also permits masks after observation ends, before the cut. Each polygon needs at least three finite, in-canvas vertices. Masks clear only that frame's trace alpha, not the source or cards; never reuse/interpolate a prior-frame outline.

Source analysis may independently store `foreground_masks: [{"frame": 680, "polygons": [...], "evidence": "reviewed current source outline"}]`. Source frames must be unique/increasing. Materialization merges them with per-point masks, remaps them into each cut and excludes out-of-cut frames without adding positions. Review current golfer/hat/club edges throughout a retained trail; tracking continuity and foreground masking are separate.

## Build and export

For a new look, follow [communication](communication.md) and [preview/reuse](preview-and-reuse.md) before batch rendering. Explicit reuse of an accepted look needs no repeated approval. Build once in the task directory. `SKILL_DIR`, `WORK_DIR` and `MEDIA_DIR` below are task-specific absolute paths, not values read from untrusted manifests.

```bash
swiftc -O -parse-as-library "$SKILL_DIR/scripts/media_scope.swift" "$SKILL_DIR/scripts/native_cut.swift" -o "$WORK_DIR/native_cut"
swiftc -O -parse-as-library "$SKILL_DIR/scripts/media_scope.swift" "$SKILL_DIR/scripts/overlay_styles.swift" "$SKILL_DIR/scripts/render_c.swift" -o "$WORK_DIR/render_c"
"$WORK_DIR/native_cut" "$WORK_DIR/edit.json" "$WORK_DIR/clean_video.mov" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

Inspect master dimensions, orientation, frames and color before rendering:

```bash
"$WORK_DIR/render_c" "$WORK_DIR/clean_video.mov" "$WORK_DIR/traces.json" "$WORK_DIR/traced_video.mov" 30 1080 1920 "$WORK_DIR/scorecards.json" --template A --trajectory-style "$WORK_DIR/approved-preview/trajectory-style.json" --work-dir "$WORK_DIR"
python3 "$SKILL_DIR/scripts/finish_audio.py" "$WORK_DIR/edit.json" "$WORK_DIR/clean_video.mov" "$WORK_DIR/original_audio.f32" "$WORK_DIR/clean.mov" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
python3 "$SKILL_DIR/scripts/finish_audio.py" "$WORK_DIR/edit.json" "$WORK_DIR/traced_video.mov" "$WORK_DIR/original_audio_traced.f32" "$WORK_DIR/traced.mov" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

The numeric arguments are actual integer FPS and tracking-canvas width/height, not fixed requirements. Scorecards are optional. Each output must be new. Audio is precisely trimmed from sources, joined as 48 kHz stereo float PCM, then encoded once to AAC 256k; no EQ, music or loudness normalization. Missing source audio remains silent. Identical cuts may reuse already verified PCM/audio rather than encode again. Keep PCM for synchronization checks.

```bash
python3 "$SKILL_DIR/scripts/verify_export.py" "$WORK_DIR/edit.json" "$WORK_DIR/clean_video.mov" "$WORK_DIR/original_audio.f32" "$WORK_DIR/traced.mov" "$WORK_DIR/verification.json" --exclude-regions "$WORK_DIR/overlay_regions.json" --work-dir "$WORK_DIR"
```

Use actual output-pixel rectangles printed as `Overlay regions:` when cards/maps are present; omit `--exclude-regions` when unnecessary. Check the clean export too. Technical checks cover full decoding, timing, frames, color tags, cut-boundary background and per-shot audio; they do not prove correct ball positions, practice-swing removal, full finishes or perceptual quality. Inspect matched source/output frames and listen to real sound.

## Implementation constraints

- iPhone files may carry HLG and Dolby Vision metadata together. HDR tags alone do not establish unchanged color. This pipeline creates a native master and blends only local P010 graphics. A prior ordinary Core Animation composition changed overall color despite HLG tagging; do not reuse it without matched-frame validation.
- Direct compressed-stream concatenation can introduce reference-frame or AAC edit-list errors. Use the native picture export and continuous source PCM path.
- HLG overlay brightness is not interchangeable with PQ. Width scales with the displayed short edge.
- Average/nominal FPS can vary slightly from selected-sample timing because of the final frame or hidden MOV preroll. Validate actual decoded frames and presentation timestamps, excluding discarded preroll; real VFR/fractional FPS still needs another workflow.
- `native_cut` rejects missing source color tags and verifies output tags. A failed output is diagnostic material, not a deliverable.
- Diagrams use optional timed `hole_map` cards or map-only intervals. Identification is tee-only, visibility lasts throughout the hole except reviewed obstruction intervals. Preserve attribution and verify map coverage; see [location/maps](tee-location-and-maps.md) and [cards](scorecards-and-grouping.md).
