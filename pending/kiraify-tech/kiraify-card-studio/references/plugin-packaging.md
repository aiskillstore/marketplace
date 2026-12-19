# 插件包校验

插件源清单位于 `agents/plugin.json`，打包后放在 ZIP 根目录 `.codex-plugin/plugin.json`，Skill 位于 `skills/kiraify-card-studio/`。只声明 Skill，不添加虚假的 App、MCP 服务或联系 URL。

```bash
python scripts/package_skill.py --out /path/to/kiraify-card-studio-plugin.zip
python scripts/validate_plugin_archive.py /path/to/kiraify-card-studio-plugin.zip --report /path/to/validation.json
```

打包默认检查作者、版本、介绍、开发者名称、受支持的分类、能力列表、提示词、可选链接与品牌色，并使用较严格的目录展示文本长度限制。清单问题集中报告；ZIP 生成后再检查根目录、文件类型、大小、路径冲突、Skill 正文、YAML 和资料路径。

`validate_plugin_archive.py` 是按公开规则编写的本地检查器，不是 ChatGPT 服务端校验器，也不代表账号内已经安装。未提供的可选 URL、图标和截图无需填空值；`category` 明确设为 `Creativity`。

规则依据（2026-11-15 核对）：

- [Plugin submission errors](https://developers.openai.com/plugins/deploy/submission-errors)
- [Upload and submit your plugin](https://developers.openai.com/plugins/deploy/submission)
- [官方插件清单示例](https://github.com/openai/plugins/blob/main/.agents/skills/plugin-creator/references/plugin-json-spec.md)
