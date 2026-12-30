---
name: video-rendering
description: "Set render and export settings for Arabic video across vertical, horizontal, frame rates and platforms."
license: MIT
---

# Video Rendering

## Do the work

- Render at the designed resolution and frame rate, vertical 1080x1920 or horizontal 1920x1080, at 24, 25, 30 or 60 frames per second as the project requires.

- Export MP4 H.264 with AAC audio as the delivery master, plus a cover frame and subtitle file where the platform uses them.

- Verify the exported file, not the timeline. Duration, resolution, frame rate, audio presence, loudness and subtitle timing are read back from the file itself.

- Name renders by topic, register, engine and version, keep superseded renders separate and confirm the exact approved file again at publish time.

- Keep render settings and source with the project so any frame can be reproduced or corrected later.

## Shared production standards

- Keep Arabic text correctly shaped and right to left at every frame. Animate whole words or lines, never split connected Arabic letters apart, and render a test frame to prove the shaping before animating.

- Design for the destination format from the start, vertical 1080x1920 for reels and stories or horizontal 1920x1080, at the project frame rate of 24, 25, 30 or 60 frames per second, respecting platform safe zones.

- Never reuse the same template look in consecutive videos and never add random effects. Every scene earns its movement by serving the script, the product or the call to action.

- Use only free tools and assets whose licence allows the intended use. Check the licence of every plugin, template, model, texture, font and sound before it enters a commercial project, and record it in the project licence log.

- Keep the project editable. Save the source, the script, the assets and the render settings beside the exported MP4 H.264 file so a later change does not start from zero.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
