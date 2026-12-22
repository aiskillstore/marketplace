# Brickfilm Rescue & Anti-Drift Diagnostic Matrix / 乐高视频翻车诊断与防串味补丁

Use `node scripts/drift_check.mjs --pack <spec.json> --engine <engine>` before rendering or spending external credits.

| Failure Symptom | Gate Caught | Root Cause | Immediate Prompt / Spec Patch |
| --- | --- | --- | --- |
| **Roblox Box Fusion** (boxy `2×2×1` torso, flat fingerless arms, smooth studless floor) | Gates 1 & 3 | Vague "blocky toy" phrasing or reused Roblox tokens | Lock `tapered trapezoidal torso, angled curved arms with glossy C-shaped claw hands, T-hip divider, raised circular studded baseplate` |
| **Human Five Fingers / 3D Nose** | Gates 1 & 2 | Anthropomorphic nouns (`boy`, `girl`, `grabs tightly`) | Replace with `glossy ABS minifigure, yellow C-shaped claw hands, flat 2D pad-printed face, zero 3D nose` |
| **Minecraft Voxel Cubes** | Gate 3 | Words like `cube head` or `pixel block` | Lock `cylindrical glossy ABS head with unbranded hollow top stud, injection-molded bevels, non-voxel` |
| **Rubbery Noodle Limbs / Mushy Blur** | Gate 5 | Missing stop-motion cadence or soft-body verbs | Add `rigid hinged ABS joints pivoting strictly at shoulders/hips/neck, 12fps stop-motion animated on twos, crisp contact shadows` |
| **Embossed Official Brand Text** | Gate 6 | Asking for "official LEGO logo on studs" | Keep stud tops smoothly unbranded and move official brand logos to the negative prompt |
| **Organic Fire / Scaly Dragon** | Gate 7 | Realistic creature or VFX nouns | Specify `brick-built dragon with exposed studs and hinged brick wings; translucent Trans-Orange 1x1 stud flame FX` |
| **Lifeless Stare / Unreadable Action** | Gates 9 & 10 | Static role labels with no `gazeTarget` or occluded props | Add `beatIntent`, `performance.gazeTarget`, asymmetrical `eyebrows`, camera-facing C-claw `interaction`, and `<=4`-word bubble |
