---
name: game-dev
description: "Production real-time game engineering patterns covering fixed-timestep physics accumulators, spiral-of-death clamping, decoupled render interpolation, and zero-allocation hot loops."
license: MIT
metadata:
  category: "Game Engines & Dev"
  version: "2.4.0"
---

# Game Dev

Production real-time game engineering patterns covering fixed-timestep physics accumulators, spiral-of-death clamping, decoupled render interpolation, and zero-allocation hot loops.

## When to Use

Apply this skill when working on tasks involving:

- Implementing deterministic fixed-timestep simulation loops decoupled from variable display refresh rates
- Eliminating physics tunneling, spiral-of-death frame stalls, and micro-stutter on 60/120/144Hz monitors
- Refactoring entity update hot paths from pointer-chasing OOP hierarchies into cache-friendly SoA arrays
- Enforcing zero heap allocations and strict per-frame CPU/GPU millisecond budgets inside gameplay ticks

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-game-dev.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/game-dev/scripts/check-game-dev.mjs --json || node .claude/skills/game-dev/scripts/check-game-dev.mjs --json || node .cursor/skills/game-dev/scripts/check-game-dev.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/game-dev/scripts/check-game-dev.mjs`, `.claude/skills/game-dev/scripts/check-game-dev.mjs`, or `.cursor/skills/game-dev/scripts/check-game-dev.mjs`.)*

## Architecture & Implementation Rules

### 1. Fixed-Timestep Accumulator, Frame Clamping & Render Interpolation
- Step physics, collision, and gameplay simulation strictly at a constant `kFixedDt` (e.g., `1.0 / 60.0` s) using a monotonic clock (`std::chrono::steady_clock`); never multiply velocities by raw variable frame delta.
- Clamp incoming frame deltas (`maxFrameDelta <= 0.25s`) and cap sub-steps per frame (`maxSubSteps`) so debugger pauses or OS hitches cannot trigger a spiral-of-death hang.
- Maintain double-buffered previous/current simulation states and interpolate rendered transforms by `alpha = accumulator / kFixedDt` for smooth high-refresh output.

### 2. Cache-Friendly Data Layouts (SoA) & Zero-Allocation Hot Loops
- Store hot per-entity fields (positions, velocities, bounding spheres) in contiguous Structure-of-Arrays (SoA) buffers iterated via `std::span` to maximize L1 cache-line utilization.
- Forbid `new`, `malloc`, `std::vector` growth, and string formatting inside `stepSimulation()` and `renderFrame()`; pre-allocate fixed-capacity pools and arena scratch buffers at level load.
- Instrument fixed-tick update time, sub-step count, and render frame time every frame against a hard millisecond budget (e.g., `<= 4.0ms` simulation ceiling for 60Hz targets).

### 3. Reference Pattern (`src/engine/fixed_timestep_loop.hpp`)

```cpp
#pragma once

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <span>

namespace engine {

struct Vec2 {
    float x{0.0F};
    float y{0.0F};
};

struct BodyBuffers {
    std::span<Vec2> prev_pos;
    std::span<Vec2> curr_pos;
    std::span<Vec2> velocity;
    std::size_t count{0};
};

struct LoopConfig {
    double fixed_dt{1.0 / 60.0};
    double max_frame_dt{0.25};
    std::uint32_t max_substeps_per_frame{8};
};

struct FrameTelemetry {
    std::uint32_t substeps_executed{0};
    double interpolation_alpha{0.0};
    bool clamped_frame_delta{false};
};

inline void integrate_bodies(BodyBuffers& bodies, float dt, Vec2 gravity) noexcept {
    const std::size_t n = std::min({bodies.count, bodies.prev_pos.size(), bodies.curr_pos.size(), bodies.velocity.size()});
    for (std::size_t i = 0; i < n; ++i) {
        bodies.prev_pos[i] = bodies.curr_pos[i];
        bodies.velocity[i].x += gravity.x * dt;
        bodies.velocity[i].y += gravity.y * dt;
        bodies.curr_pos[i].x += bodies.velocity[i].x * dt;
        bodies.curr_pos[i].y += bodies.velocity[i].y * dt;
    }
}

inline Vec2 interpolate_position(Vec2 prev, Vec2 curr, float alpha) noexcept {
    const float t = std::clamp(alpha, 0.0F, 1.0F);
    return Vec2{
        std::lerp(prev.x, curr.x, t),
        std::lerp(prev.y, curr.y, t),
    };
}

class FixedTimestepClock {
  public:
    using Clock = std::chrono::steady_clock;

    explicit FixedTimestepClock(LoopConfig cfg = {}) noexcept
        : cfg_(cfg), last_tick_(Clock::now()) {}

    template <typename StepFn>
    FrameTelemetry advance(StepFn&& step_simulation) {
        const auto now = Clock::now();
        double raw_dt = std::chrono::duration<double>(now - last_tick_).count();
        last_tick_ = now;

        bool clamped = false;
        if (raw_dt < 0.0) {
            raw_dt = 0.0;
        } else if (raw_dt > cfg_.max_frame_dt) {
            raw_dt = cfg_.max_frame_dt;
            clamped = true;
        }

        accumulator_ += raw_dt;
        std::uint32_t substeps = 0;
        while (accumulator_ >= cfg_.fixed_dt && substeps < cfg_.max_substeps_per_frame) {
            step_simulation(static_cast<float>(cfg_.fixed_dt));
            accumulator_ -= cfg_.fixed_dt;
            ++substeps;
        }

        if (substeps == cfg_.max_substeps_per_frame && accumulator_ >= cfg_.fixed_dt) {
            accumulator_ = 0.0;
            clamped = true;
        }

        return FrameTelemetry{
            .substeps_executed = substeps,
            .interpolation_alpha = accumulator_ / cfg_.fixed_dt,
            .clamped_frame_delta = clamped,
        };
    }

  private:
    LoopConfig cfg_;
    Clock::time_point last_tick_;
    double accumulator_{0.0};
};

}  // namespace engine
```

## Game Dev Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Game Dev modules, use the bundled read-only workspace inspector to inspect `CMakeLists.txt`, `CMakePresets.json`, `.clang-tidy`, target `*.hpp, *.cpp, *.h` files, and Game Dev architectural gates (`monotonicSteadyClockAndFixedDt`, `soaPreallocatedSpanBuffers`, `renderAlphaInterpolation`, `noSystemClockOrPerTickNewHygiene`) before modifying files:

```console
node .agents/skills/game-dev/scripts/check-game-dev.mjs --json
```

*(If loaded from `.cursor/skills/game-dev` or `.claude/skills/game-dev`, run the corresponding `scripts/check-game-dev.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`cmakeCpp20EngineConfigReady`, `targetFilesFound`, `monotonicSteadyClockAndFixedDt`, `soaPreallocatedSpanBuffers`, `renderAlphaInterpolation`, `noSystemClockOrPerTickNewHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `cmakeCpp20EngineConfigReady`, `targetFilesFound`, `monotonicSteadyClockAndFixedDt`, `soaPreallocatedSpanBuffers`, `renderAlphaInterpolation`, or `noSystemClockOrPerTickNewHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Game Dev manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect simulation tick timing, entity buffer layouts, allocation hot spots, and compiler warning flags (`-Wall -Wextra -Werror` / `/W4`) before editing. Run `node .agents/skills/game-dev/scripts/check-game-dev.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/game-dev/scripts/check-game-dev.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
