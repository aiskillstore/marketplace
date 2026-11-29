# diff-review

[English](README.md) | 简体中文

用 diff-review 查看拟议改动或已完成改动的差异，也可以比较文件或目录的两个版本。

## 快速开始

在项目目录中运行以下命令。[Agent Skills CLI](https://github.com/vercel-labs/skills#install-a-skill) 需要 Node.js 22.20 或更新版本。

```sh
npx skills add https://github.com/ichenpipi/diff-review --skill diff-review
```

安装后，在新会话中发送下面这条请求。

> 用 diff-review 展示拟议改动，等我确认后再应用。

### 给 Agent 的安装指引

1. 确认目标项目和客户端。用户未指定范围时，使用项目级安装。
2. 目标位置已有安装时，先核对其内容和来源。在目标项目目录运行以下命令，将 `<客户端标识>` 换成实际标识，例如 `codex`。用户要求用户级安装时，加上 `--global`。

   ```sh
   npx skills add https://github.com/ichenpipi/diff-review --skill diff-review --agent "<客户端标识>" --yes
   ```

3. 需要手动安装时，按[手动安装](#手动安装)复制完整技能目录。
4. 核对安装路径，确认其中包含 `SKILL.md`、`LICENSE`、`scripts/`、`references/` 和 `assets/`。按[验证安装](#验证安装)在新会话中检查客户端能否加载和使用技能，再报告安装路径和验证结果。

### 手动安装

下载仓库源码，将解压后的文件放入客户端支持的 `diff-review` 技能目录。将 `SKILL.md`、`LICENSE`、`scripts/`、`references/` 和 `assets/` 放在一起。技能遵循 [Agent Skills 规范](https://agentskills.io/specification)。

| 客户端 | 项目级技能目录 |
| --- | --- |
| Codex、Cursor、Gemini CLI、OpenCode、GitHub Copilot CLI、Antigravity | `.agents/skills/diff-review/` |
| Claude Code | `.claude/skills/diff-review/` |
| VS Code 中的 GitHub Copilot | `.github/skills/diff-review/` |
| Cline | `.cline/skills/diff-review/` |
| Windsurf | `.windsurf/skills/diff-review/` |
| OpenClaw | Agent 工作区内的 `skills/diff-review/` |
| Qwen Code | `.qwen/skills/diff-review/` |
| Trae | `.trae/skills/diff-review/` |

其他客户端和用户级安装请查阅对应的技能文档。 [客户端目录参考](https://github.com/vercel-labs/skills/blob/main/docs/agents.md) · [VS Code 的技能位置](https://code.visualstudio.com/docs/agent-customization/agent-skills#skill-locations)

## 查看器与依赖

技能脚本需要 Python 3.8 或更新版本。根据系统上的安装，可以用 `python3` 或 `py -3` 替换 `python`。

| 查看器或输出方式 | 额外要求 |
| --- | --- |
| [Pierre Diffs](references/pierre-diffs.zh-CN.md) | Git、Node.js 22 或更新版本，以及 npm。使用浏览器打开离线 HTML。 |
| [difit](references/difit.zh-CN.md) | Git、Node.js 22.12 或更新版本、npm，以及能连接本地服务的浏览器 |
| [Beyond Compare](references/beyond-compare.zh-CN.md) | 已安装 Beyond Compare，且可访问桌面会话 |
| [VS Code](references/vscode.zh-CN.md) | 已安装 VS Code 1.96 或更新版本，且可访问桌面会话。Linux 使用非 Snap 版。 |
| [导出补丁](SKILL.md#export-a-patch-without-a-viewer) | Git |

如需提前配置网页查看器，在技能目录中运行查看器指南里的 npm 命令。缺少依赖时，Agent 会按指南安装后重试。技能使用系统中已有的应用和运行时。

## 验证安装

在目标客户端开启新会话，请 Agent 用 `diff-review` 比较两份内容不同的文件。确认客户端加载了技能，结果显示指定文件及预期差异。

## 分享审阅结果

需要发给别人离线审阅时，可以用 Pierre Diffs 生成 HTML 报告。审阅者可以用手机或电脑浏览器打开。

> 用 diff-review 比较 `before.txt` 和 `after.txt`，生成离线 HTML 报告。

分享 HTML 前，先核对报告内容。报告可能附带变更文件的全文。用 `--diff-only` 可以只保留差异及其常规上下文。传入 `--original-path` 会把本机项目路径写进报告。附带全文的体积限制见 [Pierre Diffs 指南](references/pierre-diffs.zh-CN.md)。

需要 Git 补丁时，传入两份快照的路径，将补丁写入快照之外的新文件。

```sh
python -B "<技能目录>/scripts/open_review.py" "<Before 路径>" "<After 路径>" --patch-file "review.patch"
```

脚本以 JSON 返回补丁路径。可以打开文件核对差异。客户端支持附件时，可让 Agent 将补丁作为附件提供。完整的 Agent 审阅步骤见 [SKILL.md](SKILL.md)。

## 许可证

项目原创代码和文档采用 [MIT 许可证](LICENSE)。第三方组件继续使用各自的许可证。

## 第三方许可

Pierre Diffs 查看器包含 [Pierre 资源](assets/pierre-diffs/LICENSE-pierre.txt) 和 [Geist 字体](assets/pierre-diffs/LICENSE-geist.txt)。第三方许可声明和语法源码见[内嵌依赖来源](assets/pierre-diffs/licenses/README.md)。分享报告时，请另附适用的许可声明，并说明如何获取对应的 MPL 语法源码。
