---
name: fonts-typography-library
description: "Manage Arabic and English fonts with shaping tests, licence checks and brand typography rules."
license: MIT
---

# Fonts and Typography Library

## Do the work

- Verify every font licence per family before commercial use, including supplied Arabic fonts, and log source and terms. Google Fonts families are mostly OFL or Apache, checked per family.

- Render an Arabic shaping test sheet for every candidate font in the actual pipeline. Fonts that break connected shaping are not used until fixed, however good they look elsewhere.

- Assign roles. Display font for hooks and headings, clean bold for subtitles, one English companion for setting names and numerals.

- Keep the approved set small and consistent per brand, with weights and sizes recorded in the style sheet.

- Never outline, stretch or per-letter animate Arabic text in a way that distorts the letterforms.

## Shared production standards

- Keep Arabic text correctly shaped and right to left at every frame. Animate whole words or lines, never split connected Arabic letters apart, and render a test frame to prove the shaping before animating.

- Design for the destination format from the start, vertical 1080x1920 for reels and stories or horizontal 1920x1080, at the project frame rate of 24, 25, 30 or 60 frames per second, respecting platform safe zones.

- Never reuse the same template look in consecutive videos and never add random effects. Every scene earns its movement by serving the script, the product or the call to action.

- Use only free tools and assets whose licence allows the intended use. Check the licence of every plugin, template, model, texture, font and sound before it enters a commercial project, and record it in the project licence log.

- Keep the project editable. Save the source, the script, the assets and the render settings beside the exported MP4 H.264 file so a later change does not start from zero.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
