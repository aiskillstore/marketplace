# HTML-native local mode

HTML-native local mode renders a video from an HTML project on this machine. The HTML
document and its local assets are the only composition source. The HTML project does not
write `plan.json`, does not run the plan validators, and does not send the composition to
MCP for rendering.

## Choose this mode when

- The work is authored as HTML, CSS, SVG, Canvas or JavaScript: motion graphics, titles,
  charts, UI, captions, diagrams, or screen-like demonstrations.
- The composition uses local images, audio, video, or fonts; any generated performance is
  present as a complete local media file.
- You can deliver the HTML project and the rendered MP4 together.

Use the plan-to-MCP mode when the plan governs the final film and the work needs generated
people, voices, performance or footage that MCP creates. If a work combines authored HTML
with MCP-generated media, any generated file that already exists locally can be used as an
ordinary HTML asset; HTML remains the only final composition authority. How MCP assets reach
the project is still undefined; do not write a plan to bridge them or assume an automatic
handoff.

## Read

- [Scene contract](scenes.md) for the page interface, determinism rules and local media
  attributes.
- [Render command](render.md) for the command, output, environment and check mode.
- [Assets](assets.md) for local media and fonts.
- [Quality](quality.md) for the checks this mode enforces and the review it still needs.
- [Minimal example](examples/basic/index.html).

## Deliver

- The HTML project directory, with every local asset it references.
- The rendered MP4.
- A short statement of anything the scene or renderer does not support.

Do not deliver a plan for this mode. Do not call a product CLI or any third-party render
CLI. The Skill ships the renderer script; the browser is the system Chromium-based
browser and ffmpeg/ffprobe are system tools.

## Boundaries

- Do not mix HTML and `plan.json` as competing content authorities in one project.
- Do not ask MCP to render HTML.
- Do not add network access, external CDNs, remote fonts, or remote media to the page.
- Do not assume MCP image, voice or video handoff details that are not yet defined.
- If the system browser, ffmpeg or ffprobe is missing, report the blocked environment;
  do not install or download one.
- If an older project is a plan-based video, keep it in the plan mode; do not convert it
  to HTML as a compatibility layer.
