# Original font downloads

The portable renderer ships with Noto Sans SC, Noto Serif SC, ChillRoundF, and a Japanese fallback subset built from Noto Sans JP. The links below point to Google Fonts or the original font publisher. The full SC downloads have more glyphs than the bundled subsets. The Chill Round archive contains the same TTF as the bundled file.

| Font | Publisher | Download |
| --- | --- | --- |
| Noto Sans SC | [Upstream project](https://fonts.google.com/specimen/Noto+Sans+SC) | [Original download](https://fonts.gstatic.com/s/notosanssc/v41/k3kCo84MPvpLmixcA63oeAL7Iqp5IZJF9bmaG9_FnYw.ttf) |
| Noto Serif SC | [Upstream project](https://fonts.google.com/specimen/Noto+Serif+SC) | [Original download](https://fonts.gstatic.com/s/notoserifsc/v36/H4cyBXePl9DZ0Xe7gG9cyOj7uK2-n-D2rd4FY7SCqyWv.ttf) |
| Chill Round | [Upstream project](https://github.com/Warren2060/ChillRound/releases/tag/v3.102) | [Original download](https://github.com/Warren2060/ChillRound/releases/download/v3.102/ChillRoundF_v3.102.zip) |
| Noto Sans JP | [Upstream project](https://fonts.google.com/specimen/Noto+Sans+JP) | [Original download](https://fonts.gstatic.com/s/notosansjp/v57/-F6jfjtqLzI2JPCgQBnw7HFyzSD-AsregP8VFBEj75s.ttf) |
| Noto Sans KR | [Upstream project](https://fonts.google.com/specimen/Noto+Sans+KR) | [Original download](https://fonts.gstatic.com/s/notosanskr/v40/PbyxFmXiEBPT4ITbgNA5Cgms3VYcOA-vvnIzzuoyeLQ.ttf) |

The fonts are licensed under SIL OFL 1.1. Use the original font license when redistributing them.

## Install full fonts for local rendering

From the Skill folder, run these commands. `fetch-fonts` downloads a pinned TTF build from Google Fonts, verifies the exact file size and SHA-256, and copies the included upstream OFL notice into the cache.

```sh
python scripts/card_studio.py font-sources
python scripts/card_studio.py fetch-fonts "Noto Sans SC" "Noto Serif SC"
python scripts/card_studio.py fetch-fonts ext.google.noto-sans-jp.v1 ext.google.noto-sans-kr.v1
python scripts/card_templates.py fonts --portable
```

Set `KIRAIFY_FONT_CACHE` to choose a shared local cache directory. The requested SC families use the downloaded full font when available. For Japanese and Korean layers, set `style.fontFamily` to the corresponding App family ID. Font measurement, layout checks, and PNG rendering use the same cached file and run offline. The Kiraify App and the portable renderer can use different builds of the same family.
