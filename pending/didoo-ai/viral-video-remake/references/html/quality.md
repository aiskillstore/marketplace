# Quality checks for local HTML video

The renderer enforces the mechanical parts of the contract:

- the entry HTML and scene specification are present and valid;
- the requested width, height, frame rate and duration produce a supported frame count;
- referenced `<img>` and declared audio/video files exist and stay inside the project;
- network requests and missing `<img>` elements fail the render;
- worker, shared-worker, service-worker and `window.open` creation is blocked;
- `--check` validates the page without producing an MP4.

The renderer captures local video into the frame sequence and re-encodes the final MP4; it
is not a source-preserving video compositor. When generated footage is the primary asset,
confirm that this tradeoff is acceptable before choosing this mode.

The renderer cannot judge whether the composition communicates well, whether motion is
legible, whether text fits, or whether audio is mixed appropriately. Review those against
the work:

- extract or view frames across the rendered duration, including the start, end and any
  moment where text or motion changes;
- listen to the rendered audio and check its timing against the picture;
- compare the delivered MP4 with the source HTML and note the scene's support limits;
- inspect word wrapping, safe margins, contrast and readability at the delivered size.

Do not treat a zero exit code as approval of the video. Do not add a full quality system,
Studio UI or a copied external linter for this mode. Keep checks minimal and tied to the
actual scene contract.
