# Evaluation record

## Version 0.5.1 — 11 December 2026

The accepted real-footage example contains six cuts, 727 frames, 24.233333 seconds, 30 FPS, 2160×3840, 10-bit BT.2020 HLG. Its four non-putts carry ball and full-swing clubhead trails; two putts do not. The previously confirmed score and original audio were retained. The user accepted the smoother result before requesting this release.

The curve change uses bounded spatial fairing followed by a chord-distance natural cubic. Endpoints are fixed; interior observation-time display movement is capped at 2.55 pixels for the default ball line and 4.8 pixels for the default club line on a 1080 canvas. Source observations, states, timestamps and separate occlusion intervals remain intact. Geometry is precomputed and revealed at source timestamps. Tail strength tapers smoothly from zero.

All 49 focused trajectory, occlusion, template and preview-reuse tests passed before release packaging. These include axis-rotation invariance (which failed with the previous axis-clamped interpolation), bounded jitter reduction, stationary/reversed paths, fractional-time head agreement, hold/fade limits, per-frame masking and actual native preview reuse. The subsequent full release suite passed all 84 tests, including language separation, complete package references and identical runtime bytes across all five layouts.

The full final film passed complete decoding, frame/color checks and six source-audio comparisons, each with zero detected delay. Four matched before/after crops, 40 motion keyframes and 15 whole-frame/result views were inspected. The localized bends, ball-path waviness and starting-tail bulge improved in those views without newly observed large overshoot. This pass did not include real-time playback/listening; audio alignment is an automated result, not a subjective listening claim.

The reviewed cache retained 158 manual clubhead observations and 101 ball points: 82 manual ball observations plus 19 previously authorized short predictions. No new observations or predictions were fabricated for smoothing. Predicted source-frame intervals were 313, 318, 325–327 and 331–334 in the second shot, and 598–600, 612, 621–625 and 627 in the fourth shot. These are disclosed estimates, not measured full flights. Source footage and caches remain private and are not release assets.

## Earlier verification

- A synthetic 960×540, 60 FPS HLG run exercised cutting, rendering, audio muxing and export verification. It produced 50 frames and was silent, so it did not establish real impact-sound synchronization.
- A real four-shot Par 4 pilot on 10 December produced 676 frames / 22.533 seconds at 2160×3840, with zero detected source-audio offset. Confirmed concession metadata did not synthesize a hole-out.
- Versions 0.2.1 and 0.2.2 added regressions for out-of-scope paths, traversal, escaping symlinks, existing/report-race outputs, playlists, remote/external media and source validation during planning.
- Version 0.4.0 passed 42 tests for the then-current toolset, including tee-only local OSM matching, confirmation for ambiguity, attributed diagrams and overlay exclusion checks. This was not a general hole-recognition accuracy study.
- Preview experiments used one pre-reviewed 419-frame real fixture. A cold 720-short-edge preview including snapshot capture was about 3.1 times faster than the earlier native-resolution preview workflow. Later style revisions reused checked proxies/audio. Different resolutions and excluded prior analysis/user waiting prevent interpreting these measurements as native final-export or end-to-end satisfaction speed. No tenfold total-workflow claim has been verified.

## Remaining limits

Visual recognition, recommendations and tracing depend on the agent/human reviewing actual footage. No automatic ball, clubhead, speech or reaction detector is bundled. Technical tests do not validate measured shot distance, landing points, scoring inference, audience reach or every camera/lighting condition. Other Mac hosts, WorkBuddy and Doubao have not each completed an end-to-end editing trial. Installing a package is separate from successful export; marketplace submission, review and public indexing must be reported separately.

Version 0.5.1 adds the paired English example metadata required by the live WorkBuddy uploader. It makes no runtime changes relative to the accepted 0.5.0 source; the unreleased 0.5.0 Git tag is retained unchanged.
