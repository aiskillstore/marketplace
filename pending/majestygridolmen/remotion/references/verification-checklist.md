# Remotion — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every animated style derives solely from `useCurrentFrame()` with zero CSS transitions or `requestAnimationFrame` timers.
- [ ] All `interpolate()` calls set explicit `extrapolateLeft: 'clamp'` and `extrapolateRight: 'clamp'` bounds.
- [ ] `calculateMetadata` enforces an upper cap on `durationInFrames` and validates `inputProps` before rendering.

## 2. Runtime & Reliability Verification

- [ ] Rendering frame 0, midpoint, and final frame via `npx remotion still` produces zero unstyled-font or blank-media frames.
- [ ] Parallel headless renders at `--concurrency=1` and `--concurrency=4` yield identical frame visual output and audio sync.
- [ ] Exported MP4 passes `ffprobe` inspection with `yuv420p`, exact target `fps`, and intact AAC audio stream.
