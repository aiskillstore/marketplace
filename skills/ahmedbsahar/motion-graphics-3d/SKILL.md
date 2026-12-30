---
name: motion-graphics-3d
description: "Build 3D scenes, product shots, cameras and lighting for Arabic ads, including Blender Python scene generation."
license: MIT
---

# 3D Motion Graphics

## Do the work

- Plan the shot before the model. Camera path, focal length, lighting mood, materials and the one message the 3D scene must land.

- Write Blender Python scripts that generate the scene, objects, materials, camera moves and render settings, so the work is repeatable and editable instead of hand-clicked once. Blender is GPL licensed and its renders and project files are the creator property for commercial use.

- Check machine limits honestly. This machine has no GPU and about 8 GB of memory and Blender is not installed yet, so heavy 3D renders need approval, a lighter scene or a GPU host. Never promise a render time without a test frame.

- Use only licence-checked models, textures and HDRIs, preferring CC0 sources, and log every asset in the project licence log.

- Render a low-resolution test frame first to approve composition, lighting and Arabic text placement before any full render.

## Shared production standards

- Keep Arabic text correctly shaped and right to left at every frame. Animate whole words or lines, never split connected Arabic letters apart, and render a test frame to prove the shaping before animating.

- Design for the destination format from the start, vertical 1080x1920 for reels and stories or horizontal 1920x1080, at the project frame rate of 24, 25, 30 or 60 frames per second, respecting platform safe zones.

- Never reuse the same template look in consecutive videos and never add random effects. Every scene earns its movement by serving the script, the product or the call to action.

- Use only free tools and assets whose licence allows the intended use. Check the licence of every plugin, template, model, texture, font and sound before it enters a commercial project, and record it in the project licence log.

- Keep the project editable. Save the source, the script, the assets and the render settings beside the exported MP4 H.264 file so a later change does not start from zero.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
