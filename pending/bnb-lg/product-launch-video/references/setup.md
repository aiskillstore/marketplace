# Local setup

Use a trusted Python 3.11 or 3.12 interpreter, FFmpeg with libx264 and AAC, ffprobe, and a system fontconfig library. The tested runtime is Linux x86-64 with Python 3.12. macOS is a documented setup, pending independent rendering tests. The optional glass orbit art requires a trusted C++17 compiler and a temporary native library. Only the poster example uses it. The assistant example needs no compiler.

In a terminal opened at the skill directory, use a new virtual environment outside the skill. Package installation downloads software. Review the requirements and use your approved package source. If your agent has a separate runtime, install dependencies in that runtime.

```sh
python3 --version
ffmpeg -version
ffprobe -version
ENV_DIR="$(mktemp -d)/venv"
python3 -m venv "$ENV_DIR"
. "$ENV_DIR/bin/activate"
python3 -m pip install -r requirements.txt
python3 -c 'import numpy,scipy,PIL,skia'
REVIEW="$(mktemp -d)/review"
python3 scripts/launch.py --brief examples/assistant.json --out "$REVIEW" --proof --width 960
printf '%s\n' "$REVIEW/storyboard.png"
```

Activate the same environment for later renders. Record its location in your private project. For a persistent environment choose an unused project path instead of a temporary folder. No network access or API key is needed for rendering after setup. If a wheel is unavailable, use an interpreter with compatible wheels. Never relax system security or install an unknown binary to bypass an error.

A full 1080p edit may need several gigabytes of working space. Use a 640-wide proof for layout first. For unsupported text glyphs, simplify the caption or supply a properly licensed compatible font. Do not silently replace a user's logo or typeface.
