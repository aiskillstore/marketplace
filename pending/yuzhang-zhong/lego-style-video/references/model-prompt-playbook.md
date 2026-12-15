# External Video-Model Brickfilm Playbook / 主流视频模型乐高定格参数手册

Run the offline local 3D renderer (`scripts/render_preview.mjs`) first to verify minifigure geometry, C-claw prop alignment, pupil gaze, and shot timing. When upgrading keyframes in an external I2V/T2V video model, use these settings:

| Model | Recommended Mode | Clip Trim | Motion & Stop-Motion Tips |
| --- | --- | --- | --- |
| **Local 3D (`local3d`)** | Direct offline render (`--spec`) | Exact beat durations | Zero API keys, zero drift, real 3D baseplate studs, synthesized brick-click audio |
| **Kling (可灵)** | First-Frame I2V (`Standard/Pro`) | 5s native → trim to 3.5–4s | Keep Motion Relevance `0.45–0.55`; lead with `12fps stop-motion animated on twos`, keep `Roblox flat box hands, human fingers` in negative |
| **Seedance / Jimeng (即梦)** | First + Last Frame I2V | 5s native | Anchor both opening and ending poses so the trapezoidal torso and headgear never morph mid-shot |
| **Hailuo MiniMax (海螺)** | Director I2V | 6s native → trim to 3.5–4s | Prefix exactly one camera bracket tag (`[Push in]`, `[Pan right]`, `[Static shot]`, `[Shake]`) |
| **Wan 2.6 (通义万相)** | First-Frame I2V | 5s native | Bilingual EN+ZH prompt keeps ABS specular highlights crisp; avoid >1 primary motion verb |
| **Sora** | I2V / Storyboard | 5s native | Specify `50mm macro tabletop stop-motion photography, rigid ABS plastic joints, zero motion blur smearing` |
| **Runway Gen-4** | Image-to-Video | 5s native | Keep camera speed low (`2–4 / 10`) so raised baseplate studs stay geometrically locked |
