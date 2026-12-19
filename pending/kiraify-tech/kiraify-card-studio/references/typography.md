# 字体选择

先看文案语种和实际字形，再确定标题的风格。姓名和短标题可以突出个性，正文、联系方式和细小标签优先保证辨认。两面尽量沿用同一套字号、字重和家族关系。已有设计沿用原字体，只为用户要求修改的文字层换字。`style.fontFamily` 写确切 family，例如 `Noto Serif SC`，远程字体写 App 确认的 `ext.*` ID。

随包名录来自 App 第 12 版字体目录，收录 4 款内置及 136 款在选字体。优先通过 `fonts` 按语种、风格和用途找候选，用输出的 `family` 写入作品。`language` 表示主要排版语种，最终用实际文案核对繁简、日文字形、韩文和生僻字。

```bash
python scripts/card_templates.py fonts --language chinese --style pixel --use title
python scripts/card_templates.py fonts --language japanese --style serif --use body
python scripts/card_templates.py fonts "源泉圆体"
python scripts/card_templates.py fonts --portable
```

| 用途 | App 字体候选 | 筛选方式 |
| --- | --- | --- |
| 商务、极简、资料正文 | Noto Sans SC、更纱黑体 SC、霞鹜新晰黑、IBM Plex Sans SC。西文可看 Inter、DM Sans、Manrope | `sans` + `body` |
| 书页、典雅、艺术档案 | 思源宋体、文津宋体、霞鹜新致宋、源云明体。西文标题可看 Bodoni Moda、Playfair Display、Cormorant Garamond | `serif` + `title` 或 `body` |
| 角色、应援、软萌短标题 | 寒蝉全圆体、寒蝉半圆体、江城圆体、源泉圆体、jf open 粉圆。强调标题可看得意黑、霞鹜漫黑 | `rounded` 或 `display` + `title` |
| 手账、署名、题签 | 悠哉字体、芫荽 Iansui、芫茜雅楷、霞鹜文楷 TC、猫啃硬笔楷书。日文可看 Klee One、Yomogi，西文可看 Caveat | `handwritten` + `signature` |
| 像素、电玩 | 俐方体 11 号、精品点阵体 9×9。日文可看缝合像素或 DotGothic16，纯西文可看 Pixelify Sans、Press Start 2P | `pixel` + `title` 或 `label` |
| 科技、编号、海报窄标题 | 未来荧黑、Space Grotesk 做科技标题，Maple Mono NF CN 或 JetBrains Mono 排编号。窄标题可看 Oswald、Barlow Condensed、Bebas Neue | `tech`、`mono` 或 `condensed` |
| 日文／韩文正文与标题 | 日文正文看 Noto Sans JP、BIZ UD 黑体、LINE Seed JP，标题看 Shippori 明朝或 Mochiy Pop One。韩文正文看 Pretendard、Noto Sans KR，标题看 Black Han Sans、Hahmlet 或 Jua | `japanese`／`korean` + `body` 或 `title` |

## 上游字体下载

便携渲染自带 `Noto Sans SC`、`Noto Serif SC` 和寒蝉全圆体 `ChillRoundF`，另有日文字形回退。中文子集遇到缺字时下载完整的 Noto SC 字体；日文和韩文按需补充 Noto Sans JP 和 Noto Sans KR。

```bash
python scripts/card_studio.py font-sources
```

上游清单、发布方、直链、许可和安装步骤见 [Original font downloads](font-sources.md)。`fetch-fonts` 校验大小和 SHA-256 后存入本机缓存，排版与渲染都用缓存文件，无需连接绮迹 CDN。

## 换字

仅改姓名字体时，可用 `patch` 流程提交 `{"face":"front","id":"front_name","set":{"style":{"fontFamily":"Noto Serif SC"}}}`，命令见[修改已有名片](editing.md#修改已有名片)。换字后重新检查渲染报告里的 `missing_glyphs`、`text_overflow` 和 `text_too_wide`。优先换覆盖字形的字体或调整文本框，保留用户原文。

## 相关

- 字号、字重与行高：[字阶与间距](design-system.md#字阶与间距)
- 缺字诊断码：[检查排版](layout-review.md)
- App 字库核对：[原生渲染](native-rendering.md)
