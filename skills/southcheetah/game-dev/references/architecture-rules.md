# Game Dev — Detailed Architecture Guide (C++20 / Real-Time Fixed-Timestep Simulation Engine)

## 1. Fixed-Timestep Accumulator, Frame Clamping & Render Interpolation

- Step physics, collision, and gameplay simulation strictly at a constant `kFixedDt` (e.g., `1.0 / 60.0` s) using a monotonic clock (`std::chrono::steady_clock`); never multiply velocities by raw variable frame delta.
- Clamp incoming frame deltas (`maxFrameDelta <= 0.25s`) and cap sub-steps per frame (`maxSubSteps`) so debugger pauses or OS hitches cannot trigger a spiral-of-death hang.
- Maintain double-buffered previous/current simulation states and interpolate rendered transforms by `alpha = accumulator / kFixedDt` for smooth high-refresh output.
- Seed every gameplay PRNG per simulation tick or match ID rather than calling global `std::rand()` so replays, lockstep netcode, and crash repros remain bit-reproducible.
- Separate raw OS input polling from simulation consumption via timestamped input command queues so rapid taps are never dropped between fixed ticks.

## 2. Cache-Friendly Data Layouts (SoA) & Zero-Allocation Hot Loops

- Store hot per-entity fields (positions, velocities, bounding spheres) in contiguous Structure-of-Arrays (SoA) buffers iterated via `std::span` to maximize L1 cache-line utilization.
- Forbid `new`, `malloc`, `std::vector` growth, and string formatting inside `stepSimulation()` and `renderFrame()`; pre-allocate fixed-capacity pools and arena scratch buffers at level load.
- Instrument fixed-tick update time, sub-step count, and render frame time every frame against a hard millisecond budget (e.g., `<= 4.0ms` simulation ceiling for 60Hz targets).
- Use generational handle indices (`uint32_t index + uint32_t generation`) instead of raw entity pointers to prevent dangling references when entities despawn mid-frame.
- Defer structural entity spawns and deletions to an end-of-tick command buffer so collision and AI sweeps iterate immutable contiguous slices safely.
