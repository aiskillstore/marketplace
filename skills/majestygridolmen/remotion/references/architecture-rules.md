# Remotion — Detailed Architecture Guide (TypeScript / Remotion 4 Compositions, Spring Kinematics & calculateMetadata)

## 1. Pure Frame-Driven Determinism & Clamped Spring Kinematics

- Drive every visual property exclusively from `useCurrentFrame()` and `useVideoConfig()`; never use CSS `transition`, CSS `@keyframes`, `requestAnimationFrame`, or `Date.now()`, which desynchronize across headless multi-tab Chromium workers.
- Always pass `extrapolateLeft: 'clamp'` and `extrapolateRight: 'clamp'` to `interpolate()` calls so out-of-range frames cannot produce negative opacity or off-canvas coordinate explosions.
- Compose multi-beat scenes with `<Sequence from={...} durationInFrames={...} premountFor={fps}>` so each child receives a local 0-based timeline and decodes media frames ahead of its cut point.
- Use `spring({ frame, fps, config: { damping: 200 } })` for crisp, non-overshooting data transitions and reserve underdamped springs strictly for hero accents with explicit `durationInFrames` settles.
- Seed any procedural noise or particle scatter with Remotion's deterministic `random(seed)` helper so frame N renders bit-for-bit identically regardless of concurrency worker assignment.

## 2. Dynamic Metadata Resolution & Blocking Asset Readiness

- Compute dynamic `durationInFrames`, `width`, `height`, and resolved remote URLs inside `calculateMetadata` before Chrome launches render tabs rather than mutating timeline length inside render hooks.
- Wrap custom webfont loads and external JSON fetches with `delayRender()` / `continueRender()` paired with explicit timeout handling (`cancelRender`) so frames never capture fallback system typography.
- Reference local bundled images, fonts, and audio through `staticFile()` and prefer `<OffthreadVideo>` over `<Html5Video>` during server renders to avoid browser decode stalls.
- Pin `--concurrency`, `--codec=h264`, `--pixel-format=yuv420p`, and `--crf=18` in render CLI scripts so browser-decoded frames encode consistently across Linux CI and local workstations.
- Validate `inputProps` schema bounds (non-empty strings, finite numbers, safe frame counts <= 18000) before invoking `renderMedia()` to block unbounded cloud render bills.
