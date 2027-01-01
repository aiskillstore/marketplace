# ComfyUI Video Workflow — Detailed Architecture Guide (JSON / ComfyUI API Prompt Graph, Tiled VAE Decode & VideoHelperSuite Export)

## 1. Strict API-Format Graph Hygiene & Reproducible Node Pinning

- Persist production pipelines in ComfyUI API prompt format (`{ node_id: { class_type, inputs } }`) rather than UI canvas layout JSON so headless `/prompt` workers execute deterministically without frontend parsing.
- Pin exact checkpoint, VAE, CLIP, and custom-node commit hashes alongside explicit numeric `seed`, `steps`, `cfg`, `sampler_name`, and `scheduler` inputs—never leave `control_after_generate` randomized in automated runs.
- Validate every `[upstream_node_id, output_slot_index]` edge against the live `/object_info` schema before queuing jobs so missing custom nodes fail fast prior to GPU allocation.
- Separate static graph templates from per-job runtime overrides (prompt text, seed, input image path, output prefix) via explicit schema validation instead of regex string replacement.
- Poll `/history/{prompt_id}` or subscribe to the ComfyUI WebSocket `execution_error` / `executed` events with hard per-job wall-clock timeouts and `/interrupt` cleanup.

## 2. Tiled Latent Video Decoding & Deterministic VHS Export

- Replace monolithic `VAEDecode` nodes with `VAEDecodeTiled` (`tile_size: 512`, `overlap: 64`, `temporal_size: 16`) on video latents so 49-to-81 frame batches never spike VRAM past 24 GB cards.
- Resize conditioning images explicitly with `ImageScaleBy` or divisible-by-16 `ImageScale` nodes prior to latent encoding so non-standard aspect ratios never trigger tensor-shape mismatch errors.
- Configure `VHS_VideoCombine` with explicit `frame_rate`, `format: video/h264-mp4`, `pix_fmt: yuv420p`, `crf: 18`, and `save_metadata: false` for clean, player-compatible distribution files.
- Purge unused ComfyUI model cache entries via `/free` (`unload_models`, `free_memory`) when switching between heterogeneous video model families on shared GPU workers.
- Sanitize user-supplied `filename_prefix` values to strip path traversal (`..`, leading slashes) before posting graphs to `/prompt`.
