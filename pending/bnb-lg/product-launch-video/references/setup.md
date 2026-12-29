# Local setup

Use a trusted Python interpreter, FFmpeg with libx264 and AAC, ffprobe and system fontconfig. On minimal Ubuntu install `libfontconfig1`, `libegl1` and `libgl1` before importing Skia. Use a new private environment outside the installation. Run these commands from the folder containing `SKILL.md` in the same runtime as your agent.

## Verified Linux setup

The lock covers CPython 3.12 on Linux x86-64 with glibc 2.28 or newer. It pins SHA-256 hashes for all five Python runtime wheels, including the transitive dependency pybind11. It does not pin Python itself, FFmpeg or system libraries. Download only if PyPI is an approved source. For an offline machine, copy the verified wheels from a matching machine, set `WHEELS` to that local directory and skip the download block.

```sh
WHEELS="$(mktemp -d)"
PIP_CONFIG_FILE=/dev/null python3 -m pip --isolated --disable-pip-version-check download \
  --index-url https://pypi.org/simple --only-binary=:all: --require-hashes \
  --dest "$WHEELS" -r requirements-linux-x86_64-cp312.txt
```

Install from the local directory only. If any hash fails, stop and verify the source. Do not regenerate hashes from the rejected files.

```sh
ENV_DIR="$(mktemp -d)/venv"
python3 -m venv "$ENV_DIR"
. "$ENV_DIR/bin/activate"
PIP_CONFIG_FILE=/dev/null python3 -m pip --isolated --disable-pip-version-check install \
  --no-index --find-links "$WHEELS" --only-binary=:all: --require-hashes \
  -r requirements-linux-x86_64-cp312.txt
python3 -m pip check
```

On other platforms, `requirements.txt` gives compatibility ranges for a separate environment. Use an approved package source and a reviewed lock for the target platform. The ranges alone do not provide hash verification. macOS rendering remains unverified.

## Offline check

The installed folder includes sample briefs and a small offline safety suite. Run `python3 -B checks/test_offline.py -v` without credentials. The complete test suite and mock fixtures live in the [repository tests directory](https://github.com/BNB-LG/product-launch-video/tree/main/tests) with the matching source release. Run `python3 -B -m unittest discover -s tests` from that repository root. Use this proof to check the renderer.

```sh
ffmpeg -version
ffprobe -version
python3 -c 'import numpy,scipy,PIL,skia,pybind11'
REVIEW="$(mktemp -d)/review"
python3 -B scripts/launch.py --brief examples/assistant.json --out "$REVIEW" --proof --width 960
printf '%s\n' "$REVIEW/storyboard.png"
```

Choose a fresh, owner-only output directory under trusted parents, without symlinks, shared write access or `..` components. The CLI creates private output trees and never repairs existing permissions. On POSIX use a local filesystem and check ACLs separately. Do not use a cloud-synced folder for confidential work.

Rendering needs no network or API key after setup. Keep the environment location private. For persistent use, choose a new project path outside temporary storage. A full 1080p edit may need several gigabytes.

Only the poster example uses `art=orbit`. After reviewing the bundled C++ source, explicitly add `--allow-native-glass` to its proof and render commands to permit a temporary native build. This uses the system compiler at `/usr/bin/g++` on Linux or `/usr/bin/clang++` on macOS. Use `art=signal` or the assistant example to avoid compilation.
