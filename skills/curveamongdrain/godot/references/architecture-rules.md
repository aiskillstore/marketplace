# Godot — Detailed Architecture Guide (GDScript 2 / Godot 4.3, Static Typing, CharacterBody3D Physics & Typed Signals)

## 1. Strict GDScript 2 Static Typing & 'Call Down, Signal Up'

- Annotate every variable, parameter, return type, and array (`Array[Node3D]`) explicitly so Godot 4 compiles fast typed bytecode and catches interface mismatches in the editor.
- Follow 'call down, signal up': parent scenes configure child nodes via typed methods or `@export` references, while children emit typed `signal` events instead of reaching upward with `get_parent()` or brittle relative paths.
- Bind child scene nodes via `@onready var` with unique scene names (`%Pivot`) rather than repeated `get_node()` string lookups inside `_process` or `_physics_process`.
- Enable `debug/gdscript/warnings/untyped_declaration` as an error in `project.godot` to prevent silent `Variant` fallbacks in gameplay hot paths.
- Validate `@export` resources and non-zero divisors in `_ready()` with `assert()` or `_get_configuration_warnings()` so misconfigured prefabs flag immediately in the scene editor.

## 2. Deterministic Physics Tick & Responsive Input Buffering

- Execute all `CharacterBody3D` velocity integration, gravity application, and `move_and_slide()` collisions exclusively inside `_physics_process(delta: float)` rather than variable-rate `_process()`.
- Normalize planar movement via `Input.get_vector(...)` so diagonal movement never exceeds `move_speed` by `sqrt(2)`.
- Pair `coyote_timer` (grace window after leaving a ledge) with `jump_buffer_timer` (grace window before landing) so input responsiveness stays tight across physics tick boundaries.
- Use `ProjectSettings.get_setting('physics/3d/default_gravity')` or exported gravity curves rather than hardcoded frame-dependent constants.
- Prefer `queue_free()` over `free()` during physics callbacks and check `is_instance_valid(ref)` before dereferencing cached enemy or target nodes.
