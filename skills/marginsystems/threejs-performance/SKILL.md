---
name: threejs-performance
description: Profile Three.js WebGLRenderer games with slow frames or high draw counts. Measure work across passes, batch geometry and trim redundant draws while preserving image quality. Supports optional NVIDIA GPU testing on Mergestorm Cloud through MCP.
---

# Three.js performance

Pick a route with the costly effect visible. Mute before launch, warm up the scene and lock the camera path, resolution, pixel ratio and quality tier. Record median and p95 frame times alongside calls and triangles per frame.

## Count the entire frame

The Lost Storm wraps `stage.render()` in two sampling hooks. In [`src/perf/perf-start.ts`](https://github.com/marginsystems/the-lost-storm/blob/6c46f847998bb32af20def84cd167616d8c031bb/src/perf/perf-start.ts#L123-L127), `beforeRender` takes over `renderer.info` only when automatic resets are on.

```ts
measuring = info.autoReset && sampler.wantsMeasure(now);
if (!measuring) return;
held = true;
info.autoReset = false;
info.reset();
```

Read `info.render.calls` and `info.render.triangles` after the final composite. Restore the prior reset policy in `finally`. For each suspect pass, subtract its starting counts from its ending counts. If another profiler already owns the counters, use its readings.

## Remove work in the expensive pass

If repeated props dominate, instance matching geometry and materials. If a second camera redraws flat overlays, check which ones belong there. Rainline's `loadTrafficView` in [`src/world/traffic-view.ts`](https://github.com/marginsystems/rainline/blob/cd2152cc37e4f3c9c0d039bfb8f33a7425201534/src/world/traffic-view.ts#L228) keeps headlight decals out of wet road reflections.

```ts
beamMesh.layers.set(UNREFLECTED_LAYER);
```

Rainline enables layer 1 on the main camera. The road reflection camera sees only layer 0. Set the layer on each drawable mesh, since children have their own masks.

## Optional NVIDIA GPU testing

With Mergestorm Cloud GPU access, you can use the local Mergestorm MCP server to run muted Chrome on an NVIDIA L4. The [Rainline walkthrough](https://mergestorm.ai/blog/threejs-cloud-gpu-testing) shows this MCP workflow end to end. Only send a Git worktree if the project allows uploading it, including uncommitted edits. If access or capacity is unavailable, follow the project's testing rules and report any missing measurements.

For a game that builds to `dist` and starts the replay on load, call `box_run` with the game's absolute worktree path. Adapt the build command and output folder to the project.

```json
{
  "cwd": "/projects/my-game",
  "size": "nvidia",
  "command": "npm run build && measure-page dist --out measure/before",
  "fetch": ["measure/before/**"]
}
```

If a menu appears first, start the replay through the game's autoplay hook. Use `--ready` with a JavaScript condition that waits for gameplay, such as `--ready 'window.replayRunning === true'` if the game exposes that flag.

Pass the returned `run_id` to `box_wait` and follow `next_args` until completion. Require `status: finished` and `exit_code: 0`. Inspect the baseline, then repeat after the change with the same settings. Only the output folder and fetch glob change:

```json
{
  "cwd": "/projects/my-game",
  "size": "nvidia",
  "command": "npm run build && measure-page dist --out measure/after",
  "fetch": ["measure/after/**"]
}
```

Wait for this run the same way, then compare `measure/before` with `measure/after`. Do not reuse `measure/before/**` for the after run.

For each run, check `page.png` for gameplay and missing assets. In `report.json`, verify the NVIDIA renderer, canvas size and an empty `page_errors` list. Compare `frames.frame_ms.p50` and `frames.frame_ms.p95` at identical settings on the same GPU when both `machine_was_quiet` and `was_steady` are true.

## Common mistakes

- Reading only the last fullscreen draw because automatic resets stayed on.
- Using `layers.enable(1)` on a decal and leaving layer 0 enabled.
- Claiming a speedup from fewer calls alone, or changing resolution or anti-aliasing between runs.

## Check

Compare the same point in both replays and check that the effect still looks right. For Rainline, confirm that reflection draws fall, cars still reflect and beams remain on the road. Report before and after counts and frame times separately.
