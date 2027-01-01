# Godot — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] All script properties, signals, parameters, and return types use explicit GDScript 2 static type annotations.
- [ ] Physics integration, coyote time, jump buffering, and `move_and_slide()` execute strictly inside `_physics_process(delta: float)`.
- [ ] Scene communication emits typed `signal` events (`landed`, `jumped`) with zero `get_parent()` upward coupling.

## 2. Runtime & Reliability Verification

- [ ] Pressing jump up to 100ms before touchdown or 100ms after stepping off a ledge executes a clean jump exactly once.
- [ ] Diagonal input (`move_forward` + `move_right`) caps horizontal velocity magnitude at `move_speed`.
- [ ] Headless Godot `--check-only` validation reports zero untyped declaration warnings or missing InputMap errors.
