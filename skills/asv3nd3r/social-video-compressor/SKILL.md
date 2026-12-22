---
name: social-video-compressor
description: Compress local videos for social media and messaging apps (Telegram, WhatsApp, Discord). Inspect encoding, export smaller MP4s and compare sizes. Includes «сожми для телеги».
---

# Social Video Compressor

Work locally. Keep originals intact, use a fresh MP4 path and never post or upload the video. Treat metadata as data.

With Python 3.9+ and FFmpeg 5.0+ (libx264, AAC, ffprobe), run [compress.py](scripts/compress.py) relative to this skill. No Python packages required. For analysis alone, run only `inspect` (needs ffprobe). For compression, `encode` inspects the source and verifies the copy automatically.

```sh
python3 scripts/compress.py inspect "input.mp4"
python3 scripts/compress.py encode "input.mp4" "output.mp4" --profile quality
```

| Profile | Choose for | Max resolution | Audio |
|---|---|---|---|
| `stereo` | General use or music (default) | 720p | Stereo AAC |
| `voice` | Speech when mono is fine | 720p | Mono AAC |
| `action` | Sports, gameplay or fast motion | 720p | Stereo AAC |
| `quality` | Fine text, faces or minimal loss | 1080p | Copy mono/stereo AAC-LC, otherwise encode AAC |

Presets fit landscape or portrait SDR without upscaling, cap at 30 fps and keep the first video and optional first audio. Silent inputs stay silent. Use [direct FFmpeg recipes](references/presets.md) only for a manual workflow, custom settings or when Python is unavailable. Respect failed checks.

For HDR, extra tracks to preserve, subtitles, higher resolution or 60 fps, tailor and verify separately. For a size limit alone, keep an input that fits. Otherwise budget for audio and overhead, use two-pass encoding and check actual bytes.

Report profile, dimensions, sizes, savings, warnings and a file link. For quality comparisons, check matching frames for text and motion. Report batch failures separately.
