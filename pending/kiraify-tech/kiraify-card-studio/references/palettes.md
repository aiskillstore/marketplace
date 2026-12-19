# 角色配色库

Flutter 自由编辑器与应用内智能体共用的 100 套角色配色也随 Skill 打包。可按名称、标签或 `P001`–`P100` 编号查询，套用时保存实际色值与编号。

提供本地角色图时，模板默认从正面图的主体提取代表色，正面无可用颜色时读取背面图，并结合色板的主色、面板和点缀色选择编号。两面共用同一套背景、正文和装饰色。传 `--palette P032` 或基础主题名可以指定色板；没有可读图像时使用模板默认色。报告中的 `paletteSource`、`palette` 和 `themeRGB` 记录选择依据。远程图可在 profile 的 `assetMap` 中映射到本地文件。

```bash
python scripts/card_templates.py palettes 樱花
python scripts/card_templates.py palettes P032
python scripts/card_templates.py instantiate polaroid --palette P032 --profile work/profile.json --out work/design.json --report work/fit-report.json
```

自行搭建图层时，用 `canvas` 和 `panel` 承载 `text` / `textMuted`，主题色块上放对应的 `onPrimary` / `onSecondary` / `onAccent`。导出 `json_card_v1` 时将实际 HEX 转为 ARGB 整数写入现有属性。预设的 `origin` 记录参考来源，应用色值来自条目的 `roles`。使用原图、透明层或渐变时要按实际成图检查文字和背景。

## 相关

- 模板与字阶：[模板与排版](design-system.md)
- 二维码配色：[二维码样式](qr.md)
