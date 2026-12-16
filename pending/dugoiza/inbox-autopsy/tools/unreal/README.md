# Mineral material source

This optional build is separate from the offline skill. Run it in a fresh checkout for a clean import. For repeat builds Unreal reuses the source textures in its local project.

1. Place the five original downloads listed in `sources.json` in `output/v8/sources/` under the given filenames. Sources and licenses are listed in `templates/materials/SOURCES.md`.
2. Run `python tools/pack_specimens.py --prepare` from the repository root. It checks the downloads, extracts the two color maps and stages the Strata project under `output/v8`.
3. From PowerShell, set `$editor` to the absolute path of your Unreal 5.9 `UnrealEditor-Cmd.exe` and run the following.

```powershell
$root = (Resolve-Path -LiteralPath output/v8/Strata).Path
& $editor "$root/Strata.uproject" -run=pythonscript "-script=$root/Content/Python/bake.py" -AllowCommandletRendering -RenderOffscreen -unattended -nop4 -nosplash -NoSound -NoAnalytics -NoLiveCoding -NoSteam -ddc=NoShared -d3d12
```

4. Check the log for `STRATA_BAKE_OK`. Use Python with Pillow and the WebP CLI `cwebp` on PATH to run `python tools/pack_specimens.py`. This verifies and packs the five GPU exports. The hashes and sizes are in `output/v8/baked.json`.
5. Run `python tests/v8_materials.py` with Playwright and Edge to inspect the offline sample. The optional `--study` mode on both scripts uses unprocessed source images in a separate directory for comparison. It never updates the release textures.

The Unreal materials generate color and structure for the section. Interactive lighting, bevels and shadows are computed by the WebGL renderer at display time. The Unreal project contains no messages.
