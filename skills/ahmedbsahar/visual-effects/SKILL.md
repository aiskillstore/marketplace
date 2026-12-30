---
name: visual-effects
description: "Add visual effects, compositing, tracking, glow, particles and transitions to Arabic motion graphics."
license: MIT
---

# Visual Effects

## Do the work

- Effects serve the story. A scan line for before and after, a forming shield for protection, a traced path for steps, a gauge for a measurement. Random effects are rejected.

- Composite in layers with clean mattes and matched grain, light and colour so added elements sit inside the scene instead of floating on it.

- Keep glow and shine controlled. Highlights stay thin, never cross text, and never wash out subtitles or the logo.

- Use Natron for node compositing, keying and tracking when installed and approved, and the code pipeline for glow, morph, parallax and traced-line effects today.

- Inspect effect frames at full size for halos, banding and edge errors before delivery, and keep an effects-free clean version of key scenes.

## Shared production standards

- Keep Arabic text correctly shaped and right to left at every frame. Animate whole words or lines, never split connected Arabic letters apart, and render a test frame to prove the shaping before animating.

- Design for the destination format from the start, vertical 1080x1920 for reels and stories or horizontal 1920x1080, at the project frame rate of 24, 25, 30 or 60 frames per second, respecting platform safe zones.

- Never reuse the same template look in consecutive videos and never add random effects. Every scene earns its movement by serving the script, the product or the call to action.

- Use only free tools and assets whose licence allows the intended use. Check the licence of every plugin, template, model, texture, font and sound before it enters a commercial project, and record it in the project licence log.

- Keep the project editable. Save the source, the script, the assets and the render settings beside the exported MP4 H.264 file so a later change does not start from zero.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
