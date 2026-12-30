---
name: kinetic-typography
description: "Animate Arabic titles and on-screen text so movement adds meaning without breaking letter shaping or readability."
license: MIT
---

# Kinetic Typography

## Do the work

- Animate Arabic by whole word or line with masks, slides, scale and opacity. Per-letter animation breaks connected shaping and is forbidden for Arabic script.

- Set a type hierarchy first. Hook words largest, step titles medium, subtitles clean and measured to at most two lines inside a padded box.

- Time text to the voice. A word appears when it is spoken, the stressed word gets the emphasis move, and nothing readable flashes faster than it can be read.

- Verify every font with a rendered Arabic test sheet before use. Some Arabic fonts break shaping in the drawing pipeline and must not be used until fixed.

- Keep numerals as English digits on screen while the voice speaks them as words, and keep English setting names exactly as the device shows them.

## Shared production standards

- Keep Arabic text correctly shaped and right to left at every frame. Animate whole words or lines, never split connected Arabic letters apart, and render a test frame to prove the shaping before animating.

- Design for the destination format from the start, vertical 1080x1920 for reels and stories or horizontal 1920x1080, at the project frame rate of 24, 25, 30 or 60 frames per second, respecting platform safe zones.

- Never reuse the same template look in consecutive videos and never add random effects. Every scene earns its movement by serving the script, the product or the call to action.

- Use only free tools and assets whose licence allows the intended use. Check the licence of every plugin, template, model, texture, font and sound before it enters a commercial project, and record it in the project licence log.

- Keep the project editable. Save the source, the script, the assets and the render settings beside the exported MP4 H.264 file so a later change does not start from zero.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
