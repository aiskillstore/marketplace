---
name: model-library-3d
description: "Source, vet and organize 3D models for product and motion scenes with per-model licence checks."
license: MIT
---

# 3D Model Library

## Do the work

- Prefer CC0 sources such as Poly Haven and Kenney, and still verify the licence on the individual model page, because licences are per asset, not per site.

- Check model quality before the scene depends on it. Topology, scale, materials, texture resolution and whether it reads at the final camera distance.

- Never use a branded product model in a way that implies endorsement, and never present a generic model as a real customer device.

- Store models with source, licence, author and download date in the asset library, in open formats where possible.

- Keep a low-poly or proxy version for layout so scene approval does not wait on heavy renders.

## Shared production standards

- Keep Arabic text correctly shaped and right to left at every frame. Animate whole words or lines, never split connected Arabic letters apart, and render a test frame to prove the shaping before animating.

- Design for the destination format from the start, vertical 1080x1920 for reels and stories or horizontal 1920x1080, at the project frame rate of 24, 25, 30 or 60 frames per second, respecting platform safe zones.

- Never reuse the same template look in consecutive videos and never add random effects. Every scene earns its movement by serving the script, the product or the call to action.

- Use only free tools and assets whose licence allows the intended use. Check the licence of every plugin, template, model, texture, font and sound before it enters a commercial project, and record it in the project licence log.

- Keep the project editable. Save the source, the script, the assets and the render settings beside the exported MP4 H.264 file so a later change does not start from zero.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.
