# Early previews and reusable source analysis

For non-putts, add independent source `club_segments` using the ball point schema and reviewed edit clip `kind`; putts skip both. See [trajectory styles](trajectory-styles.md). Pass `--trajectory-style` to set colors/width/tail independently of cards. The preview saves effective `trajectory-style.json` and includes it in `style_id`; use that same file for final rendering. `tracking.club_points` and `missing_club_clips` expose actual coverage.

Optional per-point `occlusion_polygons` store reviewed foreground outlines in the same upright source canvas as the ball coordinates. Materialization selects and retimes them with their source frames into trace `occlusions`; the renderer scales both consistently and clears only tracer alpha on the matching frame. Masks do not persist across frames or cuts. Each polygon needs at least three finite in-bounds vertices. These tools do not automatically detect people, clubs or occlusion.

Pin reviewed observations with `analysis_cache.py capture`: absolute authorized source path, integer FPS, upright uncropped canvas and consecutive source-frame segments with explicit evidence and observed/predicted states. Empty segments are allowed for sources that need no trail. The snapshot binds media metadata, PTS and source SHA-256 to an analysis ID. Reuse checks actual file contents and current authorization; it does not prove the original visual review was correct. Local caches may contain paths/GPS and must not be published with the skill.

Before recommending directions, scan footage/audio at low cost. Reviewed dialogue, interaction and outcome cues may be stored in `facts` with source ranges and concrete evidence; record unheard/unclear or unattributable material as gaps in task notes. Keep proposals and actual choices separate from facts. These scripts store records; they do not recognize speech/reactions or choose directions. Save a new analysis version when adding evidence, reusing existing reviewed ball points without rewriting an old snapshot's identity. After selection, closely review only the pilot's required footage before batch work.

Use `preview_edit.py` with a representative reviewed edit subset and a locally compiled `--renderer`. The examples below show the exact interface. Scorecards use the full edit's frame grid; the tool remaps intervals and result timing into the selected preview. It produces an upright 720-short-edge HLG preview directly from original sources, preserves source audio and verifies the result. Select a full swing and complete short-game result for full-hole work. Do not fabricate unreviewed ball points to accelerate a preview.

Use `--review-clips 4` to add an affected ending to `--clips 1`; the tool previews clips 1 and 4 once, in playing order, and records `selected_clip_numbers`. Both lists use distinct increasing one-based indices in the current full edit. The agent identifies affected clips, including all necessary result angles; the tool does not interpret feedback itself. Omitting `--clips` still selects all supplied cuts. Card layout and trajectory changes reuse proxy/audio; `shot_label` stays internal and is not rendered. Retain annotated `completion_frame` and selected `reaction_end_frame` within revised cuts; extending a cut still requires visual review of the newly included material.

Changing template/cards or trajectory color/width/tail can reuse the prior report's checked proxy/audio using `--reuse`; source-frame observations are reused independently. Cut changes regenerate the proxy and remap ball points; regenerate score timing from reviewed events too. Changed source content invalidates analysis. `--allow-predicted` requires existing ball-prediction authorization; clubhead prediction separately requires matching authorization and `--allow-predicted-club`. Both preserve disclosure. Every output directory is new. Generated pending style receipts are not approval. After actual acceptance or explicit reuse authorization, materialize the complete reviewed edit and run the existing native-resolution export/verification chain with the same style configuration. Command timing excludes prior visual analysis, compilation and user wait; never report it as end-to-end user satisfaction time.

## Executable examples

Use authorized absolute `SKILL_DIR`, `WORK_DIR` and `MEDIA_DIR` paths. Each output directory must be new. Add `--trajectory-style "$WORK_DIR/trajectory.json"` to both preview commands to use a selected palette.

### Reviewed source record (illustrative coordinates only)

```json
{
  "fps": 30,
  "sources": [{
    "source_path": "/authorized/tee.mov",
    "canvas": [1080, 1920],
    "segments": [[
      {"frame": 100, "x": 510, "y": 920, "state": "manual_observed", "evidence": "reviewed source ROI"},
      {"frame": 101, "x": 500, "y": 860, "state": "manual_observed", "evidence": "reviewed source ROI"}
    ]],
    "facts": {"kind": "tee", "impact_frame": 100}
  }]
}
```

### Capture reviewed analysis

```bash
python3 "$SKILL_DIR/scripts/analysis_cache.py" capture "$WORK_DIR/review.json" "$WORK_DIR/analysis.json" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

### First representative preview

```bash
python3 "$SKILL_DIR/scripts/preview_edit.py" "$WORK_DIR/edit.json" "$WORK_DIR/analysis.json" "$WORK_DIR/preview-01" --renderer "$WORK_DIR/render_c" --clips 1,4 --scorecards "$WORK_DIR/scorecards.json" --template D --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

### Reuse proxy and audio for a style revision

```bash
python3 "$SKILL_DIR/scripts/preview_edit.py" "$WORK_DIR/edit.json" "$WORK_DIR/analysis.json" "$WORK_DIR/preview-02" --renderer "$WORK_DIR/render_c" --clips 1,4 --scorecards "$WORK_DIR/scorecards-revised.json" --template A --reuse "$WORK_DIR/preview-01/preview.json" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

### Materialize the complete accepted edit

```bash
python3 "$SKILL_DIR/scripts/analysis_cache.py" materialize "$WORK_DIR/analysis.json" "$WORK_DIR/final-plan" --edit "$WORK_DIR/edit.json" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```
