# Rendering an HTML project

Run the Skill-owned renderer from the skill directory:

```bash
node scripts/html-render/render.mjs <project-dir> --out <file.mp4>
```

The project defaults to `index.html`. Use `--entry` only for another HTML file inside the
same project. The renderer writes progress to stderr and a single JSON result to stdout.
A non-zero exit code means the MP4 was not produced.

## Options

- `--out <file.mp4>` — output file; required for a render.
- `--entry <file>` — entry HTML inside the project; defaults to `index.html`.
- `--width`, `--height`, `--fps`, `--duration` — override the scene specification.
- `--check` — load and validate the scene without writing an MP4.
- `--no-cache` — bypass the output cache for this run.

Keep the scene specification in `window.__localVideo`; use overrides only when the work
needs a deliberate variation. Do not treat CLI overrides as a second composition source.

## Environment

The mode uses the system Chromium-based browser (Google Chrome, Chromium or Edge) and the
system `ffmpeg` and `ffprobe` tools. The `ffmpeg` build must provide the `libx264` video
encoder and, when the scene has audio, the `aac` audio encoder. The mode needs a Node.js
runtime with built-in WebSocket (Node 22.4 or newer). If the browser is not found
automatically, set `CHROME_PATH` to its executable. `FFMPEG_PATH` and `FFPROBE_PATH` can
override the tools when needed.

The renderer does not install, download or launch a browser installer. A missing browser
or media tool is an environment gap; report it rather than installing one.

Do not call a product CLI or another renderer CLI. The renderer is part of this Skill and
uses only the system browser, ffmpeg, ffprobe and Node.js built-ins.

## Cache

Successful renders are cached in the user cache directory by the local files the scene
loads and the resolved render settings. The cache is consulted only after the current
scene passes validation; a hit copies the MP4 and skips frame capture and encoding. A
run that loads a new file while drawing frames is not cached. The cache is not part of
the delivered project. Use `--no-cache` to bypass it, or set
`DIDOO_HTML_RENDER_CACHE` to choose another cache directory. The cache keeps a bounded
recent set; remove that directory to reclaim space.

The renderer refuses network requests and files outside the project directory, and
validates the scene specification and declared media. [Quality](quality.md) lists the
mechanical checks; use `--check` for a structural check without a render.

## After rendering

The rendered MP4 uses BT.709 limited-range color. If audio contributes, its stream spans the
scene duration; spans without audio are silence. If no audio contributes, the MP4 has no
audio stream.

Review the MP4 and the HTML source before delivering. The renderer is a frame-accurate
capture path, not a review of composition quality. Keep the source project beside the
delivered MP4 so the user can edit and rerender it.
