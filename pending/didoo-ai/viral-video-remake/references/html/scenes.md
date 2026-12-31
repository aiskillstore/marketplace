# HTML scene contract

A local HTML composition is an `index.html` project with the scene specification below.
The renderer reads the specification after the page loads and captures frames at time
zero and at each subsequent frame interval until the scene duration is covered.

## Scene specification

The page defines `window.__localVideo` before it finishes loading:

```html
<script>
window.__localVideo = {
  width: 1280,
  height: 720,
  fps: 30,
  duration: 6,
  renderFrame(frame, fps) {
    // Draw the state at frame / fps seconds.
  }
};
</script>
```

- `width` and `height` are the fixed output canvas in pixels.
- `fps` is the frame rate. The renderer uses `round(duration * fps)` frames.
- `duration` is the scene length in seconds.
- `renderFrame(frame, fps)` is optional. `frame` is zero-based. If present, the renderer
  calls it before capturing each frame and waits for a returned promise. The function
  must set the complete visual state for that frame; it must not depend on wall-clock
  time, timers, animation frames, random values or network data.
- If `renderFrame` is absent, the renderer pauses CSS and Web Animations and seeks each
  animation to the frame time in milliseconds. Define finite, deterministic animations in
  the page; do not add animations later from timers or event handlers.
- Use one animation source per scene: `renderFrame` for JavaScript-controlled scenes, or
  timeline animations for CSS/Web Animations scenes. When `renderFrame` is present, the
  renderer pauses CSS and Web Animations instead of seeking them.

The command-line `--width`, `--height`, `--fps` and `--duration` options override the
specification. Keep the specification and any override consistent; do not make the
scene size depend on the viewport in a way that changes after a resize.

## Determinism

- The page must be local. Images, fonts, audio, video and scripts must resolve inside the
  project directory.
- The renderer blocks network requests and rejects files outside the project directory.
  Any attempted external request fails the render.
- Do not use `fetch`, XHR, WebSockets, Web Workers, Shared Workers, service workers,
  `window.open`, remote stylesheets, remote scripts, remote media, live pages, webcams or
  browser extensions. Worker and window creation is blocked.
- Do not read the clock or generate randomness in the frame state. Express the complete
  result as a function of the frame number and local inputs.
- Make the whole scene present in the DOM at time zero; the renderer does not advance
  the page through interactive events.
- Prefer bundled local fonts. System fonts can differ between machines.

## Local media

Images and SVG use their normal HTML elements. The renderer captures local video elements
frame by frame when present, and mixes audio from local media files with ffmpeg.

- Put media in the project directory and use relative paths.
- A media element's `data-start` is its start time in seconds.
- `data-volume` is its linear audio gain; omit it for unity.
- `data-duration` limits that element's audio contribution.
- `<audio>` elements contribute audio. They are not captured from browser playback.
- `<video>` elements are paused and seeked to `time - data-start` for visible state.
  Control their visibility with the page; the renderer does not add a clip mask.
- Source time is derived from the timeline offset; there is no source in-point or range
  control. Trim a generated clip before placing it when only part of its source range is
  needed.
- A muted `<audio>` or `<video>` contributes no audio. A non-muted `<video>` with an audio stream
  contributes its source audio at `data-start` and `data-volume`.
- Visibility and audio contribution are independent: hiding a video or changing its opacity does
  not mute it. Use `muted`, `data-volume` or `data-duration` to control its audio.
- Web Audio graphs, looping and browser audio capture are not part of the contract. Use
  explicit audio files and the attributes above.

See [Assets](assets.md) for the file rules and the pending MCP integration boundary.

## Scope and limits

The supported foundation is HTML, CSS, SVG, images, Canvas/DOM JavaScript driven by
`renderFrame`, finite CSS/Web Animations, local audio, and local video seeking.

Web Workers, Shared Workers, service workers and `window.open` are not supported.

Do not assume support for arbitrary remote pages, live interaction, WebGL-heavy scenes,
animation libraries that depend on wall-clock timers, or browser audio capture. Verify a
new visual technique against the renderer before relying on it.
