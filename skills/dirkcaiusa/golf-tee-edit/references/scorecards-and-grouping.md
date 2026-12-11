# Grouping and scorecards

The agent first visually identifies real shot events and cut ranges. `auto_group_holes.py` then orders events by embedded capture time plus clip offset and proposes boundaries from confirmed group hints or a transition from putting/completion to a new tee shot. A long walk alone does not create a hole. Re-tees, uncertain completion and incomplete coverage remain review items. Inspect `grouping.review` and verify the groups before editing. Internal IDs are not verified course hole numbers. This is a rules stage following visual analysis, not a trained autonomous video classifier.

The optional eighth renderer argument supplies timed scorecards. Coordinates use the tracking canvas; intervals and `result_after_frame` use master-video frames. Playing cards require a confirmed stroke number. Result cards require the score, its source and an honest completion state, and must not precede the confirmed result. Four filmed strokes plus a user-confirmed concession may total five; neither synthesize another stroke nor depict a hole-out. Unknown scores stay unknown.

Cards use template A by default, with B/D selectable. Results show confirmed strokes and relative score; completion states remain internal metadata. Multi-hole summaries use a compact GolfCam-inspired table with hole/Par/strokes rows and totals on the right, without borrowing its assets or branding. Only the graphic region is blended into native HLG P010 planes. The tool does not automatically infer scores, penalties or shot types. Keep original color/audio checks. For verification, use the actual output-pixel rectangles printed as `Overlay regions:`, retaining at least half the background; visually inspect score timing and compare the clean master with the sources as well.

## Grouping interface

Use `{"fps": 30, "events": [...], "confirmed_holes": {...}}`. Events use the shot fields in the [full-hole guide](full-hole-editing.md), with optional timezone-aware `capture_time`, evidenced `hole_hint` and `completion` (`holed`, `conceded`, `picked_up`, `unknown`). If a filmed event omits capture time, the tool reads source metadata and adds the frame offset. Unfilmed events need explicit time; reconcile separate-camera clocks before grouping. `confirmed_holes` maps group IDs to reviewed `par/gross_score/score_source/coverage/completion`. A work ID is not a real course hole number. Re-tees stay together for review; a gap over 20 minutes flags review without creating a hole automatically.

## Commands and illustrative data

All intervals are half-open master-frame ranges. Card `x/y/width` use the tracking canvas; verification exclusion rectangles use actual output pixels. Use the renderer's `Overlay regions:` values rather than a fixed historical card height. `shot_label` is internal and never displayed.
```bash
python3 "$SKILL_DIR/scripts/auto_group_holes.py" "$WORK_DIR/events.json" "$WORK_DIR/holes.json" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
python3 "$SKILL_DIR/scripts/plan_holes.py" "$WORK_DIR/holes.json" "$WORK_DIR/planned" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

```bash
"$WORK_DIR/render_c" "$WORK_DIR/clean_upright.mov" "$WORK_DIR/traces.json" "$WORK_DIR/cards_video.mov" 30 1080 1920 "$WORK_DIR/scorecards.json" --work-dir "$WORK_DIR"
```

```json
[
  {"start_frame": 0, "end_frame_exclusive": 150,
   "par": 4, "stroke": 4, "shot_label": "long putt",
   "x": 64, "y": 160, "width": 600},
  {"start_frame": 150, "end_frame_exclusive": 180,
   "par": 4, "gross_score": 5, "score_source": "user_confirmed",
   "completion": "conceded", "result_after_frame": 150,
   "x": 64, "y": 160, "width": 600}
]
```

```json
[{"start_frame": 0, "end_frame_exclusive": 180,
  "x": 128, "y": 320, "width": 1200, "height": 264}]
```

```bash
python3 "$SKILL_DIR/scripts/verify_export.py" "$WORK_DIR/edit.json" "$WORK_DIR/clean_upright.mov" "$WORK_DIR/original_audio.f32" "$WORK_DIR/final.mov" "$WORK_DIR/verification.json" --exclude-regions "$WORK_DIR/overlay_regions.json" --work-dir "$WORK_DIR"
```
