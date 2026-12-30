---
name: texture-material-library
description: "Source and manage PBR textures, materials and HDRIs for 3D and motion scenes."
license: MIT
---

# Texture and Material Library

## Do the work

- Prefer CC0 libraries such as Poly Haven and ambientCG for textures, materials and HDRI lighting, verified per asset.

- Match texture resolution to screen size. Oversized maps waste memory on this machine, undersized maps blur in close-up.

- Build materials with correct colour space, roughness and normal handling, and test them under the scene lighting before the full render.

- Log every texture and HDRI with source and licence in the project licence log.

- Keep a small approved material set for the brand, glass, metal, matte dark and accent glow, so scenes stay consistent.

## Shared production standards

- Keep Arabic text correctly shaped and right to left at every frame. Animate whole words or lines, never split connected Arabic letters apart, and render a test frame to prove the shaping before animating.

- Design for the destination format from the start, vertical 1080x1920 for reels and stories or horizontal 1920x1080, at the project frame rate of 24, 25, 30 or 60 frames per second, respecting platform safe zones.

- Never reuse the same template look in consecutive videos and never add random effects. Every scene earns its movement by serving the script, the product or the call to action.

- Use only free tools and assets whose licence allows the intended use. Check the licence of every plugin, template, model, texture, font and sound before it enters a commercial project, and record it in the project licence log.

- Keep the project editable. Save the source, the script, the assets and the render settings beside the exported MP4 H.264 file so a later change does not start from zero.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
