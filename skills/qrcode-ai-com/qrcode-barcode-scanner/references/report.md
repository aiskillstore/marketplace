# Errors, limits and other fields

## When a scan does not run

| Code | What to do |
| --- | --- |
| `QRSMCP_NO_FOLDER` | The server knows no project folder. Run the helper. |
| `QRSMCP_PATH_DENIED` | The user did not open that folder to the server. Ask for a copy of the picture in the project, or for access to its folder. |
| `dependency_missing`, `dependency_version`, `dependency_load` | Run the `npm install` command of the skill again. `--engine-root` names the folder that holds `node_modules`. |
| `dependency_changed` | A file of the scanner is not the one npm serves, and nothing was loaded. Tell the user. With their agreement, delete the `.qrcode-barcode-scanner-runtime` folder and run the `npm install` command again. |
| `input_file` | There is no regular file at that path. |
| `input_size`, or a message with `QRS-002` or `QRS-003` | The picture is too large. Crop it around the code. |
| A message with `QRS-001` | The file is not a PNG, JPEG, WebP or GIF picture. Convert a HEIC photo, a PDF page or an SVG file to PNG first. |

The other codes of the server start with `QRSMCP_`, and their message says what to do. Do not send the picture to a website, and do not write it as base64 yourself.

## Limits

One picture is at most 8 MiB with `scan_file` or 10 MiB with the helper, 4096 pixels on each side and 16 million pixels in total. Crop a larger picture around the code.

## Other fields

- `content.charset: "unknown"` means that the text is not complete. `content.raw` holds the exact bytes in base64, as `raw` does in `codes`.
- A `true` value in `trace.saturation` means that the picture holds more codes or copies than one report lists. Crop it and scan each part.
- A barcode has no score.

The [report](https://github.com/qrcode-ai-com/qrcode-barcode-scanner-rust/blob/v0.15.0/spec/01-report.md) and the [score](https://github.com/qrcode-ai-com/qrcode-barcode-scanner-rust/blob/v0.15.0/spec/04-score.md) describe every field.
