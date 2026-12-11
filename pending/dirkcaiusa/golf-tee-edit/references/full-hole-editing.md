# Full-hole and multi-hole editing

Resolve missing hole grouping, actual stroke order and finish scoring proactively through the [communication guide](communication.md). Scorecards are included by default in practical hole edits; uncertainty calls for a focused question, not silent omission. Ask for the final score when an unholed ending remains unclear; apply an existing explicit finish convention without re-asking.

Use this mode for one complete hole, selected holes or a front/back-nine vlog. Keep verified playing order and group clips by **hole → actual stroke → camera segment**. Preserve bad shots and recoveries in a complete-hole record. Multiple angles or a replay do not create another stroke, and clip counts do not establish a score. Use the verified scorecard for scores and penalties; leave unknown fields empty.

Keep roughly one second before full swings through the finish and any available result. For chips, bunker shots and putts, retain the landing/roll through the actual stop, lip-out or hole-out. Keep a short natural reaction when useful. Do not cut a putt at the end of the putting stroke. Mark off-camera results and missing strokes; do not manufacture a landing or a hole-out. Record a concession or pickup honestly and use the confirmed scorecard rather than guessing the format's scoring rules.

When direction is open, scan footage and available audio first, then offer two or three directions grounded in specific cues. The agent discovers relevant outcomes/reactions and selects them for the chosen direction without requiring the user to name them. Do not use unverified speech or inferred emotions as recommendation evidence. State whether each option retains every real stroke; see [communication](communication.md).

Join complete hole sequences with clean cuts; never add next-hole title cards, interstitials or transition duration. Chapters are metadata only. Selected holes 2, 7 and 12 remain those holes, not course holes 1, 2 and 3. Fit duration around the action; split a long record into episodes before silently removing strokes. A highlight edit should be identified as highlights. Start with one pilot hole containing both a full swing and short-game footage.

Original framing, speed, color and sound remain the defaults, with template A unless the user chooses B/D. Use verified score graphics for full-hole edits unless disabled: show verified hole/par/current stroke, then the result and relevant cumulative score **after** the result occurs. Keep graphics away from the ball, cup, golfer and platform controls. Do not borrow GolfCam branding or template assets. Totals for selected holes are not full-round totals. Do not infer yardage, lie, penalty counts or green-reading lines from a single view.

Keep airborne trails, bounces and ground roll distinct. Putts do not receive a fake airborne arc. Reset trails at each cut; follow the existing permission for any extrapolation and retain observed/predicted evidence. The bundled grouping stage proposes hole boundaries from visually reviewed events and capture times. The native HLG renderer accepts timed scorecards as well as supplied trail points; see [grouping and scorecards](scorecards-and-grouping.md). These tools do not classify raw footage or infer scores. Visually verify every group, graphic position and score-update time.

The JSON example and command below define the planning interface. IDs and array order come from human/visual review. Each shot has one or more source-frame clips, or a `missing_reason`. Mark real `impact_frame`, full-swing `finish_frame`, and visible `result_frame` inside their respective retained clips. `result_status` is `observed`, `reported` or `unknown`; score provenance belongs in `score_source`. Only a genuinely complete record may use `coverage: complete`. The planner requires an explicit file scope, validates each existing regular source against the authorized roots, and stores canonical paths. It also validates frame ranges, duplicate intervals and missing-shot declarations; it cannot prove that those annotations match the video. It writes frame-accurate cuts and chapter offsets, never invents scores, and requires a new output directory. Continue with the existing renderer and audio/export checks after media preflight.

Choose endpoints from the actual outcome before optimizing duration. Optional source-frame `completion_frame` marks the reviewed completion confirmation (a concession is not a filmed hole-out); `reaction_end_frame` marks the last frame of a selected natural reaction. Both must remain inside the half-open cut. A reaction endpoint cannot precede the same segment's finish/result/completion. Review event order across different cameras instead of comparing unrelated source-frame numbers. The cache materializer also rejects cuts that remove these markers. Deliberately dropping a reaction requires updating the annotation and preview, not deleting evidence to bypass validation. Do not render `shot_label` phases or prompts; changed outcomes/reactions must appear in the preview via `--review-clips`.

Before filming, record the hole/par, keep the camera running from setup through the ball's final result, and note missing shots, penalties and confirmed scores. Before delivery, review every hole for continuity, full putting rolls, honest completion states, score timing, color and real sound alignment.

## Planning interface

```bash
python3 "$SKILL_DIR/scripts/plan_holes.py" "$WORK_DIR/holes.json" "$WORK_DIR/planned" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

```json
{
  "fps": 30,
  "holes": [{
    "id": "H7", "par": 4, "gross_score": null, "score_source": null,
    "coverage": "partial", "completion": "unknown",
    "shots": [
      {"id": "H7-s1", "kind": "tee", "result_status": "unknown", "clips": [
        {"source_path": "/path/tee.mov", "start_frame": 60, "impact_frame": 110,
         "finish_frame": 150, "end_frame_exclusive": 165}
      ]},
      {"id": "H7-s2", "kind": "approach", "missing_reason": "Second stroke was not filmed"},
      {"id": "H7-s3", "kind": "putt", "result_status": "observed", "clips": [
        {"source_path": "/path/putt.mov", "start_frame": 30, "impact_frame": 50,
         "result_frame": 220, "end_frame_exclusive": 240}
      ]}
    ]
  }]
}
```
