# Ball and clubhead trails

Default non-putting shots (tee, approach, recovery, bunker, chip) use a primary ball trail plus a clearly visible **clubhead-center** trail. Putts use neither. This is a visual overlay, not a shaft sweep, measured swing plane, distance or verified landing. No automatic ball/clubhead detector is bundled.

Review the clubhead from the real takeaway through backswing, top transition, downswing and follow-through. Record source `takeaway_frame`, `backswing_top_frame` and phase coverage. Fill reviewed visible consecutive frames, not just the impact window; preserve the accepted style and the actual reversal at the top. An empty `missing_club_clips` only confirms some trail exists for each shot, not full phase coverage. Check backswing coverage in both source frames and rendered previews/finals. Keep hidden or unreliable intervals split and documented.

Keep existing ball `segments` and add independent `club_segments` with the same consecutive source-frame point schema, evidence, states and optional per-frame occlusion polygons. Use one upright source canvas. Split at hidden, unreliable or off-screen clubheads; never substitute hands, shaft points or another shot. Caches containing `club_segments` require reviewed clip `kind`; `putt` suppresses both layers. Legacy ball-only caches remain compatible but do not establish shot classification. Inspect `tracking.club_points` and `missing_club_clips`; missing coverage needs review or an honest footage limitation, never fabricated samples.

Predicted ball points require existing authorization and `--allow-predicted`; predicted clubheads require separate existing authorization and `--allow-predicted-club`. Preserve states and disclose estimated intervals. Same-kind segments cannot overlap; ball and club can, with club underneath. Each layer retains its own reviewed foreground masks. Recheck mask edges after widening or retaining a trail. Source-cache `foreground_masks` carry separate source frames, polygons and evidence through the hold/fade; never freeze a prior-frame mask. See [rendering format](rendering.md).

Defaults are independent of scorecard template: ball 8.5 px, 0.96 opacity, 2.0 s, 100% frame-height path-length cap; club 16 px, 0.85 opacity, 2.0 s, 200% cap. Width scales from a 1080-pixel short edge. Use the earlier time/length limit. Rounded heads and tapering tails combine color/alpha gradients, a subtle dark edge and a narrow ball highlight. A chord-distance natural cubic removes axis-wise flat spots after bounded spatial fairing. Pin both endpoints; cap each interior observation-time display adjustment at min(5, width*0.3) pixels on the 1080 canvas (ball 2.55, club 4.8 by default). Keep the original coordinates/states and true reversals. Compute the curve once, reveal it at the original timestamps without temporal-filter lag, and never bridge separate segments or extend an unobserved flight.

Visible segments of the same shot and kind persist together until the last segment ends, hold for 0.8 seconds, then fade smoothly over 0.7 seconds. Always clear at the clip boundary. Freeze recorded geometry; do not append predicted positions or bridge hidden gaps. Review current-frame foreground masks throughout the hold and recheck camera motion.

Copy a candidate JSON into the work directory and pass `--trajectory-style` to both preview and final renderer. The schema below supports separate head/tail sRGB hex colors, width 1–32, opacity 0–1 (zero disables), tail 0.05–2 seconds and path-length ratio 0.02–3, and hold/fade 0–3 seconds each. Old styles without `hold_seconds`/`fade_seconds` retain their original end behavior. New retention also requires a trace `clip_end` boundary. Users may name colors naturally; the agent resolves and previews them. Only overlay colors are converted to native HLG, never the whole source frame.

Confirm editing direction, then show 2–3 same-source color samples when introducing a look; keep other variables fixed. Include a putting control in full-hole previews. Research accessible TikTok/Douyin posts when requested and record URLs, date, visible engagement and observed color. Shop listings, search headlines and app ads are not evidence of viral editing or color popularity. Disclose unavailable sources/metrics and label fallback palettes as reference/design options. The bundled palettes are not a verified trend ranking.

Wait for actual direction/look acceptance before full production. Preview `style_id` includes the effective trajectory settings and renderer fingerprint; a pending receipt is not consent. Use the emitted `trajectory-style.json` unchanged for final rendering. A new trail, width or gradient needs preview feedback; permission to reuse an approved color alone does not approve an unseen motion effect. Explicit reuse of the same accepted look does not need repeated confirmation.

## Candidate files and schema

[White](../assets/trajectory-white.json), [orange](../assets/trajectory-orange.json) and [cyan](../assets/trajectory-cyan.json) are design candidates, not a verified popularity ranking.

```json
{
  "ball": {
    "head_color": "#FFFFFF", "tail_color": "#B9CAD8",
    "width_px": 8.5, "opacity": 0.96,
    "tail_seconds": 2.0, "max_length_ratio": 1.0,
    "hold_seconds": 0.8, "fade_seconds": 0.7
  },
  "club": {
    "head_color": "#FFFFFF", "tail_color": "#E5EFF5",
    "width_px": 16, "opacity": 0.85,
    "tail_seconds": 2.0, "max_length_ratio": 2.0,
    "hold_seconds": 0.8, "fade_seconds": 0.7
  }
}
```
