# Game Dev — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Simulation uses a monotonic clock (`steady_clock`), constant `fixed_dt`, clamped `max_frame_dt`, and bounded `max_substeps_per_frame`.
- [ ] C++20 / engine targets build cleanly with `-Wall -Wextra -Wconversion` (or `/W4 /permissive-`) and Address/UndefinedBehavior sanitizers in CI.
- [ ] Entity simulation buffers are pre-allocated at load time with zero dynamic heap allocations inside per-frame tick functions.

## 2. Runtime & Reliability Verification

- [ ] Deterministic replay tests produce bit-identical final positions across 1,000 simulated ticks regardless of simulated host frame-rate jitter.
- [ ] Simulated 2-second OS stall triggers frame clamping cleanly without tunneling through thin colliders or freezing the loop.
- [ ] Render interpolation `alpha` stays bounded in `[0.0, 1.0]` and frame-time p99 stays within target refresh-rate budget.
