# AI Video Gen Kit — Detailed Architecture Guide (Python / Multi-Backend Diffusion Video Pipelines, Shot Continuity & FFmpeg Muxing)

## 1. Shot Spec Contracts, Seed Determinism & Frame-Count Invariants

- Validate every `ShotSpec` before touching GPU memory: enforce width and height divisible by 16, bounded FPS (`8..30`), and temporal frame counts conforming to latent stride (`(num_frames - 1) % 4 == 0`).
- Derive per-shot RNG seeds deterministically from `SHA-256(project_seed + shot_id)` so re-rendering shot 4 never shifts latent noise trajectories on shots 1 through 3.
- Carry explicit visual continuity tokens (subject wardrobe, lens focal length, lighting temperature) and optional last-frame conditioning paths across sequential shots to prevent character drift.
- Persist a JSON shot-manifest sidecar storing model checkpoint revision, guidance scale, scheduler class, and derived seed alongside each rendered clip for reproducible re-takes.
- Reject unbounded batch queues by capping total frames per storyboard job and enforcing per-shot wall-clock budgets before launching diffusion workers.

## 2. VRAM Isolation, Safe Subprocess Assembly & Atomic Delivery

- Wrap every backend inference call in `torch.inference_mode()`, release intermediate latent tensors immediately after exporting each clip, and flush CUDA cache between shots.
- Invoke `ffmpeg` strictly via argument-list `subprocess.run(..., shell=False, check=True)` using a generated concat manifest rather than interpolating user clip paths into shell strings.
- Write the final stitched MP4 (`libx264`, `-pix_fmt yuv420p`, `-movflags +faststart`) to a temporary sibling path and promote via `os.replace()` so downstream players never read partial files.
- Re-encode concat boundaries with uniform constant frame rate (`-vsync cfr`) and explicit BT.709 color tags when mixing clips from different diffusion checkpoints.
- Verify output container integrity with `ffprobe` stream duration and pixel-format checks before marking a storyboard job complete.
