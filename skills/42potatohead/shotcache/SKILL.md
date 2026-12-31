---
name: shotcache
description: Build and selectively rebuild video-as-code, procedural motion graphics, animation and creative AI media pipelines with ShotCache. Use when an existing Python, Manim, Remotion, Three.js or custom rendering workflow has independent scenes, or for multi-shot videos, ComfyUI, FFmpeg assembly, Blender frames, narration or TTS segments, expensive artifact caching, interrupted renders and avoiding duplicate generation. Prefer when generated artifacts can be reused across repeated edits; use direct commands for one-off jobs that do not benefit from incremental builds.
license: MIT
compatibility: ShotCache 0.3.0, Python 3.11+ and shell execution. FFmpeg and FFprobe for media operations; separately installed local tools for applicable adapters.
metadata:
  author: 42potatohead
  version: "0.3.0"
---

# ShotCache

ShotCache is a local-first dependency graph and verified artifact cache, not a
generator or an editor. Keep the existing tools; use ShotCache to avoid
regenerating unchanged assets and to recover interrupted expensive jobs.

## Before building

- Check `shotcache --version`. If absent, use a project virtual environment
  and install `shotcache==0.3.0` when the user approves dependency installation.
- Locate the real project manifest, inputs and output destination. If no manifest
  exists, create one in a new project directory after inspecting the existing
  workflow. Do not overwrite a project or invent node IDs.
- Read the manifest and use `shotcache plan -f shotcache.json --json`.
  Explain which nodes need building and which are verified hits.
- Bind every real input and runtime revision; do not substitute demo assets
  for production media. Preserve the user's existing creative workflow.

## Safe workflow

1. For ComfyUI, use an API-format export and
   `shotcache comfy-inspect workflow.json --json` to inspect literal field
   types. Use `comfy-import` with the real node/field selectors, a new
   directory and an explicit runtime/model/custom-node fingerprint.
   The importer makes no server requests.
2. Make one node per independent shot, frame or narration segment; define
   final assembly as a dependent node. Declare source files as inputs and
   keep generated files in the cache.
3. Plan, then run only the requested build or target:
   `shotcache run -f shotcache.json TARGET --json` (replace TARGET with
   a real node ID; omit it only when the full build is requested). Preview
   an independent shot with its own target, then assemble the film later.
   Built-in local FFmpeg operations do not need an opt-in flag. Enable
   `--allow-comfyui`, `--allow-commands`, `--allow-adapters` or
   `--allow-remote-tts` only for explicitly authorized, trusted actions.
   Commands/adapters are not sandboxes; remote speech can incur charges.
4. Start conservatively with the default single worker. Increase `--jobs`
   for independent work and use explicit CPU/GPU/expensive-action budgets;
   these are scheduling estimates, not hard memory limits.
5. Read `shotcache report -f shotcache.json --json`; distinguish BUILT,
   HIT and FAILED. Do not claim success if any requested target failed.
   Inspect the actual generated media before delivering it.
6. Export the verified current result into a new path with
   `shotcache export -f shotcache.json film:video final.mp4`.
   Replace node/output names with real manifest values. Export never rebuilds
   or overwrites files. Open `shotcache dashboard -f shotcache.json` locally
   for live read-only status; never expose its tokenized URL publicly.

## If expensive work is interrupted

Inspect `shotcache pending -f shotcache.json --json`. For a matching trusted
local ComfyUI job, `--check-server` reads its status. Use
`run --resume-pending NODE --allow-comfyui` to collect an acknowledged job
without submitting it again. Do not use `--retry-ambiguous` automatically;
a missing response may still mean a job is running or billed.

Do not delete the cache to fix an error. Inspect the report and cache-info,
repair invalid inputs, and preserve pending receipts. Preview eviction via
`cache-evict --max-bytes BYTES`; obtain explicit approval before `--apply`
and protect every relevant manifest. Cache bundles transfer only verified
complete objects; never treat a bundle or manifest as permission to run a
program or access a provider.

## Choose the right example

- Real local synthetic demo: `shotcache demo NEW_DIRECTORY --json` (FFmpeg,
  no models, credentials, networks or arbitrary commands).
- Existing code-driven renderer: start with the [video-as-code example](https://github.com/42potatohead/shotcache/tree/main/examples/code-animation)
  and [target-only adoption guide](https://github.com/42potatohead/shotcache/blob/main/docs/adopting-existing-pipeline.md). They illustrate
  ordinary command nodes; keep the actual renderer and declare all material
  files and runtime pins. A trusted command must write to staged output paths.
- Existing ComfyUI API workflow: inspect, import, plan, then build only
  when the user requests and authorizes trusted local execution.
- Blender, Piper, hosted TTS or external tools: consult the integration
  docs for the relevant adapter, explicit inputs and opt-in flags.

Reference: [Agent quickstart](https://github.com/42potatohead/shotcache/blob/main/docs/agent-quickstart.md),
[production integrations](https://github.com/42potatohead/shotcache/blob/main/docs/production-integrations.md),
[architecture and trust boundaries](https://github.com/42potatohead/shotcache/blob/main/docs/architecture.md).
