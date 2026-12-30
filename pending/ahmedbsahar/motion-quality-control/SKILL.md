---
name: motion-quality-control
description: "Review motion graphics frame by frame for design, timing, Arabic text, safe zones and export quality before delivery."
license: MIT
---

# Motion Quality Control

## Do the work

- Build a contact sheet of every scene plus the first two seconds and inspect it before claiming a version is ready. Name exactly what was checked when sending it.

- Check spacing, alignment, logo and name gap, device proportions, text inside its frame, connected Arabic shaping, shine never over words and no empty boxes appearing late.

- Check timing against the voice. Information appears populated and in step with narration, opening effects are slow enough to read, and no silence gap runs longer than a second.

- Check the export itself. Resolution, aspect ratio, frame rate, duration, loudness near minus fourteen LUFS, subtitle timing and the exact approved file version at publish time.

- Fix defects and re-render instead of shipping a flawed file, and keep superseded versions clearly separate so they never publish by mistake.

## Shared production standards

- Keep Arabic text correctly shaped and right to left at every frame. Animate whole words or lines, never split connected Arabic letters apart, and render a test frame to prove the shaping before animating.

- Design for the destination format from the start, vertical 1080x1920 for reels and stories or horizontal 1920x1080, at the project frame rate of 24, 25, 30 or 60 frames per second, respecting platform safe zones.

- Never reuse the same template look in consecutive videos and never add random effects. Every scene earns its movement by serving the script, the product or the call to action.

- Use only free tools and assets whose licence allows the intended use. Check the licence of every plugin, template, model, texture, font and sound before it enters a commercial project, and record it in the project licence log.

- Keep the project editable. Save the source, the script, the assets and the render settings beside the exported MP4 H.264 file so a later change does not start from zero.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
