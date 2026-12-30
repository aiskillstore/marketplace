---
name: video-compression
description: "Compress video for upload and sharing without visible quality loss, banding or subtitle damage."
license: MIT
---

# Video Compression

## Do the work

- Compress from the master, never from an already compressed copy, and keep the master untouched in the project.

- Protect gradients, glass effects and small Arabic text, which band and blur first. Test the hardest scene, not the easiest.

- Match bitrate to resolution, frame rate and motion instead of using one setting for everything, and check file size limits per platform.

- Compare compressed and master frames side by side at phone size before delivery.

- Record the compression settings with the project so re-exports stay consistent.

## Shared production standards

- Keep Arabic text correctly shaped and right to left at every frame. Animate whole words or lines, never split connected Arabic letters apart, and render a test frame to prove the shaping before animating.

- Design for the destination format from the start, vertical 1080x1920 for reels and stories or horizontal 1920x1080, at the project frame rate of 24, 25, 30 or 60 frames per second, respecting platform safe zones.

- Never reuse the same template look in consecutive videos and never add random effects. Every scene earns its movement by serving the script, the product or the call to action.

- Use only free tools and assets whose licence allows the intended use. Check the licence of every plugin, template, model, texture, font and sound before it enters a commercial project, and record it in the project licence log.

- Keep the project editable. Save the source, the script, the assets and the render settings beside the exported MP4 H.264 file so a later change does not start from zero.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
