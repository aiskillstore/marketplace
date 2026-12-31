# Local assets

HTML-native local mode uses files in the project directory. Reference them with relative
paths from the entry HTML. The renderer rejects files outside the project directory and
rejects remote media.

## Images and fonts

Use normal `<img>`, CSS `url(...)` and `@font-face` declarations. Every image and font must
resolve locally. A missing `<img>` fails the render; verify CSS backgrounds and font
loading separately. A system font can vary by machine; ship a local font when the result
must be portable.

## Audio and video

Put audio and video files under the project directory and reference them from `<audio>`
or `<video>`. The scene contract in [scenes.md](scenes.md) defines `data-start`,
`data-volume`, `data-duration` and `muted`.

The renderer does not capture sound from browser playback. It mixes the declared source
files with ffmpeg. Give every audio or video element the timing attributes it needs; do
not rely on autoplay, loops or the browser clock.

## MCP-generated assets

MCP can generate images, voice, and video, but how those assets are handed to an HTML
project is not yet defined. Do not define that interface here and do not write a plan
inside the HTML project to request it. Files already produced locally, including
generated files, may be used as ordinary local assets; an upstream generation record is
not part of the delivered HTML project.

## Project layout

Keep the entry HTML and each resource it needs in the project. Do not point the page at
the user's home directory, network storage or an external URL. The delivered project and
MP4 are the outputs; the assets stay with the project source.
