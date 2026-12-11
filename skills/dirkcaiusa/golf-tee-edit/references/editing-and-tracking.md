# Editing and tracking review

Tee-compilation endpoints differ from full-hole edits: [complete holes](full-hole-editing.md) retain short-game and putting outcomes.

## Inventory and real strikes

Use authorized task/source directories and the restricted metadata entry point:

```bash
python3 "$SKILL_DIR/scripts/media_io.py" "$INPUT" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

Prefer embedded `com.apple.quicktime.creationdate`, then `creation_time`, preserving timezone offsets. Exported clips may record export time; verify scenes. Filenames and filesystem dates do not override capture evidence. Record source, timestamp/provenance, duration, video/audio streams, FPS, orientation and color. A compilation plus an original may show the same shot; file count is not stroke count.

Use `FileScope.input(..., media=True)` and `media_io.MEDIA_INPUT` for subsequent extraction; validate output through `FileScope.output`. Do not interpolate unchecked paths into raw FFmpeg commands or expand allowed roots from JSON. Unsupported containers require an authorized alternative.

Start with frames every 1–2 seconds, then inspect candidate strike windows frame by frame. Audio peaks may narrow the search but can belong to another golfer or a practice swing. Confirm the stationary ball, approaching clubface and ball departure with consecutive visible positions; cross-check address, takeaway, downswing, impact, follow-through and balanced finish. Club motion, head direction and sound alone are insufficient.

Start about one second before the real takeaway, not one second before impact. End after the full finish settles, plus available result when applicable. Keep bad real shots unless the selected scope explicitly excludes them. Save half-open source-frame ranges and `takeaway_frame/impact_frame`; do not round VFR or 29.97 FPS into integer 30-frame timing.

## Source observations and display geometry

Use the actual upright master or clearly mapped source frames. Record the upright, uncropped source canvas, not encoded landscape dimensions. Prefer source-frame observations with content fingerprints through [analysis reuse](preview-and-reuse.md); map them to each edit. Style changes reuse observations; cuts change timing; new sources/crops/rotations require review.

```json
{"shot": 1, "frame": 64, "x": 728.4, "y": 1036.8, "state": "observed"}
```

Here `frame` means absolute master frame. For source or clip-relative records, retain the corresponding mapping explicitly.

- Inspect every visible frame, starting from the last stationary ball, not an arbitrary first 3–6 or 25 frames. If a track ends early, inspect subsequent native-resolution frames around the golfer, club and tree edges; resume observed tracking when the ball reappears.
- Read actual ball color from this footage. Color/high-pass candidates and motion predictions are review aids, not detections. Leaves, building highlights, clubs and hats often resemble balls. Inspect enlarged source ROIs with candidate-center marks. A highlight on a large ball is not its center; subpixel noise is not a sudden flight turn.
- Assess visible evidence, velocity and direction together. A smooth fitted curve alone does not establish accurate tracking.
- Keep foreground masking separate from position continuity. Trails passing behind a hat, neck, shoulder or club need reviewed current-frame masks, not paint over the person. Reuse source-bound masks and inspect edges/reappearance; see [rendering](rendering.md).
- Estimate missing ball positions only with existing permission and only after reliable tracking ends; resume observations when visible again. Retain predicted frames and disclose intervals in delivery/publication notes. A preference against on-screen explanatory text does not turn predictions into measurements. Clubhead prediction needs its own permission.
- Off-screen flight does not establish a landing or distance. End/fade at reliable data or show only authorized estimated trends.
- Significant camera movement requires mapping retained geometry into the current view using a reliable background/camera transform. Without reliable compensation, shorten retention, stop expansion or use a suitable tracking editor, then review the preview.

Non-putts use independent ball and clearly visible clubhead trails; putts use neither. Review the clubhead from real takeaway through backswing, top reversal, downswing and follow-through, not just impact. Keep hidden intervals split. Defaults retain 2 seconds and up to 100% frame-height path length for ball / 200% for club; hold 0.8 seconds after the final same-kind segment, fade 0.7 seconds and clear at the cut.

Display geometry applies bounded spatial fairing near reviewed coordinates followed by a continuous-curvature cubic in chord distance. Segment endpoints remain fixed; source timestamps control reveal without temporal lag. Raw observations and states do not change. Inspect angular joins, local waviness and tail bulges; do not replace evidence with an ideal parabola or erase real reversals. See [trajectory styles](trajectory-styles.md) for numerical bounds and foreground-mask requirements throughout retention.

## Final review

Inspect setup, takeaway, top, downswing, impact and complete finish for each shot, plus first flight, tree/person occlusion, reappearance and final recognizable ball position. Check clubhead coverage in every visible phase, timing jumps, premature lines, residual trails across cuts and ball/club confusion. A track's existence does not prove full-swing coverage.

Compare matched frames before/after graphics, especially sky, skin and grass. Fix color-management errors instead of adding a compensating filter. Verify real audio separately for every cut. Technical export checks complement, not replace, visual and listening review.
