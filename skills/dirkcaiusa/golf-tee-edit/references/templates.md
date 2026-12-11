# Overlay templates

Choose A (Mist Minimal, default), B (Coral Sport) or D (Ice Data) with `--template`. A current user choice overrides A. Keep the underlying footage, timing, tracking evidence and sound unchanged.

Live and result cards share three aligned columns: hole, par, and current stroke / hole result. Keep metadata fixed and emphasize the stroke value. Do not render shot-phase labels such as tee, approach or putt; `shot_label` remains optional internal metadata. Show a single relative-score badge only in the result state. Use the same card height for live and final states. Pad numeric hole labels to two digits and show an em dash for unknown identity. A uses neutral gray/white, B a coral number block, and D ice-blue numerals/dividers. Default live-card width is 56% of the frame.

Use straight cuts between holes. Never render a next-hole interstitial or add transition duration; chapters are metadata only. Show confirmed current-hole data, update completed-hole totals only after the result, and preserve unknown scores and internal concession/pickup metadata, without displaying completion labels. `completed_holes` is the reviewed historical ledger; final cards include the matching just-finished hole. `summary: true` renders the ledger with unknown values intact. Selected-hole totals are not full-round totals. Full-round summaries require all 9 or 18 holes, including unknown rows. Use a compact GolfCam-inspired top strip with hole/Par/strokes rows and a total block on the right, without a large title or per-hole difference row. Group long score tables into sections of at most nine columns and keep live progress to nearby holes.



## Renderer interface

Compile `media_scope.swift`, `overlay_styles.swift` and `render_c.swift`. `--template A|B|D` defaults to A; C is removed. Empty traces `[]` render cards only; omitting the scorecard argument renders trails only. Ball and clubhead palettes are independent of cards: see [trajectory styles](trajectory-styles.md).

```bash
"$WORK_DIR/render_c" "$WORK_DIR/clean_video.mov" "$WORK_DIR/traces.json" "$WORK_DIR/styled_video.mov" 30 1080 1920 "$WORK_DIR/scorecards.json" --template A --trajectory-style "$WORK_DIR/approved-preview/trajectory-style.json" --work-dir "$WORK_DIR"
```

| Field | Meaning |
| --- | --- |
| `completed_holes` | Reviewed finished-hole ledger in playing order, with `hole_label/par/gross_score/score_source` where known and required `completion/result_after_frame`. Unknown scores remain null. |
| `upcoming_holes` | Verified later hole labels; no future scores. |
| `show_progress: false` | Hide the progress ribbon when it obstructs content. |
| `hole_map` | The same verified diagram on every card interval within its hole, including putts and the result. |
| `show_hole_map: false` | Hide only reviewed obstruction intervals while keeping map/scoring data. |
| `summary: true` | Render the ledger after results; do not combine with current `stroke/gross_score`. |
| `scope/total_holes` | Default `selected`; `round` requires confirmed 9 or 18 holes and every row. |

Default live card: left 6%, top 10%, width 56%; summary: left 6%, top 10%, width 86%; progress: left 6%, top 79%, width 80%. Coordinates can be adjusted using canvas `x/y/width`. Avoid the golfer, ball and platform controls; overlapping graphics are rejected. Save the actual `Overlay regions:` bounds for export checks.

The interface below uses fictional scores. A result card replaces `stroke` with `gross_score`, an honest `completion`, `score_source` and `result_after_frame`; append the newly finished hole to the ledger. Unknown course labels remain an em dash, not internal work IDs. Existing renderer card labels are Chinese; documentation locale does not change rendered labels.


```json
{
  "start_frame": 100, "end_frame_exclusive": 150,
  "hole_label": "H02", "par": 3, "stroke": 1, "shot_label": "tee",
  "completed_holes": [{"hole_label": "H01", "par": 4, "gross_score": 5,
    "completion": "conceded", "score_source": "user_confirmed", "result_after_frame": 95}],
  "upcoming_holes": ["H03"]
}
```

Layout reference: [GolfCam scorecards](https://golfcam.app/), reviewed on 10 December 2026. Reuse information hierarchy, not branding or assets.
