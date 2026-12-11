# Golf Tee Edit

**Version 0.5.1 · dirkcaiusa · [MIT](LICENSE)**

Turn golf footage into tee-shot highlights, complete-hole records or multi-hole edits while preserving the original framing, speed, color and on-course sound. This is an agent workflow with local tools: it requires visual review and does not bundle automatic ball/clubhead detection.

## What's new

- Recommend two or three directions from actual footage and available audio when intent is open, then confirm a short real-footage preview before batch production.
- Reuse content-pinned source observations, proxies and audio across style revisions; remap source frames when cuts change.
- Render smoother ball and full-swing clubhead trails on non-putts with bounded spatial fairing, continuous curves, tapered tails and independent custom colors. Defaults retain 2 seconds of path, hold 0.8 seconds and fade over 0.7 seconds. Putts skip both trail layers.
- Use compact three-column A/B/D scorecards, proactively resolve missing stroke/finish facts, and retain the verified hole diagram throughout the hole unless it obstructs important content.
- Distribute English instructions to overseas markets and Chinese instructions to domestic markets, using identical executable sources.

The footage still determines the actual motion and result. Unknown scores stay unknown; predictions need permission and remain disclosed. Location matching uses only a verified tee-shot original and local map data. No measured shot distance, landing accuracy, viral reach or tenfold end-to-end speed is claimed.

## Install and try

Download `golf-tee-edit-0.5.1-standard.zip` and `SHA256SUMS` from [release v0.5.1](https://github.com/dirkcaiusa/golf-tee-edit/releases/tag/v0.5.1). Verify the checksum, then extract the `golf-tee-edit` folder into your host's skills directory (for example `~/.codex/skills/`). Reload skill discovery.

```bash
awk '$2 == "golf-tee-edit-0.5.1-standard.zip" {print}' SHA256SUMS | shasum -a 256 -c -
```

Alternatively, with a compatible Node.js installation:

```bash
npx skills@1.10.1 add https://github.com/dirkcaiusa/golf-tee-edit/tree/v0.5.1 --skill golf-tee-edit
```

> Use golf-tee-edit on these local videos. Suggest a suitable editing direction, show me a short white-trail preview, then render the full hole after I confirm. Preserve each real stroke and putting result, original color and sound. Ask about any unresolved score or missing stroke.

Use natural feedback such as “a longer trail”, “less visible graphics” or a preferred color. Existing accepted choices are reused. A new look is previewed before final export; selecting a direction alone does not approve an unseen effect.

## Requirements and scope

The complete export chain requires **macOS**, Xcode Command Line Tools, FFmpeg/ffprobe, Python 3, NumPy and SciPy. Native rendering supports upright **BT.2020 HLG, constant integer FPS**, producing 10-bit HEVC. SDR, PQ, VFR, fractional frame rates and mixed geometry need an appropriate alternative. Windows/Linux and native phones cannot run the bundled Swift chain; other Mac agent hosts are conditional, not separately verified integrations.

Read [the skill](SKILL.md), [rendering](references/rendering.md), [preview/reuse](references/preview-and-reuse.md), [trajectory presets](references/trajectory-styles.md), [templates](references/templates.md) and [platform compatibility](references/mobile-compatibility.md). Renderer scorecard labels remain Chinese in this release; documentation localization does not change that existing video output.

All tools use user-authorized local directories and refuse existing outputs. Scripts do not upload media or collect credentials. The host's own file handling is separate; location lookup by the host may contact a map service. See [privacy](PRIVACY.md).

## Verification and distribution

The accepted smoothing example is a six-shot, 24.233333-second 2160×3840 HLG film. Full decode and all six source-audio alignment checks passed, with zero detected delay; reviewed crops show smoother bends and tapered tails. Regression tests cover geometry, retention, masking, reuse, templates, file boundaries and packaging. See [evaluation](EVALUATION.md) for limits; one example does not establish general detection accuracy or a tenfold workflow speedup.

`python3 packaging/build_release.py` builds reproducible ZIPs and SHA-256 checksums. The standard package is English; WorkBuddy, SkillHub and both Doubao layouts use Chinese documentation from `packaging/zh`. Runtime scripts are byte-identical. WorkBuddy additionally requires paired English metadata examples; its user instructions remain Chinese. Package publication, marketplace review and indexing are separate states. Private source footage, full films, analysis caches and machine-specific binaries are excluded.

[Chinese guide](packaging/zh/README.md). Chinese package instructions are build inputs, not a second discoverable skill.
